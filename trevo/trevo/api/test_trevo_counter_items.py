"""Dishes that do not need the kitchen, clearing a table without payment, and the recall window.

cd sites && ../env/bin/python -m trevo.trevo.api.test_trevo_counter_items <site>   (a copy, never the real site)
"""

import json
import sys
import unittest

import frappe

from trevo.trevo.api import trevo_counter_items as c
from trevo.trevo.api import trevo_menu_import as m
from trevo.trevo.api import trevo_kot_display as kd
from trevo.trevo.api import trevo_readiness
from trevo.trevo.api import trevo_workflow as wf
from trevo.trevo.doctype.trevo_order import trevo_order

CAKE = {"name": "Counter Test Cake", "course": "Counter Test Cakes", "price": 180, "kitchen": "No"}
SOUP = {"name": "Counter Test Soup", "course": "Counter Test Cakes", "price": 120}


class TestCounterItems(unittest.TestCase):
	def setUp(self):
		from trevo.trevo.api.test_support import start_single_branch

		start_single_branch(self)
		frappe.set_user("Administrator")
		c.ensure_custom_fields()
		self.rest = frappe.get_all("Trevo Restaurant", fields=["branch", "active_menu"], order_by="creation", limit=1)[0]

	def tearDown(self):
		frappe.set_user("Administrator")
		frappe.db.rollback()

	def group(self, item):
		return frappe.db.get_value("Item", item, "item_group")

	def test_the_counter_group_is_made_and_marked(self):
		name = c.get_dish_group(self.rest.branch, 0)
		self.assertEqual(name, c.COUNTER_GROUP)
		self.assertEqual(frappe.db.get_value("Item Group", name, c.FIELD), 1)
		self.assertIn(name, c.counter_groups())
		# asking again does not make a second one
		self.assertEqual(c.get_dish_group(self.rest.branch, 0), name)

	def test_a_kitchen_dish_gets_the_kitchen_group(self):
		kitchen = c.get_dish_group(self.rest.branch, 1)
		self.assertIn(kitchen, frappe.get_all("Trevo Production Item Groups", pluck="item_group"))
		self.assertNotIn(kitchen, c.counter_groups())

	def test_csv_kitchen_column_routes_each_dish(self):
		m.import_menu(json.dumps([CAKE, SOUP]), self.rest.branch)
		self.assertIn(self.group(CAKE["name"]), c.counter_groups())
		self.assertNotIn(self.group(SOUP["name"]), c.counter_groups())
		self.assertEqual(c.get_needs_kitchen(json.dumps([CAKE["name"], SOUP["name"]])), {CAKE["name"]: 0, SOUP["name"]: 1})

	def test_the_import_check_shows_where_each_dish_goes(self):
		rows = m.check_import([CAKE, SOUP], self.rest.branch)["rows"]
		self.assertEqual([r["kitchen"] for r in rows], [0, 1])
		for word in ("no", "n", "0", "Counter", " NO "):
			self.assertEqual(m._plan([{**CAKE, "kitchen": word}])[0]["kitchen"], 0)
		for word in ("", None, "yes", "kitchen"):
			self.assertEqual(m._plan([{**SOUP, "kitchen": word}])[0]["kitchen"], 1)

	def test_a_dish_can_be_moved_both_ways_with_its_sizes(self):
		m.import_menu([SOUP], self.rest.branch)
		size = frappe.get_doc(
			{"doctype": "Item", "item_code": "Counter Test Soup Large", "item_group": self.group(SOUP["name"]), "stock_uom": "Nos",
			 "is_sales_item": 1, "is_stock_item": 0}
		).insert()
		menu = frappe.get_doc("Trevo Menu", self.rest.active_menu)
		menu.append("items", {"item": size.name, "item_name": size.name, "rate": 300, "custom_variant_of": SOUP["name"]})
		menu.save()
		c.set_needs_kitchen(SOUP["name"], 0, self.rest.branch)
		self.assertIn(self.group(SOUP["name"]), c.counter_groups())
		self.assertEqual(self.group(size.name), self.group(SOUP["name"]))
		c.set_needs_kitchen(SOUP["name"], 1, self.rest.branch)
		self.assertNotIn(self.group(SOUP["name"]), c.counter_groups())
		self.assertEqual(self.group(size.name), self.group(SOUP["name"]))

	def test_a_dish_in_no_kitchen_and_no_counter_is_reported(self):
		m.import_menu([SOUP], self.rest.branch)
		frappe.db.set_value("Item", SOUP["name"], "item_group", "All Item Groups")
		self.assertIn(SOUP["name"], c.unrouted_dishes(self.rest.branch))
		line = [x for x in trevo_readiness._menu_checks() if x["id"] == "kitchen_routing"][0]
		self.assertEqual(line["status"], "todo")
		self.assertIn(SOUP["name"], line["detail"])
		c.set_needs_kitchen(SOUP["name"], 0, self.rest.branch)
		self.assertNotIn(SOUP["name"], c.unrouted_dishes(self.rest.branch))

	def test_only_managers_may_route_dishes(self):
		user = frappe.db.get_value("User", {"enabled": 1, "name": ["like", "%e2e%"]}, "name")
		cashier = frappe.get_all("Has Role", filters={"role": "Trevo Cashier", "parenttype": "User"}, pluck="parent")
		cashier = [u for u in cashier if "Trevo Manager" not in frappe.get_roles(u) and u != "Administrator"]
		if not cashier:
			self.skipTest("no cashier-only user")
		frappe.set_user(cashier[0])
		with self.assertRaises(frappe.PermissionError):
			c.get_dish_group(self.rest.branch, 0)
		with self.assertRaises(frappe.PermissionError):
			c.set_needs_kitchen("anything", 0, self.rest.branch)


