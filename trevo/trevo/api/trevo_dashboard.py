import frappe
from trevo.trevo.api.trevo_setup import branch_scoped
from trevo.trevo.api.trevo_business_day import business_day_start

from frappe.utils import get_datetime, add_to_date, today

from trevo.trevo.report_api.utils import current_business_date

from trevo.trevo.api.trevo_closing import SUPERVISOR_ROLES
from trevo.trevo.api.trevo_setup import check_branch
from trevo.trevo.api.trevo_stock import low_stock


@frappe.whitelist(methods=["GET"])
@branch_scoped
def get_dashboard_stats(branch=None):
	cache_key = f"trevo_dashboard_stats:{branch}"
	cached = frappe.cache().get_value(cache_key)
	if cached:
		return cached

	if branch:
		result = frappe.db.sql(
			"""
			SELECT
				COUNT(CASE WHEN b.`is_return` = 0 THEN b.`name` END) AS total_invoices,
				ROUND(SUM(b.`grand_total`), 2) AS grand_total
			FROM `tabPOS Invoice` b
			LEFT JOIN `tabTrevo Report Settings` rs ON (rs.`branch` = %(branch)s)
			WHERE
				b.`branch` = %(branch)s
				AND b.`docstatus` = 1
				AND (
					((rs.`hours` IS NULL OR rs.`hours` = 0) AND b.`posting_date` = %(today)s)
					OR (rs.`hours` > 0 AND TIMESTAMP(b.`posting_date`, b.`posting_time`) < TIMESTAMP(DATE_ADD(%(today)s, INTERVAL 1 DAY), CONCAT(LPAD(rs.`hours`, 2, '0'), ':00:00')) AND TIMESTAMP(b.`posting_date`, b.`posting_time`) >= TIMESTAMP(%(today)s, CONCAT(LPAD(rs.`hours`, 2, '0'), ':00:00')))
					OR (rs.`branch` IS NULL AND b.`posting_date` = %(today)s)
				)
			""",
			{"branch": branch, "today": current_business_date(branch)},
			as_dict=True,
		)[0]
	else:
		result = frappe.db.sql(
			"""
			SELECT
				COUNT(CASE WHEN b.`is_return` = 0 THEN b.`name` END) AS total_invoices,
				ROUND(SUM(b.`grand_total`), 2) AS grand_total
			FROM `tabPOS Invoice` b
			LEFT JOIN `tabTrevo Report Settings` rs ON (rs.`branch` IS NULL)
			WHERE
				b.`docstatus` = 1
				AND (
					((rs.`hours` IS NULL OR rs.`hours` = 0) AND b.`posting_date` = %(today)s)
					OR (rs.`hours` > 0 AND TIMESTAMP(b.`posting_date`, b.`posting_time`) < TIMESTAMP(DATE_ADD(%(today)s, INTERVAL 1 DAY), CONCAT(LPAD(rs.`hours`, 2, '0'), ':00:00')) AND TIMESTAMP(b.`posting_date`, b.`posting_time`) >= TIMESTAMP(%(today)s, CONCAT(LPAD(rs.`hours`, 2, '0'), ':00:00')))
					OR (rs.`branch` IS NULL AND b.`posting_date` = %(today)s)
				)
			""",
			{"today": current_business_date()},
			as_dict=True,
		)[0]

	grand_total = result.grand_total or 0
	total_invoices = result.total_invoices or 0
	avg_order_value = round(grand_total / total_invoices, 2) if total_invoices else 0

	if branch:
		occupied_count = frappe.db.count("Trevo Table", {"branch": branch, "occupied": 1})
		total_count = frappe.db.count("Trevo Table", {"branch": branch})
	else:
		occupied_count = frappe.db.count("Trevo Table", {"occupied": 1})
		total_count = frappe.db.count("Trevo Table", {})

	result_dict = {
		"todays_sales": grand_total,
		"orders_today": total_invoices,
		"avg_order_value": avg_order_value,
		"active_tables": occupied_count,
		"total_tables": total_count,
	}

	frappe.cache().set_value(cache_key, result_dict, expires_in_sec=30)
	return result_dict


BILLING_ROLES = {"Trevo Cashier", "Trevo Manager", "Trevo Admin", "System Manager"}
DESK_ROLES = {"Trevo Manager", "Trevo Admin", "System Manager"}
KITCHEN_ROLES = {"Trevo Manager", "Trevo Admin", "System Manager", "Trevo Kitchen"}


