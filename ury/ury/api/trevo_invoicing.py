"""When restaurant bills (POS Invoices) become Sales Invoices.

POS Invoices carry no ledger or stock entries; ERPNext turns them into Sales Invoices
through a POS Invoice Merge Log. Each POS Profile picks when that happens
(POS Profile.custom_sales_invoice_timing):

* "Right after payment" — every paid bill becomes its own Sales Invoice in a background
  job seconds after payment, so accounts, stock and the IRD (CBMS) sync are live.
* "At day close" — ERPNext's usual behaviour: bills are merged when the POS Closing
  Entry is submitted.

Either way the day close merges every bill of the POS Profile that is still a POS
Invoice. ERPNext v15 did that by itself when the closing listed no invoices; v16 only
merges the invoices listed on the closing, and the POS app never lists them (sub-
cashier bills cannot be listed: ERPNext requires a listed bill's owner to be the
closing user), so without this nothing was ever posted.
"""

import frappe
from frappe import _
from frappe.utils import get_datetime

from erpnext.accounts.doctype.pos_invoice_merge_log.pos_invoice_merge_log import (
	consolidate_pos_invoices,
)

TIMING_FIELD = "custom_sales_invoice_timing"
AFTER_PAYMENT = "Right after payment"
AT_DAY_CLOSE = "At day close"

SUPERVISOR_ROLES = {"URY Manager", "URY Admin", "System Manager", "Accounts Manager"}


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
		"ury.ury.api.trevo_invoicing.make_sales_invoice_now",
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
	row = _merge_row(pos_invoice)
	if not row:
		return
	status, docstatus, consolidated = frappe.db.get_value(
		"POS Invoice", pos_invoice, ["status", "docstatus", "consolidated_invoice"]
	)
	if docstatus != 1 or consolidated or status == "Consolidated":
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


def on_closing_submit(doc, method=None):
	"""Merge every bill of this POS Profile that is still a POS Invoice."""
	listed = {d.pos_invoice for d in doc.get("pos_invoices") or []}
	end = get_datetime(doc.period_end_date) if doc.period_end_date else get_datetime()

	pending = frappe.db.sql(
		"""SELECT name FROM `tabPOS Invoice`
		WHERE pos_profile = %(profile)s AND docstatus = 1
			AND IFNULL(consolidated_invoice, '') = '' AND status != 'Consolidated'
			AND TIMESTAMP(posting_date, posting_time) <= %(end)s
		ORDER BY posting_date, posting_time""",
		{"profile": doc.pos_profile, "end": end},
		pluck="name",
	)
	rows = [_merge_row(n) for n in pending if n not in listed]
	if rows:
		consolidate_pos_invoices(pos_invoices=rows, closing_entry=doc)


# -------------------------------------------------------- what the closing should expect


@frappe.whitelist(methods=["GET"])
def get_session_invoices(pos_opening_entry, end=None):
	"""Every paid bill of a till session — already turned into a Sales Invoice or not —
	with payments and taxes, so the closing's expected cash is right in both modes.

	Single-cashier profiles: all bills of the POS Profile in the session.
	Multi-cashier profiles: the bills whose cashier is the session user (sub-cashiers
	close their own bills through Sub POS Closing).
	"""
	opening = frappe.get_doc("POS Opening Entry", pos_opening_entry)
	user = frappe.session.user
	if opening.user != user and user != "Administrator" and not (SUPERVISOR_ROLES & set(frappe.get_roles())):
		frappe.throw(_("You can only close your own till session."), frappe.PermissionError)
	frappe.has_permission("POS Invoice", "read", throw=True)

	conditions = [
		"pos_profile = %(profile)s",
		"docstatus = 1",
		"TIMESTAMP(posting_date, posting_time) >= %(start)s",
		"TIMESTAMP(posting_date, posting_time) <= %(end)s",
	]
	params = {
		"profile": opening.pos_profile,
		"start": get_datetime(opening.period_start_date),
		"end": get_datetime(end) if end else get_datetime(),
	}
	if frappe.db.get_value("POS Profile", opening.pos_profile, "custom_enable_multiple_cashier"):
		conditions.append("cashier = %(cashier)s")
		params["cashier"] = opening.user

	names = frappe.db.sql(
		f"SELECT name FROM `tabPOS Invoice` WHERE {' AND '.join(conditions)} ORDER BY posting_date, posting_time",
		params,
		pluck="name",
	)
	return [frappe.get_doc("POS Invoice", n).as_dict() for n in names]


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
