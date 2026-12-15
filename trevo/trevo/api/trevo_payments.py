"""Checks on how a bill is paid."""

import frappe
from frappe import _
from frappe.utils import cint, flt, fmt_money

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


# --------------------------------------------------------------- ways to pay at the till
#
# Each way to pay is an ERPNext Mode of Payment, with a ledger account per company and a row on the
# billing counter (POS Profile payments). Trevo only makes those three things from one switch.

MANAGER_ROLES = {"System Manager", "Trevo Admin", "Trevo Manager"}
CASH = "Cash"
FONEPAY = "Fonepay"
# Common in Nepal; the cashier checks the money on the merchant app or card machine, then taps Pay.
SUGGESTED = ("Card", "eSewa", "Khalti", "Bank transfer")
MAX_NAME = 40


def _check_manager():
	if frappe.session.user != "Administrator" and not (MANAGER_ROLES & set(frappe.get_roles())):
		frappe.throw(_("Only managers can change ways to pay."), frappe.PermissionError)


def _profiles():
	return frappe.get_all("POS Profile", filters={"disabled": 0}, fields=["name", "company"], order_by="name")


def _bank_group(company):
	group = frappe.db.get_value(
		"Account", {"company": company, "account_type": "Bank", "is_group": 1}, "name", order_by="lft"
	) or frappe.db.get_value(
		"Account", {"company": company, "root_type": "Asset", "is_group": 1, "account_name": "Current Assets"}, "name"
	)
	if not group:
		frappe.throw(_("Company {0} has no Bank Accounts group in its chart of accounts.").format(company))
	return group


def ensure_mode_account(mode, company):
	"""The ledger account the mode's money goes to in this company; made under Bank Accounts if missing.

	Its own account (not one shared bank account) lets the books show how much came by each way.
	"""
	account = frappe.db.get_value("Mode of Payment Account", {"parent": mode, "company": company}, "default_account")
	if account:
		return account
	abbr = frappe.get_cached_value("Company", company, "abbr")
	account = frappe.db.get_value("Account", {"company": company, "account_name": mode, "is_group": 0})
	if not account:
		doc = frappe.get_doc(
			{
				"doctype": "Account",
				"company": company,
				"account_name": mode,
				"parent_account": _bank_group(company),
				"account_type": "Bank",
				"account_currency": frappe.get_cached_value("Company", company, "default_currency"),
			}
		)
		doc.flags.ignore_permissions = True
		doc.insert()
		account = doc.name
	mop = frappe.get_doc("Mode of Payment", mode)
	mop.append("accounts", {"company": company, "default_account": account})
	mop.flags.ignore_permissions = True
	mop.save()
	return account or f"{mode} - {abbr}"


def ensure_mode(mode, mode_type="Bank"):
	if not frappe.db.exists("Mode of Payment", mode):
		frappe.get_doc({"doctype": "Mode of Payment", "mode_of_payment": mode, "type": mode_type, "enabled": 1}).insert(
			ignore_permissions=True
		)
	elif not frappe.db.get_value("Mode of Payment", mode, "enabled"):
		frappe.db.set_value("Mode of Payment", mode, "enabled", 1)


def _on_tills(mode):
	return frappe.get_all("POS Payment Method", filters={"mode_of_payment": mode, "parenttype": "POS Profile"}, pluck="parent")


@frappe.whitelist(methods=["GET"])
def get_payment_methods():
	"""Ways to pay for Settings > Payments: those on a till, plus the usual ones not made yet."""
	_check_manager()
	tills = [p.name for p in _profiles()]
	fonepay_on = bool(frappe.db.get_single_value("Trevo Fonepay Settings", "enabled"))
	names = []
	for mode in [CASH, *frappe.get_all("POS Payment Method", filters={"parenttype": "POS Profile"}, pluck="mode_of_payment", distinct=True), *SUGGESTED]:
		if mode and mode not in names and mode != FONEPAY:
			names.append(mode)
	out = []
	for mode in names:
		on = [t for t in _on_tills(mode) if t in tills]
		out.append(
			{
				"name": mode,
				"on": bool(on) and len(on) == len(tills),
				"tills": on,
				"cash": mode == CASH or frappe.db.get_value("Mode of Payment", mode, "type") == "Cash",
				"suggested": mode in SUGGESTED,
			}
		)
	pay_later = [p.name for p in _profiles() if pay_later_allowed(p.name)]
	return {
		"methods": out,
		"tills": tills,
		"fonepay": {"on": fonepay_on, "tills": [t for t in _on_tills(FONEPAY) if t in tills]},
		"pay_later": bool(tills) and len(pay_later) == len(tills),
	}