def _user_roles():
	user = frappe.session.user
	roles = set(frappe.get_roles(user))
	if user == "Administrator":
		roles |= BILLING_ROLES | KITCHEN_ROLES | DESK_ROLES
	return roles


def _branch_filter(branches):
	"""Filter dict fragment limiting a `branch` field to the scoped branches."""
	return {"branch": ["in", branches or [""]]} if branches is not None else {}


@frappe.whitelist(methods=["GET"])
def get_needs_attention(branch=None):
	"""Things going wrong right now that *this user* can fix, each with an action to fix it.

	Item: {type, message, severity, reference, references, action: {kind, label, target, references}}
	"""
	user = frappe.session.user
	branches = check_branch(branch)
	cache_key = f"trevo_dashboard_needs_attention:{user}:{branch}"
	cached = frappe.cache().get_value(cache_key)
	if cached:
		return cached

	roles = _user_roles()
	items = []

	def add(type_, message, severity, references, kind, label, target):
		items.append({
			"type": type_,
			"message": message,
			"severity": severity,
			"reference": references[0] if len(references) == 1 else None,
			"references": references,
			"action": {"kind": kind, "label": label, "target": target, "references": references},
		})

	# Unpaid orders: billing roles only.
	if BILLING_ROLES & roles and frappe.has_permission("POS Invoice", "write"):
		threshold = add_to_date(get_datetime(), minutes=-15)
		pending = frappe.get_list(
			"POS Invoice",
			filters={
				"docstatus": 0,
				"creation": ["between", [today(), threshold]],
				**_branch_filter(branches),
			},
			pluck="name",
			limit_page_length=200,
		)
		if pending:
			add(
				"pending_payment",
				f"{len(pending)} order(s) pending payment for over 15 minutes",
				"high", pending, "orders", "Review orders", "/orders",
			)

	# Tables held for a long time: anyone who can see tables (waiters included).
	# We query occupied POS Invoices directly — Trevo Table.latest_invoice_time is
	# a time-of-day field, not a datetime, so comparing it against a datetime
	# threshold always fires wrongly. The POS Invoice creation is the reliable clock.
	if frappe.has_permission("Trevo Table", "read"):
		attention_threshold = add_to_date(get_datetime(), minutes=-60)
		long_invoices = frappe.get_all(
			"POS Invoice",
			filters={
				"docstatus": 0,
				"restaurant_table": ["is", "set"],
				"creation": ["<", attention_threshold],
				**_branch_filter(branches),
			},
			pluck="restaurant_table",
			ignore_permissions=True,
			limit_page_length=200,
		)
		# Deduplicate; keep only tables still occupied
		tables = list({t for t in long_invoices if t})
		if tables:
			add(
				"table_occupied_long",
				f"{len(tables)} table{'s' if len(tables) != 1 else ''} occupied for over 60 minutes",
				"medium", tables, "tables", "See tables", "/tables",
			)

	# KOT errors: kitchen and managers.
	if KITCHEN_ROLES & roles and frappe.has_permission("Trevo KOT Error Log", "read"):
		kot_errors = frappe.get_list(
			"Trevo KOT Error Log",
			filters={"creation": [">", add_to_date(get_datetime(), minutes=-60)], **_branch_filter(branches)},
			pluck="name",
			limit_page_length=200,
		)
		if kot_errors:
			if DESK_ROLES & roles:
				kind, label, target = "desk", "Open error log", "/desk/trevo-kot-error-log"
			else:
				kind, label, target = "kitchen", "Open kitchen screen", "/kitchen"
			add(
				"kot_errors",
				f"{len(kot_errors)} KOT generation issue(s) in the last hour",
				"high", kot_errors, kind, label, target,
			)

	# Sessions left open from an earlier day: the session owner, or someone allowed to close it.
	stale = frappe.get_all(
		"POS Opening Entry",
		filters={"status": "Open", "docstatus": 1},
		fields=["name", "user", "pos_profile", "period_start_date"],
	)
	if stale:
		profile_branch = {
			p.name: p.branch
			for p in frappe.get_all("POS Profile", filters={"name": ["in", list({s.pos_profile for s in stale})]}, fields=["name", "branch"])
		}
		can_close_any = bool(SUPERVISOR_ROLES & roles) and frappe.has_permission("POS Closing Entry", "create")
		for s in stale:
			if branches is not None and profile_branch.get(s.pos_profile) not in branches:
				continue
			if get_datetime(s.period_start_date) >= business_day_start(profile_branch.get(s.pos_profile)):
				continue
			mine = s.user == user
			if not (mine or can_close_any):
				continue
			who = "Your POS session" if mine else f"{s.user}'s POS session"
			add(
				"unclosed_pos_session",
				f"{who} ({s.pos_profile}) was left open from a previous day",
				"high", [s.name], "close_session", "Close session", s.name,
			)

	# Ingredients running low: managers, who can buy or recount them.
	if "Trevo Manager" in roles:
		low = low_stock(branches)
		if low:
			add(
				"low_stock",
				f"{len(low)} ingredient(s) running low: {', '.join(low[:3])}{'…' if len(low) > 3 else ''}",
				"medium", low, "stock", "Open stock", "/trevo/stock?low=1",
			)

	frappe.cache().set_value(cache_key, items, expires_in_sec=30)
	return items


