"""The guest nobody has to type in."""

import frappe

WALK_IN = "Walk-in Customer"


def get_walk_in_customer(pos_profile):
	"""The billing counter's default customer, or a shared walk-in record."""
	customer = frappe.get_cached_value("POS Profile", pos_profile, "customer")
	if customer:
		return customer
	if existing := frappe.db.get_value("Customer", {"customer_name": WALK_IN}):
		return existing

	doc = frappe.new_doc("Customer")
	doc.customer_name = WALK_IN
	doc.customer_type = "Individual"
	doc.customer_group = frappe.db.get_single_value("Selling Settings", "customer_group") or frappe.db.get_value(
		"Customer Group", {"is_group": 0}
	)
	doc.territory = frappe.db.get_single_value("Selling Settings", "territory") or frappe.db.get_value(
		"Territory", {"is_group": 0}
	)
	# Waiters may not create customers by hand; this one record is the app's own.
	doc.flags.ignore_mandatory = True
	doc.insert(ignore_permissions=True)
	return doc.name
