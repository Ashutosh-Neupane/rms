import unittest
from types import SimpleNamespace

from trevo.trevo.api.trevo_refunds import allocate_original_payment_refund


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
