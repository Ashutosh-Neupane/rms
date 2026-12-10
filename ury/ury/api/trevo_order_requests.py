"""Safe retries for sending an order.

The phone makes a request id for every send. If the reply is lost and the phone
sends the same order again, the server returns the order it already made instead
of making a second one.
"""

import frappe
from frappe.custom.doctype.custom_field.custom_field import create_custom_fields


def ensure_custom_fields():
	create_custom_fields(
		{
			"POS Invoice": [
				{
					"fieldname": "custom_client_request_id",
					"fieldtype": "Data",
					"label": "Client Request Id",
					"hidden": 1,
					"read_only": 1,
					"no_copy": 1,
					"search_index": 1,
					"length": 64,
				}
			]
		}
	)


def find_invoice_by_request(request_id):
	"""Name of the POS Invoice made for this request id, or None."""
	if not request_id:
		return None
	return frappe.db.get_value("POS Invoice", {"custom_client_request_id": str(request_id)[:64]}, "name")
