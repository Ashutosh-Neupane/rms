"""Menu import from a spreadsheet (Settings → Import menu).

The browser reads the CSV and sends rows {name, course, price, food_type}. `check_import` says what would happen to
each row and writes nothing; `import_menu` does it only for rows with no problem and returns the same list, so the
screen can show what was refused. New dishes go to the branch's kitchen item group, so tickets reach the kitchen.
"""

import json

import frappe
from frappe import _
from frappe.utils import flt

from trevo.trevo.api import trevo_stock as stock
from trevo.trevo.api.trevo_counter_items import group_for
from trevo.trevo.api.trevo_sample import _dish_group, _restaurant

MAX_ROWS = 500
MAX_PRICE = 1_000_000
FOOD_WORDS = {
	"veg": "Veg", "vegetarian": "Veg", "v": "Veg",
	"non-veg": "Non-Veg", "non veg": "Non-Veg", "nonveg": "Non-Veg", "non vegetarian": "Non-Veg", "nv": "Non-Veg",
	"egg": "Egg", "eggetarian": "Egg",
}  # fmt: skip


def _check_manager():
	if frappe.session.user != "Administrator" and not (stock.MANAGER_ROLES & set(frappe.get_roles())):
		frappe.throw(_("Only managers can import a menu."), frappe.PermissionError)


def _only_branch(branch):
	"""'All branches' is fine when the site has just one restaurant; with several, the caller must pick."""
	if branch in (None, "", "all"):
		branches = frappe.get_all("Trevo Restaurant", pluck="branch", limit=2)
		if len(branches) == 1:
			return branches[0]
	return branch


def _rows(rows):
	if isinstance(rows, str):
		try:
			rows = json.loads(rows)
		except ValueError:
			frappe.throw(_("The file could not be read."))
	if not isinstance(rows, list) or not rows:
		frappe.throw(_("The file has no dishes."))
	if len(rows) > MAX_ROWS:
		frappe.throw(_("Import at most {0} dishes at a time. This file has {1}.").format(MAX_ROWS, len(rows)))
	if not all(isinstance(r, dict) for r in rows):
		frappe.throw(_("The file could not be read."))
	return rows


NO_WORDS = {"no", "n", "0", "false", "counter", "none", "no kitchen"}


def _needs_kitchen(value):
	"""The optional Kitchen column: empty means yes. 'No' / 'counter' marks a cake or bottle that skips the kitchen."""
	return str(value if value is not None else "").strip().lower() not in NO_WORDS


def _price(value):
	text = str(value if value is not None else "").replace(",", "").replace("Rs", "").replace("रु", "").strip()
	try:
		price = float(text)
	except ValueError:
		return None
	return price if 0 <= price <= MAX_PRICE else None


def _plan(rows):
	"""One entry per sheet row: line, name, course, price, food_type, action (new / update / refused), problem."""
	seen = set()
	plan = []
	for index, raw in enumerate(rows, start=1):
		name = " ".join(str(raw.get("name") or "").split())
		course = " ".join(str(raw.get("course") or "").split())
		food = str(raw.get("food_type") or "").strip()
		price = _price(raw.get("price"))
		line = {
			"line": index, "name": name, "course": course, "price": price, "food_type": "", "action": "new", "problem": "",
			"kitchen": 1 if _needs_kitchen(raw.get("kitchen")) else 0,
		}  # fmt: skip
		if not name:
			line["problem"] = _("No dish name.")
		elif len(name) > 140:
			line["problem"] = _("The name is longer than 140 letters.")
		elif name.lower() in seen:
			line["problem"] = _("This dish is in the file twice.")
		elif price is None:
			line["problem"] = _("The price must be a number from 0 to {0}.").format(MAX_PRICE)
		elif food and food.lower() not in FOOD_WORDS:
			line["problem"] = _("Food type must be Veg, Non-Veg or Egg (or empty).")
		if not line["problem"]:
			line["food_type"] = FOOD_WORDS.get(food.lower(), "")
			if len(course) > 140:
				line["problem"] = _("The course name is longer than 140 letters.")
			elif frappe.db.exists("Item", name):
				line["action"] = "update"
		seen.add(name.lower())
		if line["problem"]:
			line["action"] = "refused"
		plan.append(line)
	return plan


def _summary(plan):
	return {
		"new": sum(p["action"] == "new" for p in plan),
		"update": sum(p["action"] == "update" for p in plan),
		"refused": sum(p["action"] == "refused" for p in plan),
	}


@frappe.whitelist(methods=["POST"])
def check_import(rows, branch=None):
	"""What an import would do. Writes nothing."""
	_check_manager()
	_restaurant(_only_branch(branch))  # refuses when the branch has no restaurant or menu yet
	plan = _plan(_rows(rows))
	return {"rows": plan, **_summary(plan)}


@frappe.whitelist(methods=["POST"])
def import_menu(rows, branch=None):
	"""Add new dishes and update the price, course and food type of dishes that already exist."""
	_check_manager()
	branch, rest = _restaurant(_only_branch(branch))
	groups = {1: _dish_group(branch), 0: None}
	menu = frappe.get_doc("Trevo Menu", rest.active_menu)
	plan = _plan(_rows(rows))
	on_menu = {r.item: r for r in menu.items}

	for p in plan:
		if p["action"] == "refused":
			continue
		if p["course"] and not frappe.db.exists("Trevo Menu Course", p["course"]):
			frappe.get_doc({"doctype": "Trevo Menu Course", "course": p["course"]}).insert()
		values = {"standard_rate": flt(p["price"]), "custom_food_type": p["food_type"] or None}
		if p["action"] == "new":
			if groups[p["kitchen"]] is None:
				groups[0] = group_for(branch, 0)
			group = groups[p["kitchen"]]
			item = frappe.get_doc(
				{
					"doctype": "Item", "item_code": p["name"], "item_name": p["name"], "item_group": group,
					"stock_uom": "Nos", "is_sales_item": 1, "is_stock_item": 0, **values,
				}
			)  # fmt: skip
			item.insert()
			name = item.name
		else:
			name = p["name"]
			frappe.db.set_value("Item", name, values)
		row = on_menu.get(name)
		if row:
			row.rate = flt(p["price"])
			if p["course"]:
				row.course = p["course"]
		else:
			on_menu[name] = menu.append("items", {"item": name, "item_name": p["name"], "rate": flt(p["price"]), "course": p["course"] or None})
	menu.save()
	return {"rows": plan, **_summary(plan)}
