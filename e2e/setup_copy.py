import frappe, json, secrets
from frappe.utils.password import update_password
frappe.init(site="trevo-e2e.localhost"); frappe.connect()
assert frappe.conf.db_name == "_trevo_e2e"
frappe.set_user("Administrator"); frappe.flags.mute_emails = True
frappe.db.set_single_value("CBMS Setting", "base_url", "http://127.0.0.1:9")
co = frappe.db.get_value("POS Profile", "Nepal Street", "company")
bank = frappe.db.get_value("Account", {"company": co, "account_type": "Bank", "is_group": 0}) or frappe.db.get_value("Account", {"company": co, "account_type": "Cash", "is_group": 0})
if not frappe.db.exists("Mode of Payment", "QA QR"):
    frappe.get_doc({"doctype": "Mode of Payment", "mode_of_payment": "QA QR", "type": "Bank", "accounts": [{"company": co, "default_account": bank}]}).insert()
out = {}
for key, email, role in [("cashier","cashier@example.com",None),("waiter","qa.waiter@example.com","Trevo Captain"),("manager","qa.manager@example.com","Trevo Manager"),("kitchen","qa.kitchen@example.com","Trevo Captain")]:
    if role and not frappe.db.exists("User", email):
        frappe.get_doc({"doctype":"User","email":email,"first_name":"QA "+key.title(),"send_welcome_email":0,"user_type":"System User","roles":[{"role":role}]}).insert(ignore_permissions=True)
        p = frappe.get_doc("POS Profile","Nepal Street"); p.append("applicable_for_users",{"user":email,"default":1}); p.save(ignore_permissions=True)
        b = frappe.get_doc("Branch","Nepal Street"); b.append("user",{"user":email}); b.save(ignore_permissions=True)
    pw = secrets.token_urlsafe(14); update_password(email, pw); out[key] = {"usr":email,"pwd":pw}
p = frappe.get_doc("POS Profile","Nepal Street")
if "QA QR" not in [r.mode_of_payment for r in p.payments]: p.append("payments",{"mode_of_payment":"QA QR"})
p.custom_enable_discount = 1; p.save()
# Start from a free floor: an order left open on the real site must not sit on the tests' tables (copy only).
for name in frappe.get_all("POS Invoice", filters={"docstatus": 0}, pluck="name"):
    frappe.delete_doc("POS Invoice", name, force=True, ignore_permissions=True)
frappe.db.set_value("Trevo Table", {"occupied": 1}, "occupied", 0)
# Guest QR ordering for the tests: the Nepal Street profile on, with the usual rules (copy only).
cust = frappe.db.get_value("Customer", {"disabled": 0}, "name")
frappe.db.set_value("Trevo Self Ordering Profile", "Nepal Street QR", {"enabled": 1, "enable_qr_table_ordering": 1, "default_customer": cust,
    "require_open_table": 1, "guest_order_check": "First order of a table", "waiting_minutes": 15, "max_dishes_per_order": 30, "max_order_amount": 0})
frappe.db.commit(); print(json.dumps(out))
