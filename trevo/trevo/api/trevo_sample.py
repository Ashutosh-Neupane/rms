"""Load / remove a starter Nepali restaurant (dishes, tables, recipes).

Only adds what is missing and never changes existing data. Everything it creates is listed in
"Trevo Sample Record", so Remove takes out exactly that: used dishes are only hidden.
"""

import csv
import os

import frappe
import requests
from frappe import _
from frappe.utils import cint

from trevo.trevo.api import trevo_stock as stock
from trevo.trevo.api.trevo_setup import check_branch
from trevo.trevo.sample_menu import DISHES, INGREDIENTS, RECIPES, TABLES

RECORD = "Trevo Sample Record"


def _check_manager():
	if frappe.session.user != "Administrator" and not (stock.MANAGER_ROLES & set(frappe.get_roles())):
		frappe.throw(_("Only managers can do this."), frappe.PermissionError)


def _restaurant(branch):
	branches = check_branch(None if branch in (None, "", "all") else branch)
	if not branch or branch == "all":
		if branches is None or len(branches) != 1:
			frappe.throw(_("Pick a branch first."))
		branch = branches[0]
	row = frappe.db.get_value(
		"Trevo Restaurant", {"branch": branch}, ["name", "active_menu", "default_room"], as_dict=True
	)
	if not row:
		frappe.throw(_("Finish the restaurant setup for this branch first."))
	if not row.active_menu:
		frappe.throw(_("This branch has no menu yet. Create a menu first, then load the sample."))
	return branch, row


def _dish_group(branch):
	"""The item group the kitchen of this branch takes dishes from, so tickets reach the kitchen screen."""
	units = frappe.get_all("Trevo Production Unit", filters={"branch": branch}, pluck="name")
	for unit in units:
		groups = frappe.get_all("Trevo Production Item Groups", filters={"parent": unit}, pluck="item_group")
		if groups:
			return groups[0]
	frappe.throw(_("Set up a kitchen first (Settings → Kitchens & printers), so the sample dishes reach it."))


def _remember(doctype, name, branch):
	frappe.get_doc({"doctype": RECORD, "ref_doctype": doctype, "ref_name": name, "branch": branch}).insert(ignore_permissions=True)


@frappe.whitelist(methods=["GET"])
def get_status(branch=None):
	_check_manager()
	counts = {}
	for kind in frappe.get_all(RECORD, pluck="ref_doctype"):
		counts[kind] = counts.get(kind, 0) + 1
	# A sample table that was used on a bill stays after "Remove sample" (it is yours now), so count the tables that exist.
	tables = 0
	try:
		branch, _rest = _restaurant(branch)
		tables = sum(1 for t in TABLES if frappe.db.exists("Trevo Table", f"{branch} {t}"[:140]))
	except frappe.ValidationError:
		frappe.clear_last_message()  # no single branch picked: show only what the sample records say
	return {
		"loaded": bool(counts),
		"dishes": len(_sample_dishes()),
		"tables": max(tables, counts.get("Trevo Table", 0)),
		"will_add": {"dishes": sum(len(v) for v in DISHES.values()), "tables": len(TABLES), "recipes": len(RECIPES)},
	}


def _sample_dishes():
	names = frappe.get_all(RECORD, filters={"ref_doctype": "Item"}, pluck="ref_name")
	dish_names = {d for v in DISHES.values() for d, _p in v}
	return [n for n in names if n in dish_names]


