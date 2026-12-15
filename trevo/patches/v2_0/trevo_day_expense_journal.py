"""Costs saved before they were posted to the books get their Journal Entry now.

Safe to run again: only costs without a journal entry are touched. A cost that cannot be
posted (for example no Cash account yet) is logged and left as it is; the Profit page still
shows it, and saving it again later posts it.
"""

import frappe


def execute():
	frappe.reload_doc("trevo", "doctype", "trevo_day_expense")
	for name in frappe.get_all("Trevo Day Expense", filters={"journal_entry": ["is", "not set"]}, pluck="name"):
		frappe.db.savepoint("day_cost")
		try:
			doc = frappe.get_doc("Trevo Day Expense", name)
			doc.flags.ignore_permissions = True
			doc.save()
		except Exception:
			frappe.db.rollback(save_point="day_cost")
			frappe.log_error(title=f"Day cost {name} not posted to the books")
