"""The Vue waiter app (/urypos) is replaced by the React waiter app (/pos/order).

Removes its Desk tile; /urypos links are redirected by hooks.website_redirects.
"""

import frappe


def execute():
	if frappe.db.exists("Custom HTML Block", "POS V1"):
		frappe.delete_doc("Custom HTML Block", "POS V1", ignore_permissions=True, force=True)
