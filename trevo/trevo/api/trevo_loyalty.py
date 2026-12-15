"""Guest points, on ERPNext's own Loyalty Program.

ERPNext does the work: a paid POS Invoice with a loyalty program earns points (Loyalty Point Entry),
a bill paid partly with points books them against the program's expense account, and the day's
closing carries both into the Sales Invoice. Trevo only adds:

- one simple program per company, switched on and off from the manager app;
- the program is given to a named guest when they pay, never to the shared walk-in guest
  (anyone at the till could spend points piled up on that one record);
- the till asks how many points a guest has and may spend them on a bill.
"""

import frappe
from frappe import _
from frappe.utils import add_days, cint, flt, getdate, today

from trevo.trevo.api.trevo_setup import check_branch
from trevo.trevo.api.trevo_stock import MANAGER_ROLES
from trevo.trevo.api.trevo_walkin import WALK_IN
from trevo.trevo.doctype.trevo_day_expense.trevo_day_expense import company_for

TIER = "Guest"


def program_name(company):
	abbr = frappe.get_cached_value("Company", company, "abbr")
	return f"Trevo Guest Points - {abbr}"


def _check_manager():
	if frappe.session.user != "Administrator" and not (MANAGER_ROLES & set(frappe.get_roles())):
		frappe.throw(_("Only managers can change guest points."), frappe.PermissionError)


def _one_branch(branch):
	return branch if isinstance(branch, str) and branch not in ("", "all") else None


def _company(branch):
	branch = _one_branch(branch)
	check_branch(branch)
	company = company_for(branch)
	if not company:
		frappe.throw(_("Set up a company first."))
	return company


def active_program(company):
	"""The company's Trevo program if it is switched on today, else None."""
	name = program_name(company)
	row = frappe.db.get_value("Loyalty Program", name, ["from_date", "to_date"], as_dict=True)
	if not row:
		return None
	if getdate(row.from_date) > getdate(today()):
		return None
	if row.to_date and getdate(row.to_date) < getdate(today()):
		return None
	return name


def is_walk_in(customer, pos_profile):
	if not customer:
		return True
	if customer == frappe.get_cached_value("POS Profile", pos_profile, "customer"):
		return True
	return frappe.db.get_value("Customer", customer, "customer_name") == WALK_IN


def _settings(company):
	name = program_name(company)
	if not frappe.db.exists("Loyalty Program", name):
		return {"enabled": False, "rupees_per_point": 100, "point_value": 1, "expiry_days": 365, "guests": 0}
	program = frappe.get_doc("Loyalty Program", name)
	rule = program.collection_rules[0] if program.collection_rules else None
	return {
		"enabled": bool(active_program(company)),
		"rupees_per_point": flt(rule.collection_factor) if rule else 100,
		"point_value": flt(program.conversion_factor),
		"expiry_days": cint(program.expiry_duration),
		"guests": frappe.db.count("Customer", {"loyalty_program": name}),
	}


@frappe.whitelist(methods=["GET"])
def get_settings(branch=None):
	_check_manager()
	return _settings(_company(branch))


def _expense_account(company):
	for account_name in ("Marketing Expenses", "Miscellaneous Expenses"):
		account = frappe.db.get_value(
			"Account", {"company": company, "account_name": account_name, "is_group": 0, "disabled": 0}
		)
		if account:
			return account
	return frappe.db.get_value(
		"Account", {"company": company, "root_type": "Expense", "is_group": 0, "disabled": 0}, order_by="lft"
	)


@frappe.whitelist(methods=["POST"])
def save_settings(enabled, rupees_per_point=100, point_value=1, expiry_days=365, branch=None):
	"""Switch guest points on or off and set how they are earned and what they are worth."""
	_check_manager()
	company = _company(branch)
	enabled = cint(enabled)
	rupees_per_point, point_value, expiry_days = flt(rupees_per_point), flt(point_value), cint(expiry_days)
	if enabled:
		if rupees_per_point <= 0:
			frappe.throw(_("Spending for one point must be more than zero."))
		if point_value <= 0:
			frappe.throw(_("A point must be worth more than zero."))
		if point_value >= rupees_per_point:
			frappe.throw(_("A point must be worth less than the spending that earns it."))
		if expiry_days < 0:
			frappe.throw(_("Days before points expire cannot be negative."))

	name = program_name(company)
	if frappe.db.exists("Loyalty Program", name):
		program = frappe.get_doc("Loyalty Program", name)
	elif not enabled:
		return _settings(company)
	else:
		program = frappe.new_doc("Loyalty Program")
		program.loyalty_program_name = name
		program.loyalty_program_type = "Single Tier Program"
		program.company = company
		program.from_date = today()

	if enabled:
		program.to_date = None
		if getdate(program.from_date) > getdate(today()):
			program.from_date = today()
		program.set("collection_rules", [{"tier_name": TIER, "collection_factor": rupees_per_point, "min_spent": 0}])
		program.conversion_factor = point_value
		program.expiry_duration = expiry_days
		program.expense_account = program.expense_account or _expense_account(company)
		program.cost_center = program.cost_center or frappe.get_cached_value("Company", company, "cost_center")
	else:
		# Ended yesterday: guests keep the points they have, nobody earns or spends any until it is on again.
		yesterday = add_days(today(), -1)
		if getdate(program.from_date) > getdate(yesterday):
			program.from_date = yesterday
		program.to_date = yesterday

	program.flags.ignore_permissions = True
	program.save()
	return _settings(company)


