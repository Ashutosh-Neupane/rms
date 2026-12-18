"""VAT for restaurant bills.

Before: each restaurant record held one fixed tax template, copied onto every new order, and a template
that was switched off was still used. Now an order uses the restaurant's template only while it is
switched on; otherwise the company's default template; otherwise no tax.

Managers choose the way VAT works in Settings > Tax: Off, Included in prices, or Added on top.
"""

import frappe
from frappe import _
from frappe.utils import cint, flt

DOCTYPE = "Sales Taxes and Charges Template"
MANAGER_ROLES = {"System Manager", "Trevo Admin", "Trevo Manager"}


def _enabled(name):
	return bool(name) and frappe.db.get_value(DOCTYPE, name, "disabled") == 0


def resolve_tax_template(restaurant):
	"""Template name to put on a new order, or None for no tax."""
	if not restaurant:
		return None
	template, company = frappe.db.get_value("Trevo Restaurant", restaurant, ["default_tax_template", "company"])
	if _enabled(template):
		return template
	return frappe.db.get_value(DOCTYPE, {"company": company, "is_default": 1, "disabled": 0}, "name")


def _check_manager():
	if frappe.session.user != "Administrator" and not (MANAGER_ROLES & set(frappe.get_roles())):
		frappe.throw(_("Only managers can change tax settings."), frappe.PermissionError)


def _first_restaurant():
	"""The oldest branch. Settings > Tax edits the company of this branch, never an own-PAN branch added later."""
	return frappe.db.get_value("Trevo Restaurant", {}, "name", order_by="creation asc")


def _company():
	restaurant = _first_restaurant()
	company = frappe.db.get_value("Trevo Restaurant", restaurant, "company") if restaurant else None
	return company or frappe.defaults.get_global_default("company")


@frappe.whitelist(methods=["GET"])
def get_tax_settings():
	_check_manager()
	name = resolve_tax_template(_first_restaurant())
	if not name:
		return {"mode": "off", "rate": 0, "template": None}
	row = frappe.get_doc(DOCTYPE, name).taxes[0] if frappe.get_doc(DOCTYPE, name).taxes else None
	if not row:
		return {"mode": "off", "rate": 0, "template": name}
	return {"mode": "included" if cint(row.included_in_print_rate) else "added", "rate": flt(row.rate), "template": name}


@frappe.whitelist(methods=["POST"])
def save_tax_settings(mode, rate=13):
	"""mode: off | included | added. Takes effect on new orders; bills already made keep their tax."""
	_check_manager()
	if mode not in ("off", "included", "added"):
		frappe.throw(_("Choose Off, Included in prices or Added on top."))
	rate = flt(rate)
	if mode != "off" and not (0 < rate <= 30):
		frappe.throw(_("Enter a VAT rate between 0 and 30."))
	company = _company()
	restaurants = frappe.get_all("Trevo Restaurant", filters={"company": company}, pluck="name")

	if mode == "off":
		for t in frappe.get_all(DOCTYPE, filters={"company": company}, pluck="name"):
			frappe.db.set_value(DOCTYPE, t, {"disabled": 1, "is_default": 0})
		for r in restaurants:
			frappe.db.set_value("Trevo Restaurant", r, "default_tax_template", None)
		return get_tax_settings()

	title = "Trevo VAT"
	name = frappe.db.get_value(DOCTYPE, {"title": title, "company": company}, "name")
	account = None
	for t in frappe.get_all(DOCTYPE, filters={"company": company}, pluck="name"):
		rows = frappe.get_doc(DOCTYPE, t).taxes
		if rows and not account:
			account = rows[0].account_head
	if not account:
		account = frappe.db.get_value("Account", {"company": company, "account_type": "Tax", "is_group": 0}, "name")
	if not account:
		frappe.throw(_("No tax account found. Ask your accountant to add a VAT account."))
	if name:
		doc = frappe.get_doc(DOCTYPE, name)
		doc.taxes = []
	else:
		doc = frappe.new_doc(DOCTYPE)
		doc.title, doc.company = title, company
	doc.append(
		"taxes",
		{
			"charge_type": "On Net Total",
			"account_head": account,
			"description": "VAT",
			"rate": rate,
			"included_in_print_rate": 1 if mode == "included" else 0,
		},
	)
	doc.disabled, doc.is_default = 0, 1
	doc.save(ignore_permissions=True)
	for t in frappe.get_all(DOCTYPE, filters={"company": company, "name": ["!=", doc.name]}, pluck="name"):
		frappe.db.set_value(DOCTYPE, t, {"disabled": 1, "is_default": 0})
	for r in restaurants:
		frappe.db.set_value("Trevo Restaurant", r, "default_tax_template", doc.name)
	return get_tax_settings()
