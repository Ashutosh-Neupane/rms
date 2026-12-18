"""Data for the Trevo Restaurant dashboard (/trevo/dashboard).

Sales figures count submitted POS Invoices that are Paid or Consolidated, over the
same "business day" the POS dashboard uses (Trevo Report Settings.hours lets a day
run past midnight), so both dashboards always show the same numbers.
"""

import frappe
from trevo.trevo.api.trevo_setup import branch_scoped
from frappe.utils import add_days, flt, getdate, today

from trevo.trevo.api.trevo_business_day import day_end_hour
from trevo.trevo.api.trevo_dashboard import _business_day_bounds

# Every submitted bill counts, whatever its status label: paid, pay-later (Partly Paid / Unpaid / Overdue),
# merged into the day's invoice (Consolidated), or refunded. Refund bills are negative, so sums are net.


def _branch(branch):
	return branch if branch and branch != "all" else None


def _invoice_where(branch, alias="pi"):
	"""SQL condition + params for paid POS Invoices, optionally for one branch."""
	cond = f"{alias}.docstatus = 1"
	params = {}
	if branch:
		cond += f" AND {alias}.branch = %(branch)s"
		params["branch"] = branch
	return cond, params


@frappe.whitelist()
@branch_scoped
def get_dashboard_summary(branch=None):
	branch = _branch(branch)
	start, end = _business_day_bounds(branch)
	cond, params = _invoice_where(branch)
	params.update(start=start, end=end)

	sales = frappe.db.sql(
		f"""SELECT COUNT(CASE WHEN pi.is_return = 0 THEN pi.name END) AS orders, COALESCE(SUM(pi.grand_total), 0) AS total
		FROM `tabPOS Invoice` pi
		WHERE {cond} AND TIMESTAMP(pi.posting_date, pi.posting_time) >= %(start)s
			AND TIMESTAMP(pi.posting_date, pi.posting_time) < %(end)s""",
		params,
		as_dict=True,
	)[0]

	table_filters = {"branch": branch} if branch else {}
	kot_filters = {"order_status": "Ready For Prepare", "docstatus": 1, "verified": 0, "creation": [">=", start]}
	opening_filters = {"status": "Open", "docstatus": 1}
	if branch:
		kot_filters["branch"] = branch
		opening_filters["branch"] = branch

	menu_items = frappe.db.sql(
		"""SELECT COUNT(DISTINCT mi.item) FROM `tabTrevo Menu Item` mi
		JOIN `tabTrevo Menu` m ON m.name = mi.parent
		WHERE m.enabled = 1 AND mi.disabled = 0"""
	)[0][0]

	orders = sales.orders or 0
	total = flt(sales.total, 2)
	return {
		"today_sales": total,
		"today_orders": orders,
		"avg_order_value": flt(total / orders, 2) if orders else 0,
		"occupied_tables": frappe.db.count("Trevo Table", {**table_filters, "occupied": 1}),
		"total_tables": frappe.db.count("Trevo Table", table_filters),
		"active_cashiers": frappe.db.count("POS Opening Entry", opening_filters),
		"pending_kitchen_orders": frappe.db.count("Trevo KOT", kot_filters),
		"total_menu_items": menu_items or 0,
	}