def _business_day_bounds(branch):
	rs_hours = frappe.db.get_value("Trevo Report Settings", {"branch": branch}, "hours") if branch else None
	now = get_datetime()
	if rs_hours:
		cutoff_today = get_datetime(f"{today()} {str(rs_hours).zfill(2)}:00:00")
		if now < cutoff_today:
			start = add_to_date(cutoff_today, days=-1)
			end = cutoff_today
		else:
			start = cutoff_today
			end = add_to_date(cutoff_today, days=1)
	else:
		start = get_datetime(f"{today()} 00:00:00")
		end = add_to_date(start, days=1)
	return start, end


@frappe.whitelist(methods=["GET"])
@branch_scoped
def get_shift_metrics(branch=None):
	cache_key = f"trevo_dashboard_shift_metrics:{branch}"
	cached = frappe.cache().get_value(cache_key)
	if cached:
		return cached

	start, end = _business_day_bounds(branch)

	conditions = "b.`docstatus` = 1 AND TIMESTAMP(b.`posting_date`, b.`posting_time`) >= %(start)s AND TIMESTAMP(b.`posting_date`, b.`posting_time`) < %(end)s"
	params = {"start": start, "end": end}
	if branch:
		conditions += " AND b.`branch` = %(branch)s"
		params["branch"] = branch

	row = frappe.db.sql(
		f"""
		SELECT
			COUNT(CASE WHEN b.`is_return` = 0 THEN b.`name` END) AS invoice_count,
			ROUND(SUM(b.`grand_total`), 2) AS sales,
			SUM(CASE WHEN b.`is_return` = 0 THEN b.`no_of_pax` END) AS covers
		FROM `tabPOS Invoice` b
		WHERE {conditions}
		""",
		params,
		as_dict=True,
	)[0]

	sales = row.sales or 0
	covers = row.covers or 0
	avg_per_cover = round(sales / covers, 2) if covers else 0

	kot_conditions = "k.`start_time_prep` IS NOT NULL AND k.`start_time_serv` IS NOT NULL AND k.`creation` BETWEEN %(start)s AND %(end)s"
	kot_params = {"start": start, "end": end}
	if branch:
		kot_conditions += " AND k.`branch` = %(branch)s"
		kot_params["branch"] = branch

	ticket_row = frappe.db.sql(
		f"""
		SELECT AVG(TIMESTAMPDIFF(MINUTE, k.`start_time_prep`, k.`start_time_serv`)) AS avg_ticket_minutes
		FROM `tabTrevo KOT` k
		WHERE {kot_conditions}
		""",
		kot_params,
		as_dict=True,
	)[0]

	result = {
		"sales": sales,
		"covers": covers,
		"avg_per_cover": avg_per_cover,
		"avg_ticket_minutes": round(ticket_row.avg_ticket_minutes, 1) if ticket_row.avg_ticket_minutes else None,
	}

	frappe.cache().set_value(cache_key, result, expires_in_sec=60)
	return result


