"""Business day for restaurants that stay open past midnight.

"The day ends at 3 am" means a sale at 1 am still belongs to the evening before. The hour is kept in
Trevo Report Settings (per branch), the same value the sales reports and dashboard already use.
Hour 0 is ERPNext's normal calendar day.
"""

import frappe
from frappe import _
from frappe.utils import add_days, add_to_date, cint, get_datetime, now_datetime

MAX_DAY_END_HOUR = 6
MANAGING_ROLES = {"Trevo Manager", "Trevo Admin", "System Manager"}


def day_end_hour(branch):
	if not branch:
		return 0
	return cint(frappe.db.get_value("Trevo Report Settings", {"branch": branch}, "hours"))


def business_date(moment, hour):
	return add_to_date(get_datetime(moment), hours=-hour).date()


def business_day_start(branch, moment=None):
	"""When the current business day of this branch began."""
	hour = day_end_hour(branch)
	day = business_date(moment or now_datetime(), hour)
	return add_to_date(get_datetime(f"{day} 00:00:00"), hours=hour)


def _profile_branch(pos_profile):
	return frappe.db.get_value("POS Profile", pos_profile, "branch")


@frappe.whitelist()
def get_day_start(pos_profile):
	"""A session opened before this moment is from an earlier business day."""
	return str(business_day_start(_profile_branch(pos_profile)))


class TrevoPOSInvoice:
	"""ERPNext refuses orders once the calendar date changes. Let a late-night restaurant keep
	selling on the same session until its own day end."""

	def validate_pos_opening_entry(self):
		hour = day_end_hour(_profile_branch(self.pos_profile))
		if hour and not self.set_posting_time:
			open_sessions = frappe.get_all(
				"POS Opening Entry",
				filters={"pos_profile": self.pos_profile, "status": "Open", "docstatus": 1},
				pluck="period_start_date",
			)
			if len(open_sessions) == 1 and business_date(open_sessions[0], hour) == business_date(
				now_datetime(), hour
			):
				return
		super().validate_pos_opening_entry()


def _require_manager():
	if not MANAGING_ROLES & set(frappe.get_roles()):
		frappe.throw(_("Only a manager can change when the day ends."), frappe.PermissionError)


@frappe.whitelist()
def get_day_end_settings():
	_require_manager()
	branches = frappe.get_all("Branch", pluck="name", order_by="name asc")
	return [{"branch": branch, "hour": day_end_hour(branch)} for branch in branches]


@frappe.whitelist(methods=["POST"])
def set_day_end_hour(branch, hour):
	_require_manager()
	hour = cint(hour)
	if not 0 <= hour <= MAX_DAY_END_HOUR:
		frappe.throw(_("Choose a time between midnight and {0} am.").format(MAX_DAY_END_HOUR))
	if not frappe.db.exists("Branch", branch):
		frappe.throw(_("Branch not found."))

	name = frappe.db.get_value("Trevo Report Settings", {"branch": branch})
	if name:
		settings = frappe.get_doc("Trevo Report Settings", name)
	else:
		settings = frappe.new_doc("Trevo Report Settings")
		settings.branch = branch
		settings.buying_price_list = (
			frappe.db.get_single_value("Buying Settings", "buying_price_list") or "Standard Buying"
		)
	settings.extended_hours = 1 if hour else 0
	settings.hours = hour
	# extended_hours is marked required, which a plain "off" would fail.
	settings.flags.ignore_mandatory = True
	settings.save(ignore_permissions=True)
	return get_day_end_settings()
