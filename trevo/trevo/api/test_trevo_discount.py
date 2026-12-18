"""The discount at payment: a percentage or a flat amount (Rs). These check the server's rules in make_invoice
(profile switch, role, negative and not-a-number values, the amount rounded to 2 decimals). The full payment
with a discount on a real bill is in e2e/tests/discount.spec.ts. Everything is rolled back:

cd sites && ../env/bin/python -W ignore -m trevo.trevo.api.test_trevo_discount <site>
"""

import sys
import unittest

import frappe

from trevo.trevo.doctype.trevo_order import trevo_order


class TestDiscountRules(unittest.TestCase):
	def setUp(self):
		self.commit, frappe.db.commit = frappe.db.commit, lambda *a, **k: None
		frappe.set_user("Administrator")
		frappe.db.savepoint("t")
		self.profile = frappe.db.get_value("POS Profile", {"disabled": 0})
		frappe.db.set_value("POS Profile", self.profile, "custom_enable_discount", 1)

	def tearDown(self):
		frappe.set_user("Administrator")
		frappe.db.rollback()
		frappe.db.commit = self.commit
		frappe.clear_cache()

	def test_amount_is_kept_to_two_decimals(self):
		self.assertEqual(trevo_order._validate_discount_amount(50, self.profile), 50)
		self.assertEqual(trevo_order._validate_discount_amount("33.5", self.profile), 33.5)
		self.assertEqual(trevo_order._validate_discount_amount(12.3456, self.profile), 12.35)

	def test_no_amount_means_no_discount(self):
		for empty in (None, "", 0, "0"):
			self.assertEqual(trevo_order._validate_discount_amount(empty, self.profile), 0)

	def test_negative_amount_is_refused(self):
		with self.assertRaises(frappe.ValidationError):
			trevo_order._validate_discount_amount(-5, self.profile)

	def test_not_a_number_is_refused(self):
		for bad in ("nan", "inf", "-inf"):
			with self.assertRaises(frappe.ValidationError):
				trevo_order._validate_discount_amount(bad, self.profile)

	def test_amount_needs_the_profile_switch(self):
		frappe.db.set_value("POS Profile", self.profile, "custom_enable_discount", 0)
		with self.assertRaises(frappe.PermissionError):
			trevo_order._validate_discount_amount(50, self.profile)
		# the percent discount follows the same switch
		with self.assertRaises(frappe.PermissionError):
			trevo_order._validate_additional_discount(10, self.profile)
		# and no discount asks for nothing
		self.assertEqual(trevo_order._validate_discount_amount(0, self.profile), 0)

	def test_amount_needs_a_role_that_may_discount(self):
		frappe.set_user("Guest")
		with self.assertRaises(frappe.PermissionError):
			trevo_order._validate_discount_amount(50, self.profile)
		with self.assertRaises(frappe.PermissionError):
			trevo_order._validate_additional_discount(10, self.profile)

	def test_percent_over_100_is_still_refused(self):
		with self.assertRaises(frappe.ValidationError):
			trevo_order._validate_additional_discount(101, self.profile)
		self.assertEqual(trevo_order._validate_additional_discount(100, self.profile), 100)

	def test_one_kind_only(self):
		with self.assertRaises(frappe.ValidationError):
			trevo_order.make_invoice(
				customer="", payments=[{"mode_of_payment": "Cash", "amount": 1}], cashier="Administrator",
				pos_profile=self.profile, owner="Administrator", additionalDiscount=10, additionalDiscountAmount=50,
				invoice="NO-SUCH-BILL",
			)


if __name__ == "__main__":
	frappe.init(site=sys.argv[1])
	frappe.connect()
	unittest.main(argv=["x"])