class TestClearTable(unittest.TestCase):
	def setUp(self):
		frappe.set_user("Administrator")
		self.table = frappe.db.get_value("Trevo Table", {"is_take_away": 0}, "name")

	def tearDown(self):
		frappe.set_user("Administrator")
		frappe.db.rollback()

	def busy(self, table=None):
		return frappe.db.get_value("Trevo Table", table or self.table, "occupied")

	def test_a_stuck_busy_table_is_freed(self):
		frappe.db.set_value("Trevo Table", self.table, "occupied", 1)
		res = trevo_order.clear_table(self.table)
		self.assertEqual(self.busy(), 0)
		self.assertEqual(res["cancelled"], [])

	def test_rules_for_input(self):
		for bad in (None, "", "   ", 5):
			with self.assertRaises(frappe.ValidationError):
				trevo_order.clear_table(bad)
		with self.assertRaises(frappe.ValidationError):
			trevo_order.clear_table("No Such Table 123")
		with self.assertRaises(frappe.ValidationError):
			trevo_order.clear_table(self.table, "x" * 141)

	def test_staff_without_a_role_are_refused(self):
		frappe.db.set_value("Trevo Table", self.table, "occupied", 1)
		plain = frappe.db.get_value("User", {"enabled": 1, "user_type": "Website User"}, "name")
		if not plain:
			self.skipTest("no website user")
		frappe.set_user(plain)
		with self.assertRaises(frappe.PermissionError):
			trevo_order.clear_table(self.table)


class TestRecall(unittest.TestCase):
	def setUp(self):
		frappe.set_user("Administrator")

	def tearDown(self):
		frappe.set_user("Administrator")
		frappe.db.rollback()
		frappe.clear_cache(doctype=wf.SETTINGS)

	def kot(self, minutes_ago, invoice=None):
		done = frappe.utils.add_to_date(frappe.utils.now_datetime(), minutes=-minutes_ago)
		return frappe._dict(
			date=done.date(), time=(done - frappe.utils.datetime.timedelta(minutes=10)).strftime("%H:%M:%S"),
			start_time_serv=done.strftime("%H:%M:%S"), invoice=invoice,
		)

	def test_default_is_30_minutes(self):
		frappe.db.set_single_value(wf.SETTINGS, "recall_minutes", 0)
		frappe.clear_cache(doctype=wf.SETTINGS)
		self.assertEqual(wf.get_recall_minutes(), 30)

	def test_the_manager_can_change_it_within_limits(self):
		self.assertEqual(wf.save_recall_minutes(45), 45)
		self.assertEqual(wf.get_recall_minutes(), 45)
		for bad in (0, 4, 241, "abc", None, -10):
			with self.assertRaises(frappe.ValidationError):
				wf.save_recall_minutes(bad)
		self.assertEqual(wf.get_recall_minutes(), 45)

	def test_window_is_respected(self):
		wf.save_recall_minutes(20)
		self.assertTrue(kd.can_recall(self.kot(5)))
		self.assertFalse(kd.can_recall(self.kot(25)))
		wf.save_recall_minutes(60)
		self.assertTrue(kd.can_recall(self.kot(25)))
		self.assertFalse(kd.can_recall(self.kot(90)))

	def test_a_ticket_never_marked_ready_cannot_be_recalled(self):
		self.assertFalse(kd.can_recall(frappe._dict(date=frappe.utils.today(), time="10:00:00", start_time_serv=None, invoice=None)))

	def test_a_paid_or_cancelled_bill_cannot_be_recalled(self):
		for docstatus in (1, 2):
			name = frappe.db.get_value("POS Invoice", {"docstatus": docstatus}, "name")
			if not name:
				continue
			self.assertFalse(kd.bill_is_open(frappe._dict(invoice=name)))
			self.assertFalse(kd.can_recall(self.kot(1, name)))
		self.assertTrue(kd.bill_is_open(frappe._dict(invoice=None)))

	def test_only_managers_change_the_window(self):
		cashier = [
			u for u in frappe.get_all("Has Role", filters={"role": "Trevo Cashier", "parenttype": "User"}, pluck="parent")
			if "Trevo Manager" not in frappe.get_roles(u) and u != "Administrator"
		]
		if not cashier:
			self.skipTest("no cashier-only user")
		frappe.set_user(cashier[0])
		with self.assertRaises(frappe.PermissionError):
			wf.save_recall_minutes(40)


if __name__ == "__main__":
	frappe.init(site=sys.argv[1], sites_path=".")
	frappe.connect()
	result = unittest.main(argv=[sys.argv[0]], exit=False, verbosity=1).result
	frappe.destroy()
	sys.exit(0 if result.wasSuccessful() else 1)
