"""Ingredients, recipes and kitchen stock.

Built on ERPNext so the books stay right:

* Ingredient = stock Item (custom_ingredient_type "Bought"), kept in Gram / Millilitre /
  Piece. Grams, not Kg: ERPNext rounds stock to the site's float precision (often 2), which
  would lose anything under 10 g. Screens show kg and litre.
* Made in kitchen (momo achar, dough) = non-stock Item with its own recipe. Selling a dish
  takes the raw ingredients behind it; nobody has to record the production.
* Recipe = the Item's default BOM, which the Daily P&L already reads. Editing a recipe makes
  a new BOM, so old ones stay as history.
* A paid bill takes its ingredients out of stock through one Material Issue in a background
  job. Stock may go below zero and never blocks a sale.
* Buying = Purchase Invoice that updates stock. Waste, staff meals and counts = Stock Entry
  with custom_stock_reason.
"""

from collections import defaultdict

import frappe
from frappe import _
from frappe.utils import add_days, cint, flt, getdate, today

from trevo.trevo.api.trevo_setup import check_branch

MANAGER_ROLES = {"System Manager", "Trevo Admin", "Trevo Manager"}
BOUGHT, MADE = "Bought", "Made in kitchen"
TYPE_FIELD = "custom_ingredient_type"
REASON_FIELD = "custom_stock_reason"
INVOICE_FIELD = "custom_pos_invoice"
DONE_FIELD = "custom_recipe_stock_done"

# unit shown to people: (stock unit, buying unit, stock units in one buying unit)
UNITS = {"kg": ("Gram", "Kg", 1000), "litre": ("Millilitre", "Litre", 1000), "piece": ("Piece", "Piece", 1)}
UNIT_OF = {v[0]: k for k, v in UNITS.items()}

SOLD, OPENING, COUNT, RETURNED = "Sold", "Opening", "Count", "Returned"
REMOVE_REASONS = ("Wasted", "Staff meal", "Other use")
DEFAULT_SUPPLIER = "Local market"
RETRY_DAYS = 7
CHECK_KEY = "trevo_day_end_stock_check"  # site-wide on/off for the day-end stock check
MAX_DEPTH = 6


# ------------------------------------------------------------------ helpers


def _places():
	"""Decimals the site keeps for quantities (System Settings > Float Precision). Stock never holds more."""
	return cint(frappe.db.get_default("float_precision")) or cint(frappe.db.get_single_value("System Settings", "float_precision")) or 3


class _stock_lock:
	"""One stock posting at a time per stock room. ERPNext updates the shelf figure (Bin) from what it read,
	so two bills posting the same ingredient at once could leave the Bin one bill behind the ledger.
	Holds a database lock, commits before letting go, so the next posting starts from the saved figure."""

	def __init__(self, warehouse):
		self.name = f"trevo_stock::{frappe.local.site}::{warehouse}"[:60]

	def __enter__(self):
		got = frappe.db.sql("SELECT GET_LOCK(%s, 30)", self.name)[0][0]
		if not got:
			frappe.throw(_("Stock is busy with another update. Try again in a moment."))
		# Start a fresh view of the database now that we hold the lock: what the other posting saved while we
		# waited must be visible (a transaction keeps seeing the data as it was when it began).
		frappe.db.commit()
		return self

	def __exit__(self, exc_type, exc, tb):
		try:
			if exc_type is None:
				frappe.db.commit()
		finally:
			frappe.db.sql("SELECT RELEASE_LOCK(%s)", self.name)


def _one_at_a_time(fn):
	"""Decorator for a screen action that moves stock: runs under the stock room's lock (see _stock_lock).
	Put it under @frappe.whitelist(). The action must take `branch` like the other stock actions."""
	import functools
	import inspect

	signature = inspect.signature(fn)

	@functools.wraps(fn)
	def wrapper(*args, **kwargs):
		bound = signature.bind_partial(*args, **kwargs)
		warehouse = _counter(bound.arguments.get("branch")).warehouse
		with _stock_lock(warehouse):
			return fn(*bound.args, **bound.kwargs)

	return wrapper


def _check_manager():
	if frappe.session.user != "Administrator" and not (MANAGER_ROLES & set(frappe.get_roles())):
		frappe.throw(_("Only managers can change stock and recipes."), frappe.PermissionError)


def _counter(branch=None):
	"""The billing counter whose warehouse holds this branch's stock."""
	_check_manager()
	branches = check_branch(None if branch in (None, "", "all") else branch)
	filters = {"disabled": 0}
	if branches is not None:
		filters["branch"] = ["in", branches or [""]]
	rows = frappe.get_all(
		"POS Profile",
		filters=filters,
		fields=["name", "branch", "warehouse", "company", "expense_account", "cost_center"],
		order_by="creation",
	)
	rows = [r for r in rows if r.warehouse]
	if not rows:
		frappe.throw(_("Set a warehouse on the billing counter first."))
	if len({r.warehouse for r in rows}) > 1:
		frappe.throw(_("Pick a branch first. Each branch has its own stock."))
	return rows[0]


def _ingredient(item):
	row = frappe.db.get_value("Item", item, ["name", "item_name", "stock_uom", TYPE_FIELD, "disabled"], as_dict=True)
	if not row or not row.get(TYPE_FIELD):
		frappe.throw(_("{0} is not an ingredient.").format(item))
	return row


def _bought(item):
	row = _ingredient(item)
	if row.get(TYPE_FIELD) != BOUGHT:
		frappe.throw(_("{0} is made in the kitchen. Its ingredients are counted instead.").format(row.item_name))
	return row


def _positive(value, message):
	value = flt(value)
	if value <= 0:
		frappe.throw(message)
	return value


def _costs(warehouse, items=None):
	"""Cost of one stock unit of each bought ingredient."""
	filters = {TYPE_FIELD: BOUGHT}
	if items is not None:
		filters["name"] = ["in", list(items) or [""]]
	costs = {i.name: flt(i.valuation_rate) for i in frappe.get_all("Item", filters=filters, fields=["name", "valuation_rate"])}
	for b in frappe.get_all(
		"Bin", filters={"warehouse": warehouse, "item_code": ["in", list(costs) or [""]]}, fields=["item_code", "valuation_rate"]
	):
		if flt(b.valuation_rate) > 0:
			costs[b.item_code] = flt(b.valuation_rate)
	return costs