@frappe.whitelist(methods=["POST"])
def load_sample(branch=None):
	_check_manager()
	branch, rest = _restaurant(branch)
	group = _dish_group(branch)
	menu = frappe.get_doc("Trevo Menu", rest.active_menu)
	on_menu = {r.item for r in menu.items}
	made = {"dishes": 0, "tables": 0, "recipes": 0, "skipped": 0}

	for course, dishes in DISHES.items():
		if not frappe.db.exists("Trevo Menu Course", course):
			frappe.get_doc({"doctype": "Trevo Menu Course", "course": course}).insert(ignore_permissions=True)
			_remember("Trevo Menu Course", course, branch)
		for name, price in dishes:
			if frappe.db.exists("Item", name):
				if frappe.db.get_value("Item", name, "disabled"):
					# Hidden when the sample was removed (it had been used on a bill): bring it back.
					frappe.db.set_value("Item", name, "disabled", 0)
					if not frappe.db.exists(RECORD, {"ref_doctype": "Item", "ref_name": name}):
						_remember("Item", name, branch)
					if name not in on_menu:
						menu.append("items", {"item": name, "item_name": name, "rate": price, "course": course})
					made["dishes"] += 1
				else:
					made["skipped"] += 1  # already yours: leave it alone
				continue
			item = frappe.get_doc(
				{
					"doctype": "Item",
					"item_code": name,
					"item_name": name,
					"item_group": group,
					"stock_uom": "Nos",
					"standard_rate": price,
					"is_sales_item": 1,
					"is_stock_item": 0,
					"custom_course": course,
				}
			)
			item.insert(ignore_permissions=True)
			_remember("Item", item.name, branch)
			if item.name not in on_menu:
				menu.append("items", {"item": item.name, "item_name": name, "rate": price, "course": course})
			made["dishes"] += 1
	menu.save(ignore_permissions=True)

	if rest.default_room:
		for t in TABLES:
			name = f"{branch} {t}"[:140]
			if frappe.db.exists("Trevo Table", name) or frappe.db.exists("Trevo Table", t):
				continue
			table = frappe.get_doc(
				{
					"doctype": "Trevo Table",
					"__newname": name,
					"restaurant": rest.name,
					"restaurant_room": rest.default_room,
					"branch": branch,
					"no_of_seats": 4,
				}
			)
			table.insert(ignore_permissions=True)
			_remember("Trevo Table", table.name, branch)
			made["tables"] += 1

	made["recipes"], note = _load_recipes(branch)
	frappe.db.commit()
	return {**made, "note": note}


def _load_recipes(branch):
	try:
		stock._counter(branch)
	except frappe.ValidationError:
		return 0, _("Recipes were skipped: set a warehouse on the billing counter first.")
	codes = {}
	for name, (unit, price, opening) in INGREDIENTS.items():
		existing = frappe.db.get_value("Item", {"item_name": name, stock.TYPE_FIELD: stock.BOUGHT, "disabled": 0})
		if existing:
			codes[name] = existing
			continue
		big = 1000 if unit in ("kg", "litre") else 1  # stock is counted in g, ml or pieces
		codes[name] = stock.save_ingredient(
			name, unit=unit, cost=price / big, opening_qty=opening * big, low_level=opening * big * 0.2, branch=branch
		)
		_remember("Item", codes[name], branch)
	count = 0
	for dish, (makes, lines) in RECIPES.items():
		if dish not in _sample_dishes() or frappe.db.get_value("Item", dish, "default_bom"):
			continue
		stock.save_recipe(dish, [{"item": codes[i], "qty": q} for i, q in lines], makes, branch)
		count += 1
	return count, None


@frappe.whitelist(methods=["POST"])
def remove_sample(branch=None):
	_check_manager()
	branch, rest = _restaurant(branch)
	out = {"removed": 0, "hidden": 0}
	records = frappe.get_all(RECORD, fields=["name", "ref_doctype", "ref_name"], order_by="creation desc")
	dish_names = {d for v in DISHES.values() for d, _p in v}
	# dishes first: their recipes point at the ingredients, which can only go afterwards
	items = sorted((r for r in records if r.ref_doctype == "Item"), key=lambda r: r.ref_name not in dish_names)
	item_names = {r.ref_name for r in items}

	# Straight from the table: a menu cannot be saved with no dishes, and an emptied menu is fine here.
	if item_names:
		frappe.db.delete("Trevo Menu Item", {"parent": rest.active_menu, "item": ["in", list(item_names)]})

	_undo_sample_stock(item_names)
	for r in items:
		if _is_used(r.ref_name):
			frappe.db.set_value("Item", r.ref_name, "disabled", 1)
			out["hidden"] += 1
		else:
			for bom in frappe.get_all("BOM", filters={"item": r.ref_name, "docstatus": ["<", 2]}, pluck="name"):
				doc = frappe.get_doc("BOM", bom)
				doc.flags.ignore_permissions = True
				if doc.docstatus == 1:
					doc.cancel()
				frappe.delete_doc("BOM", bom, ignore_permissions=True, force=True)
			frappe.db.set_value("Item", r.ref_name, "default_bom", None)
			# movements already cancelled above still point at the item
			frappe.db.delete("Stock Ledger Entry", {"item_code": r.ref_name, "is_cancelled": 1})
			frappe.db.delete("Bin", {"item_code": r.ref_name, "actual_qty": 0})
			frappe.db.delete("Repost Item Valuation", {"item_code": r.ref_name})  # left behind by the cancels
			try:
				frappe.delete_doc("Item", r.ref_name, ignore_permissions=True)
				out["removed"] += 1
			except frappe.LinkExistsError:
				frappe.db.set_value("Item", r.ref_name, "disabled", 1)
				out["hidden"] += 1
		frappe.delete_doc(RECORD, r.name, ignore_permissions=True)

	for r in records:
		if r.ref_doctype not in ("Trevo Table", "Trevo Menu Course"):
			continue
		try:
			frappe.delete_doc(r.ref_doctype, r.ref_name, ignore_permissions=True)
			out["removed"] += 1
		except (frappe.LinkExistsError, frappe.DoesNotExistError):
			pass
		frappe.delete_doc(RECORD, r.name, ignore_permissions=True)
	frappe.db.commit()
	return out


