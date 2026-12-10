"""Dish variants: Momo -> Chicken Momo, Veg Momo, Buff Momo.

Each variant is a real Item with its own row on the menu, so kitchen tickets,
stock, recipes and IRD bills name exactly what was sold. The menu row of a
variant carries custom_variant_of = the dish, which tells the POS to show it
inside the dish instead of as a tile of its own. The dish's Item keeps the list
in custom_pos_item_variants (the table Trevo's POS already reads).
"""

import frappe
from frappe import _
from frappe.utils import cint, flt

from trevo.trevo.api.trevo_menu import FOOD_TYPES

VARIANT_FIELD = "custom_variant_of"
MANAGER_ROLES = {"System Manager", "Trevo Admin", "Trevo Manager"}


def _check_manager():
	if frappe.session.user != "Administrator" and not (MANAGER_ROLES & set(frappe.get_roles())):
		frappe.throw(_("Only managers can change the menu."), frappe.PermissionError)


@frappe.whitelist(methods=["GET"])
def get_dish_variants(menu, dish):
	"""Variants of `dish` on `menu`: [{item, label, rate, disabled}]."""
	frappe.get_doc("Trevo Menu", menu).check_permission("read")
	rows = frappe.get_all(
		"Trevo Menu Item",
		filters={"parent": menu, VARIANT_FIELD: dish},
		fields=["item", "item_name", "rate", "disabled"],
		order_by="idx",
	)
	info = {
		i.name: i
		for i in frappe.get_all(
			"Item",
			filters={"name": ["in", [r.item for r in rows] or [""]]},
			fields=["name", "custom_variant_label", "custom_food_type"],
		)
	}
	return [
		{
			"item": r.item,
			"label": (info.get(r.item) or {}).get("custom_variant_label") or r.item_name,
			"rate": r.rate,
			"disabled": cint(r.disabled),
			# Blank means "same as the dish".
			"food_type": (info.get(r.item) or {}).get("custom_food_type") or "",
		}
		for r in rows
	]


@frappe.whitelist(methods=["POST"])
def save_dish_variants(menu, dish, variants):
	"""Make the dish's variants match `variants` = [{label, rate, item?}].

	New labels create an Item named "<label> <dish>" (Chicken Momo). Variants left
	out are switched off on the menu, not deleted, so old bills keep their item.
	"""
	_check_manager()
	variants = frappe.parse_json(variants) or []
	menu_doc = frappe.get_doc("Trevo Menu", menu)
	menu_doc.check_permission("write")
	dish_doc = frappe.get_doc("Item", dish)
	dish_row = next((r for r in menu_doc.items if r.item == dish), None)
	if not dish_row:
		frappe.throw(_("{0} is not on the menu {1}.").format(dish, menu))

	seen, keep = set(), []
	for v in variants:
		label = (v.get("label") or "").strip()
		rate = flt(v.get("rate"))
		if not label:
			continue
		if label.lower() in seen:
			frappe.throw(_("Variant {0} is listed twice.").format(label))
		seen.add(label.lower())
		if rate <= 0:
			frappe.throw(_("Give {0} a price.").format(label))
		food_type = v.get("food_type") or ""
		if food_type and food_type not in FOOD_TYPES:
			frappe.throw(_("Unknown food type {0}.").format(food_type))
		item = v.get("item") or _find_or_make_item(dish_doc, label)
		# Only an explicit choice is stored; blank follows the dish (see food_type_of).
		if (frappe.db.get_value("Item", item, "custom_food_type") or "") != food_type:
			frappe.db.set_value("Item", item, "custom_food_type", food_type)
		keep.append((item, label, rate))

	existing = {r.item: r for r in menu_doc.items if r.get(VARIANT_FIELD) == dish}
	for item, label, rate in keep:
		row = existing.pop(item, None) or next((r for r in menu_doc.items if r.item == item), None)
		if not row:
			row = menu_doc.append("items", {"item": item})
		row.update(
			{
				"item_name": frappe.db.get_value("Item", item, "item_name"),
				"rate": rate,
				"course": dish_row.course,
				"disabled": 0,
				VARIANT_FIELD: dish,
			}
		)
	for row in existing.values():  # removed from the list
		row.disabled = 1

	# The dish shows "from" its cheapest variant.
	if keep:
		dish_row.rate = min(r for _, _, r in keep)
	menu_doc.save()

	dish_doc.reload()
	dish_doc.set("custom_pos_item_variants", [{"item": item} for item, _, _ in keep])
	dish_doc.save()
	return get_dish_variants(menu, dish)


def _find_or_make_item(dish_doc, label):
	name = f"{label} {dish_doc.item_name}".strip()[:140]
	existing = frappe.db.get_value("Item", {"item_name": name, "disabled": 0}, "name")
	if existing:
		return existing
	item = frappe.get_doc(
		{
			"doctype": "Item",
			"item_code": name,
			"item_name": name,
			"item_group": dish_doc.item_group,
			"stock_uom": dish_doc.stock_uom,
			"is_stock_item": 0,
			"is_sales_item": 1,
			"include_item_in_manufacturing": 0,
			"custom_course": dish_doc.get("custom_course"),
			"custom_prep_time": dish_doc.get("custom_prep_time"),
			"custom_variant_label": label,
			"image": dish_doc.image,
		}
	)
	item.insert()
	return item.name


def food_type_of(variant_food_type, dish_food_type):
	"""A variant's food type: its own when set, otherwise its dish's."""
	return variant_food_type or dish_food_type or None


def make_custom_fields():
	from frappe.custom.doctype.custom_field.custom_field import create_custom_fields

	create_custom_fields(
		{
			"Trevo Menu Item": [
				{
					"fieldname": VARIANT_FIELD,
					"label": "Variant Of",
					"fieldtype": "Link",
					"options": "Item",
					"insert_after": "course",
					"in_list_view": 0,
					"description": "Set on a variant (Chicken Momo): the dish it is chosen from (Momo).",
				}
			],
			"Item": [
				{
					"fieldname": "custom_variant_label",
					"label": "Variant Label",
					"fieldtype": "Data",
					"insert_after": "custom_guest_description",
					"description": "Short name inside its dish, e.g. Chicken.",
				}
			],
		},
		update=True,
	)
