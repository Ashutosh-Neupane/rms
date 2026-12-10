"""Report access for the /trevo Settings > Report access page and the reports menu."""

import frappe
from frappe import _
from frappe.utils import cint

from trevo.trevo.report_api.utils import OWNER_ROLES, report_access


@frappe.whitelist(methods=["GET"])
def get_my_report_access():
	"""What the signed-in user may open; the reports menu hides the rest."""
	return report_access()


@frappe.whitelist(methods=["GET"])
def get_report_access_settings():
	s = frappe.get_cached_doc("Trevo Report Access")
	return {
		"managers_see_sales": cint(s.managers_see_sales),
		"managers_see_financial": cint(s.managers_see_financial),
		"can_edit": frappe.session.user == "Administrator" or bool(OWNER_ROLES & set(frappe.get_roles())),
	}


@frappe.whitelist(methods=["POST"])
def save_report_access_settings(managers_see_sales, managers_see_financial):
	if frappe.session.user != "Administrator" and not (OWNER_ROLES & set(frappe.get_roles())):
		frappe.throw(_("Only the owner can change who sees reports."), frappe.PermissionError)
	s = frappe.get_doc("Trevo Report Access")
	s.managers_see_sales = cint(managers_see_sales)
	s.managers_see_financial = cint(managers_see_financial)
	s.save(ignore_permissions=True)
	return get_report_access_settings()
