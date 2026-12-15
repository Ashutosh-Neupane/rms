"""Day costs go into the books as Journal Entries. Everything is rolled back, so it can run on a live-like site:

cd sites && ../env/bin/python -m trevo.trevo.api.test_trevo_pnl <site>
"""

import sys
import unittest
from unittest.mock import patch

import frappe
from frappe.utils import flt, today

from trevo.trevo.api import trevo_pnl
from trevo.trevo.doctype.trevo_day_expense import trevo_day_expense as tde


class TestDayCostsInTheBooks(unittest.TestCase):
	def setUp(self):
		self.commit, frappe.db.commit = frappe.db.commit, lambda *a, **k: None
		frappe.set_user("Administrator")
		frappe.db.savepoint("t")
		self.branch = frappe.db.get_value("POS Profile", {"disabled": 0, "branch": ["is", "set"]}, "branch")
		self.company = tde.company_for(self.branch)
		self.abbr = frappe.get_cached_value("Company", self.company, "abbr")

	def tearDown(self):
		frappe.set_user("Administrator")
		frappe.db.rollback()
		frappe.db.commit = self.commit
		frappe.clear_cache()

	def lines(self, entry):
		return sorted(
			(r.account, flt(r.debit), flt(r.credit))
			for r in frappe.get_all("GL Entry", filters={"voucher_no": entry, "is_cancelled": 0}, fields=["account", "debit", "credit"])
		)

	def add(self, title="Gas cylinder", amount=1850, kind="Electricity, gas, water"):
		name = trevo_pnl.add_expense(title, amount, today(), self.branch, kind)
		return frappe.get_doc("Trevo Day Expense", name)

	def test_a_cost_is_a_journal_entry_in_the_right_account(self):
		cost = self.add()
		self.assertTrue(cost.journal_entry)
		self.assertEqual(frappe.db.get_value("Journal Entry", cost.journal_entry, "docstatus"), 1)
		cash = frappe.get_cached_value("Company", self.company, "default_cash_account")
		self.assertEqual(
			self.lines(cost.journal_entry),
			sorted([(f"Utility Expenses - {self.abbr}", 1850.0, 0.0), (cash, 0.0, 1850.0)]),
		)

	def test_each_kind_has_its_own_account(self):
		for kind, account in tde.KIND_ACCOUNTS.items():
			cost = self.add(title=kind, amount=10, kind=kind)
			self.assertEqual(cost.expense_account, f"{account} - {self.abbr}")

	def test_the_profit_page_and_the_books_agree(self):
		cost = self.add(amount=5000, kind="Rent")
		row = [e for e in trevo_pnl.get_profit(today(), today(), self.branch)["expenses"] if e.name == cost.name][0]
		self.assertEqual(row.journal_entry, cost.journal_entry)
		self.assertEqual(flt(row.amount), flt(frappe.db.get_value("Journal Entry", cost.journal_entry, "total_debit")))

	def test_removing_a_cost_cancels_its_entry_and_keeps_it_as_history(self):
		cost = self.add()
		trevo_pnl.remove_expense(cost.name)
		self.assertFalse(frappe.db.exists("Trevo Day Expense", cost.name))
		self.assertEqual(frappe.db.get_value("Journal Entry", cost.journal_entry, "docstatus"), 2)
		self.assertEqual(self.lines(cost.journal_entry), [])

	def test_changing_the_amount_makes_the_entry_again(self):
		cost = self.add(amount=1000)
		old = cost.journal_entry
		cost.amount = 1200
		cost.save()
		self.assertNotEqual(cost.journal_entry, old)
		self.assertEqual(frappe.db.get_value("Journal Entry", old, "docstatus"), 2)
		self.assertEqual(flt(frappe.db.get_value("Journal Entry", cost.journal_entry, "total_debit")), 1200)

	def test_saving_without_a_change_does_not_post_again(self):
		cost = self.add()
		old = cost.journal_entry
		cost.save()
		self.assertEqual(cost.journal_entry, old)
		self.assertEqual(frappe.db.count("Journal Entry", {"user_remark": ["like", f"%{cost.name}%"]}), 1)

	def test_no_cash_account_means_nothing_is_saved(self):
		"""The error reaches the caller, so Frappe rolls back the whole request: no cost without its entry."""
		real_get_value = frappe.db.get_value

		def no_cash(doctype, *a, **k):
			return None if doctype == "Mode of Payment Account" else real_get_value(doctype, *a, **k)

		before = frappe.db.count("Trevo Day Expense")
		frappe.db.set_value("Company", self.company, "default_cash_account", None)
		frappe.clear_document_cache("Company", self.company)
		frappe.db.savepoint("request")
		with patch.object(frappe.db, "get_value", side_effect=no_cash):
			with self.assertRaisesRegex(frappe.ValidationError, "Cash account"):
				self.add()
		frappe.db.rollback(save_point="request")  # what Frappe does with a failed request
		self.assertEqual(frappe.db.count("Trevo Day Expense"), before)
		frappe.clear_document_cache("Company", self.company)

	def test_a_wrong_account_is_refused(self):
		cash = frappe.get_cached_value("Company", self.company, "default_cash_account")
		with self.assertRaises(frappe.ValidationError):
			frappe.get_doc(
				{"doctype": "Trevo Day Expense", "title": "x", "amount": 5, "expense_date": today(), "branch": self.branch, "expense_account": cash}
			).insert()

	def test_zero_or_negative_amount_is_refused(self):
		for amount in (0, -5):
			with self.assertRaises(frappe.ValidationError):
				self.add(amount=amount)

	def test_a_waiter_cannot_add_a_cost(self):
		with patch("frappe.get_roles", return_value=["Trevo Captain"]):
			frappe.set_user("Guest")
			with self.assertRaises(frappe.PermissionError):
				trevo_pnl.add_expense("x", 5, today(), self.branch)

	def test_the_upgrade_step_posts_old_costs_once(self):
		from trevo.patches.v2_0 import trevo_day_expense_journal

		old = frappe.get_doc(
			{"doctype": "Trevo Day Expense", "title": "Old rent", "kind": "Rent", "amount": 700, "expense_date": today(), "branch": self.branch}
		)
		old.db_insert()  # as saved before this change: no journal entry
		trevo_day_expense_journal.execute()
		first = frappe.db.get_value("Trevo Day Expense", old.name, "journal_entry")
		self.assertTrue(first)
		trevo_day_expense_journal.execute()  # again: nothing new
		self.assertEqual(frappe.db.get_value("Trevo Day Expense", old.name, "journal_entry"), first)


if __name__ == "__main__":
	frappe.init(site=sys.argv[1], sites_path=".")
	frappe.connect()
	result = unittest.main(argv=[sys.argv[0]], exit=False, verbosity=1).result
	frappe.destroy()
	sys.exit(0 if result.wasSuccessful() else 1)
