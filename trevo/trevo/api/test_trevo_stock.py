"""Recipes and kitchen stock. Everything is rolled back, so it can run on a live-like site:

cd sites && ../env/bin/python -m trevo.trevo.api.test_trevo_stock <site>
"""

import sys
import unittest
from unittest.mock import patch

import frappe
from frappe.utils import flt, now, today

from trevo.trevo.api import trevo_stock as ts


class TestTrevoStock(unittest.TestCase):
	def setUp(self):
		from trevo.trevo.api.test_support import start_single_branch

		start_single_branch(self)
		self.commit, frappe.db.commit = frappe.db.commit, lambda *a, **k: None
		frappe.set_user("Administrator")
		self.counter = ts._counter()
		frappe.db.savepoint("t")
		self.chicken = ts.save_ingredient("T Chicken", "kg", opening_qty=5000, cost=0.45, low_level=1000)
		self.salt = ts.save_ingredient("T Salt", "kg", opening_qty=1000, cost=0.025)
		self.lemon = ts.save_ingredient("T Lemon", "piece", opening_qty=10, cost=10)
		self.dish = self._dish("T Momo")

	def tearDown(self):
		frappe.set_user("Administrator")
		frappe.db.rollback()
		frappe.db.commit = self.commit
		frappe.clear_cache()

	def _dish(self, name):
		return frappe.get_doc(
			{"doctype": "Item", "item_code": name, "item_group": "All Item Groups", "stock_uom": "Nos", "is_stock_item": 0}
		).insert().name

	def qty(self, item):
		return flt(frappe.db.get_value("Bin", {"item_code": item, "warehouse": self.counter.warehouse}, "actual_qty"))

	def sell(self, rows):
		"""A paid bill, without the parts of a POS Invoice that stock does not read."""
		bill = frappe.get_doc({"doctype": "POS Invoice", "pos_profile": self.counter.name, "company": self.counter.company})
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

	def sell_back(self, rows, against):
		"""A refund bill (credit note) for the bills of `sell`. Rows carry negative quantities."""
		bill = frappe.get_doc({"doctype": "POS Invoice", "pos_profile": self.counter.name, "company": self.counter.company})
		bill.name = frappe.generate_hash(length=10)
		bill.docstatus, bill.is_return, bill.return_against = 1, 1, against
		bill.posting_date, bill.posting_time = today(), now().split(" ")[1]
		for item, qty in rows:
			row = bill.append("items", {"item_code": item, "qty": qty, "stock_qty": qty, "item_name": item})
			row.docstatus = 1
		bill.db_insert()
		for row in bill.items:
			row.parent = bill.name
			row.name = frappe.generate_hash(length=10)
			row.db_insert()
		return bill

	def _cake(self):
		"""A bought ready-made item: one piece of one bought ingredient."""
		cake = ts.save_ingredient("T Cake", "piece", opening_qty=10, cost=100)
		slice_ = self._dish("T Cake Slice")
		ts.save_recipe(slice_, [{"item": cake, "qty": 1}])
		return cake, slice_

	def test_a_bought_item_handed_back_goes_on_the_shelf_at_its_old_price(self):
		cake, slice_ = self._cake()
		bill = self.sell([(slice_, 2)])
		self.assertEqual(self.qty(cake), 8)
		ts.add_purchase([{"item": cake, "qty": 10, "price": 150}])  # the shelf price moves on
		back = self.sell_back([(slice_, -1)], bill.name)
		ts._receive_returned(back.name)
		ts._receive_returned(back.name)  # twice is the same as once
		self.assertEqual(self.qty(cake), 19)
		entry = frappe.get_doc("Stock Entry", {ts.INVOICE_FIELD: back.name, "docstatus": 1})
		self.assertEqual(entry.get(ts.REASON_FIELD), "Returned")
		self.assertAlmostEqual(entry.total_incoming_value, 100, places=2)  # what it cost when it left, not 150
		credit = sum(frappe.get_all("GL Entry", {"voucher_no": entry.name, "account": self.counter.expense_account}, pluck="credit"))
		self.assertAlmostEqual(credit, 100, places=2)  # the cost of goods is given back
		row = next(r for r in ts.get_usage(today(), today()) if r["item"] == cake)
		self.assertEqual((row["sold"], row["bought"]), (1, 10))  # sold 2, one came back
		ts.on_pos_invoice_cancel(back)  # a cancelled refund never happened
		self.assertEqual(self.qty(cake), 18)

	def test_cooked_food_and_bigger_recipes_do_not_go_back_on_the_shelf(self):
		ts.save_recipe(self.dish, [{"item": self.chicken, "qty": 150}])
		two = ts.save_ingredient("T Roll", "piece", opening_qty=10, cost=20)
		pack = self._dish("T Roll Pack")
		ts.save_recipe(pack, [{"item": two, "qty": 2}])  # two pieces: not "sold as it came"
		bill = self.sell([(self.dish, 1), (pack, 1)])
		before = (self.qty(self.chicken), self.qty(two))
		back = self.sell_back([(self.dish, -1), (pack, -1)], bill.name)
		ts._receive_returned(back.name)
		self.assertEqual((self.qty(self.chicken), self.qty(two)), before)
		self.assertFalse(frappe.db.exists("Stock Entry", {ts.INVOICE_FIELD: back.name}))

	def test_an_ingredient_with_no_price_is_named(self):
		saffron = ts.save_ingredient("T Saffron", "kg")  # no cost
		ts.save_recipe(self.dish, [{"item": saffron, "qty": 1}, {"item": self.chicken, "qty": 100}])
		unused = ts.save_ingredient("T Unused", "kg")  # no price, but no recipe uses it
		wh = self.counter.warehouse
		self.assertIn("T Saffron", ts.unpriced_ingredients([wh]))
		self.assertIn("T Saffron", ts.get_stock()["no_price"])
		self.assertNotIn("T Chicken", ts.unpriced_ingredients([wh]))  # priced
		self.assertNotIn("T Unused", ts.unpriced_ingredients([wh]))  # no recipe uses it
		ts._remember_cost(saffron, 5)  # the owner types a price
		self.assertNotIn("T Saffron", ts.unpriced_ingredients([wh]))
		self.assertTrue(unused)

	def test_the_first_stock_is_booked_against_opening_balance_equity(self):
		account = ts._opening_account(self.counter.company)
		equity = frappe.db.get_value(
			"Account", {"company": self.counter.company, "account_name": "Opening Balance Equity", "is_group": 0}
		)
		if equity:
			self.assertEqual(account, equity)
			self.assertEqual(frappe.db.get_value("Account", account, "root_type"), "Equity")
		entry = frappe.get_all("Stock Entry", {ts.REASON_FIELD: "Opening", "docstatus": 1, "company": self.counter.company}, pluck="name", order_by="creation desc", limit=1)
		self.assertTrue(entry)
		accounts = frappe.get_all("GL Entry", {"voucher_no": entry[0], "is_cancelled": 0}, pluck="account")
		self.assertIn(account, accounts)

	def test_a_lost_flag_never_takes_stock_twice(self):
		"""ERPNext re-saves bills when it merges them at closing; a save that began before the stock job
		finished writes the old 0 back. Running the job again must not take the ingredients again."""
		ts.save_recipe(self.dish, [{"item": self.chicken, "qty": 150}])
		bill = self.sell([(self.dish, 1)])
		after = self.qty(self.chicken)
		frappe.db.set_value("POS Invoice", bill.name, ts.DONE_FIELD, 0)
		ts._use_ingredients(bill.name)
		self.assertEqual(self.qty(self.chicken), after)
		self.assertEqual(frappe.db.count("Stock Entry", {ts.INVOICE_FIELD: bill.name, "docstatus": 1}), 1)
		self.assertEqual(frappe.db.get_value("POS Invoice", bill.name, ts.DONE_FIELD), 1)

	def test_the_flag_may_change_after_the_bill_is_paid(self):
		field = frappe.get_meta("POS Invoice").get_field(ts.DONE_FIELD)
		self.assertEqual(field.allow_on_submit, 1)

	def test_sale_takes_ingredients_once_and_cancel_returns_them(self):
		ts.save_recipe(self.dish, [{"item": self.chicken, "qty": 150}, {"item": self.salt, "qty": 2}, {"item": self.lemon, "qty": 0.5}])
		bill = self.sell([(self.dish, 2)])
		self.assertEqual((self.qty(self.chicken), self.qty(self.salt), self.qty(self.lemon)), (4700, 996, 9))
		ts._use_ingredients(bill.name)
		self.assertEqual(self.qty(self.chicken), 4700)
		entry = frappe.get_doc("Stock Entry", {"custom_pos_invoice": bill.name})
		self.assertAlmostEqual(entry.total_outgoing_value, 300 * 0.45 + 4 * 0.025 + 10, places=2)
		cogs = frappe.get_all("GL Entry", {"voucher_no": entry.name, "account": self.counter.expense_account}, pluck="debit")
		self.assertAlmostEqual(sum(cogs), 145.1, places=2)
		ts.on_pos_invoice_cancel(bill)
		self.assertEqual(self.qty(self.chicken), 5000)

	def test_made_in_kitchen_is_broken_down(self):
		achar = ts.save_ingredient("T Achar", "litre", made=1)
		ts.save_recipe(achar, [{"item": self.salt, "qty": 20}, {"item": self.lemon, "qty": 2}], makes=1000)
		ts.save_recipe(self.dish, [{"item": achar, "qty": 50}], makes=1)
		self.sell([(self.dish, 10)])
		self.assertEqual((self.qty(self.salt), self.qty(self.lemon)), (990, 9))
		with self.assertRaises(frappe.ValidationError):
			ts.save_recipe(achar, [{"item": achar, "qty": 1}])

	def test_editing_recipe_keeps_one_active(self):
		ts.save_recipe(self.dish, [{"item": self.chicken, "qty": 100}])
		ts.save_recipe(self.dish, [{"item": self.chicken, "qty": 120}], makes=2)
		self.assertEqual(frappe.db.count("BOM", {"item": self.dish, "is_active": 1}), 1)
		self.assertEqual(ts.get_recipe(self.dish), {"makes": 2, "lines": [{"item": self.chicken, "qty": 120}]})
		with self.assertRaises(frappe.ValidationError):
			ts.remove_ingredient(self.chicken)
		ts.save_recipe(self.dish, [])
		self.assertEqual(ts.get_recipe(self.dish)["lines"], [])
		ts.remove_ingredient(self.chicken)

	def test_sale_never_blocked_by_empty_stock(self):
		saffron = ts.save_ingredient("T Saffron", "kg")  # no stock, no cost
		ts.save_recipe(self.dish, [{"item": saffron, "qty": 1}, {"item": self.lemon, "qty": 20}])
		self.sell([(self.dish, 1)])
		self.assertEqual((self.qty(saffron), self.qty(self.lemon)), (-1, -10))
		self.assertIn("T Saffron", ts.low_stock(None))

	def test_used_ingredient_at_zero_is_low(self):
		ts.count_stock([{"item": self.lemon, "qty": 0}])
		self.assertNotIn("T Lemon", ts.low_stock(None))
		ts.save_recipe(self.dish, [{"item": self.lemon, "qty": 1}])
		self.assertIn("T Lemon", ts.low_stock(None))

	def test_buying_with_and_without_vat(self):
		name = ts.add_purchase([{"item": self.chicken, "qty": 5, "price": 550}], supplier="T Shop", bill_no="7")
		doc = frappe.get_doc("Purchase Invoice", name)
		self.assertEqual((self.qty(self.chicken), doc.grand_total, doc.outstanding_amount), (10000, 2750, 0))
		self.assertAlmostEqual(ts._costs(self.counter.warehouse, [self.chicken])[self.chicken], 0.5, places=4)
		ts.undo_movement(name)
		self.assertEqual(self.qty(self.chicken), 5000)
		if ts._vat(self.counter.company):
			doc = frappe.get_doc("Purchase Invoice", ts.add_purchase([{"item": self.salt, "qty": 2, "price": 100}], with_vat=1, paid=0))
			self.assertAlmostEqual(doc.grand_total, 200 + doc.total_taxes_and_charges)
			self.assertGreater(doc.total_taxes_and_charges, 0)
			self.assertEqual(doc.outstanding_amount, doc.grand_total)

	def test_waste_count_and_report_add_up(self):
		ts.save_recipe(self.dish, [{"item": self.chicken, "qty": 100}])
		self.sell([(self.dish, 3)])
		ts.remove_stock(self.chicken, 200, "Wasted", note="burnt")
		ts.count_stock([{"item": self.chicken, "qty": 4400}, {"item": self.salt, "qty": 1000}])
		self.assertEqual(self.qty(self.chicken), 4400)
		row = next(r for r in ts.get_usage(today(), today()) if r["item"] == self.chicken)
		self.assertEqual(
			[row[k] for k in ("start", "bought", "sold", "wasted", "counted", "end")], [5000, 0, 300, 200, -100, 4400]
		)
		self.assertAlmostEqual(row["counted_value"], -45, places=2)
		self.assertEqual([m["reason"] for m in ts.get_movements(self.chicken)], ["Count", "Wasted", "Sold", "Opening"])

	def test_a_quantity_the_site_cannot_keep_is_refused_not_rounded(self):
		places = ts._places()
		too_fine = 0.333 if places < 3 else 0.3333333
		with self.assertRaises(frappe.ValidationError):
			ts.add_purchase([{"item": self.chicken, "qty": too_fine, "price": 100}])
		self.assertEqual(self.qty(self.chicken), 5000)  # nothing half-saved
		ts.add_purchase([{"item": self.chicken, "qty": 0.25, "price": 100}])
		self.assertEqual(self.qty(self.chicken), 5250)

	def test_one_stock_posting_at_a_time_per_stock_room(self):
		wh = self.counter.warehouse
		name = ts._stock_lock(wh).name
		with ts._stock_lock(wh):
			with ts._stock_lock(wh):  # the same posting asks again (a count that sells): allowed
				self.assertEqual(frappe.db.sql("select is_used_lock(%s) is not null", (name,))[0][0], 1)
			self.assertEqual(frappe.db.sql("select is_used_lock(%s) is not null", (name,))[0][0], 1)
		self.assertEqual(frappe.db.sql("select is_free_lock(%s)", (name,))[0][0], 1)  # released, so the next bill can go
		self.assertEqual(self.qty(self.chicken), 5000)

	def test_a_sale_of_a_fractional_recipe_takes_the_exact_quantity(self):
		ts.save_recipe(self.dish, [{"item": self.salt, "qty": 3.5}])
		self.sell([(self.dish, 3)])
		self.assertEqual(self.qty(self.salt), 1000 - 10.5)

	def test_dish_and_ingredient_may_share_a_name(self):
		self.assertEqual(ts.save_ingredient("T Momo", "piece"), "T Momo (ingredient)")

	def test_only_managers(self):
		frappe.set_user("Guest")
		for fn in (ts.get_stock, ts.get_recipes, lambda: ts.get_recipe("x"), lambda: ts.save_ingredient("x")):
			with self.assertRaises(frappe.PermissionError):
				fn()


if __name__ == "__main__":
	frappe.init(sys.argv.pop(1))
	frappe.connect()
	with patch("frappe.publish_realtime"), patch("frappe.enqueue"):
		unittest.main(verbosity=2)
