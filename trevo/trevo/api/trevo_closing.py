"""Closing a till session.

The POS asks for a summary, the cashier counts the money, and `close_session` builds and
submits the POS Closing Entry in one request, so a failed attempt leaves nothing behind.

ERPNext only submits a closing that lists every unposted bill of the session, and only
accepts bills created by the closing user. In a restaurant waiters, cashiers and the QR
menu all create bills for one till, so `TrevoPOSClosingEntry` lists every unposted bill of
the till itself and skips the creator check. Closings made in Desk work the same way.
"""

import json

import frappe
from frappe import _
from frappe.model.document import Document
from frappe.utils import cint, flt, get_datetime, now_datetime

from erpnext.accounts.doctype.pos_closing_entry.pos_closing_entry import get_payments, get_taxes

from trevo.trevo.api.trevo_invoicing import get_unposted_bills

SUPERVISOR_ROLES = {"Trevo Manager", "Trevo Admin", "System Manager", "Accounts Manager"}


class TrevoPOSClosingEntry(Document):
	"""Mixed into ERPNext's POS Closing Entry (hooks.py: extend_doctype_class)."""

	def before_validate(self):
		if frappe.db.get_single_value("POS Settings", "invoice_type") == "POS Invoice":
			self.set("pos_invoices", get_unposted_bills(self.pos_profile))

	def validate_pos_invoices(self):
		"""ERPNext's check that each listed bill is submitted, unposted, of this till and
		created by the closing user. before_validate guarantees the first three; the last
		does not apply to a till shared by the whole team."""


def can_close(opening_user):
	user = frappe.session.user
	return user in (opening_user, "Administrator") or bool(SUPERVISOR_ROLES & set(frappe.get_roles(user)))


@frappe.whitelist()
def get_till_session():
	"""The open session of this user's billing counter, whoever opened it.

	A restaurant has one till and many people: waiters take orders and a manager helps
	while the cashier's session is open. With several cashiers on one till, those who
	take money still open their own session.
	"""
	from trevo.trevo_pos.api import getBranch

	profile = frappe.db.get_value("POS Profile", {"branch": getBranch(), "disabled": 0})
	if not profile:
		return None
	counter = frappe.get_cached_doc("POS Profile", profile)
	roles = set(frappe.get_roles())
	can_bill = bool(
		roles & ({row.role for row in counter.get("role_allowed_for_billing") or []} | SUPERVISOR_ROLES)
	)
	if can_bill and counter.get("custom_enable_multiple_cashier"):
		return None

	session = frappe.db.get_value(
		"POS Opening Entry",
		{"pos_profile": profile, "docstatus": 1, "status": "Open"},
		["name", "company", "pos_profile", "period_start_date", "user"],
		as_dict=True,
		order_by="period_start_date asc",
	)
	if not session:
		return None
	session.can_close = can_close(session.user)
	session.pop("user")
	return session


def _get_opening(name, for_update=False):
	opening = frappe.get_doc("POS Opening Entry", name, for_update=for_update)
	if not can_close(opening.user):
		frappe.throw(_("You can only close your own session."), frappe.PermissionError)
	opening.check_permission("read")
	frappe.has_permission("POS Invoice", "read", throw=True)
	return opening


def _get_session_bills(opening, end):
	"""Every paid bill of the session, already posted as a Sales Invoice or not.

	With several cashiers on one till, only the session user's own bills: the others
	close theirs through Sub POS Closing.
	"""
	conditions = ""
	if frappe.db.get_value("POS Profile", opening.pos_profile, "custom_enable_multiple_cashier"):
		conditions = "AND cashier = %(cashier)s"
	return frappe.db.sql(
		f"""SELECT name, 'POS Invoice' AS doctype, is_return, grand_total, net_total, total_qty,
			total_taxes_and_charges, change_amount, account_for_change_amount
		FROM `tabPOS Invoice`
		WHERE pos_profile = %(profile)s AND docstatus = 1
			AND TIMESTAMP(posting_date, posting_time) BETWEEN %(start)s AND %(end)s {conditions}
		ORDER BY posting_date, posting_time""",
		{
			"profile": opening.pos_profile,
			"start": get_datetime(opening.period_start_date),
			"end": end,
			"cashier": opening.user,
		},
		as_dict=True,
	)


def _get_payment_rows(opening, bills):
	"""Per payment mode: cash put in at opening, and what should be there now."""
	rows = {
		d.mode_of_payment: frappe._dict(
			mode_of_payment=d.mode_of_payment,
			opening_amount=flt(d.opening_amount),
			expected_amount=flt(d.opening_amount),
		)
		for d in opening.balance_details
	}
	for p in get_payments(bills):
		row = rows.setdefault(
			p.mode_of_payment,
			frappe._dict(mode_of_payment=p.mode_of_payment, opening_amount=0, expected_amount=0),
		)
		row.expected_amount = flt(row.expected_amount + flt(p.amount), 2)
	return list(rows.values())


