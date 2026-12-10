"""The address and PAN printed on bills.

They belong to ERPNext records (an Address for the company, and the Company's tax id), not to the
Branch, so the settings page goes through here.
"""

import re

import frappe
from frappe import _

MANAGING_ROLES = {"Trevo Manager", "Trevo Admin", "System Manager"}
PAN_PATTERN = re.compile(r"^\d{9}$")


def _restaurant(branch):
	if not MANAGING_ROLES & set(frappe.get_roles()):
		frappe.throw(_("Only a manager can change restaurant details."), frappe.PermissionError)
	restaurant = frappe.db.get_value(
		"Trevo Restaurant", {"branch": branch}, ["name", "company", "address"], as_dict=True
	)
	if not restaurant:
		frappe.throw(_("This branch has no restaurant set up yet."))
	return restaurant


@frappe.whitelist()
def get_details(branch):
	restaurant = _restaurant(branch)
	address = ""
	if restaurant.address:
		row = frappe.db.get_value("Address", restaurant.address, ["address_line1", "city"], as_dict=True)
		if row:
			address = ", ".join(part for part in (row.address_line1, row.city) if part)
	return {"address": address, "pan": frappe.db.get_value("Company", restaurant.company, "tax_id") or ""}


@frappe.whitelist(methods=["POST"])
def save_details(branch, address=None, pan=None):
	restaurant = _restaurant(branch)
	address = (address or "").strip()
	pan = (pan or "").strip()

	current_pan = frappe.db.get_value("Company", restaurant.company, "tax_id") or ""
	if pan != current_pan:
		if pan and not PAN_PATTERN.match(pan):
			frappe.throw(_("PAN must be 9 digits."))
		frappe.db.set_value("Company", restaurant.company, "tax_id", pan or None)

	if address and address != get_details(branch)["address"]:
		_save_address(branch, restaurant, address)
	return get_details(branch)


def _save_address(branch, restaurant, text):
	if restaurant.address and frappe.db.exists("Address", restaurant.address):
		doc = frappe.get_doc("Address", restaurant.address)
	else:
		doc = frappe.new_doc("Address")
		doc.address_title = restaurant.name
		doc.address_type = "Billing"
		doc.country = frappe.db.get_value("Company", restaurant.company, "country") or "Nepal"
		doc.is_your_company_address = 1
		doc.append("links", {"link_doctype": "Company", "link_name": restaurant.company})
	# One free-text box on screen, so the whole text is the first line.
	doc.address_line1 = text
	doc.city = ""
	doc.flags.ignore_mandatory = True
	doc.save(ignore_permissions=True)

	frappe.db.set_value("Trevo Restaurant", restaurant.name, "address", doc.name)
	# New bills take their address from the billing counter.
	for profile in frappe.get_all("POS Profile", filters={"branch": branch}, pluck="name"):
		frappe.db.set_value("POS Profile", profile, "company_address", doc.name)