def _remember_cost(item, cost):
	"""Fallback cost for stock that runs below zero, and the price the Daily P&L reads."""
	if cost <= 0:
		return
	frappe.db.set_value("Item", item, "valuation_rate", cost)
	price_lists = set(frappe.get_all("Trevo Report Settings", pluck="buying_price_list")) - {None, ""}
	for price_list in price_lists:
		existing = frappe.db.get_value("Item Price", {"item_code": item, "price_list": price_list})
		if existing:
			frappe.db.set_value("Item Price", existing, "price_list_rate", cost)
		else:
			doc = frappe.get_doc(
				{"doctype": "Item Price", "item_code": item, "price_list": price_list, "buying": 1, "price_list_rate": cost}
			)
			doc.insert(ignore_permissions=True)


# ------------------------------------------------------------------ recipes (read)


def _load_recipes():
	"""{item: frappe._dict(makes, lines=[(ingredient, qty)])} for every default recipe."""
	recipes = {}
	names = {}
	for b in frappe.get_all(
		"BOM", filters={"docstatus": 1, "is_active": 1, "is_default": 1}, fields=["name", "item", "quantity"]
	):
		recipes[b.item] = frappe._dict(makes=flt(b.quantity) or 1, lines=[])
		names[b.name] = b.item
	for r in frappe.get_all(
		"BOM Item",
		filters={"parenttype": "BOM", "parent": ["in", list(names) or [""]]},
		fields=["parent", "item_code", "stock_qty"],
		order_by="idx",
	):
		recipes[names[r.parent]].lines.append((r.item_code, flt(r.stock_qty)))
	return recipes


def _explode(item, qty, recipes, stock_items, out, depth=0):
	"""Add the stock ingredients behind `qty` of `item` to `out`."""
	if item in stock_items:
		out[item] += qty
		return
	recipe = recipes.get(item)
	if not recipe or depth > MAX_DEPTH:
		return
	for ingredient, line_qty in recipe.lines:
		_explode(ingredient, qty * line_qty / recipe.makes, recipes, stock_items, out, depth + 1)


def _stock_items(codes):
	return set(frappe.get_all("Item", filters={"name": ["in", list(codes) or [""]], "is_stock_item": 1}, pluck="name"))


def _recipe_cost(item, recipes, stock_items, costs):
	used = defaultdict(float)
	_explode(item, 1, recipes, stock_items, used)
	# None when an ingredient has no known cost: a half-counted food cost is misleading.
	if not used or any(not costs.get(i) for i in used):
		return None
	return sum(q * costs[i] for i, q in used.items())


def _is_low(on_hand, level, used):
	return on_hand < 0 or (level > 0 and on_hand <= level) or (used and on_hand <= 0)


def _uses(recipes):
	used_in = defaultdict(list)
	for item, recipe in recipes.items():
		for ingredient, _qty in recipe.lines:
			used_in[ingredient].append(item)
	return used_in


def unpriced_ingredients(warehouses):
	"""Names of bought ingredients that a recipe uses but that have no price in at least one of these stock rooms.
	Selling a dish made of them books a food cost of zero, so profit looks better than it is."""
	used_in = _uses(_load_recipes())
	bought = {
		i.name: i.item_name
		for i in frappe.get_all(
			"Item", filters={TYPE_FIELD: BOUGHT, "disabled": 0, "name": ["in", list(used_in) or [""]]}, fields=["name", "item_name"]
		)
	}
	missing = set()
	for warehouse in warehouses:
		costs = _costs(warehouse, list(bought))
		missing |= {k for k in bought if flt(costs.get(k)) <= 0}
	return sorted(bought[k] for k in missing)


# ------------------------------------------------------------------ screens


@frappe.whitelist(methods=["GET"])
def get_stock(branch=None):
	counter = _counter(branch)
	items = frappe.get_all(
		"Item",
		filters={TYPE_FIELD: ["in", [BOUGHT, MADE]], "disabled": 0},
		fields=["name", "item_name", "stock_uom", TYPE_FIELD, "safety_stock"],
		order_by="item_name",
	)
	qty = dict(
		frappe.get_all(
			"Bin",
			filters={"warehouse": counter.warehouse, "item_code": ["in", [i.name for i in items] or [""]]},
			fields=["item_code", "actual_qty"],
			as_list=True,
		)
	)
	recipes = _load_recipes()
	costs = _costs(counter.warehouse)
	used_in = _uses(recipes)
	stock_items = set(costs)
	out = []
	for i in items:
		bought = i.get(TYPE_FIELD) == BOUGHT
		on_hand = flt(qty.get(i.name))
		out.append(
			{
				"item": i.name,
				"name": i.item_name,
				"unit": UNIT_OF.get(i.stock_uom, "piece"),
				"made": not bought,
				"qty": on_hand if bought else None,
				"cost": costs.get(i.name) if bought else _recipe_cost(i.name, recipes, stock_items, costs),
				"low_level": flt(i.safety_stock),
				"low": bought and _is_low(on_hand, flt(i.safety_stock), i.name in used_in),
				"used_in": len(used_in.get(i.name, [])),
				"has_recipe": i.name in recipes,
			}
		)
	return {
		"day_end_check": day_end_check_on(),
		"sample_prices": sample_prices_in_use(),
		"no_price": unpriced_ingredients([counter.warehouse]),
		"counted_today": frappe.db.get_default(_counted_key(counter.warehouse)) == str(today()),
		"ingredients": out,
		"suppliers": frappe.get_all("Supplier", filters={"disabled": 0}, pluck="supplier_name", order_by="supplier_name", limit=500),
		"vat_rate": (_vat(counter.company) or {}).get("rate"),
		"pending_bills": len(_pending_bills(counter.warehouse, older_than_minutes=10)),
	}


@frappe.whitelist(methods=["GET"])
def get_recipes(branch=None):
	"""Every dish that can be sold, with its food cost."""
	counter = _counter(branch)
	menu_filters = {"enabled": 1} if frappe.get_meta("Trevo Menu").has_field("enabled") else {}
	if counter.branch and frappe.get_meta("Trevo Menu").has_field("branch"):
		menu_filters["branch"] = counter.branch
	menus = frappe.get_all("Trevo Menu", filters=menu_filters, pluck="name")
	rows = frappe.get_all(
		"Trevo Menu Item",
		filters={"parent": ["in", menus or [""]], "parenttype": "Trevo Menu", "disabled": 0},
		fields=["item", "item_name", "rate", "course", "custom_variant_of"],
		order_by="idx",
	)
	parents = {r.custom_variant_of for r in rows if r.custom_variant_of}
	recipes = _load_recipes()
	costs = _costs(counter.warehouse)
	stocked = _stock_items({r.item for r in rows})
	images = dict(
		frappe.get_all("Item", filters={"name": ["in", [r.item for r in rows] or [""]]}, fields=["name", "image"], as_list=True)
	)
	out, seen = [], set()
	for r in rows:
		# A dish with variants is never sold itself; stock items are deducted by ERPNext.
		if r.item in seen or r.item in parents or r.item in stocked:
			continue
		seen.add(r.item)
		out.append(
			{
				"item": r.item,
				"name": r.item_name,
				"price": flt(r.rate),
				"course": r.course,
				"variant_of": r.custom_variant_of,
				"image": images.get(r.item) or images.get(r.custom_variant_of),
				"ingredients": len(recipes[r.item].lines) if r.item in recipes else 0,
				"cost": _recipe_cost(r.item, recipes, set(costs), costs),
			}
		)
	return out


