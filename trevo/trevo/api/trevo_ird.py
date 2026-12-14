"""Schema for the IRD reports."""


def make_custom_fields():
	from frappe.custom.doctype.custom_field.custom_field import create_custom_fields

	create_custom_fields(
		{
			"POS Invoice": [
				{
					"fieldname": "custom_return_reason",
					"label": "Return Reason",
					"fieldtype": "Small Text",
					"insert_after": "return_against",
					"depends_on": "eval:doc.is_return",
					"description": "Required for returns; shown on the IRD sales return register.",
				}
			]
		},
		update=True,
	)
