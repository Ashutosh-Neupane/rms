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


@frappe.whitelist(methods=["POST"])
def add_items_to_order(invoice, items, client_request_id=None):
	"""Add dishes to an order that is already on the server, without replacing it.

	Used when a phone took the extra dishes while offline: whatever the order holds now (other waiters may
	have added to it meanwhile) is kept, and only the new dishes are added. A repeat of the same request id
	returns the order as it is."""
	import json

	from frappe import _
	from frappe.utils import flt

	from trevo.trevo.doctype.trevo_order.trevo_order import sync_order

	already = find_invoice_by_request(client_request_id)
	if already == invoice:
		return frappe.get_doc("POS Invoice", invoice).as_dict()

	doc = frappe.get_doc("POS Invoice", invoice)
	doc.check_permission("write")
	if doc.docstatus != 0 or doc.get("invoice_printed"):
		frappe.throw(_("This order is already billed or closed. Start a new order for these dishes."))

	new_items = json.loads(items) if isinstance(items, str) else items
	if not isinstance(new_items, list) or not new_items:
		frappe.throw(_("Add at least one dish."))
	for it in new_items:
		# only adds: a negative "added" dish would quietly take one off the order
		if not isinstance(it, dict) or flt(it.get("qty")) <= 0:
			frappe.throw(_("Each added dish needs a quantity more than zero."))
	merged = {}
	for row in doc.items:
		key = (row.item_code, (row.get("comment") or "").strip())
		merged[key] = {"item": row.item_code, "item_name": row.item_name, "qty": flt(row.qty), "rate": flt(row.rate), "comment": row.get("comment") or None}
	for it in new_items:
		key = (it.get("item"), (it.get("comment") or "").strip())
		if key in merged:
			merged[key]["qty"] += flt(it.get("qty"))
		else:
			merged[key] = {"item": it.get("item"), "item_name": it.get("item_name"), "qty": flt(it.get("qty")), "rate": flt(it.get("rate")), "comment": it.get("comment") or None}

	mode = doc.payments[0].mode_of_payment if doc.payments else "Cash"
	result = sync_order(
		items=list(merged.values()),
		cashier=doc.get("cashier") or frappe.session.user,
		owner=doc.owner,
		mode_of_payment=mode,
		customer=doc.customer,
		no_of_pax=doc.get("no_of_pax"),
		last_invoice=invoice,
		waiter=doc.get("waiter") or frappe.session.user,
		pos_profile=doc.pos_profile,
		table=doc.get("restaurant_table"),
		invoice=invoice,
		order_type=doc.get("order_type"),
		client_request_id=client_request_id,
		last_modified_time=doc.modified,
	)
	if not isinstance(result, dict) or result.get("status") == "Failure":
		frappe.throw(_("This order was changed by someone else. Open it again and add the dishes."))
	return result