@frappe.whitelist(methods=["GET"])
def get_recipe(item):
	_check_manager()
	recipe = _load_recipes().get(item)
	return {
		"makes": recipe.makes if recipe else 1,
		"lines": [{"item": i, "qty": q} for i, q in recipe.lines] if recipe else [],
	}


# ------------------------------------------------------------------ recipes (write)


@frappe.whitelist(methods=["POST"])
def save_recipe(item, lines, makes=1, branch=None):
	"""Replace the recipe of `item`. lines = [{item, qty in stock units}]; none removes it.

	`makes`: portions for a dish, or the stock units (g, ml, pieces) one batch gives.
	"""
	counter = _counter(branch)
	if frappe.db.get_value("Item", item, "is_stock_item"):
		frappe.throw(_("{0} is a stock item, so it has no recipe.").format(item))
	makes = _positive(makes, _("Say how much this recipe makes."))

	wanted = []
	for row in frappe.parse_json(lines) or []:
		ingredient = _ingredient(row.get("item"))
		if ingredient.name in [w[0] for w in wanted]:
			frappe.throw(_("{0} is listed twice.").format(ingredient.item_name))
		wanted.append(
			(ingredient.name, _positive(row.get("qty"), _("Enter how much {0} is used.").format(ingredient.item_name)), ingredient.stock_uom)
		)

	recipes = _load_recipes()
	_check_loop(item, [w[0] for w in wanted], recipes)
	current = recipes.get(item)
	if current and current.makes == makes and current.lines == [(w[0], w[1]) for w in wanted]:
		return get_recipe(item)

	old = frappe.get_all("BOM", filters={"item": item, "docstatus": 1, "is_active": 1}, pluck="name")
	if wanted:
		bom = frappe.get_doc(
			{
				"doctype": "BOM",
				"item": item,
				"company": counter.company,
				"quantity": makes,
				"is_active": 1,
				"is_default": 1,
				"with_operations": 0,
				"rm_cost_as_per": "Valuation Rate",
				"items": [
					{"item_code": i, "qty": q, "uom": uom, "stock_uom": uom, "conversion_factor": 1, "do_not_explode": 1}
					for i, q, uom in wanted
				],
			}
		)
		bom.flags.ignore_permissions = True
		bom.insert()
		bom.submit()
	else:
		frappe.db.set_value("Item", item, "default_bom", None)
	for name in old:
		frappe.db.set_value("BOM", name, {"is_active": 0, "is_default": 0})
	return get_recipe(item)


def _check_loop(item, ingredients, recipes):
	todo, seen = list(ingredients), set()
	while todo:
		i = todo.pop()
		if i == item:
			frappe.throw(_("A recipe cannot contain itself."))
		if i not in seen:
			seen.add(i)
			todo.extend(x for x, _qty in (recipes[i].lines if i in recipes else []))


# ------------------------------------------------------------------ ingredients


@frappe.whitelist(methods=["POST"])
def save_ingredient(name, unit="kg", item=None, made=0, low_level=0, opening_qty=0, cost=0, branch=None):
	"""Add or rename an ingredient. low_level and opening_qty in stock units, cost per stock unit."""
	counter = _counter(branch)
	name = (name or "").strip()
	if not name:
		frappe.throw(_("Give the ingredient a name."))
	if len(name) > 120:
		frappe.throw(_("That name is too long."))
	if min(flt(low_level), flt(opening_qty), flt(cost)) < 0:
		frappe.throw(_("Amounts cannot be below zero."))
	clash = frappe.db.get_value(
		"Item", {"item_name": name, TYPE_FIELD: ["in", [BOUGHT, MADE]], "disabled": 0, "name": ["!=", item or ""]}
	)
	if clash:
		frappe.throw(_("{0} is already in your list.").format(name))

	if item:
		_ingredient(item)
		doc = frappe.get_doc("Item", item)
		doc.item_name = name
		doc.safety_stock = flt(low_level)
		doc.save(ignore_permissions=True)
		return doc.name

	if unit not in UNITS:
		frappe.throw(_("Unknown unit {0}.").format(unit))
	made = cint(made)
	stock_uom, buy_uom, factor = UNITS[unit]
	doc = frappe.get_doc(
		{
			"doctype": "Item",
			"item_code": _free_code(name),
			"item_name": name,
			"item_group": "Raw Material" if frappe.db.exists("Item Group", "Raw Material") else "All Item Groups",
			"stock_uom": stock_uom,
			"uoms": [{"uom": stock_uom, "conversion_factor": 1}]
			+ ([{"uom": buy_uom, "conversion_factor": factor}] if factor != 1 else []),
			"is_stock_item": 0 if made else 1,
			"is_sales_item": 0,
			"is_purchase_item": 0 if made else 1,
			"allow_negative_stock": 1,
			"safety_stock": flt(low_level),
			TYPE_FIELD: MADE if made else BOUGHT,
		}
	)
	doc.insert(ignore_permissions=True)
	if not made:
		_remember_cost(doc.name, flt(cost))
		if flt(opening_qty) > 0:
			_stock_entry(counter, OPENING, [(doc.name, flt(opening_qty))], incoming=True)
	return doc.name


def _free_code(name):
	"""Dishes and ingredients may share a name (Coffee), item codes may not."""
	for n in range(50):
		code = name if n == 0 else f"{name} (ingredient)" if n == 1 else f"{name} (ingredient {n})"
		if not frappe.db.exists("Item", code):
			return code
	frappe.throw(_("Choose another name."))


@frappe.whitelist(methods=["POST"])
def remove_ingredient(item):
	"""Hide an ingredient. Its history stays."""
	_check_manager()
	row = _ingredient(item)
	used_in = _uses(_load_recipes()).get(item)
	if used_in:
		names = frappe.get_all("Item", filters={"name": ["in", used_in]}, pluck="item_name")
		frappe.throw(_("{0} is used in: {1}. Change those recipes first.").format(row.item_name, ", ".join(names)))
	frappe.db.set_value("Item", item, "disabled", 1)


