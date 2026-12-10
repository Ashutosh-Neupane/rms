"""Default Trevo print formats and POS Profile fields to choose them.

* POS Profile.print_format (bill) -> "Trevo Receipt" where empty.
* POS Profile.custom_estimate_print_format -> "Trevo Estimate" (new field).
* POS Profile.custom_kot_print_format -> "Trevo KOT" (new field, default KOT format;
  Trevo Printer Settings rows keep their own override).
* Trevo Printer Settings rows that print KOTs with no format -> "Trevo KOT".
"""

import frappe

BILL_FORMAT = "Trevo Receipt"
ESTIMATE_FORMAT = "Trevo Estimate"
KOT_FORMAT = "Trevo KOT"


def make_custom_fields():
	from frappe.custom.doctype.custom_field.custom_field import create_custom_fields

	create_custom_fields(
		{
			"POS Profile": [
				{
					"fieldname": "custom_estimate_print_format",
					"label": "Estimate Print Format",
					"fieldtype": "Link",
					"options": "Print Format",
					"insert_after": "print_format",
					"description": "Printed for an estimate (not a tax invoice).",
				},
				{
					"fieldname": "custom_kot_print_format",
					"label": "KOT Print Format",
					"fieldtype": "Link",
					"options": "Print Format",
					"insert_after": "custom_estimate_print_format",
					"description": "Default format for kitchen order tickets; a printer row can override it.",
				},
			]
		},
		update=True,
	)


def execute():
	make_custom_fields()

	if frappe.db.exists("Print Format", BILL_FORMAT):
		for name in frappe.get_all("POS Profile", filters={"print_format": ["in", ["", None]]}, pluck="name"):
			frappe.db.set_value("POS Profile", name, "print_format", BILL_FORMAT, update_modified=False)

	if frappe.db.exists("Print Format", ESTIMATE_FORMAT):
		for name in frappe.get_all(
			"POS Profile", filters={"custom_estimate_print_format": ["in", ["", None]]}, pluck="name"
		):
			frappe.db.set_value(
				"POS Profile", name, "custom_estimate_print_format", ESTIMATE_FORMAT, update_modified=False
			)

	if frappe.db.exists("Print Format", KOT_FORMAT):
		for name in frappe.get_all(
			"POS Profile", filters={"custom_kot_print_format": ["in", ["", None]]}, pluck="name"
		):
			frappe.db.set_value("POS Profile", name, "custom_kot_print_format", KOT_FORMAT, update_modified=False)

		rows = frappe.get_all(
			"Trevo Printer Settings",
			filters={"custom_kot_print": 1, "custom_kot_print_format": ["in", ["", None]]},
			pluck="name",
		)
		for row in rows:
			frappe.db.set_value(
				"Trevo Printer Settings", row, "custom_kot_print_format", KOT_FORMAT, update_modified=False
			)
