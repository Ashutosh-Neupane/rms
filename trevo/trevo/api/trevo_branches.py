"""Add a branch in one step.

A branch that can take orders and money needs, besides the Branch itself: a cost center and a warehouse (so its
sales, costs and stock stay apart in the books), a room and tables, a menu, a Trevo Restaurant, and a billing
counter (POS Profile). Making these by hand in Desk is the technician's job; here the manager types a name and the
number of tables, and everything is copied from an existing branch of the same company.

No kitchen is made: a cafe serves from the counter (cakes, drinks, bottles need no kitchen ticket, see
trevo_counter_items). A branch that cooks gets its kitchen in Settings, Kitchens & printers.
"""

import re

import frappe
from frappe import _
from frappe.utils import cint

ADD_BRANCH_ROLES = {"System Manager", "Trevo Admin"}
MAX_TABLES = 100
NAME_MAX = 60


def _check_owner():
	if frappe.session.user != "Administrator" and not (ADD_BRANCH_ROLES & set(frappe.get_roles())):
		frappe.throw(_("Only the owner can add a branch."), frappe.PermissionError)


def _clean_name(name):
	name = re.sub(r"\s+", " ", name.strip()) if isinstance(name, str) else ""
	if not name or len(name) > NAME_MAX or not re.fullmatch(r"[\w .&'-]+", name):
		frappe.throw(_("Give the branch a short name (letters, numbers, spaces), up to {0} letters.").format(NAME_MAX))
	return name


def _next_prefix(name, taken):
	"""A bill number prefix from the initials of the name ("Lakeside Cafe" -> "LC-"), made unique."""
	words = re.findall(r"[A-Za-z0-9]+", name)
	base = ("".join(w[0] for w in words[:3]) or "BR").upper()
	candidate, n = f"{base}-", 1
	while candidate in taken:
		n += 1
		candidate = f"{base}{n}-"
	return candidate


def _source(copy_from):
	"""The branch to copy: the one asked for, else the oldest that has a billing counter."""
	if copy_from:
		rest = frappe.db.get_value("Trevo Restaurant", {"branch": copy_from}, "name")
	else:
		rest = frappe.db.get_value("Trevo Restaurant", {}, "name", order_by="creation asc")
	if not rest:
		frappe.throw(_("There is no branch to copy yet. Run the setup wizard first."))
	rest = frappe.get_doc("Trevo Restaurant", rest)
	profile = frappe.db.get_value("POS Profile", {"branch": rest.branch, "disabled": 0})
	if not profile:
		frappe.throw(_("Branch {0} has no billing counter to copy.").format(rest.branch))
	return rest, frappe.get_doc("POS Profile", profile)


def _abbr(company_name, taken):
	words = re.findall(r"[A-Za-z0-9]+", company_name)
	base = ("".join(w[0] for w in words[:4]) or "CO").upper()
	abbr, n = base, 1
	while abbr in taken:
		n += 1
		abbr = f"{base}{n}"
	return abbr


def _make_company(company_name, pan, source_company):
	"""A cafe with its own PAN is its own taxpayer: its own company, so its books, VAT and tax-office registers are apart.
	Same currency and country as the source, a standard chart of accounts, and the Nepal 13% VAT template."""
	if frappe.db.exists("Company", company_name):
		frappe.throw(_("A company called {0} already exists. Use another name, or add the branch to it without a new PAN.").format(company_name))
	src = frappe.get_cached_doc("Company", source_company)
	abbr = _abbr(company_name, set(frappe.get_all("Company", pluck="abbr")))
	frappe.get_doc(
		{
			"doctype": "Company",
			"company_name": company_name,
			"abbr": abbr,
			"default_currency": src.default_currency,
			"country": src.country,
			"create_chart_of_accounts_based_on": "Standard Template",
			"chart_of_accounts": "Standard",
			"tax_id": pan,
		}
	).insert(ignore_permissions=True)
	return company_name, abbr