# ------------------------------------------------------------------ stock up and down


def _opening_account(company):
	"""Where the value of the first stock goes on the other side: the owner's money put into the business.
	"Opening Balance Equity" shows on the balance sheet as equity; the old "Temporary Opening" stays only
	as a fallback for a chart of accounts that has no such account."""
	return frappe.db.get_value(
		"Account", {"company": company, "account_name": "Opening Balance Equity", "root_type": "Equity", "is_group": 0}
	) or frappe.db.get_value("Account", {"company": company, "account_type": "Temporary", "is_group": 0})


def _stock_entry(counter, reason, rows, incoming=False, pos_invoice=None, remarks=None, costs=None):
	"""One Stock Entry. rows = [(item, qty in stock units)]. `costs` ({item: unit cost}) overrides the current cost."""
	company = frappe.get_cached_doc("Company", counter.company)
	if reason == OPENING:
		account = _opening_account(company.name)
	elif reason in (SOLD, RETURNED):  # a returned item gives the cost of goods back where the sale took it
		account = counter.expense_account or company.default_expense_account
	else:
		account = company.stock_adjustment_account
	current = _costs(counter.warehouse, [i for i, _qty in rows])
	costs = {**current, **{k: v for k, v in (costs or {}).items() if flt(v) > 0}}
	doc = frappe.get_doc(
		{
			"doctype": "Stock Entry",
			"stock_entry_type": "Material Receipt" if incoming else "Material Issue",
			"purpose": "Material Receipt" if incoming else "Material Issue",
			"company": company.name,
			"is_opening": "Yes" if reason == OPENING else "No",
			"remarks": remarks,
			REASON_FIELD: reason,
			INVOICE_FIELD: pos_invoice,
		}
	)
	for item, qty in rows:
		uom = frappe.get_cached_value("Item", item, "stock_uom")
		cost = flt(costs.get(item))
		doc.append(
			"items",
			{
				"item_code": item,
				"t_warehouse" if incoming else "s_warehouse": counter.warehouse,
				"qty": qty,
				"uom": uom,
				"stock_uom": uom,
				"conversion_factor": 1,
				"basic_rate": cost,
				"set_basic_rate_manually": 1 if incoming and cost else 0,
				# No cost known yet: still let the kitchen work, at zero value.
				"allow_zero_valuation_rate": 0 if cost else 1,
				"expense_account": account,
				"cost_center": counter.cost_center or company.cost_center,
			},
		)
	if pos_invoice:
		# The stock leaves on the day of the bill, not the day the background job happens to run.
		when = frappe.db.get_value("POS Invoice", pos_invoice, ["posting_date", "posting_time"], as_dict=True)
		if when and when.posting_date:
			doc.set_posting_time = 1
			doc.posting_date, doc.posting_time = when.posting_date, when.posting_time
	doc.flags.ignore_permissions = True
	doc.insert()
	doc.submit()
	return doc.name


def _vat(company):
	"""The purchase VAT template, when it is one plain percentage."""
	for name in frappe.get_all(
		"Purchase Taxes and Charges Template", filters={"company": company, "disabled": 0}, order_by="is_default desc", pluck="name"
	):
		taxes = frappe.get_all(
			"Purchase Taxes and Charges", filters={"parent": name}, fields=["charge_type", "rate", "included_in_print_rate"]
		)
		if len(taxes) == 1 and taxes[0].charge_type == "On Net Total" and not taxes[0].included_in_print_rate and taxes[0].rate:
			return {"template": name, "rate": flt(taxes[0].rate)}


def _supplier(name):
	name = (name or "").strip() or DEFAULT_SUPPLIER
	found = frappe.db.get_value("Supplier", {"supplier_name": name}) or frappe.db.exists("Supplier", name)
	if found:
		return found
	group = "Local" if frappe.db.exists("Supplier Group", "Local") else frappe.db.get_value("Supplier Group", {"is_group": 0})
	doc = frappe.get_doc({"doctype": "Supplier", "supplier_name": name, "supplier_group": group})
	doc.insert(ignore_permissions=True)
	return doc.name


@frappe.whitelist(methods=["POST"])
@_one_at_a_time
def add_purchase(lines, supplier=None, bill_no=None, paid=1, with_vat=0, branch=None):
	"""Stock bought. lines = [{item, qty, price}] in buying units (kg, litre, piece), price before VAT."""
	# The unchecked version: ERPNext's whitelisted one refuses a manager who has no Accounts role.
	from erpnext.controllers.accounts_controller import _get_taxes_and_charges as get_taxes_and_charges

	counter = _counter(branch)
	company = frappe.get_cached_doc("Company", counter.company)
	lines = frappe.parse_json(lines) or []
	if not lines:
		frappe.throw(_("Add at least one ingredient."))
	cost_center = counter.cost_center or company.cost_center

	doc = frappe.get_doc(
		{
			"doctype": "Purchase Invoice",
			"supplier": _supplier(supplier),
			"company": company.name,
			"bill_no": (bill_no or "").strip() or None,
			"bill_date": today() if (bill_no or "").strip() else None,
			"update_stock": 1,
			"set_warehouse": counter.warehouse,
			"cost_center": cost_center,
			"disable_rounded_total": 1,
			"ignore_pricing_rule": 1,
		}
	)
	seen = set()
	for row in lines:
		item = _bought(row.get("item"))
		if item.name in seen:
			frappe.throw(_("{0} is listed twice.").format(item.item_name))
		seen.add(item.name)
		_stock_uom, buy_uom, factor = UNITS[UNIT_OF[item.stock_uom]]
		bought_qty = _positive(row.get("qty"), _("Enter how much {0} you bought.").format(item.item_name))
		if flt(bought_qty, _places()) != flt(bought_qty, 9):
			# ERPNext would round it quietly (0.333 kg saved as 0.33 kg), and the shelf would be wrong.
			frappe.throw(
				_("{0}: this site keeps {1} decimals, so {2} {3} cannot be saved exactly. Type {4}.").format(
					item.item_name, _places(), bought_qty, buy_uom, flt(bought_qty, _places())
				)
			)
		doc.append(
			"items",
			{
				"item_code": item.name,
				"qty": bought_qty,
				"uom": buy_uom,
				"conversion_factor": factor,
				"rate": _positive(row.get("price"), _("Enter the price of {0}.").format(item.item_name)),
				"warehouse": counter.warehouse,
				# Each line has its own cost center: left empty it takes the company's main one, and the stock
				# of this branch's warehouse would be booked to head office.
				"cost_center": cost_center,
			},
		)
	if cint(with_vat):
		vat = _vat(company.name)
		if not vat:
			frappe.throw(_("No purchase VAT is set up."))
		doc.taxes_and_charges = vat["template"]
		for tax in get_taxes_and_charges("Purchase Taxes and Charges Template", vat["template"]):
			if not tax.get("cost_center") or tax.get("cost_center") == company.cost_center:
				tax["cost_center"] = cost_center  # the branch's, like the lines
			doc.append("taxes", tax)
	if cint(paid):
		cash = company.default_cash_account or frappe.db.get_value(
			"Mode of Payment Account", {"parent": "Cash", "company": company.name}, "default_account"
		)
		if not cash:
			frappe.throw(_("Set a default account for Cash first."))
		doc.is_paid = 1
		doc.mode_of_payment = "Cash"
		doc.cash_bank_account = cash

	doc.flags.ignore_permissions = True
	doc.set_missing_values()
	doc.calculate_taxes_and_totals()
	if cint(paid):
		doc.paid_amount = doc.base_paid_amount = doc.grand_total
	doc.insert()
	doc.submit()
	costs = _costs(counter.warehouse, seen)
	for item in seen:
		_remember_cost(item, flt(costs.get(item)))
	return doc.name