@frappe.whitelist()
@branch_scoped
def get_dashboard_charts(branch=None, days=30):
	"""Sales trend (last 14 days), today's hourly sales, and mixes over the last `days` days."""
	branch = _branch(branch)
	days = max(1, min(int(days or 30), 366))
	cond, params = _invoice_where(branch)
	params.update(since=add_days(today(), -(days - 1)), trend_since=add_days(today(), -13))
	start, end = _business_day_bounds(branch)
	params.update(start=start, end=end, day_hour=day_end_hour(branch))

	trend_rows = frappe.db.sql(
		f"""SELECT pi.posting_date AS d, SUM(pi.grand_total) AS sales FROM `tabPOS Invoice` pi
		WHERE {cond} AND pi.posting_date >= %(trend_since)s GROUP BY pi.posting_date""",
		params,
		as_dict=True,
	)
	by_day = {getdate(r.d): flt(r.sales, 2) for r in trend_rows}
	sales_trend = [
		{"date": str(add_days(params["trend_since"], i)), "sales": by_day.get(getdate(add_days(params["trend_since"], i)), 0)}
		for i in range(14)
	]

	hourly = frappe.db.sql(
		f"""SELECT HOUR(pi.posting_time) AS h, SUM(pi.grand_total) AS sales FROM `tabPOS Invoice` pi
		WHERE {cond} AND TIMESTAMP(pi.posting_date, pi.posting_time) >= %(start)s
			AND TIMESTAMP(pi.posting_date, pi.posting_time) < %(end)s
		GROUP BY HOUR(pi.posting_time) ORDER BY MOD(HOUR(pi.posting_time) - %(day_hour)s + 24, 24)""",
		params,
		as_dict=True,
	)

	payment_methods = frappe.db.sql(
		f"""SELECT p.mode_of_payment AS method, SUM(p.amount) AS total
		FROM `tabSales Invoice Payment` p JOIN `tabPOS Invoice` pi ON pi.name = p.parent
		WHERE p.parenttype = 'POS Invoice' AND {cond} AND pi.posting_date >= %(since)s
		GROUP BY p.mode_of_payment HAVING total > 0 ORDER BY total DESC""",
		params,
		as_dict=True,
	)

	order_types = frappe.db.sql(
		f"""SELECT COALESCE(NULLIF(pi.order_type, ''), 'Other') AS order_type,
			COUNT(CASE WHEN pi.is_return = 0 THEN pi.name END) AS count, SUM(pi.grand_total) AS total
		FROM `tabPOS Invoice` pi WHERE {cond} AND pi.posting_date >= %(since)s
		GROUP BY 1 ORDER BY total DESC""",
		params,
		as_dict=True,
	)

	top_items = frappe.db.sql(
		f"""SELECT i.item_name, SUM(i.qty) AS total_qty, SUM(i.net_amount) AS total_amount
		FROM `tabPOS Invoice Item` i JOIN `tabPOS Invoice` pi ON pi.name = i.parent
		WHERE {cond} AND pi.posting_date >= %(since)s
		GROUP BY i.item_code, i.item_name ORDER BY total_amount DESC LIMIT 10""",
		params,
		as_dict=True,
	)

	revenue_by_branch = frappe.db.sql(
		f"""SELECT COALESCE(pi.branch, 'No branch') AS branch, SUM(pi.grand_total) AS total
		FROM `tabPOS Invoice` pi WHERE {cond} AND pi.posting_date >= %(since)s
		GROUP BY 1 ORDER BY total DESC""",
		params,
		as_dict=True,
	)

	# Course comes from the restaurant menu the invoice was rung up against.
	sales_by_course = frappe.db.sql(
		f"""SELECT COALESCE(mi.course, 'Uncategorised') AS course, SUM(i.net_amount) AS total
		FROM `tabPOS Invoice Item` i JOIN `tabPOS Invoice` pi ON pi.name = i.parent
		LEFT JOIN `tabTrevo Restaurant` r ON r.name = pi.restaurant
		LEFT JOIN `tabTrevo Menu Item` mi ON mi.parent = r.active_menu AND mi.item = i.item_code
		WHERE {cond} AND pi.posting_date >= %(since)s
		GROUP BY 1 ORDER BY total DESC""",
		params,
		as_dict=True,
	)

	return {
		"sales_trend": sales_trend,
		"hourly_sales": [{"hour": f"{int(r.h):02d}:00", "sales": flt(r.sales, 2)} for r in hourly],
		"payment_methods": [{"method": r.method, "total": flt(r.total, 2)} for r in payment_methods],
		"order_types": [{"order_type": r.order_type, "count": r.count, "total": flt(r.total, 2)} for r in order_types],
		"top_items": [
			{"item_name": r.item_name, "total_qty": flt(r.total_qty), "total_amount": flt(r.total_amount, 2)}
			for r in top_items
		],
		"revenue_by_branch": [{"branch": r.branch, "total": flt(r.total, 2)} for r in revenue_by_branch],
		"sales_by_course": [{"course": r.course, "total": flt(r.total, 2)} for r in sales_by_course],
	}


@frappe.whitelist()
@branch_scoped
def get_recent_transactions(branch=None, limit=10):
	branch = _branch(branch)
	filters = {"docstatus": ["in", [0, 1]]}
	if branch:
		filters["branch"] = branch
	invoices = frappe.get_list(
		"POS Invoice",
		filters=filters,
		fields=[
			"name",
			"customer",
			"posting_date",
			"posting_time",
			"grand_total",
			"status",
			"docstatus",
			"order_type",
			"restaurant_table",
			"owner as cashier",
		],
		order_by="creation desc",
		limit_page_length=min(int(limit or 10), 100),
	)
	for inv in invoices:
		if inv.docstatus == 0:
			inv["status"] = "Open order"
		inv["order_type"] = inv.get("order_type") or "Dine In"
	return invoices


@frappe.whitelist()
@branch_scoped
def get_module_records(doctype, branch=None):
	"""Records of one doctype for the dashboard's setup pages.

	Uses frappe.get_list so the caller's own read permission applies; this used to be
	get_all, which let any logged-in user read any doctype.
	"""
	if not frappe.db.exists("DocType", doctype):
		return []

	filters = {}
	branch = _branch(branch)
	if branch:
		meta = frappe.get_meta(doctype)
		if meta.has_field("branch"):
			filters["branch"] = branch
		elif meta.has_field("custom_branch"):
			filters["custom_branch"] = branch

	records = frappe.get_list(doctype, filters=filters, fields=["*"], limit_page_length=0)
	if doctype == "User":
		for r in records:
			r["roles"] = frappe.get_all("Has Role", filters={"parent": r.name, "parenttype": "User"}, fields=["role"])
	return records
