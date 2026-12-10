"""Managers keep seeing sales and financial reports until the owner changes Report access."""

import frappe


def execute():
	frappe.reload_doc("trevo", "doctype", "trevo_report_access")
	s = frappe.get_single("Trevo Report Access")
	if s.managers_see_sales is None or s.managers_see_sales == "":
		s.managers_see_sales = 1
		s.managers_see_financial = 1
		s.save(ignore_permissions=True)