@frappe.whitelist(methods=["POST"])
@_one_at_a_time
def remove_stock(item, qty, reason, note=None, branch=None):
	"""Wasted, eaten by staff, or used for something else. qty in stock units."""
	counter = _counter(branch)
	if reason not in REMOVE_REASONS:
		frappe.throw(_("Pick a reason."))
	row = _bought(item)
	qty = _positive(qty, _("Enter how much {0}.").format(row.item_name))
	return _stock_entry(counter, reason, [(row.name, qty)], remarks=(note or "").strip()[:500] or None)


@frappe.whitelist(methods=["POST"])
@_one_at_a_time
def count_stock(counts, branch=None):
	"""Set stock to what is really on the shelf. counts = [{item, qty in stock units}]."""
	counter = _counter(branch)
	# Bills paid a moment ago may not have left the shelf yet; counting first would show them as missing.
	if [n for n in _pending_bills(counter.warehouse) if not use_ingredients(n)]:
		frappe.throw(_("Some paid bills could not update stock yet. Fix that on the Stock page, then count again."))
	more, less = [], []
	for row in frappe.parse_json(counts) or []:
		item = _bought(row.get("item"))
		counted = flt(row.get("qty"), _places())
		if counted < 0:
			frappe.throw(_("{0} cannot be below zero.").format(item.item_name))
		on_hand = frappe.db.get_value(
			"Bin", {"item_code": item.name, "warehouse": counter.warehouse}, "actual_qty", for_update=True
		)
		diff = flt(counted - flt(on_hand), _places())
		if diff:
			(more if diff > 0 else less).append((item.name, abs(diff)))
	if more:
		# The very first figure of an ingredient is opening stock, not a gain.
		known = set(
			frappe.get_all(
				"Stock Ledger Entry",
				filters={"item_code": ["in", [i for i, _q in more]], "warehouse": counter.warehouse, "is_cancelled": 0},
				pluck="item_code",
			)
		)
		for reason, rows in ((OPENING, [m for m in more if m[0] not in known]), (COUNT, [m for m in more if m[0] in known])):
			if rows:
				_stock_entry(counter, reason, rows, incoming=True)
	if less:
		_stock_entry(counter, COUNT, less)
	# A count where everything matched writes no stock entry, so remember the day itself.
	frappe.defaults.set_global_default(_counted_key(counter.warehouse), str(today()))
	return {"changed": len(more) + len(less)}


# ------------------------------------------------------------------ paid bills


def on_pos_invoice_submit(doc, method=None):
	if doc.is_return:
		# Cooked food does not go back on the shelf, but a bought item (a cake slice, a bottle) that is
		# handed back unopened does. It is received again at the price it left the shelf at.
		frappe.enqueue(
			"trevo.trevo.api.trevo_stock.receive_returned",
			queue="short",
			enqueue_after_commit=True,
			pos_invoice=doc.name,
			job_id=f"trevo_stock_return::{doc.name}",
			deduplicate=True,
		)
		return
	if doc.get(DONE_FIELD):  # carried over from a copied bill
		doc.db_set(DONE_FIELD, 0, update_modified=False)
	frappe.enqueue(
		"trevo.trevo.api.trevo_stock.use_ingredients",
		queue="short",
		enqueue_after_commit=True,
		pos_invoice=doc.name,
		job_id=f"trevo_stock::{doc.name}",
		deduplicate=True,
	)


def use_ingredients(pos_invoice):
	"""Take the ingredients of one paid bill out of stock, once. Retried hourly if it fails."""
	try:
		with _stock_lock(_warehouse_of(pos_invoice)):
			_use_ingredients(pos_invoice)
		frappe.db.commit()
		return True
	except Exception:
		frappe.db.rollback()
		frappe.log_error(title=f"Trevo: stock not reduced for {pos_invoice}", message=frappe.get_traceback())
		frappe.db.commit()
		return False


def _warehouse_of(pos_invoice):
	profile = frappe.db.get_value("POS Invoice", pos_invoice, "pos_profile")
	return (frappe.db.get_value("POS Profile", profile, "warehouse") if profile else None) or "none"


def _use_ingredients(pos_invoice):
	# The row lock keeps the job and the hourly retry from both taking the stock.
	bill = frappe.db.get_value(
		"POS Invoice", pos_invoice, ["docstatus", "is_return", "pos_profile", DONE_FIELD], as_dict=True, for_update=True
	)
	if not bill or bill.docstatus != 1 or bill.is_return or bill.get(DONE_FIELD):
		return
	# Already taken, but the flag was lost: ERPNext re-saves bills when it merges them at closing, and a save
	# that started before this job finished writes the old 0 back. Never take the same bill twice.
	if frappe.db.exists("Stock Entry", {INVOICE_FIELD: pos_invoice, "docstatus": 1}):
		frappe.db.set_value("POS Invoice", pos_invoice, DONE_FIELD, 1, update_modified=False)
		return
	sold = frappe.get_all(
		"POS Invoice Item", filters={"parent": pos_invoice, "parenttype": "POS Invoice"}, fields=["item_code", "stock_qty"]
	)
	used = _ingredients_of([(r.item_code, flt(r.stock_qty)) for r in sold])
	if used:
		counter = frappe.db.get_value(
			"POS Profile", bill.pos_profile, ["warehouse", "company", "expense_account", "cost_center"], as_dict=True
		)
		_stock_entry(counter, SOLD, sorted(used.items()), pos_invoice=pos_invoice)
	frappe.db.set_value("POS Invoice", pos_invoice, DONE_FIELD, 1, update_modified=False)