def _vat_template(company, abbr, source_template):
	"""VAT for a new company: the same rate and the same way (included in the price, or added on top) as the
	source cafe. ERPNext already makes a "Nepal Tax" template for a new Nepal company (added on top, not default),
	so that one is changed to match instead of making a second one."""
	rate, included = 13, 1
	if source_template:
		row = frappe.get_all(
			"Sales Taxes and Charges",
			filters={"parent": source_template},
			fields=["rate", "included_in_print_rate"],
			order_by="idx",
			limit=1,
		)
		if row:
			rate, included = row[0].rate, row[0].included_in_print_rate
	account = frappe.db.get_value("Account", {"company": company, "account_name": "VAT", "is_group": 0})
	if not account:
		parent = frappe.db.get_value("Account", {"company": company, "account_name": "Duties and Taxes", "is_group": 1})
		account = frappe.get_doc(
			{"doctype": "Account", "account_name": "VAT", "company": company, "parent_account": parent, "account_type": "Tax", "tax_rate": rate}
		).insert(ignore_permissions=True).name
	name = frappe.db.get_value("Sales Taxes and Charges Template", {"title": "Nepal Tax", "company": company})
	doc = frappe.get_doc("Sales Taxes and Charges Template", name) if name else frappe.new_doc("Sales Taxes and Charges Template")
	if not name:
		doc.title, doc.company = "Nepal Tax", company
	doc.set("taxes", [])
	doc.append(
		"taxes",
		{
			"charge_type": "On Net Total",
			"account_head": account,
			"description": f"VAT @ {rate}",
			"rate": rate,
			"included_in_print_rate": included,
		},
	)
	doc.disabled, doc.is_default = 0, 1
	doc.save(ignore_permissions=True)
	return doc.name


def _make_bank_account(company, abbr):
	"""A new company has no bank account: card and wallet money must not be booked as cash, so make one."""
	parent = frappe.db.get_value("Account", {"company": company, "account_name": "Bank Accounts", "is_group": 1}) or frappe.db.get_value(
		"Account", {"company": company, "account_name": "Current Assets", "is_group": 1}
	)
	if not parent:
		return None
	return (
		frappe.get_doc(
			{"doctype": "Account", "account_name": "Bank Account", "company": company, "parent_account": parent, "account_type": "Bank", "is_group": 0}
		)
		.insert(ignore_permissions=True)
		.name
	)


def _payment_accounts(company, abbr):
	"""Each way to pay needs an account in the new company: cash to Cash, the others to a bank account (else Cash)."""
	cash = frappe.db.get_value("Account", {"company": company, "account_type": "Cash", "is_group": 0})
	bank = frappe.db.get_value("Account", {"company": company, "account_type": "Bank", "is_group": 0}) or _make_bank_account(company, abbr) or cash
	for mode in frappe.get_all("Mode of Payment", filters={"enabled": 1}, pluck="name"):
		doc = frappe.get_doc("Mode of Payment", mode)
		if any(r.company == company for r in doc.accounts):
			continue
		doc.append("accounts", {"company": company, "default_account": cash if doc.type == "Cash" else bank})
		doc.save(ignore_permissions=True)


