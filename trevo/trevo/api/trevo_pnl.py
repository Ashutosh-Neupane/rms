"""Simple profit report: sales (no VAT) - food used - food wasted - daily costs.

Calculated live from paid bills, recipes and costs the manager types in.
Nothing here needs Frappe Desk. Each cost is also a Journal Entry (see Trevo Day Expense),
so ERPNext's Profit and Loss shows the same costs.
"""

import frappe
from frappe import _
from frappe.utils import flt, getdate

from trevo.trevo.api.trevo_setup import check_branch
from trevo.trevo.api.trevo_stock import MANAGER_ROLES, get_usage, sample_prices_in_use


def _check_manager():
	if frappe.session.user != "Administrator" and not (MANAGER_ROLES & set(frappe.get_roles())):
		frappe.throw(_("Only managers can see profit."), frappe.PermissionError)


def _branch_filter(branch):
	branches = check_branch(None if branch in (None, "", "all") else branch)
	return branches


def _usage(start, end, branch, branches):
	"""Food used and wasted. With several branches each has its own stock, so "all branches" adds them up one by one
	(the stock screens ask to pick a branch because they cannot show one list)."""
	if branch not in (None, "", "all"):
		return get_usage(start, end, branch)
	names = branches
	if names is None:
		names = sorted({b for b in frappe.get_all("POS Profile", filters={"disabled": 0}, pluck="branch") if b})
	rows = []
	for name in names or [None]:
		rows.extend(get_usage(start, end, name))
	return rows


def _no_price(branches):
	"""Ingredients used in recipes that have no price: their food cost is booked as zero."""
	from trevo.trevo.api.trevo_stock import unpriced_ingredients

	try:
		filters = {"disabled": 0}
		if branches is not None:
			filters["branch"] = ["in", branches or [""]]
		return unpriced_ingredients(set(frappe.get_all("POS Profile", filters=filters, pluck="warehouse")) - {None, ""})
	except frappe.ValidationError:
		return []


@frappe.whitelist(methods=["GET"])
def get_profit(start_date, end_date, branch=None):
	_check_manager()
	start, end = getdate(start_date), getdate(end_date)
	if end < start:
		frappe.throw(_("The end date is before the start date."))
	branches = _branch_filter(branch)
	cond, params = "", {"start": start, "end": end}
	if branches is not None:
		cond = " AND branch IN %(branches)s"
		params["branches"] = tuple(branches) or ("",)

	sales = frappe.db.sql(
		f"""SELECT COUNT(*) AS bills, COALESCE(SUM(net_total), 0) AS net, COALESCE(SUM(grand_total), 0) AS gross
		FROM `tabPOS Invoice`
		WHERE docstatus = 1 AND status IN ('Paid', 'Consolidated', 'Credit Note Issued', 'Partly Paid', 'Unpaid', 'Overdue') AND is_return = 0
		AND posting_date BETWEEN %(start)s AND %(end)s{cond}""",
		params,
		as_dict=True,
	)[0]
	returns = flt(
		frappe.db.sql(
			f"""SELECT COALESCE(SUM(net_total), 0) FROM `tabPOS Invoice`
			WHERE docstatus = 1 AND is_return = 1 AND posting_date BETWEEN %(start)s AND %(end)s{cond}""",
			params,
		)[0][0]
	)  # negative numbers

	# Points the guests paid with. The income was booked in full, and the points are a cost of the restaurant
	# (posted as an expense on the day's Sales Invoice), so they come off the profit.
	points_used = flt(
		frappe.db.sql(
			f"""SELECT COALESCE(SUM(loyalty_amount), 0) FROM `tabPOS Invoice`
			WHERE docstatus = 1 AND posting_date BETWEEN %(start)s AND %(end)s{cond}""",
			params,
		)[0][0]
	)

	food_used = food_wasted = food_counted = 0.0
	food_known = True
	try:
		for row in _usage(start, end, branch, branches):
			food_used += flt(row.get("sold_value"))
			food_wasted += flt(row.get("wasted_value"))
			food_counted += flt(row.get("counted_value"))  # a count that found less is negative: a loss
	except frappe.ValidationError:
		food_known = False

	expenses = frappe.get_all(
		"Trevo Day Expense",
		filters={
			"expense_date": ["between", [start, end]],
			**({"branch": ["in", branches or [""]]} if branches is not None else {}),
		},
		fields=["name", "expense_date", "branch", "title", "kind", "amount", "journal_entry"],
		order_by="expense_date desc, creation desc",
	)
	costs = sum(flt(e.amount) for e in expenses)
	net_sales = flt(sales.net) + returns
	profit = net_sales - food_used - food_wasted + food_counted - points_used - costs
	return {
		"bills": sales.bills,
		"sales": net_sales,
		"sales_with_vat": flt(sales.gross),
		"food_used": food_used,
		"food_wasted": food_wasted,
		"food_counted": food_counted,
		"points_used": points_used,
		"food_known": food_known,
		"no_price": _no_price(branches),
		"sample_prices": sample_prices_in_use(),
		"costs": costs,
		"expenses": expenses,
		"profit": profit,
	}


@frappe.whitelist(methods=["POST"])
def add_expense(title, amount, expense_date=None, branch=None, kind=None):
	_check_manager()
	amount = flt(amount)
	if amount <= 0:
		frappe.throw(_("Type an amount more than zero."))
	if not (title or "").strip():
		frappe.throw(_("Type what the money was for."))
	branches = _branch_filter(branch)
	if branch in (None, "", "all"):
		branch = branches[0] if branches and len(branches) == 1 else None
	doc = frappe.get_doc(
		{
			"doctype": "Trevo Day Expense",
			"title": title.strip(),
			"kind": kind or "Other",
			"amount": amount,
			"expense_date": getdate(expense_date) if expense_date else getdate(),
			"branch": branch,
		}
	)
	doc.insert(ignore_permissions=True)
	return doc.name


@frappe.whitelist(methods=["POST"])
def remove_expense(name):
	_check_manager()
	if not frappe.db.exists("Trevo Day Expense", name):
		frappe.throw(_("This cost is already gone."))
	branches = _branch_filter(None)
	branch = frappe.db.get_value("Trevo Day Expense", name, "branch")
	if branches is not None and branch and branch not in branches:
		frappe.throw(_("You cannot change this branch."), frappe.PermissionError)
	frappe.delete_doc("Trevo Day Expense", name, ignore_permissions=True)