def receive_returned(pos_invoice):
	"""Put the bought items of one refund back into the branch stock, once."""
	try:
		with _stock_lock(_warehouse_of(pos_invoice)):
			_receive_returned(pos_invoice)
		frappe.db.commit()
		return True
	except Exception:
		frappe.db.rollback()
		frappe.log_error(title=f"Trevo: returned stock not received for {pos_invoice}", message=frappe.get_traceback())
		frappe.db.commit()
		return False


def _as_is_items(codes):
	"""The sold items that are bought ready-made: a recipe of exactly one piece of one bought item.
	Anything cooked in the kitchen is not in this list. {sold item: stock item}"""
	recipes = _load_recipes()
	bought = set(frappe.get_all("Item", filters={TYPE_FIELD: BOUGHT}, pluck="name"))
	out = {}
	for code in codes:
		recipe = recipes.get(code)
		if recipe and len(recipe.lines) == 1:
			ingredient, qty = recipe.lines[0]
			if ingredient in bought and abs(qty / recipe.makes - 1) < 1e-9:
				out[code] = ingredient
	return out


def _receive_returned(pos_invoice):
	bill = frappe.db.get_value(
		"POS Invoice", pos_invoice, ["docstatus", "is_return", "return_against", "pos_profile"], as_dict=True, for_update=True
	)
	if not bill or bill.docstatus != 1 or not bill.is_return:
		return
	if frappe.db.exists("Stock Entry", {INVOICE_FIELD: pos_invoice, "docstatus": 1}):  # already received
		return
	back = frappe.get_all(
		"POS Invoice Item", filters={"parent": pos_invoice, "parenttype": "POS Invoice"}, fields=["item_code", "stock_qty"]
	)
	# An item that ERPNext stocks itself comes back through the credit note, not here.
	codes = {r.item_code for r in back} - _stock_items({r.item_code for r in back})
	as_is = _as_is_items(codes)
	rows = defaultdict(float)
	for r in back:
		if r.item_code in as_is and flt(r.stock_qty) < 0:
			rows[as_is[r.item_code]] += -flt(r.stock_qty)
	if not rows:
		return
	counter = frappe.db.get_value(
		"POS Profile", bill.pos_profile, ["warehouse", "company", "expense_account", "cost_center"], as_dict=True
	)
	costs = _sold_costs(bill.return_against, counter.warehouse, list(rows))
	_stock_entry(
		counter, RETURNED, sorted(rows.items()), incoming=True, pos_invoice=pos_invoice,
		remarks=f"Returned unopened from {bill.return_against}" if bill.return_against else None, costs=costs,
	)


def _sold_costs(original_bill, warehouse, items):
	"""What one unit cost when the original bill took it out of stock, so the refund restores the same value.
	Falls back to the current cost when the original bill's stock entry cannot be found."""
	costs = {}
	if original_bill:
		for e in frappe.get_all("Stock Entry", filters={INVOICE_FIELD: original_bill, "docstatus": 1}, pluck="name"):
			for sle in frappe.get_all(
				"Stock Ledger Entry",
				filters={"voucher_type": "Stock Entry", "voucher_no": e, "is_cancelled": 0, "item_code": ["in", items]},
				fields=["item_code", "actual_qty", "stock_value_difference"],
			):
				if flt(sle.actual_qty):
					costs[sle.item_code] = abs(flt(sle.stock_value_difference) / flt(sle.actual_qty))
	return costs


def _ingredients_of(sold):
	recipes = _load_recipes()
	bought = set(frappe.get_all("Item", filters={TYPE_FIELD: BOUGHT}, pluck="name"))
	stock_dishes = _stock_items({i for i, _q in sold})
	used = defaultdict(float)
	for item, qty in sold:
		if item in stock_dishes:  # ERPNext already takes these out with the Sales Invoice
			continue
		if item in recipes:
			_explode(item, qty, recipes, bought, used)
			continue
		combo = frappe.db.get_value("Product Bundle", {"new_item_code": item, "disabled": 0})
		if combo:
			for part in frappe.get_all("Product Bundle Item", filters={"parent": combo}, fields=["item_code", "qty"]):
				_explode(part.item_code, qty * flt(part.qty), recipes, bought, used)
	return {i: flt(q, _places()) for i, q in used.items() if flt(q, _places()) > 0}


def on_pos_invoice_cancel(doc, method=None):
	"""A cancelled bill never happened: put its ingredients back."""
	for name in frappe.get_all("Stock Entry", filters={INVOICE_FIELD: doc.name, "docstatus": 1}, pluck="name"):
		entry = frappe.get_doc("Stock Entry", name)
		entry.flags.ignore_permissions = True
		entry.cancel()


def _pending_bills(warehouse=None, older_than_minutes=0):
	filters = {
		"docstatus": 1,
		"is_return": 0,
		DONE_FIELD: 0,
		"posting_date": [">=", add_days(today(), -RETRY_DAYS)],
		"modified": ["<=", frappe.utils.add_to_date(None, minutes=-older_than_minutes)],
	}
	if warehouse:
		profiles = frappe.get_all("POS Profile", filters={"warehouse": warehouse}, pluck="name")
		filters["pos_profile"] = ["in", profiles or [""]]
	return frappe.get_all("POS Invoice", filters=filters, pluck="name", order_by="posting_date, posting_time", limit=500)


def retry_pending():
	"""Hourly: bills whose ingredients could not be taken out of stock the first time."""
	for name in _pending_bills(older_than_minutes=10):
		use_ingredients(name)


@frappe.whitelist(methods=["POST"])
def retry_now(branch=None):
	counter = _counter(branch)
	failed = [n for n in _pending_bills(counter.warehouse) if not use_ingredients(n)]
	return {"failed": len(failed)}


# ------------------------------------------------------------------ history and report


def _movements(warehouse, extra, params, tail=""):
	return frappe.db.sql(
		f"""SELECT sle.item_code, sle.actual_qty, sle.qty_after_transaction, sle.stock_value_difference,
			sle.voucher_type, sle.voucher_no, sle.posting_datetime,
			CASE WHEN sle.voucher_type = 'Purchase Invoice' THEN 'Bought'
				ELSE IFNULL(NULLIF(se.{REASON_FIELD}, ''), 'Other') END AS reason,
			se.{INVOICE_FIELD} AS pos_invoice, se.remarks AS note, se.owner AS made_by
		FROM `tabStock Ledger Entry` sle
		LEFT JOIN `tabStock Entry` se ON sle.voucher_type = 'Stock Entry' AND se.name = sle.voucher_no
		WHERE sle.is_cancelled = 0 AND sle.warehouse = %(warehouse)s {extra} {tail}""",
		{"warehouse": warehouse, **params},
		as_dict=True,
	)


