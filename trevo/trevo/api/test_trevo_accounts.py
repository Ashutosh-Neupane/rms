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


class TestReportsAndProfit(unittest.TestCase):
	"""Pay later, points and discounts: each shows under its own name, never as a cash discount."""

	def setUp(self):
		from trevo.trevo.hooks.trevo_sales_invoice import ensure_custom_fields

		ensure_custom_fields()  # idempotent; a column change commits, so do it before the savepoint
		self.commit, frappe.db.commit = frappe.db.commit, lambda *a, **k: None
		frappe.set_user("Administrator")
		frappe.db.savepoint("t")
		self.profile = frappe.get_all("POS Profile", filters={"disabled": 0}, fields=["name", "company", "branch"], order_by="creation", limit=1)[0]

	def tearDown(self):
		frappe.db.rollback()
		frappe.db.commit = self.commit
		frappe.clear_cache()

	def _bill(self, **values):
		bill = frappe.get_doc({"doctype": "POS Invoice", "pos_profile": self.profile.name, "company": self.profile.company})
		bill.name = frappe.generate_hash(length=10)
		bill.docstatus, bill.status = 1, values.pop("status", "Partly Paid")
		bill.posting_date, bill.posting_time = today(), "12:00:00"
		bill.branch = self.profile.branch
		for k, v in values.items():
			bill.set(k, v)
		bill.db_insert()
		return bill

	def test_pay_later_shows_as_on_account_and_not_as_a_discount(self):
		from trevo.trevo.report_api.sales import get_today_sales

		before = get_today_sales()
		self._bill(grand_total=1000, rounded_total=1000, net_total=885, paid_amount=700, outstanding_amount=300)
		after = get_today_sales()
		self.assertAlmostEqual(after["on_account"] - before["on_account"], 300, places=2)
		self.assertAlmostEqual(after["cash_discounts"] - before["cash_discounts"], 0, places=2)

	def test_points_show_as_points_and_not_as_a_discount(self):
		from trevo.trevo.report_api.sales import get_today_sales

		before = get_today_sales()
		self._bill(grand_total=500, rounded_total=500, net_total=442, paid_amount=450, loyalty_amount=50, status="Paid")
		after = get_today_sales()
		self.assertAlmostEqual(after["points_used"] - before["points_used"], 50, places=2)
		self.assertAlmostEqual(after["cash_discounts"] - before["cash_discounts"], 0, places=2)

	def test_points_come_off_the_profit(self):
		from trevo.trevo.api.trevo_pnl import get_profit

		before = get_profit(today(), today(), self.profile.branch)
		self._bill(grand_total=500, rounded_total=500, net_total=0, paid_amount=450, loyalty_amount=50, status="Paid")
		after = get_profit(today(), today(), self.profile.branch)
		self.assertAlmostEqual(after["points_used"] - before["points_used"], 50, places=2)
		self.assertAlmostEqual(before["profit"] - after["profit"], 50, places=2)
		self.assertIn("no_price", after)

	def test_the_invoice_keeps_the_discounts_given(self):
		from trevo.trevo.hooks.trevo_sales_invoice import DISCOUNT_FIELD, note_discounts_given

		self.assertTrue(frappe.get_meta("Sales Invoice").has_field(DISCOUNT_FIELD))
		a = self._bill(discount_amount=40)
		b = self._bill(discount_amount=2)
		merged = frappe.new_doc("Sales Invoice")
		for bill in (a, b, a):  # a bill with several items is counted once
			merged.append("items", {"item_code": "x", "pos_invoice": bill.name})
		note_discounts_given(merged)
		self.assertEqual(merged.get(DISCOUNT_FIELD), 42)
		own = frappe.new_doc("Sales Invoice")
		own.discount_amount = 7
		note_discounts_given(own)
		self.assertEqual(own.get(DISCOUNT_FIELD), 7)


if __name__ == "__main__":
	frappe.init(site=sys.argv[1])
	frappe.connect()
	unittest.main(argv=["x"])
