"""Checks on how a bill is paid."""

import frappe
from frappe import _
from frappe.utils import flt, fmt_money

# The POS rounds a discounted total up while ERPNext may round it down.
ROUNDING_ROOM = 1


def check_non_cash_not_over_bill(doc, method=None):
	"""Change can only be handed out of cash, so QR / card money may not exceed the bill."""
	if doc.get("is_return"):
		return

	non_cash = sum(
		flt(row.amount)
		for row in doc.get("payments") or []
		if frappe.get_cached_value("Mode of Payment", row.mode_of_payment, "type") != "Cash"
	)
	due = flt(doc.rounded_total or doc.grand_total)
	if non_cash - due > ROUNDING_ROOM:
		frappe.throw(
			_("QR and card payments add up to {0}, more than the bill of {1}. Change can only be given for cash.").format(
				fmt_money(non_cash, currency=doc.currency), fmt_money(due, currency=doc.currency)
			),
			title=_("Check the amounts"),
		)