@frappe.whitelist(methods=["POST"])
def set_payment_method(name, on):
	"""Switch a way to pay on or off on every active billing counter. Cash always stays."""
	_check_manager()
	name = (name or "").strip() if isinstance(name, str) else ""
	if not name or len(name) > MAX_NAME:
		frappe.throw(_("Give the way to pay a short name (up to {0} letters).").format(MAX_NAME))
	if name.lower() == CASH.lower():
		frappe.throw(_("Cash is always on."))
	if name.lower() == FONEPAY.lower():
		frappe.throw(_("Fonepay is switched on below, with the merchant details from your bank."))
	if any(c in name for c in "<>{}[]%#\\/"):
		frappe.throw(_("Use only letters, numbers and spaces in the name."))
	existing = frappe.db.get_value("Mode of Payment", {"mode_of_payment": name})
	if existing and frappe.db.get_value("Mode of Payment", existing, "type") == "Cash":
		frappe.throw(_("{0} is a cash way; only Cash itself is used at the till.").format(existing))
	name = existing or name

	if cint(on):
		ensure_mode(name)
		for till in _profiles():
			ensure_mode_account(name, till.company)
			if not frappe.db.exists("POS Payment Method", {"parent": till.name, "mode_of_payment": name}):
				doc = frappe.get_doc("POS Profile", till.name)
				doc.append("payments", {"mode_of_payment": name})
				doc.flags.ignore_permissions = True
				doc.save()
	else:
		for till in _profiles():
			doc = frappe.get_doc("POS Profile", till.name)
			keep = [r for r in doc.payments if r.mode_of_payment != name]
			if len(keep) != len(doc.payments):
				if not keep:
					frappe.throw(_("A billing counter needs at least one way to pay."))
				doc.set("payments", keep)
				if not any(r.default for r in keep):
					keep[0].default = 1
				doc.flags.ignore_permissions = True
				doc.save()
	return get_payment_methods()


# --------------------------------------------------------------- pay later (guest account, "udharo")
#
# ERPNext's own way: the billing counter allows partial payment (POS Profile.allow_partial_payment),
# the bill keeps an outstanding amount against the guest, the day's Sales Invoice carries it, and a
# Payment Entry settles it later. Trevo adds the guard ERPNext leaves to the screen: a short payment
# is only accepted when the cashier chose Pay later, for a named guest.

COLLECT_ROLES = MANAGER_ROLES | {"Trevo Cashier"}


def pay_later_allowed(pos_profile):
	return bool(cint(frappe.db.get_value("POS Profile", pos_profile, "allow_partial_payment")))


@frappe.whitelist(methods=["POST"])
def set_pay_later(on):
	"""Allow (or stop) pay later on every active billing counter."""
	_check_manager()
	for till in _profiles():
		frappe.db.set_value("POS Profile", till.name, "allow_partial_payment", 1 if cint(on) else 0)
	return get_payment_methods()


def check_pay_later(invoice, pay_later=None):
	"""Called by make_invoice once the payments are on the bill, before it is submitted."""
	from trevo.trevo.api.trevo_loyalty import is_walk_in

	due = flt(invoice.rounded_total or invoice.grand_total)
	paid = sum(flt(p.amount) for p in invoice.payments) + flt(invoice.get("loyalty_amount"))
	short = flt(due - paid, 2)
	if short <= 0.005:
		return 0
	if not cint(pay_later):
		frappe.throw(
			_("Not enough money: {0} is still to pay. Take the rest, or choose Pay later for a named guest.").format(
				fmt_money(short, currency=invoice.currency)
			),
			title=_("Not enough money"),
		)
	if not pay_later_allowed(invoice.pos_profile):
		frappe.throw(_("Pay later is off for this billing counter. A manager can switch it on in Settings → Payments."))
	if is_walk_in(invoice.customer, invoice.pos_profile):
		frappe.throw(_("Pay later needs the guest's name and phone number, so you know who owes."))
	if invoice.get("custom_merged_pos_invoice"):
		frappe.throw(_("Pay later is not possible on a joined bill."))
	return short


def _collect_check():
	if frappe.session.user != "Administrator" and not (COLLECT_ROLES & set(frappe.get_roles())):
		frappe.throw(_("Only cashiers and managers can see who owes."), frappe.PermissionError)


def _company(branch):
	from trevo.trevo.api.trevo_setup import check_branch
	from trevo.trevo.doctype.trevo_day_expense.trevo_day_expense import company_for

	branch = branch if isinstance(branch, str) and branch not in ("", "all") else None
	check_branch(branch)
	return company_for(branch)


