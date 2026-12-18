"""One company, one PAN, several branches: each branch gets its own cost center and stock room, and stock never
flows from one branch to the next. Everything is rolled back:

cd sites && ../env/bin/python -W ignore -m trevo.trevo.api.test_trevo_branch_stock <site>
"""

import sys
import unittest

import frappe
from frappe.utils import flt, now, today

from trevo.trevo.api import trevo_branches
from trevo.trevo.api import trevo_stock as ts


class TestBranchStock(unittest.TestCase):
	def setUp(self):
		self.commit, frappe.db.commit = frappe.db.commit, lambda *a, **k: None
		frappe.set_user("Administrator")
		frappe.db.savepoint("t")
		self.first = frappe.get_all("Trevo Restaurant", fields=["name", "company"], order_by="creation", limit=1)[0]
		self.companies_before = frappe.db.count("Company")
		self.pan = frappe.db.get_value("Company", self.first.company, "tax_id")
		self.a_out = trevo_branches.add_branch("Zz Stock Alpha", tables=1)
		self.b_out = trevo_branches.add_branch("Zz Stock Beta", tables=1)
		self.a = ts._counter("Zz Stock Alpha")
		self.b = ts._counter("Zz Stock Beta")

	def tearDown(self):
		frappe.set_user("Administrator")
		frappe.db.rollback()
		frappe.db.commit = self.commit
		frappe.clear_cache()

	def qty(self, item, counter):
		return flt(frappe.db.get_value("Bin", {"item_code": item, "warehouse": counter.warehouse}, "actual_qty"))

	def sell(self, counter, rows):
		"""A paid bill of this branch's counter, without the parts of a POS Invoice that stock does not read."""
		bill = frappe.get_doc({"doctype": "POS Invoice", "pos_profile": counter.name, "company": counter.company})
		bill.name = frappe.generate_hash(length=10)
		bill.docstatus = 1
		bill.posting_date, bill.posting_time = today(), now().split(" ")[1]
		for item, qty in rows:
			row = bill.append("items", {"item_code": item, "qty": qty, "stock_qty": qty, "item_name": item})
			row.docstatus = 1
		bill.db_insert()
		for row in bill.items:
			row.parent = bill.name
			row.name = frappe.generate_hash(length=10)
			row.db_insert()
		ts._use_ingredients(bill.name)
		return bill

	def _cola(self):
		"""A bought drink with a one-piece recipe, 10 on Alpha's shelf and none counted on Beta's."""
		cola = ts.save_ingredient("Zz Branch Cola", "piece", opening_qty=10, cost=50, branch="Zz Stock Alpha")
		dish = frappe.get_doc(
			{"doctype": "Item", "item_code": "Zz Cola Bottle", "item_group": "All Item Groups", "stock_uom": "Nos", "is_stock_item": 0}
		).insert().name
		ts.save_recipe(dish, [{"item": cola, "qty": 1}], branch="Zz Stock Alpha")
		return cola, dish

	def test_a_branch_is_a_cost_center_and_a_stock_room_in_the_same_company(self):
		# no new company, and the one PAN is untouched
		self.assertEqual(frappe.db.count("Company"), self.companies_before)
		self.assertEqual(frappe.db.get_value("Company", self.first.company, "tax_id"), self.pan)
		for out, counter in ((self.a_out, self.a), (self.b_out, self.b)):
			self.assertEqual(counter.company, self.first.company)
			self.assertEqual(frappe.db.get_value("Cost Center", counter.cost_center, "company"), self.first.company)
			self.assertEqual(frappe.db.get_value("Warehouse", counter.warehouse, "company"), self.first.company)
		# each branch has its own, and not the first branch's
		first_counter = frappe.get_all("POS Profile", filters={"branch": self.first.name}, fields=["warehouse", "cost_center"], limit=1)[0]
		self.assertEqual(len({self.a.warehouse, self.b.warehouse, first_counter.warehouse}), 3)
		self.assertEqual(len({self.a.cost_center, self.b.cost_center, first_counter.cost_center}), 3)

	def test_stock_bought_counted_and_sold_in_one_branch_never_moves_another(self):
		cola, dish = self._cola()
		first_counter = ts._counter(self.first.name)
		first_before = self.qty(cola, first_counter)
		self.assertEqual((self.qty(cola, self.a), self.qty(cola, self.b)), (10, 0))

		# the other branch counts its own shelf: Alpha does not change
		ts.count_stock([{"item": cola, "qty": 4}], branch="Zz Stock Beta")
		self.assertEqual((self.qty(cola, self.a), self.qty(cola, self.b)), (10, 4))

		# a sale in Alpha takes one from Alpha only, at Alpha's cost center
		bill = self.sell(self.a, [(dish, 1)])
		self.assertEqual((self.qty(cola, self.a), self.qty(cola, self.b)), (9, 4))
		entry = frappe.get_doc("Stock Entry", {"custom_pos_invoice": bill.name})
		self.assertEqual({r.s_warehouse for r in entry.items}, {self.a.warehouse})
		self.assertEqual({r.cost_center for r in entry.items}, {self.a.cost_center})
		cogs = frappe.get_all("GL Entry", filters={"voucher_no": entry.name, "debit": [">", 0]}, fields=["cost_center", "debit"])
		self.assertEqual({g.cost_center for g in cogs}, {self.a.cost_center})
		self.assertAlmostEqual(sum(g.debit for g in cogs), 50, places=2)

		# a sale in Beta takes one from Beta only, at Beta's cost center
		bill = self.sell(self.b, [(dish, 1)])
		self.assertEqual((self.qty(cola, self.a), self.qty(cola, self.b)), (9, 3))
		entry = frappe.get_doc("Stock Entry", {"custom_pos_invoice": bill.name})
		self.assertEqual({r.cost_center for r in entry.items}, {self.b.cost_center})

		# the first branch never moved
		self.assertEqual(self.qty(cola, first_counter), first_before)

	def test_the_stock_screen_of_a_branch_shows_only_its_own_shelf(self):
		cola, _dish = self._cola()
		ts.count_stock([{"item": cola, "qty": 4}], branch="Zz Stock Beta")
		show = lambda branch: {r["item"]: r for r in ts.get_stock(branch=branch)["ingredients"]}.get(cola)  # noqa: E731
		self.assertEqual(flt(show("Zz Stock Alpha")["qty"]), 10)
		self.assertEqual(flt(show("Zz Stock Beta")["qty"]), 4)

	def test_the_stock_ledger_of_each_branch_stays_in_its_warehouse(self):
		cola, dish = self._cola()
		ts.count_stock([{"item": cola, "qty": 4}], branch="Zz Stock Beta")
		self.sell(self.a, [(dish, 2)])
		for counter, expect in ((self.a, 8), (self.b, 4)):
			rows = frappe.get_all("Stock Ledger Entry", filters={"item_code": cola, "warehouse": counter.warehouse, "is_cancelled": 0}, fields=["actual_qty"])
			self.assertEqual(sum(flt(r.actual_qty) for r in rows), expect)


if __name__ == "__main__":
	frappe.init(site=sys.argv[1])
	frappe.connect()
	unittest.main(argv=["x"])
