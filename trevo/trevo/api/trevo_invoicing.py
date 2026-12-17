"""When restaurant bills (POS Invoices) become Sales Invoices.

POS Invoices carry no ledger or stock entries; ERPNext turns them into Sales Invoices
through a POS Invoice Merge Log. Each POS Profile picks when that happens
(POS Profile.custom_sales_invoice_timing):

* "Right after payment" — every paid bill becomes its own Sales Invoice in a background
  job seconds after payment, so accounts, stock and the IRD (CBMS) sync are live.
* "At day close" — ERPNext's usual behaviour: bills are merged when the POS Closing
  Entry is submitted.

Either way the day close posts every bill of the POS Profile that is still a POS Invoice
(see trevo_closing.py).
"""

import frappe

from erpnext.accounts.doctype.pos_invoice_merge_log.pos_invoice_merge_log import (
	consolidate_pos_invoices,
)

TIMING_FIELD = "custom_sales_invoice_timing"
AFTER_PAYMENT = "Right after payment"
AT_DAY_CLOSE = "At day close"


def get_timing(pos_profile):
	return frappe.db.get_value("POS Profile", pos_profile, TIMING_FIELD) or AT_DAY_CLOSE


def _merge_row(name):
	"""The fields ERPNext's merge expects for one POS Invoice (see get_all_unconsolidated_invoices)."""
	return frappe.db.get_value(
		"POS Invoice",
		name,
		["name as pos_invoice", "posting_date", "grand_total", "customer", "is_return", "return_against"],
		as_dict=True,
	)


# ---------------------------------------------------------------- right after payment


def on_pos_invoice_submit(doc, method=None):
	if doc.docstatus != 1 or get_timing(doc.pos_profile) != AFTER_PAYMENT:
		return
	frappe.enqueue(
		"trevo.trevo.api.trevo_invoicing.make_sales_invoice_now",
		queue="short",
		enqueue_after_commit=True,
		pos_invoice=doc.name,
		job_id=f"trevo_si::{doc.name}",
		deduplicate=True,
	)


def make_sales_invoice_now(pos_invoice):
	"""Background job: turn one paid bill into its own Sales Invoice.

	If it fails, the bill simply stays a POS Invoice and is merged at day close;
	the error is kept in the Error Log for the manager.
	"""
	# Lock the bill first and read it as it is now: if the day is being closed, the closing holds this lock until
	# it has posted the bill, and then we see it as consolidated. Without the lock both could post the same bill.
	status, docstatus, consolidated, profile = frappe.db.get_value(
		"POS Invoice", pos_invoice, ["status", "docstatus", "consolidated_invoice", "pos_profile"], for_update=True
	)
	if docstatus != 1 or consolidated or status == "Consolidated":
		return
	# A closing that is still posting its bills in the background will post this one too.
	if frappe.db.exists("POS Closing Entry", {"pos_profile": profile, "docstatus": 1, "status": ["in", ["Queued"]]}):
		return
	row = _merge_row(pos_invoice)
	if not row:
		return
	# A refund can only be posted against a bill that is already a Sales Invoice;
	# otherwise ERPNext merges the two together at day close.
	if row.is_return and row.return_against:
		if not frappe.db.get_value("POS Invoice", row.return_against, "consolidated_invoice"):
			return

	try:
		consolidate_pos_invoices(pos_invoices=[row])
	except Exception:
		frappe.db.rollback()
		frappe.log_error(
			title=f"Trevo: Sales Invoice not created for {pos_invoice}",
			message=frappe.get_traceback()
			+ "\n\nThe bill stays a POS Invoice and will be merged at day close.",
		)


# ---------------------------------------------------------------------- day close


def get_unposted_bills(pos_profile, lock=False):
	"""Every paid bill of the till that is not a Sales Invoice yet, whoever created it.

	lock=True (the day close) locks them and reads their latest state, so a "right after payment" job cannot
	post one of them again while the day is being merged."""
	bill = frappe.qb.DocType("POS Invoice")
	query = (
		frappe.qb.from_(bill)
		.select(bill.name)
		.where(bill.pos_profile == pos_profile)
		.where(bill.docstatus == 1)
		.where(bill.consolidated_invoice.isnull() | (bill.consolidated_invoice == ""))
		.where(bill.status != "Consolidated")
		.orderby(bill.posting_date)
		.orderby(bill.posting_time)
	)
	if lock:
		query = query.for_update()
	names = query.run(pluck=True)
	return [_merge_row(name) for name in names]


# ------------------------------------------------------------------------ setup


def make_custom_fields():
	from frappe.custom.doctype.custom_field.custom_field import create_custom_fields

	create_custom_fields(
		{
			"POS Profile": [
				{
					"fieldname": TIMING_FIELD,
					"label": "Create Sales Invoice",
					"fieldtype": "Select",
					"options": f"{AFTER_PAYMENT}\n{AT_DAY_CLOSE}",
					"default": AFTER_PAYMENT,
					"insert_after": "company",
					"description": "Right after payment: each paid bill becomes a Sales Invoice within seconds "
					"(accounts, stock and IRD sync are live). At day close: bills are merged when the till is closed.",
				}
			]
		},
		update=True,
	)