@frappe.whitelist(methods=["GET"])
def get_guest_accounts(branch=None):
	"""Guests who owe money, oldest bill first. Bills already in a Sales Invoice can be collected now;
	the others once their day's Sales Invoice is made (right after payment, or at day close)."""
	_collect_check()
	company = _company(branch)
	rows = {}

	def add(customer, kind, name, posting_date, outstanding):
		g = rows.setdefault(customer, {"customer": customer, "owed": 0.0, "can_collect": 0.0, "bills": []})
		g["owed"] += flt(outstanding)
		if kind == "Sales Invoice":
			g["can_collect"] += flt(outstanding)
		g["bills"].append({"kind": kind, "name": name, "date": str(posting_date), "outstanding": flt(outstanding)})

	for r in frappe.get_all(
		"Sales Invoice",
		filters={"company": company, "docstatus": 1, "outstanding_amount": (">", 0), "is_return": 0},
		fields=["name", "customer", "posting_date", "outstanding_amount"],
		order_by="posting_date asc, name asc",
	):
		add(r.customer, "Sales Invoice", r.name, r.posting_date, r.outstanding_amount)
	for r in frappe.get_all(
		"POS Invoice",
		filters={"company": company, "docstatus": 1, "outstanding_amount": (">", 0), "is_return": 0, "consolidated_invoice": ("is", "not set")},
		fields=["name", "customer", "posting_date", "outstanding_amount"],
		order_by="posting_date asc, name asc",
	):
		add(r.customer, "POS Invoice", r.name, r.posting_date, r.outstanding_amount)

	out = []
	for g in rows.values():
		c = frappe.db.get_value("Customer", g["customer"], ["customer_name", "mobile_no"], as_dict=True) or {}
		g.update(customer_name=c.get("customer_name") or g["customer"], mobile=c.get("mobile_no"))
		g["owed"], g["can_collect"] = flt(g["owed"], 2), flt(g["can_collect"], 2)
		out.append(g)
	return sorted(out, key=lambda g: -g["owed"])


@frappe.whitelist(methods=["POST"])
def receive_payment(customer, amount, mode_of_payment="Cash", branch=None):
	"""The guest pays what they owe (all or part): an ERPNext Payment Entry against their oldest bills."""
	from erpnext.accounts.party import get_party_account

	_collect_check()
	company = _company(branch)
	if not isinstance(customer, str) or not frappe.db.exists("Customer", customer):
		frappe.throw(_("Pick a guest first."))
	if not isinstance(mode_of_payment, str) or not frappe.db.exists("Mode of Payment", mode_of_payment):
		frappe.throw(_("Pick how the guest paid."))
	amount = flt(amount, 2)
	if amount <= 0:
		frappe.throw(_("The amount must be more than zero."))

	# One payment per guest at a time: lock the guest, then read what is still open.
	frappe.db.get_value("Customer", customer, "name", for_update=True)
	bills = frappe.get_all(
		"Sales Invoice",
		filters={"company": company, "customer": customer, "docstatus": 1, "outstanding_amount": (">", 0), "is_return": 0},
		fields=["name", "outstanding_amount"],
		order_by="posting_date asc, name asc",
	)
	open_now = flt(sum(flt(b.outstanding_amount) for b in bills), 2)
	if not bills:
		frappe.throw(_("Nothing to collect yet: the bills are posted when the day closes."))
	if amount - open_now > 0.005:
		frappe.throw(_("The guest owes {0} now; take at most that.").format(fmt_money(open_now)))

	pe = frappe.new_doc("Payment Entry")
	pe.update(
		{
			"payment_type": "Receive",
			"company": company,
			"posting_date": frappe.utils.today(),
			"mode_of_payment": mode_of_payment,
			"party_type": "Customer",
			"party": customer,
			"paid_from": get_party_account("Customer", customer, company),
			"paid_to": ensure_mode_account(mode_of_payment, company),
			"paid_amount": amount,
			"received_amount": amount,
			"reference_no": f"Trevo guest account {frappe.utils.now_datetime():%Y-%m-%d %H:%M}",
			"reference_date": frappe.utils.today(),
			"remarks": _("Paid by the guest for earlier pay-later bills, taken in Trevo by {0}.").format(frappe.session.user),
		}
	)
	left = amount
	for b in bills:
		if left <= 0:
			break
		part = min(left, flt(b.outstanding_amount))
		pe.append("references", {"reference_doctype": "Sales Invoice", "reference_name": b.name, "allocated_amount": part})
		left = flt(left - part, 2)
	pe.setup_party_account_field()
	pe.set_missing_values()
	pe.flags.ignore_permissions = True
	pe.insert()
	pe.submit()
	return {"payment_entry": pe.name, "accounts": get_guest_accounts(branch)}
