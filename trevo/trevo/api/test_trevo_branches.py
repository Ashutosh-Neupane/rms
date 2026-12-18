"""Add branch: one company with another cost center, or a new company for a different PAN.
Everything is rolled back, so it can run on a live-like site:

cd sites && ../env/bin/python -W ignore -m trevo.trevo.api.test_trevo_branches <site>
"""

import sys
import unittest

import frappe

from trevo.trevo.api import trevo_branches


class TestAddBranch(unittest.TestCase):
	def setUp(self):
		self.commit, frappe.db.commit = frappe.db.commit, lambda *a, **k: None
		frappe.set_user("Administrator")
		frappe.db.savepoint("t")

	def tearDown(self):
		frappe.set_user("Administrator")
		frappe.db.rollback()
		frappe.db.commit = self.commit
		frappe.clear_cache()

	def _first(self):
		return frappe.get_all("Trevo Restaurant", fields=["name", "company", "branch"], order_by="creation", limit=1)[0]

	def test_same_company_gets_a_cost_center_and_keeps_the_pan(self):
		first = self._first()
		pan = frappe.db.get_value("Company", first.company, "tax_id")
		out = trevo_branches.add_branch("Zz Same Co Branch", tables=2)
		self.assertEqual(frappe.db.get_value("Trevo Restaurant", "Zz Same Co Branch", "company"), first.company)
		self.assertEqual(frappe.db.get_value("POS Profile", out["counter"], "company"), first.company)
		self.assertTrue(frappe.db.exists("Cost Center", {"company": first.company, "cost_center_name": "Zz Same Co Branch"}))
		self.assertEqual(frappe.db.get_value("Company", first.company, "tax_id"), pan)

	def test_own_pan_makes_its_own_company_with_books_tax_and_counter(self):
		first = self._first()
		out = trevo_branches.add_branch("Zz Own Pan Cafe", tables=2, tax_id="987654321", own_company=1, company_name="Zz Own Pan Pvt Ltd")
		company = out["company"]
		self.assertEqual(company, "Zz Own Pan Pvt Ltd")
		self.assertNotEqual(company, first.company)
		self.assertEqual(frappe.db.get_value("Company", company, "tax_id"), "987654321")
		abbr = frappe.db.get_value("Company", company, "abbr")
		# the old company keeps its PAN
		self.assertNotEqual(frappe.db.get_value("Company", first.company, "tax_id"), "987654321")
		# the counter bills into the new company's own accounts, cost center and warehouse
		profile = frappe.get_doc("POS Profile", out["counter"])
		self.assertEqual(profile.company, company)
		self.assertEqual(frappe.db.get_value("Cost Center", profile.cost_center, "company"), company)
		self.assertEqual(frappe.db.get_value("Warehouse", profile.warehouse, "company"), company)
		self.assertEqual(frappe.db.get_value("Account", profile.income_account, "company"), company)
		self.assertTrue(profile.income_account.endswith(abbr))
		# VAT 13% template of the new company, used by the restaurant
		tax = frappe.db.get_value("Trevo Restaurant", "Zz Own Pan Cafe", "default_tax_template")
		self.assertEqual(frappe.db.get_value("Sales Taxes and Charges Template", tax, "company"), company)
		rows = frappe.get_all("Sales Taxes and Charges", filters={"parent": tax}, fields=["rate", "account_head", "included_in_print_rate"])
		from trevo.trevo.api.trevo_tax import resolve_tax_template

		src = resolve_tax_template(first.name)  # the VAT the first cafe really uses
		src_row = frappe.get_all("Sales Taxes and Charges", filters={"parent": src}, fields=["rate", "included_in_print_rate"])[0]
		self.assertEqual(rows[0].rate, src_row.rate)
		self.assertEqual(rows[0].included_in_print_rate, src_row.included_in_print_rate, "VAT works the same way as in the first cafe")
		self.assertEqual(frappe.db.get_value("Sales Taxes and Charges Template", tax, "is_default"), 1)
		self.assertEqual(frappe.db.get_value("Account", rows[0].account_head, "company"), company)
		# every payment mode of the counter has an account in the new company
		for p in profile.payments:
			accounts = frappe.get_all("Mode of Payment Account", filters={"parent": p.mode_of_payment, "company": company})
			self.assertTrue(accounts, f"{p.mode_of_payment} has an account in {company}")
		self.assertEqual(frappe.db.count("Trevo Table", {"branch": "Zz Own Pan Cafe"}), 2)

	def test_own_pan_must_be_nine_digits_and_different(self):
		first = self._first()
		with self.assertRaises(frappe.ValidationError):
			trevo_branches.add_branch("Zz Bad Pan", own_company=1, tax_id="12")
		same = frappe.db.get_value("Company", first.company, "tax_id") or ""
		if len(same) == 9 and same.isdigit():
			with self.assertRaises(frappe.ValidationError):
				trevo_branches.add_branch("Zz Same Pan", own_company=1, tax_id=same)

	def test_new_branch_can_give_a_discount_even_when_the_copied_counter_cannot(self):
		first = self._first()
		src = frappe.db.get_value("POS Profile", {"branch": first.branch, "disabled": 0})
		frappe.db.set_value("POS Profile", src, "custom_enable_discount", 0)
		out = trevo_branches.add_branch("Zz Discount Cafe", tables=1)
		self.assertEqual(int(frappe.db.get_value("POS Profile", out["counter"], "custom_enable_discount")), 1)
		# the manager can still turn it off
		frappe.db.set_value("POS Profile", out["counter"], "custom_enable_discount", 0)
		self.assertEqual(int(frappe.db.get_value("POS Profile", out["counter"], "custom_enable_discount")), 0)

	def test_a_company_name_that_exists_is_refused(self):
		first = self._first()
		with self.assertRaises(frappe.ValidationError):
			trevo_branches.add_branch("Zz Dup Co", own_company=1, tax_id="123123123", company_name=first.company)


if __name__ == "__main__":
	frappe.init(site=sys.argv[1])
	frappe.connect()
	unittest.main(argv=["x"])
