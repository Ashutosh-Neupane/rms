import unittest
from types import SimpleNamespace

import frappe

from trevo.trevo.api.trevo_refunds import REASON_MAX_LENGTH, allocate_original_payment_refund, clean_reason


class TestRefundPaymentAllocation(unittest.TestCase):
	def test_mixed_payment_refund_preserves_proportions_and_total(self):
		payments = [
			SimpleNamespace(mode_of_payment="Cash", amount=70),
			SimpleNamespace(mode_of_payment="Fonepay", amount=30),
		]

		result = allocate_original_payment_refund(33.33, payments)

		self.assertEqual([row["amount"] for row in result], [-23.33, -10.0])
		self.assertEqual(sum(row["amount"] for row in result), -33.33)

	def test_last_payment_row_absorbs_rounding_remainder(self):
		payments = [
			SimpleNamespace(mode_of_payment="Cash", amount=1),
			SimpleNamespace(mode_of_payment="Fonepay", amount=1),
			SimpleNamespace(mode_of_payment="Card", amount=1),
		]

		result = allocate_original_payment_refund(0.01, payments)

		self.assertEqual(sum(row["amount"] for row in result), -0.01)

	def test_unpaid_payment_rows_are_not_used(self):
		payments = [
			SimpleNamespace(mode_of_payment="Cash", amount=0),
			SimpleNamespace(mode_of_payment="Fonepay", amount=20),
		]

		result = allocate_original_payment_refund(5, payments)

		self.assertEqual(len(result), 1)
		self.assertEqual(result[0]["payment"].mode_of_payment, "Fonepay")
		self.assertEqual(result[0]["amount"], -5)


if __name__ == "__main__":
	unittest.main()


class TestRefundReason(unittest.TestCase):
	def test_reason_is_trimmed(self):
		self.assertEqual(clean_reason("  wrong dish  "), "wrong dish")

	def test_empty_reason_is_refused(self):
		for empty in (None, "", "   "):
			with self.assertRaises(frappe.ValidationError):
				clean_reason(empty)

	def test_reason_of_exactly_the_limit_is_accepted(self):
		self.assertEqual(len(clean_reason("x" * REASON_MAX_LENGTH)), REASON_MAX_LENGTH)

	def test_reason_over_the_limit_is_refused(self):
		# the Sales Invoice made at closing holds 140 characters; longer would block it
		self.assertEqual(REASON_MAX_LENGTH, 140)
		with self.assertRaises(frappe.ValidationError):
			clean_reason("x" * (REASON_MAX_LENGTH + 1))