@frappe.whitelist(methods=["GET"])
def get_movements(item, branch=None):
	counter = _counter(branch)
	_ingredient(item)
	rows = _movements(
		counter.warehouse, "AND sle.item_code = %(item)s", {"item": item}, "ORDER BY sle.posting_datetime DESC, sle.creation DESC LIMIT 50"
	)
	return [
		{
			"voucher": r.voucher_no,
			"when": str(r.posting_datetime),
			"reason": r.reason,
			"qty": r.actual_qty,
			"left": r.qty_after_transaction,
			"note": r.pos_invoice or (r.note if r.reason in REMOVE_REASONS else None),
			"can_undo": r.reason in (*REMOVE_REASONS, "Bought", COUNT, OPENING),
		}
		for r in rows
	]


@frappe.whitelist(methods=["POST"])
@_one_at_a_time
def undo_movement(voucher, branch=None):
	"""Cancel a purchase, count or waste entry made by mistake."""
	counter = _counter(branch)
	if frappe.db.exists("Purchase Invoice", {"name": voucher, "update_stock": 1, "set_warehouse": counter.warehouse}):
		doc = frappe.get_doc("Purchase Invoice", voucher)
	else:
		doc = frappe.get_doc("Stock Entry", voucher)
		warehouses = {d.s_warehouse or d.t_warehouse for d in doc.items}
		if doc.get(REASON_FIELD) not in (*REMOVE_REASONS, COUNT, OPENING) or warehouses != {counter.warehouse}:
			frappe.throw(_("This cannot be undone here."))
	doc.flags.ignore_permissions = True
	doc.cancel()


@frappe.whitelist(methods=["GET"])
def get_usage(start_date, end_date, branch=None):
	"""Per ingredient: start + bought - sold - wasted +/- counted = end."""
	counter = _counter(branch)
	start, end = getdate(start_date), getdate(end_date)
	items = {
		i.name: i
		for i in frappe.get_all("Item", filters={TYPE_FIELD: BOUGHT}, fields=["name", "item_name", "stock_uom"], order_by="item_name")
	}
	if not items:
		return []
	opening = dict(
		frappe.db.sql(
			"""SELECT item_code, SUM(actual_qty) FROM `tabStock Ledger Entry`
			WHERE is_cancelled = 0 AND warehouse = %s AND item_code IN %s AND posting_date < %s GROUP BY item_code""",
			(counter.warehouse, tuple(items), start),
		)
	)
	rows = {
		k: {
			"item": k,
			"name": i.item_name,
			"unit": UNIT_OF.get(i.stock_uom, "piece"),
			"start": flt(opening.get(k)),
			"bought": 0.0,
			"sold": 0.0,
			"wasted": 0.0,
			"counted": 0.0,
			"counted_value": 0.0,
			"sold_value": 0.0,
			"wasted_value": 0.0,
		}
		for k, i in items.items()
	}
	moved = set()
	for m in _movements(
		counter.warehouse,
		"AND sle.item_code IN %(items)s AND sle.posting_date BETWEEN %(start)s AND %(end)s",
		{"items": tuple(items), "start": start, "end": end},
	):
		row = rows[m.item_code]
		moved.add(m.item_code)
		if m.reason == SOLD:
			row["sold"] -= m.actual_qty
			row["sold_value"] -= m.stock_value_difference
		elif m.reason == RETURNED:  # a bought item handed back: it was not used after all
			row["sold"] -= m.actual_qty
			row["sold_value"] -= m.stock_value_difference
		elif m.reason in REMOVE_REASONS:
			row["wasted"] -= m.actual_qty
			row["wasted_value"] -= m.stock_value_difference
		elif m.reason == COUNT:
			row["counted"] += m.actual_qty
			row["counted_value"] += m.stock_value_difference
		elif m.reason == OPENING:
			row["start"] += m.actual_qty
		else:
			row["bought"] += m.actual_qty
	for row in rows.values():
		row["end"] = row["start"] + row["bought"] - row["sold"] - row["wasted"] + row["counted"]
	return [r for k, r in rows.items() if k in moved or r["start"]]


def _counted_key(warehouse):
	return f"trevo_counted::{warehouse}"


def sample_prices_in_use():
	"""True while ingredients from the sample restaurant (placeholder prices) are still there."""
	if not frappe.db.exists("DocType", "Trevo Sample Record"):
		return False
	return bool(frappe.db.exists("Trevo Sample Record", {"ref_doctype": "Item"}))


def day_end_check_on():
	"""The day-end stock check follows the kitchen-to-table level: on for "Hotel or fine dining" (the most
	complex), off for a simple cafe or restaurant. Switching it by hand in Settings overrides this."""
	chosen = frappe.db.get_default(CHECK_KEY)
	if chosen in ("0", "1"):
		return chosen == "1"
	return frappe.db.get_single_value("Trevo Workflow Settings", "preset") in ("Hotel or fine dining", "Hotel strict")


@frappe.whitelist(methods=["POST"])
def set_day_end_check(on):
	_check_manager()
	frappe.defaults.set_global_default(CHECK_KEY, "1" if cint(on) else "0")
	return day_end_check_on()


@frappe.whitelist(methods=["GET"])
def get_day_end_check():
	_check_manager()
	return day_end_check_on()


