"""Menu import: check first, then write only the good rows.

cd sites && ../env/bin/python -m trevo.trevo.api.test_trevo_menu_import <site>   (a copy, never the real site)
"""

import json
import sys
import unittest

import frappe

from trevo.trevo.api import trevo_menu_import as m

GOOD = {"name": "Import Test Pizza", "course": "Import Test Course", "price": "Rs 1,250", "food_type": "non veg"}


class TestMenuImport(unittest.TestCase):
	def setUp(self):
		from trevo.trevo.api.test_support import start_single_branch

		start_single_branch(self)
		frappe.set_user("Administrator")
		self.rest = frappe.get_all("Trevo Restaurant", fields=["branch", "active_menu"], order_by="creation", limit=1)[0]

	def tearDown(self):
		frappe.set_user("Administrator")
		frappe.db.rollback()

	def menu_row(self, item):
		return frappe.db.get_value("Trevo Menu Item", {"parent": self.rest.active_menu, "item": item}, ["rate", "course"], as_dict=True)

	def test_all_branches_works_on_a_one_restaurant_site(self):
		if frappe.db.count("Trevo Restaurant") != 1:
			self.skipTest("more than one restaurant")
		self.assertEqual(m.check_import([GOOD], "all")["new"], 1)
		self.assertEqual(m.check_import([GOOD])["new"], 1)

	def test_check_writes_nothing(self):
		res = m.check_import([GOOD], self.rest.branch)
		self.assertEqual((res["new"], res["update"], res["refused"]), (1, 0, 0))
		self.assertEqual(res["rows"][0]["price"], 1250)
		self.assertEqual(res["rows"][0]["food_type"], "Non-Veg")
		self.assertFalse(frappe.db.exists("Item", GOOD["name"]))
		self.assertFalse(frappe.db.exists("Trevo Menu Course", GOOD["course"]))

	def test_import_makes_dish_course_and_menu_row(self):
		res = m.import_menu(json.dumps([GOOD]), self.rest.branch)
		self.assertEqual(res["new"], 1)
		item = frappe.db.get_value("Item", GOOD["name"], ["standard_rate", "custom_food_type", "item_group"], as_dict=True)
		self.assertEqual((item.standard_rate, item.custom_food_type), (1250, "Non-Veg"))
		self.assertTrue(frappe.db.exists("Trevo Menu Course", GOOD["course"]))
		self.assertEqual(self.menu_row(GOOD["name"]), {"rate": 1250, "course": GOOD["course"]})
		# new dishes sit in a kitchen item group, so tickets reach a kitchen screen
		groups = frappe.get_all("Trevo Production Item Groups", pluck="item_group")
		self.assertIn(item.item_group, groups)

	def test_an_existing_dish_is_updated_not_doubled(self):
		m.import_menu([GOOD], self.rest.branch)
		res = m.import_menu([{**GOOD, "price": 1300, "food_type": "egg"}], self.rest.branch)
		self.assertEqual((res["new"], res["update"]), (0, 1))
		self.assertEqual(frappe.db.get_value("Item", GOOD["name"], "standard_rate"), 1300)
		self.assertEqual(frappe.db.get_value("Item", GOOD["name"], "custom_food_type"), "Egg")
		self.assertEqual(frappe.db.count("Trevo Menu Item", {"parent": self.rest.active_menu, "item": GOOD["name"]}), 1)
		self.assertEqual(self.menu_row(GOOD["name"]).rate, 1300)

	def test_bad_rows_are_refused_and_good_rows_still_go_in(self):
		rows = [
			GOOD,
			{"name": "", "price": 10},
			{"name": "Import Test Free", "price": "abc"},
			{"name": "Import Test Negative", "price": -5},
			{"name": "Import Test Odd", "price": 10, "food_type": "meat"},
			{**GOOD},
			{"name": "x" * 141, "price": 10},
		]
		res = m.import_menu(rows, self.rest.branch)
		self.assertEqual((res["new"], res["refused"]), (1, 6))
		self.assertTrue(all(r["problem"] for r in res["rows"] if r["action"] == "refused"))
		self.assertTrue(frappe.db.exists("Item", GOOD["name"]))
		for name in ("Import Test Free", "Import Test Negative", "Import Test Odd"):
			self.assertFalse(frappe.db.exists("Item", name))

	def test_a_price_of_zero_is_allowed_and_empty_food_type_is_fine(self):
		res = m.check_import([{"name": "Import Test Water", "price": 0}], self.rest.branch)
		self.assertEqual(res["refused"], 0)

	def test_nothing_or_too_much_is_refused(self):
		with self.assertRaises(frappe.ValidationError):
			m.check_import([], self.rest.branch)
		with self.assertRaises(frappe.ValidationError):
			m.check_import("not json", self.rest.branch)
		with self.assertRaises(frappe.ValidationError):
			m.check_import([{"name": str(i), "price": 1} for i in range(m.MAX_ROWS + 1)], self.rest.branch)
		with self.assertRaises(frappe.ValidationError):
			m.check_import(["just text"], self.rest.branch)

	def test_only_managers(self):
		user = frappe.db.get_value("Has Role", {"role": "Trevo Cashier", "parenttype": "User"}, "parent")
		if not user or "Trevo Manager" in frappe.get_roles(user):
			self.skipTest("no cashier-only user")
		frappe.set_user(user)
		with self.assertRaises(frappe.PermissionError):
			m.check_import([GOOD], self.rest.branch)
		with self.assertRaises(frappe.PermissionError):
			m.import_menu([GOOD], self.rest.branch)


if __name__ == "__main__":
	frappe.init(site=sys.argv[1], sites_path=".")
	frappe.connect()
	result = unittest.main(argv=[sys.argv[0]], exit=False, verbosity=1).result
	frappe.destroy()
	sys.exit(0 if result.wasSuccessful() else 1)
