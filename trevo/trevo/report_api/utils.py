import frappe


OWNER_ROLES = {"System Manager", "Trevo Admin"}
MANAGER_ROLES = {"Trevo Manager"}


def report_access(user=None):
	"""Which report kinds the user may open: {"sales": bool, "financial": bool}.

	Owners (System Manager, Trevo Admin, Administrator) see everything. Managers see
	what Trevo Report Access allows. Nobody else sees reports.
	"""
	user = user or frappe.session.user
	roles = set(frappe.get_roles(user))
	if user == "Administrator" or OWNER_ROLES & roles:
		return {"sales": True, "financial": True}
	if not MANAGER_ROLES & roles:
		return {"sales": False, "financial": False}
	settings = frappe.get_cached_doc("Trevo Report Access")
	return {"sales": bool(settings.managers_see_sales), "financial": bool(settings.managers_see_financial)}


def require_manager(kind="sales"):
	"""Raise frappe.PermissionError unless the user may open reports of `kind`
	("sales" or "financial"). Every report_api endpoint must call this first —
	the frontend hides what the user cannot open, but that is not a security
	boundary on its own.
	"""
	if not report_access().get(kind):
		frappe.throw(
			frappe._("You do not have permission to access this report."),
			frappe.PermissionError,
		)


def current_business_date(branch=None):
	"""The business day that is open right now. A branch that stays open past midnight (Trevo Report Settings
	hours, for example 3) is still on yesterday's day at 1 am. Uses the site clock, not the database clock."""
	from trevo.trevo.api.trevo_business_day import business_date, day_end_hour

	return business_date(frappe.utils.now_datetime(), day_end_hour(branch))


def named_guest(prefix="b"):
	"""SQL fragment: a bill that counts as a guest visit. A refund is not a visit, and the walk-in guest (no
	customer, the till's default customer, or the shared "Walk-in Customer" record, the same test as
	trevo_loyalty.is_walk_in) is not a regular guest: every unnamed bill carries it, so it would look like one
	person who comes back all day."""
	return (
		f"({prefix}.`is_return` = 0 AND IFNULL({prefix}.`customer`, '') != '' "
		f"AND NOT EXISTS (SELECT 1 FROM `tabPOS Profile` pp "
		f"WHERE pp.`name` = {prefix}.`pos_profile` AND pp.`customer` = {prefix}.`customer`) "
		f"AND NOT EXISTS (SELECT 1 FROM `tabCustomer` wc "
		f"WHERE wc.`name` = {prefix}.`customer` AND wc.`customer_name` = 'Walk-in Customer'))"
	)


def get_business_day_condition(date_expr=None, prefix="b"):
	"""(date_expr None means "today by the site clock": the database clock may run in another time zone.)

	Return a SQL fragment implementing Trevo's extended-business-day boundary
	logic, shared by every report that needs "today"/a single business day,
	or a per-row business day when grouped over a date range.

	Mirrors the logic already duplicated across the existing Query Reports
	(see e.g. today's_sales.json / daywise_sales.json): if Trevo Report
	Settings has extended_hours with hours > 0, the business day runs from
	`hours`:00:00 on the given date through `hours`:00:00 the next calendar
	day; otherwise it's the plain calendar date.

	`date_expr` is a raw SQL expression for "the date to check against" —
	pass a bind-param placeholder (e.g. "%(target_date)s") for a single-day
	report, or a column reference (e.g. "date_list.`date`") for a date-range
	report grouped per day. Defaults to CURDATE(). `prefix` is the POS
	Invoice table alias used in the caller's query (matches existing
	convention of aliasing tabPOS Invoice as `b`).
	"""
	date_expr = date_expr or f"'{frappe.utils.today()}'"
	# The business day runs from `hours`:00:00 up to, but not including, `hours`:00:00 the next morning, so
	# a bill rung exactly at the cut-off belongs to the new day only (it used to be counted in both days).
	# The first line only narrows the search: a bill of this business day is dated that day or the next, so the
	# database can use the posting_date index for each day instead of comparing every bill with every day
	# (a year of bills for one branch took 8 seconds without it).
	return f"""(
		{prefix}.`posting_date` BETWEEN {date_expr} AND DATE_ADD({date_expr}, INTERVAL 1 DAY)
		AND (
		((rs.`hours` IS NULL OR rs.`hours` = 0) AND {prefix}.`posting_date` = {date_expr})
		OR (rs.`hours` > 0 AND TIMESTAMP({prefix}.`posting_date`, {prefix}.`posting_time`)
			< TIMESTAMP(DATE_ADD({date_expr}, INTERVAL 1 DAY), CONCAT(LPAD(rs.`hours`, 2, '0'), ':00:00'))
			AND TIMESTAMP({prefix}.`posting_date`, {prefix}.`posting_time`)
			>= TIMESTAMP({date_expr}, CONCAT(LPAD(rs.`hours`, 2, '0'), ':00:00')))
		OR (rs.`branch` IS NULL AND {prefix}.`posting_date` = {date_expr})
		)
	)"""