@frappe.whitelist(methods=["GET"])
def get_wastage(start_date, end_date, branch=None):
	"""What is left on the shelf, what the kitchen used, and what was lost (wasted, staff meals, missing at count)."""
	counter = _counter(branch)
	start, end = getdate(start_date), getdate(end_date)
	items = {
		i.name: i
		for i in frappe.get_all("Item", filters={TYPE_FIELD: BOUGHT}, fields=["name", "item_name", "stock_uom"], order_by="item_name")
	}
	if not items:
		return {"empty": True}
	bins = {
		b.item_code: b
		for b in frappe.get_all(
			"Bin", filters={"warehouse": counter.warehouse, "item_code": ["in", list(items)]}, fields=["item_code", "actual_qty", "stock_value"]
		)
	}
	rows = {
		k: {
			"item": k, "name": i.item_name, "unit": UNIT_OF.get(i.stock_uom, "piece"),
			"left": flt(bins[k].actual_qty) if k in bins else 0.0, "left_value": flt(bins[k].stock_value) if k in bins else 0.0,
			"used": 0.0, "used_value": 0.0, "wasted": 0.0, "staff": 0.0, "other": 0.0, "lost_value": 0.0,
			"missing": 0.0, "missing_value": 0.0,
		}
		for k, i in items.items()
	}
	by_day, log, counts = defaultdict(float), [], []
	reasons = defaultdict(lambda: {"value": 0.0, "times": 0})
	for m in _movements(
		counter.warehouse,
		"AND sle.item_code IN %(items)s AND sle.posting_date BETWEEN %(start)s AND %(end)s",
		{"items": tuple(items), "start": start, "end": end},
		"ORDER BY sle.posting_datetime DESC",
	):
		row = rows[m.item_code]
		out_qty, out_value = -m.actual_qty, -m.stock_value_difference
		if m.reason == SOLD:
			row["used"] += out_qty
			row["used_value"] += out_value
		elif m.reason == RETURNED:
			row["used"] += out_qty  # negative: it came back
			row["used_value"] += out_value
		elif m.reason in REMOVE_REASONS:
			key = {"Wasted": "wasted", "Staff meal": "staff"}.get(m.reason, "other")
			row[key] += out_qty
			row["lost_value"] += out_value
			by_day[str(m.posting_datetime)[:10]] += out_value
			reasons[m.reason]["value"] += out_value
			reasons[m.reason]["times"] += 1
			log.append(
				{
					"when": str(m.posting_datetime), "name": row["name"], "unit": row["unit"], "reason": m.reason,
					"qty": out_qty, "value": out_value, "note": m.note, "by": m.made_by,
				}
			)
		elif m.reason == COUNT:
			counts.append(
				{
					"when": str(m.posting_datetime), "name": row["name"], "unit": row["unit"],
					"expected": m.qty_after_transaction - m.actual_qty, "counted": m.qty_after_transaction,
					"diff": m.actual_qty, "value": m.stock_value_difference, "by": m.made_by,
				}
			)
			if m.actual_qty < 0:
				row["missing"] += out_qty
				row["missing_value"] += out_value
				by_day[str(m.posting_datetime)[:10]] += out_value
				reasons["Missing when counted"]["value"] += out_value
				reasons["Missing when counted"]["times"] += 1
	used_value = sum(r["used_value"] for r in rows.values())
	lost = sum(r["lost_value"] + r["missing_value"] for r in rows.values())
	by_item = [
		{**r, "loss_value": r["lost_value"] + r["missing_value"],
		 "loss_pct": round(100 * (r["lost_value"] + r["missing_value"]) / (r["used_value"] + r["lost_value"] + r["missing_value"]), 1)
		 if (r["used_value"] + r["lost_value"] + r["missing_value"]) > 0 else 0.0}
		for r in rows.values()
		if r["used"] or r["lost_value"] or r["missing_value"] or r["left"]
	]
	by_item.sort(key=lambda r: (-r["loss_value"], r["name"]))
	return {
		"empty": False,
		"stock_value": sum(r["left_value"] for r in rows.values()),
		"used_value": used_value,
		"lost_value": lost,
		"lost_pct": round(100 * lost / (used_value + lost), 1) if (used_value + lost) > 0 else 0.0,
		"reasons": sorted(({"reason": k, **v} for k, v in reasons.items()), key=lambda r: -r["value"]),
		"days": [{"date": d, "value": v} for d, v in sorted(by_day.items())],
		"items": by_item,
		"log": log[:100],
		"counts": counts[:300],
	}


def low_stock(branches):
	"""Names of ingredients that are out or at their low level (for "Needs attention")."""
	filters = {"disabled": 0}
	if branches is not None:
		filters["branch"] = ["in", branches or [""]]
	warehouses = set(frappe.get_all("POS Profile", filters=filters, pluck="warehouse")) - {None, ""}
	if not warehouses:
		return []
	rows = frappe.db.sql(
		f"""SELECT i.name, i.item_name, i.safety_stock, b.actual_qty FROM `tabItem` i JOIN `tabBin` b ON b.item_code = i.name
		WHERE i.{TYPE_FIELD} = %s AND i.disabled = 0 AND b.warehouse IN %s AND b.actual_qty <= i.safety_stock
		ORDER BY i.item_name""",
		(BOUGHT, tuple(warehouses)),
		as_dict=True,
	)
	if not rows:
		return []
	used_in = _uses(_load_recipes())
	return list(
		dict.fromkeys(r.item_name for r in rows if _is_low(flt(r.actual_qty), flt(r.safety_stock), r.name in used_in))
	)


# ------------------------------------------------------------------ setup


def make_custom_fields():
	from frappe.custom.doctype.custom_field.custom_field import create_custom_fields
	from frappe.custom.doctype.property_setter.property_setter import make_property_setter

	if not frappe.db.exists("UOM", "Piece"):
		# "Nos" and "Unit" only allow whole numbers; recipes need half a lemon.
		frappe.get_doc({"doctype": "UOM", "uom_name": "Piece", "must_be_whole_number": 0}).insert(ignore_permissions=True)
	create_custom_fields(
		{
			"Item": [
				{
					"fieldname": TYPE_FIELD,
					"label": "Kitchen Ingredient",
					"fieldtype": "Select",
					"options": f"\n{BOUGHT}\n{MADE}",
					"insert_after": "item_group",
					"search_index": 1,
					"read_only": 1,
				}
			],
			"Stock Entry": [
				{
					"fieldname": REASON_FIELD,
					"label": "Reason",
					"fieldtype": "Data",
					"insert_after": "purpose",
					"read_only": 1,
					"no_copy": 1,
				},
				{
					"fieldname": INVOICE_FIELD,
					"label": "Restaurant Bill",
					"fieldtype": "Link",
					"options": "POS Invoice",
					"insert_after": REASON_FIELD,
					"read_only": 1,
					"no_copy": 1,
					"search_index": 1,
				},
			],
			"POS Invoice": [
				{
					"fieldname": DONE_FIELD,
					"label": "Ingredients Taken From Stock",
					"fieldtype": "Check",
					"insert_after": "update_stock",
					"read_only": 1,
					# set by a background job after the bill is paid; ERPNext must not refuse a later re-save
					"allow_on_submit": 1,
					"hidden": 1,
					"no_copy": 1,
					"print_hide": 1,
				}
			],
		},
		update=True,
	)
	# Costs are per gram, so two decimals are far too coarse (salt is Rs 0.025 a gram).
	for field in ("basic_rate", "valuation_rate"):
		make_property_setter("Stock Entry Detail", field, "precision", "6", "Select", validate_fields_for_doctype=False)
