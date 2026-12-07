"""POS Invoice.custom_estimate_printed: the guest has asked for the total but has not paid yet."""


def make_custom_fields():
	from frappe.custom.doctype.custom_field.custom_field import create_custom_fields

	create_custom_fields(
		{
			"POS Invoice": [
				{
					"fieldname": "custom_estimate_printed",
					"label": "Estimate Printed",
					"fieldtype": "Check",
					"insert_after": "invoice_printed",
					"read_only": 1,
					"hidden": 1,
					"no_copy": 1,
					"print_hide": 1,
				}
			]
		},
		update=True,
	)


def execute():
	make_custom_fields()