@frappe.whitelist(methods=["GET"])
def get_closing_summary(pos_opening_entry: str):
	opening = _get_opening(pos_opening_entry)
	bills = _get_session_bills(opening, now_datetime())
	unpaid = frappe.get_all(
		"POS Invoice",
		filters={"pos_profile": opening.pos_profile, "docstatus": 0},
		pluck="grand_total",
	)
	return {
		"started": opening.period_start_date,
		"user": opening.user,
		"bills": len(bills),
		"refunds": sum(1 for b in bills if b.is_return),
		"grand_total": sum(flt(b.grand_total) for b in bills),
		"net_total": sum(flt(b.net_total) for b in bills),
		"unpaid_orders": len(unpaid),
		"unpaid_total": sum(flt(u) for u in unpaid),
		"payments": _get_payment_rows(opening, bills),
	}


@frappe.whitelist(methods=["POST"])
def close_session(pos_opening_entry: str, counted: str | dict, bills: int | str):
	"""Close the till. `counted` is {mode of payment: amount}; `bills` is the number of paid
	bills the cashier saw, so a bill paid meanwhile is not closed unseen."""
	counted = json.loads(counted) if isinstance(counted, str) else counted
	_finish_stock(pos_opening_entry)
	opening = _get_opening(pos_opening_entry, for_update=True)
	if opening.docstatus != 1 or opening.status != "Open":
		frappe.throw(_("This session is already closed."))

	# An earlier closing whose bills are still being posted, or failed to post.
	earlier = frappe.db.get_value(
		"POS Closing Entry",
		{"pos_opening_entry": opening.name, "docstatus": 1, "status": ["in", ["Queued", "Failed"]]},
		["name", "status"],
		as_dict=True,
	)
	if earlier:
		if earlier.status == "Failed":
			frappe.get_doc("POS Closing Entry", earlier.name).retry()
		return get_closing_status(earlier.name)

	end = now_datetime()
	session_bills = _get_session_bills(opening, end)
	if len(session_bills) != cint(bills):
		frappe.throw(_("Another bill was paid while you were counting. Check the amounts and close again."))

	closing = frappe.new_doc("POS Closing Entry")
	closing.update(
		{
			"pos_opening_entry": opening.name,
			"pos_profile": opening.pos_profile,
			"user": opening.user,
			"company": opening.company,
			"period_start_date": opening.period_start_date,
			"period_end_date": end,
			"posting_date": end.date(),
			"posting_time": end.strftime("%H:%M:%S"),
			"grand_total": sum(flt(b.grand_total) for b in session_bills),
			"net_total": sum(flt(b.net_total) for b in session_bills),
			"total_quantity": sum(flt(b.total_qty) for b in session_bills),
			"total_taxes_and_charges": sum(flt(b.total_taxes_and_charges) for b in session_bills),
		}
	)
	for t in get_taxes(session_bills):
		closing.append("taxes", {"account_head": t.account_head, "amount": t.tax_amount})
	for row in _get_payment_rows(opening, session_bills):
		amount = flt(counted.get(row.mode_of_payment))
		if amount < 0:
			frappe.throw(_("The counted amount cannot be negative."))
		closing.append(
			"payment_reconciliation",
			{
				**row,
				"closing_amount": amount,
				# With several cashiers, trevo_pos_closing_entry adds the sub-cashiers' count to this.
				"custom_closing_amount": amount,
				"difference": flt(amount - row.expected_amount, 2),
			},
		)
	closing.insert()
	closing.submit()

	# Drafts of this session can never be submitted any more.
	for draft in frappe.get_all(
		"POS Closing Entry", filters={"pos_opening_entry": opening.name, "docstatus": 0}, pluck="name"
	):
		frappe.delete_doc("POS Closing Entry", draft, ignore_permissions=True)

	return get_closing_status(closing.name)


def _finish_stock(pos_opening_entry):
	"""Take the ingredients of this session's paid bills whose stock job has not run yet, before the bills
	are merged. Then the books are complete at closing, and no job changes a bill while ERPNext merges it.
	Each bill is its own small step (use_ingredients commits it); a bill that fails is retried hourly as usual."""
	from trevo.trevo.api.trevo_stock import DONE_FIELD, use_ingredients

	profile = frappe.db.get_value("POS Opening Entry", pos_opening_entry, "pos_profile")
	if not profile:
		return
	for name in frappe.get_all(
		"POS Invoice",
		filters={"pos_profile": profile, "docstatus": 1, "is_return": 0, DONE_FIELD: 0, "consolidated_invoice": ["is", "not set"]},
		pluck="name",
	):
		use_ingredients(name)


@frappe.whitelist(methods=["GET"])
def get_closing_status(name: str):
	"""Ten or more unposted bills are posted in a background job; the session stays open
	until it is done. `status` is then Queued, and ends as Submitted or Failed."""
	closing = frappe.get_doc("POS Closing Entry", name)
	if not can_close(closing.user):
		frappe.throw(_("You can only close your own session."), frappe.PermissionError)
	return {"name": closing.name, "status": closing.status, "error": closing.error_message}