def _undo_sample_stock(item_names):
	"""Opening stock and purchases made for sample ingredients only: cancel them so the ingredients can go.
	Entries that came from real bills, or that also touch your own items, are left alone."""
	entries = frappe.get_all(
		"Stock Entry Detail", filters={"item_code": ["in", list(item_names)]}, pluck="parent", distinct=True
	)
	for name in entries:
		doc = frappe.get_doc("Stock Entry", name)
		if doc.get(stock.INVOICE_FIELD) or any(r.item_code not in item_names for r in doc.items):
			continue
		doc.flags.ignore_permissions = True
		if doc.docstatus == 1:
			doc.cancel()
		frappe.delete_doc("Stock Entry", name, ignore_permissions=True, force=True)


def _is_used(item):
	if frappe.db.exists("POS Invoice Item", {"item_code": item}) or frappe.db.exists("Sales Invoice Item", {"item_code": item}):
		return True
	# stock movements count unless they were cancelled
	return bool(frappe.db.exists("Stock Ledger Entry", {"item_code": item, "is_cancelled": 0}))


# ---------------------------------------------------------------- photos
# Real photos from Wikimedia Commons. The licence of each one is in sample_photos.csv
# (author, licence, source page). Nothing is copied into the app: files are fetched only
# when a manager presses "Add sample photos".

PHOTOS = os.path.join(os.path.dirname(os.path.dirname(__file__)), "sample_photos.csv")


def _photo_rows():
	with open(PHOTOS, newline="", encoding="utf-8") as f:
		return list(csv.DictReader(f))


@frappe.whitelist(methods=["GET"])
def get_credits():
	"""Who took each photo and under which licence (CC BY-SA asks for this credit)."""
	_check_manager()
	return [
		{k: r[k] for k in ("dish", "author", "licence", "licence_url", "source_page")} for r in _photo_rows()
	]


@frappe.whitelist(methods=["POST"])
def add_photos(branch=None):
	_check_manager()
	_restaurant(branch)
	mine = set(_sample_dishes())
	added, failed = 0, []
	for r in _photo_rows():
		dish = r["dish"]
		if dish not in mine or frappe.db.get_value("Item", dish, "image"):
			continue
		try:
			res = requests.get(r["image_url"], headers={"User-Agent": "TrevoRestaurant/3.0 (sample photos)"}, timeout=30)
			res.raise_for_status()
			if "image" not in res.headers.get("content-type", ""):
				raise ValueError("not an image")
		except (requests.RequestException, ValueError):
			failed.append(dish)
			continue
		file = frappe.get_doc(
			{
				"doctype": "File",
				"file_name": f"{dish.lower().replace(' ', '-')}.jpg",
				"attached_to_doctype": "Item",
				"attached_to_name": dish,
				"attached_to_field": "image",
				"content": res.content,
				"is_private": 0,
			}
		)
		file.insert(ignore_permissions=True)
		frappe.db.set_value("Item", dish, "image", file.file_url)
		added += 1
	frappe.db.commit()
	return {"added": added, "failed": failed}
