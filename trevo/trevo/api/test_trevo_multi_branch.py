"""Several branches and companies: the books and the reports must stay with the branch they belong to.
Everything is rolled back, so it can run on a live-like site:

cd sites && ../env/bin/python -m trevo.trevo.api.test_trevo_multi_branch <site>
"""

import sys
import unittest
from unittest.mock import patch

import frappe
from frappe.utils import flt, today

from trevo.trevo.api import trevo_pnl, trevo_setup
from trevo.trevo.api import trevo_stock as ts
from trevo.trevo.hooks import trevo_pos_invoice
from trevo.trevo.report_api import ird


class TestMultiBranch(unittest.TestCase):
	def setUp(self):
		self.commit, frappe.db.commit = frappe.db.commit, lambda *a, **k: None
		frappe.set_user("Administrator")
		frappe.db.savepoint("t")

	def tearDown(self):
		frappe.set_user("Administrator")
		frappe.db.rollback()
		frappe.db.commit = self.commit
		frappe.clear_cache()

	# ---- who may see which branch

	def test_a_limited_user_gets_their_branch_and_nothing_else(self):
		with patch.object(trevo_setup, "permitted_branches", return_value=["Hotel A"]):
			self.assertEqual(trevo_setup.scope_branch(None), "Hotel A")
			self.assertEqual(trevo_setup.scope_branch("all"), "Hotel A")
			self.assertEqual(trevo_setup.scope_branch("Hotel A"), "Hotel A")
			with self.assertRaises(frappe.PermissionError):
				trevo_setup.scope_branch("Hotel B")

	def test_a_user_with_two_branches_must_pick_one(self):
		with patch.object(trevo_setup, "permitted_branches", return_value=["Hotel A", "Hotel B"]):
			with self.assertRaises(frappe.PermissionError):
				trevo_setup.scope_branch(None)
			self.assertEqual(trevo_setup.scope_branch("Hotel B"), "Hotel B")

	def test_an_unlimited_user_is_left_alone(self):
		with patch.object(trevo_setup, "permitted_branches", return_value=None):
			self.assertIsNone(trevo_setup.scope_branch(None))
			self.assertEqual(trevo_setup.scope_branch("all"), "all")
			self.assertEqual(trevo_setup.scope_branch("Hotel B"), "Hotel B")

	def test_reports_are_scoped_to_the_branch(self):
		seen = []
		with patch.object(trevo_setup, "permitted_branches", return_value=["Hotel A"]):
			for fn in (ird.get_sales_register, ird.get_vat_summary):
				self.assertTrue(hasattr(fn, "__wrapped__"), f"{fn.__name__} is not branch scoped")
			with patch.object(ird, "_sales_register", side_effect=lambda f, t, b: seen.append(b) or {}):
				ird.get_sales_register(today(), today())
				ird.get_sales_register(today(), today(), branch="Hotel A")
				with self.assertRaises(frappe.PermissionError):
					ird.get_sales_register(today(), today(), branch="Hotel B")
		self.assertEqual(seen, ["Hotel A", "Hotel A"])

	# ---- the tax office reports follow the branch's company

	def test_ird_company_is_the_branchs_company(self):
		profile = frappe.get_all("POS Profile", filters={"disabled": 0}, fields=["branch", "company"], limit=1)
		if not profile:
			self.skipTest("no billing counter")
		with patch.object(frappe.defaults, "get_user_default", return_value="Another Company"):
			self.assertEqual(ird._company(profile[0].branch), profile[0].company)
			self.assertEqual(ird._company(), "Another Company")

	# ---- VAT lines keep the branch's cost center

	def test_vat_line_takes_the_counters_cost_center(self):
		row = frappe._dict(cost_center="Main - X")
		other = frappe._dict(cost_center="Tax head office - X")
		blank = frappe._dict(cost_center=None)
		doc = frappe._dict(taxes=[row, other, blank], pos_profile="P", company="X")
		with patch.object(frappe.db, "get_value", return_value="Hotel A - X"), patch.object(
			frappe, "get_cached_value", return_value="Main - X"
		):
			trevo_pos_invoice.set_tax_cost_center(doc)
		self.assertEqual(row.cost_center, "Hotel A - X")
		self.assertEqual(blank.cost_center, "Hotel A - X")
		self.assertEqual(other.cost_center, "Tax head office - X", "a cost center chosen on purpose stays")

	# ---- a cost goes into the books of the branch's company

	def test_day_cost_is_booked_in_the_branchs_company(self):
		default = frappe.defaults.get_user_default("Company") or frappe.db.get_single_value("Global Defaults", "default_company")
		other = frappe.get_doc(
			{
				"doctype": "Company",
				"company_name": "MB Test Company",
				"abbr": "MBT",
				"default_currency": frappe.db.get_value("Company", default, "default_currency"),
				"country": frappe.db.get_value("Company", default, "country"),
				"create_chart_of_accounts_based_on": "Standard Template",
				"chart_of_accounts": "Standard",
			}
		).insert(ignore_permissions=True)
		from trevo.trevo.doctype.trevo_day_expense import trevo_day_expense as de

		with patch.object(de, "company_for", return_value=other.name), patch.object(de, "_cost_center", return_value=other.cost_center):
			cost = frappe.get_doc(
				{"doctype": "Trevo Day Expense", "title": "Gas", "amount": 100, "expense_date": today(), "kind": "Other", "branch": None}
			)
			cost.branch = frappe.db.get_value("Branch", {}, "name")
			cost.insert(ignore_permissions=True)
		self.assertEqual(cost.company, other.name)
		self.assertEqual(frappe.db.get_value("Journal Entry", cost.journal_entry, "company"), other.name)
		accounts = {r.account for r in frappe.get_doc("Journal Entry", cost.journal_entry).accounts}
		self.assertTrue(all(a.endswith("- MBT") for a in accounts), accounts)

	# ---- stock bought for a branch is booked to the branch

	def test_purchase_lines_carry_the_branch_cost_center(self):
		counter = frappe.get_all(
			"POS Profile",
			filters={"disabled": 0, "warehouse": ["is", "set"]},
			fields=["name", "branch", "warehouse", "company", "expense_account", "cost_center"],
			limit=1,
		)[0]
		company = frappe.get_doc("Company", counter.company)
		group = frappe.db.get_value("Cost Center", {"company": company.name, "is_group": 1}, "name")
		cc = frappe.get_doc(
			{"doctype": "Cost Center", "cost_center_name": "MB Hotel", "company": company.name, "parent_cost_center": group}
		).insert(ignore_permissions=True)
		branch_counter = frappe._dict(counter, cost_center=cc.name)
		with patch.object(ts, "_counter", return_value=branch_counter):
			item = ts.save_ingredient("MB Rice", "kg", opening_qty=0, cost=0.1)
			name = ts.add_purchase([{"item": item, "qty": 2, "price": 100}], paid=0)
		doc = frappe.get_doc("Purchase Invoice", name)
		self.assertEqual({i.cost_center for i in doc.items}, {cc.name})
		stock = frappe.get_all(
			"GL Entry",
			filters={"voucher_no": name, "is_cancelled": 0, "debit": [">", 0]},
			fields=["account", "cost_center"],
		)
		self.assertTrue(stock)
		self.assertEqual({g.cost_center for g in stock}, {cc.name})

	# ---- profit for all branches

	def test_profit_for_all_branches_adds_up_the_food_of_each_branch(self):
		calls = []

		def usage(start, end, branch):
			calls.append(branch)
			return [{"sold_value": 10, "wasted_value": 1}]

		with patch.object(trevo_pnl, "get_usage", usage), patch.object(
			frappe, "get_all", side_effect=lambda dt, *a, **k: ["Hotel A", "Hotel B"] if dt == "POS Profile" else []
		):
			rows = trevo_pnl._usage(today(), today(), None, None)
		self.assertEqual(calls, ["Hotel A", "Hotel B"])
		self.assertEqual(sum(r["sold_value"] for r in rows), 20)
		calls.clear()
		with patch.object(trevo_pnl, "get_usage", usage):
			trevo_pnl._usage(today(), today(), "Hotel B", None)
		self.assertEqual(calls, ["Hotel B"])


if __name__ == "__main__":
	site = sys.argv[1] if len(sys.argv) > 1 else "trevo-e2e.localhost"
	frappe.init(site=site)
	frappe.connect()
	assert site.startswith("trevo-") and site != "ury.localhost", "tests run on a throwaway copy only"
	unittest.main(argv=["x"], verbosity=2)
