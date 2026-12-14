"""Training copy only: give the company a bank account so the Fonepay payment mode can be switched on. Safe to run twice."""
import frappe

frappe.init("trevo-e2e.localhost", sites_path=".")
frappe.connect()
company = frappe.db.get_value("Company", {}, "name", order_by="creation asc")
if not frappe.db.exists("Account", {"company": company, "account_type": "Bank", "is_group": 0}):
    parent = frappe.db.get_value("Account", {"company": company, "is_group": 1, "account_type": "Bank"}, "name") or frappe.db.get_value(
        "Account", {"company": company, "account_name": "Bank Accounts"}, "name"
    )
    frappe.get_doc(
        {"doctype": "Account", "account_name": "Training Bank", "company": company, "parent_account": parent, "account_type": "Bank", "is_group": 0}
    ).insert(ignore_permissions=True)
frappe.db.commit()