@frappe.whitelist(methods=["POST"])
def add_branch(branch_name, tables=6, copy_from=None, invoice_prefix=None, address=None, tax_id=None, own_company=0, company_name=None):
	"""Make a whole branch: Branch, cost center, warehouse, room, tables, menu, restaurant and billing counter.

	Copies the settings (company, taxes, ways to pay, print formats, roles allowed to bill, menu) of `copy_from`,
	or of the oldest branch. The menu is a copy, so prices can differ per branch afterwards. Everything is made
	in one transaction: if one step fails, nothing is left half made."""
	_check_owner()
	name = _clean_name(branch_name)
	tables = cint(tables)
	if not 0 <= tables <= MAX_TABLES:
		frappe.throw(_("Tables: use a number from 0 to {0}.").format(MAX_TABLES))
	if frappe.db.exists("Branch", name) or frappe.db.exists("Trevo Restaurant", name):
		frappe.throw(_("A branch called {0} already exists.").format(name))

	src_rest, src_profile = _source(copy_from)
	company = src_rest.company
	abbr = frappe.get_cached_value("Company", company, "abbr")
	tax_template = src_rest.get("default_tax_template")
	new_company = cint(own_company)
	if new_company:
		pan = (tax_id or "").strip()
		if not re.fullmatch(r"\d{9}", pan):
			frappe.throw(_("A cafe with its own company needs its own 9-digit PAN."))
		if pan == (frappe.db.get_value("Company", company, "tax_id") or ""):
			frappe.throw(_("That PAN is the one of {0}. Leave 'own PAN' off to keep one company.").format(company))
		company, abbr = _make_company((company_name or name).strip(), pan, company)
		# the VAT the first cafe really uses (its own template only counts while it is switched on)
		from trevo.trevo.api.trevo_tax import resolve_tax_template

		tax_template = _vat_template(company, abbr, resolve_tax_template(src_rest.name))
		_payment_accounts(company, abbr)
	taken = set(frappe.get_all("Trevo Restaurant", pluck="invoice_series_prefix"))
	prefix = (invoice_prefix or "").strip() or _next_prefix(name, taken)
	if prefix in taken:
		frappe.throw(_("The bill prefix {0} is used by another branch.").format(prefix))

	src_branch = frappe.get_doc("Branch", src_rest.branch)
	frappe.get_doc(
		{
			"doctype": "Branch",
			"branch": name,
			"user": [{"user": frappe.session.user}],
			"custom_no_taxes": src_branch.get("custom_no_taxes") or 0,
		}
	).insert(ignore_permissions=True)

	# books: its own cost center and warehouse, under the same parents as the source's
	main_cc = frappe.get_cached_value("Company", company, "cost_center") if new_company else src_profile.cost_center
	cost_center = f"{name} - {abbr}"
	frappe.get_doc(
		{
			"doctype": "Cost Center",
			"cost_center_name": name,
			"company": company,
			"parent_cost_center": frappe.db.get_value("Cost Center", main_cc, "parent_cost_center"),
			"is_group": 0,
		}
	).insert(ignore_permissions=True)
	warehouse = frappe.get_doc(
		{
			"doctype": "Warehouse",
			"warehouse_name": name,
			"company": company,
			"parent_warehouse": f"All Warehouses - {abbr}"
			if new_company
			else frappe.db.get_value("Warehouse", src_profile.warehouse, "parent_warehouse"),
		}
	).insert(ignore_permissions=True)

	room = frappe.get_doc(
		{"doctype": "Trevo Room", "__newname": f"{name} Main"[:140], "branch": name, "room_type": "AC"}
	).insert(ignore_permissions=True)

	menu_name = f"{name} Menu"[:140]
	menu = frappe.copy_doc(frappe.get_doc("Trevo Menu", src_rest.active_menu))
	menu.branch = name
	menu.__newname = menu_name
	menu.insert(ignore_permissions=True)

	restaurant = frappe.get_doc(
		{
			"doctype": "Trevo Restaurant",
			"__newname": name,
			"company": company,
			"branch": name,
			"invoice_series_prefix": prefix,
			"aggregator_series_prefix": src_rest.aggregator_series_prefix or "AGG-",
			"default_tax_template": tax_template,
			"default_room": room.name,
			"active_menu": menu.name,
			"custom_public_menu": src_rest.get("custom_public_menu") or 0,
			"address": address or None,
		}
	)
	restaurant.insert(ignore_permissions=True)

	profile = frappe.copy_doc(src_profile)
	profile.update(
		{
			"__newname": name,
			"name": name,
			"branch": name,
			"restaurant": restaurant.name,
			"warehouse": warehouse.name,
			"cost_center": cost_center,
			"write_off_cost_center": cost_center,
			"disabled": 0,
			# a new branch can give a discount at payment from day one; the manager can turn it off
			"custom_enable_discount": 1,
		}
	)
	# not the default counter: a user can be the default of one counter only, and the owner has one already
	if new_company:
		profile.update(
			{
				"company": company,
				"income_account": f"Sales - {abbr}",
				"expense_account": f"Cost of Goods Sold - {abbr}",
				"write_off_account": f"Write Off - {abbr}",
				"taxes_and_charges": tax_template,
			}
		)
		profile.set("payments", [{"mode_of_payment": r.mode_of_payment, "default": r.default} for r in src_profile.payments])
	profile.set("applicable_for_users", [{"user": frappe.session.user, "default": 0}])
	profile.insert(ignore_permissions=True)

	for i in range(1, tables + 1):
		frappe.get_doc(
			{
				"doctype": "Trevo Table",
				"__newname": f"{name} T{i}"[:140],
				"restaurant": restaurant.name,
				"restaurant_room": room.name,
				"branch": name,
				"no_of_seats": 4,
			}
		).insert(ignore_permissions=True)

	if address or (tax_id and not new_company):
		from trevo.trevo.api import trevo_restaurant_details

		trevo_restaurant_details.save_details(name, address or "", tax_id or "")

	return {
		"branch": name,
		"cost_center": cost_center,
		"warehouse": warehouse.name,
		"counter": profile.name,
		"menu": menu.name,
		"tables": tables,
		"invoice_prefix": prefix,
		"copied_from": src_rest.branch,
		"company": company,
		"own_company": new_company,
		"kitchens": 0,
	}
