"""Till count difference at close goes to the books. Rolled back:

cd sites && ../env/bin/python -W ignore -m trevo.trevo.api.test_trevo_accounts <site>
"""

import sys
import unittest
from types import SimpleNamespace

import frappe
from frappe.utils import today

from trevo.trevo.api import trevo_closing


class TestCountDifference(unittest.TestCase):
	def setUp(self):
		self.commit, frappe.db.commit = frappe.db.commit, lambda *a, **k: None
		frappe.set_user("Administrator")
		frappe.db.savepoint("t")

	def tearDown(self):
		frappe.db.rollback()
		frappe.db.commit = self.commit
		frappe.clear_cache()

	def _closing(self, rows):
		profile = frappe.get_all("POS Profile", filters={"disabled": 0}, fields=["name", "company"], order_by="creation", limit=1)[0]
		return SimpleNamespace(
			name="TEST-CLOSE",
			pos_profile=profile.name,
			company=profile.company,
			posting_date=today(),
			payment_reconciliation=[SimpleNamespace(mode_of_payment=m, difference=d) for m, d in rows],
		), profile

	def _entries(self, closing):
		je = frappe.get_all("Journal Entry", filters={"user_remark": ["like", "%TEST-CLOSE%"], "docstatus": 1}, pluck="name")
		return je, [frappe.get_doc("Journal Entry", j) for j in je]

	def test_short_cash_is_booked_to_the_write_off_account(self):
		closing, profile = self._closing([("Cash", -50)])
		write_off = frappe.db.get_value("POS Profile", profile.name, "write_off_account")
		if not write_off:
			self.skipTest("the counter has no write-off account")
		trevo_closing._post_count_difference(closing)
		names, docs = self._entries(closing)
		self.assertEqual(len(names), 1)
		je = docs[0]
		self.assertEqual(je.total_debit, 50)
		self.assertEqual(je.total_credit, 50)
		debit = [a for a in je.accounts if a.debit_in_account_currency][0]
		self.assertEqual(debit.account, write_off)

	def test_over_cash_is_booked_the_other_way(self):
		closing, profile = self._closing([("Cash", 10)])
		write_off = frappe.db.get_value("POS Profile", profile.name, "write_off_account")
		if not write_off:
			self.skipTest("the counter has no write-off account")
		trevo_closing._post_count_difference(closing)
		_names, docs = self._entries(closing)
		credit = [a for a in docs[0].accounts if a.credit_in_account_currency][0]
		self.assertEqual(credit.account, write_off)
		self.assertEqual(docs[0].total_debit, 10)

	def test_no_difference_writes_nothing(self):
		closing, _p = self._closing([("Cash", 0)])
		trevo_closing._post_count_difference(closing)
		self.assertEqual(self._entries(closing)[0], [])


if __name__ == "__main__":
	frappe.init(site=sys.argv[1])
	frappe.connect()
	unittest.main(argv=["x"])