def get_prior_business_day_condition(date_expr=None, prefix="c"):
	"""Return a SQL fragment for "this invoice's business day is strictly
	BEFORE date_expr" — used for lifetime-first-visit checks (e.g. Repeated
	Customers' "is this the customer's first visit ever" NOT EXISTS clause).

	This is the strict-inequality sibling of get_business_day_condition,
	not a string transform of it: the legacy Repeated Customers Query
	Report's equivalent inline SQL has a bug in its first OR-branch
	(`(rs.hours IS NULL OR rs.hours = 0) IS NULL AND ...` — comparing a
	boolean expression to NULL is always NULL/false, so that branch never
	matches for a non-extended-hours branch, silently making almost every
	visit look "new"). This helper fixes that rather than reproducing it.
	"""
	date_expr = date_expr or f"'{frappe.utils.today()}'"
	return f"""(
		((rs.`hours` IS NULL OR rs.`hours` = 0) AND {prefix}.`posting_date` < {date_expr})
		OR (rs.`hours` > 0 AND TIMESTAMP({prefix}.`posting_date`, {prefix}.`posting_time`)
			< TIMESTAMP({date_expr}, CONCAT(LPAD(rs.`hours`, 2, '0'), ':00:00')))
		OR (rs.`branch` IS NULL AND {prefix}.`posting_date` < {date_expr})
	)"""


def date_list_cte(start_param="start_date", end_param="end_date"):
	"""Return a derived-table SQL fragment ("date_list") enumerating every
	calendar date from start_param to end_param inclusive, so date-range
	reports can LEFT JOIN against it and get a row for every day even when
	no invoices exist that day. Mirrors the number-generator pattern already
	used in the existing Query Reports (e.g. daywise_sales.json); supports
	up to 999 days, well above validate_date_range's default 366-day cap.
	"""
	return f"""(
		SELECT %({start_param})s AS `date`
		UNION
		SELECT DATE_ADD(%({start_param})s, INTERVAL n DAY) AS `date`
		FROM (
			SELECT a.N + b.N * 10 + c.N * 100 + 1 AS n
			FROM (SELECT 0 AS N UNION SELECT 1 UNION SELECT 2 UNION SELECT 3 UNION SELECT 4 UNION SELECT 5 UNION SELECT 6 UNION SELECT 7 UNION SELECT 8 UNION SELECT 9) AS a
			CROSS JOIN (SELECT 0 AS N UNION SELECT 1 UNION SELECT 2 UNION SELECT 3 UNION SELECT 4 UNION SELECT 5 UNION SELECT 6 UNION SELECT 7 UNION SELECT 8 UNION SELECT 9) AS b
			CROSS JOIN (SELECT 0 AS N UNION SELECT 1 UNION SELECT 2 UNION SELECT 3 UNION SELECT 4 UNION SELECT 5 UNION SELECT 6 UNION SELECT 7 UNION SELECT 8 UNION SELECT 9) AS c
			ORDER BY n
		) AS nums
		WHERE DATE_ADD(%({start_param})s, INTERVAL n DAY) < %({end_param})s
		UNION
		SELECT %({end_param})s AS `date`
	) AS date_list"""


def get_business_day_range_condition(start_param="start_date", end_param="end_date", prefix="b"):
	"""Return a SQL fragment for "does this invoice's business day fall within
	[start_param, end_param]" — the range analogue of get_business_day_condition,
	for invoice-level detail reports (e.g. Daywise Invoices) that filter a
	range directly rather than grouping via date_list_cte's per-day rows.
	Same extended-hours semantics as get_business_day_condition.
	"""
	return f"""(
		((rs.`hours` IS NULL OR rs.`hours` = 0) AND {prefix}.`posting_date` BETWEEN %({start_param})s AND %({end_param})s)
		OR (rs.`hours` > 0 AND TIMESTAMP({prefix}.`posting_date`, {prefix}.`posting_time`)
			>= TIMESTAMP(%({start_param})s, CONCAT(LPAD(rs.`hours`, 2, '0'), ':00:00'))
			AND TIMESTAMP({prefix}.`posting_date`, {prefix}.`posting_time`)
			< TIMESTAMP(DATE_ADD(%({end_param})s, INTERVAL 1 DAY), CONCAT(LPAD(rs.`hours`, 2, '0'), ':00:00')))
		OR (rs.`branch` IS NULL AND {prefix}.`posting_date` BETWEEN %({start_param})s AND %({end_param})s)
	)"""


def report_settings_join(prefix="b", branch_param="branch"):
	"""Standard LEFT JOIN to Trevo Report Settings, matched on the same branch
	parameter as the caller's WHERE clause."""
	return f"LEFT JOIN `tabTrevo Report Settings` rs ON (rs.`branch` = %({branch_param})s)"


def validate_date_range(start_date, end_date, max_days=366):
	"""Shared validation for date-range report filters. Raises
	frappe.ValidationError on bad input so every report gets consistent
	error messages instead of a raw SQL failure."""
	if not start_date or not end_date:
		frappe.throw("Both start_date and end_date are required.")
	if frappe.utils.getdate(start_date) > frappe.utils.getdate(end_date):
		frappe.throw("start_date must not be after end_date.")
	if (frappe.utils.getdate(end_date) - frappe.utils.getdate(start_date)).days > max_days:
		frappe.throw(f"Date range cannot exceed {max_days} days.")