def _points_of(customer, program, company):
	from erpnext.accounts.doctype.loyalty_program.loyalty_program import get_loyalty_details

	return cint(get_loyalty_details(customer, program, today(), company).get("loyalty_points"))


@frappe.whitelist(methods=["GET"])
def get_guest_points(customer, pos_profile):
	"""For the till: the guest's points and what they are worth. Zero for the walk-in guest."""
	if not isinstance(customer, str) or not isinstance(pos_profile, str):
		frappe.throw(_("Pick a guest first."))
	frappe.has_permission("POS Profile", "read", pos_profile, throw=True)
	from trevo.trevo.api.trevo_payments import pay_later_allowed

	company = frappe.get_cached_value("POS Profile", pos_profile, "company")
	program = active_program(company) if company else None
	named = not is_walk_in(customer, pos_profile)
	extra = {"named": named, "pay_later": named and pay_later_allowed(pos_profile)}
	if not program or not named:
		return {"enabled": bool(program), "points": 0, "point_value": 0, "amount": 0, **extra}
	points = _points_of(customer, program, company) if frappe.db.get_value("Customer", customer, "loyalty_program") == program else 0
	value = flt(frappe.db.get_value("Loyalty Program", program, "conversion_factor"))
	return {"enabled": True, "points": points, "point_value": value, "amount": flt(points * value, 2), **extra}


def apply_to_bill(invoice, redeem_points=None):
	"""Called by make_invoice before the bill is saved and submitted.

	Named guest + program on: the bill earns points (ERPNext, on submit), and may spend `redeem_points`.
	Walk-in guest or program off: the bill neither earns nor spends.
	"""
	redeem_points = cint(redeem_points)
	if redeem_points < 0:
		frappe.throw(_("Points to use cannot be negative."))

	program = active_program(invoice.company)
	walk_in = is_walk_in(invoice.customer, invoice.pos_profile)
	if walk_in and invoice.customer and frappe.db.get_value("Customer", invoice.customer, "loyalty_program"):
		# The bill copies the program from the customer when it is saved (fetch_from), so the shared
		# walk-in record itself must never carry one.
		frappe.db.set_value("Customer", invoice.customer, "loyalty_program", None)
	if not program or walk_in:
		if redeem_points:
			frappe.throw(_("This guest has no points to use."))
		# Program off: ERPNext copies it onto the bill again but gives no points outside its dates.
		invoice.loyalty_program = None
		invoice.redeem_loyalty_points = 0
		invoice.loyalty_points = 0
		invoice.loyalty_amount = 0
		return

	current = frappe.db.get_value("Customer", invoice.customer, "loyalty_program")
	if current != program:
		if current:
			# The guest is in another program made in ERPNext: leave it alone.
			invoice.loyalty_program = current
			if redeem_points:
				frappe.throw(_("This guest's points belong to another loyalty program."))
			return
		frappe.db.set_value("Customer", invoice.customer, "loyalty_program", program)
	invoice.loyalty_program = program

	if not redeem_points:
		invoice.redeem_loyalty_points = 0
		invoice.loyalty_points = 0
		invoice.loyalty_amount = 0
		return
	if invoice.get("custom_merged_pos_invoice"):
		frappe.throw(_("Points cannot be used on a joined bill. Pay the joined bills first."))

	program_doc = frappe.get_cached_doc("Loyalty Program", program)
	invoice.redeem_loyalty_points = 1
	invoice.loyalty_points = redeem_points
	invoice.loyalty_amount = flt(redeem_points * flt(program_doc.conversion_factor), invoice.precision("loyalty_amount"))
	invoice.loyalty_redemption_account = program_doc.expense_account
	invoice.loyalty_redemption_cost_center = invoice.get("cost_center") or program_doc.cost_center
	# ERPNext checks the guest has the points and that they are worth no more than the bill (validate).