@frappe.whitelist(methods=["GET"])
@branch_scoped
def get_baseline(branch=None, weeks=6):
	weekday = get_datetime().weekday()
	hour = get_datetime().hour
	cache_key = f"trevo_dashboard_baseline:{branch}:{weekday}:{hour}"
	cached = frappe.cache().get_value(cache_key)
	if cached:
		return cached

	conditions = """
		b.`docstatus` = 1
		AND WEEKDAY(b.`posting_date`) = %(weekday)s
		AND HOUR(b.`posting_time`) BETWEEN %(hour_low)s AND %(hour_high)s
		AND b.`posting_date` >= DATE_SUB(%(today)s, INTERVAL %(weeks)s WEEK)
		AND b.`posting_date` < %(today)s
	"""
	params = {
		"weekday": weekday,
		"hour_low": max(hour - 1, 0),
		"hour_high": min(hour + 1, 23),
		"weeks": weeks,
		"today": today(),
	}
	if branch:
		conditions += " AND b.`branch` = %(branch)s"
		params["branch"] = branch

	rows = frappe.db.sql(
		f"""
		SELECT b.`posting_date` AS d, SUM(b.`grand_total`) AS sales, COUNT(CASE WHEN b.`is_return` = 0 THEN b.`name` END) AS covers
		FROM `tabPOS Invoice` b
		WHERE {conditions}
		GROUP BY b.`posting_date`
		ORDER BY b.`posting_date`
		""",
		params,
		as_dict=True,
	)

	sales_values = sorted([r.sales or 0 for r in rows])
	covers_values = sorted([r.covers or 0 for r in rows])

	def median(values):
		n = len(values)
		if not n:
			return 0
		mid = n // 2
		if n % 2:
			return values[mid]
		return round((values[mid - 1] + values[mid]) / 2, 2)

	result = {
		"sample_days": len(rows),
		"median_sales": median(sales_values),
		"median_covers": median(covers_values),
	}

	frappe.cache().set_value(cache_key, result, expires_in_sec=300)
	return result


@frappe.whitelist(methods=["GET"])
@branch_scoped
def get_floor_load(branch=None):
	if not frappe.has_permission("Trevo Table", "read"):
		frappe.throw(frappe._("Not permitted"), frappe.PermissionError)
	branches = check_branch(branch)
	cache_key = f"trevo_dashboard_floor_load:{frappe.session.user}:{branch}"
	cached = frappe.cache().get_value(cache_key)
	if cached:
		return cached

	conditions = "t.`occupied` = 1 AND i.`waiter` IS NOT NULL AND i.`waiter` != ''"
	params = {}
	if branches is not None:
		if not branches:
			return []
		conditions += " AND t.`branch` IN %(branches)s"
		params["branches"] = tuple(branches)

	rows = frappe.db.sql(
		f"""
		SELECT i.`waiter` AS waiter, COUNT(DISTINCT t.`name`) AS table_count
		FROM `tabTrevo Table` t
		JOIN `tabPOS Invoice` i ON (
			i.`restaurant_table` = t.`name`
			AND i.`docstatus` = 0
			AND i.`creation` = (
				SELECT MAX(i2.`creation`) FROM `tabPOS Invoice` i2
				WHERE i2.`restaurant_table` = t.`name` AND i2.`docstatus` = 0
			)
		)
		WHERE {conditions}
		GROUP BY i.`waiter`
		ORDER BY table_count DESC
		""",
		params,
		as_dict=True,
	)

	frappe.cache().set_value(cache_key, rows, expires_in_sec=30)
	return rows


@frappe.whitelist(methods=["GET"])
@branch_scoped
def get_table_orders(branch=None):
	"""Open order summary per occupied table: {table: {invoice, amount, pax, waiter, billed, since}}.

	Accessible to all Trevo staff (cashiers, waiters, managers) — the data is
	already filtered to the requesting user's branch by check_branch().
	"""
	_TREVO_TABLE_ORDER_ROLES = {"Trevo Cashier", "Trevo Captain", "Trevo Manager", "Trevo Admin", "System Manager", "Administrator"}
	user_roles = set(frappe.get_roles())
	if frappe.session.user != "Administrator" and not _TREVO_TABLE_ORDER_ROLES & user_roles:
		frappe.throw(frappe._("Not permitted"), frappe.PermissionError)

	branches = check_branch(branch)
	rows = frappe.get_list(
		"POS Invoice",
		filters={"docstatus": 0, "restaurant_table": ["is", "set"], **_branch_filter(branches)},
		fields=["name", "restaurant_table", "grand_total", "no_of_pax", "waiter", "invoice_printed", "custom_estimate_printed", "creation"],
		ignore_permissions=True,
		order_by="creation asc",
		limit_page_length=500,
	)
	out = {}
	for r in rows:  # ascending, so the newest order of a table wins
		out[r.restaurant_table] = {
			"invoice": r.name,
			"amount": r.grand_total or 0,
			"pax": r.no_of_pax or 0,
			"waiter": r.waiter,
			"waiter_name": _first_name(r.waiter),
			"billed": bool(r.invoice_printed or r.custom_estimate_printed),
			"since": str(r.creation),
		}
	return out


def _first_name(user):
	"""What the table card calls the waiter: a first name, never a login."""
	if not user:
		return None
	if user == "Administrator":
		return "Admin"
	return frappe.get_cached_value("User", user, "first_name") or user.split("@")[0]
