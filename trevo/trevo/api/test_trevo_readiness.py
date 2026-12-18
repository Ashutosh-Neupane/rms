"""Ready to open? reads the site and never changes it.

cd sites && ../env/bin/python -m trevo.trevo.api.test_trevo_readiness <site>   (a copy, never the real site)
"""

import sys
import unittest
from unittest.mock import patch

import frappe

from trevo.trevo.api import trevo_readiness as r

IDS = {"pan", "vat", "tables", "kitchens", "sample", "menu", "recipes", "fonepay", "day-end", "fiscal", "backup", "https", "scheduler"}


class TestReadiness(unittest.TestCase):
	def setUp(self):
		frappe.set_user("Administrator")

	def tearDown(self):
		frappe.set_user("Administrator")
		frappe.db.rollback()

	def lines(self):
		return {x["id"]: x for x in r.get_readiness()["lines"]}

	def test_every_line_is_complete_and_counts_add_up(self):
		res = r.get_readiness()
		self.assertTrue(IDS <= {x["id"] for x in res["lines"]})
		for x in res["lines"]:
			self.assertIn(x["status"], ("ok", "todo", "info"), x["id"])
			self.assertTrue(x["title"] and x["detail"], x["id"])
		self.assertEqual(res["todo"], sum(x["status"] == "todo" for x in res["lines"]))
		self.assertEqual(res["done"], sum(x["status"] == "ok" for x in res["lines"]))
		self.assertEqual(res["ready"], res["todo"] == 0)
		self.assertEqual(res["total"], len(res["lines"]))

	def test_a_missing_pan_is_a_todo_and_nine_digits_are_ok(self):
		company = frappe.db.get_value("Trevo Restaurant", {}, "company")
		frappe.db.set_value("Company", company, "tax_id", "")
		self.assertEqual(self.lines()["pan"]["status"], "todo")
		frappe.db.set_value("Company", company, "tax_id", "123456789")
		self.assertEqual(self.lines()["pan"]["status"], "ok")
		frappe.db.set_value("Company", company, "tax_id", "12AB")
		self.assertEqual(self.lines()["pan"]["status"], "todo")

	def test_sample_dishes_block_going_live(self):
		self.assertEqual(self.lines()["sample"]["status"], "todo" if frappe.db.exists("Trevo Sample Record", {"ref_doctype": "Item"}) else "ok")

	def test_an_old_or_missing_backup_is_a_todo(self):
		with patch.object(r, "newest_backup_age_days", return_value=None):
			self.assertEqual(self.lines()["backup"]["status"], "todo")
		with patch.object(r, "newest_backup_age_days", return_value=5.0):
			self.assertEqual(self.lines()["backup"]["status"], "todo")
		with patch.object(r, "newest_backup_age_days", return_value=0.3):
			self.assertEqual(self.lines()["backup"]["status"], "ok")

	def test_a_plain_http_address_on_the_internet_is_a_todo(self):
		with patch.object(r, "get_url", return_value="http://shop.example.com"):
			self.assertEqual(self.lines()["https"]["status"], "todo")
		with patch.object(r, "get_url", return_value="https://shop.example.com"):
			self.assertEqual(self.lines()["https"]["status"], "ok")
		with patch.object(r, "get_url", return_value="http://trevo-e2e.localhost:8050"):
			self.assertEqual(self.lines()["https"]["status"], "info")

	def test_a_role_nobody_has_is_a_todo(self):
		real = frappe.db.sql

		def nobody(query, *a, **k):
			return [[0]] if "Has Role" in query else real(query, *a, **k)

		with patch.object(frappe.db, "sql", side_effect=nobody):
			self.assertEqual(self.lines()["role-Trevo Kitchen"]["status"], "todo")

	def test_an_ingredient_with_no_price_is_a_todo(self):
		if "recipes" not in self.lines():
			self.skipTest("the site has no dishes yet")
		with patch("trevo.trevo.api.trevo_stock.unpriced_ingredients", return_value=["Saffron", "Cardamom"]):
			line = self.lines()["ingredient_prices"]
		self.assertEqual(line["status"], "todo")
		self.assertIn("2 ingredients have no price", line["detail"])
		self.assertIn("profit is too high", line["detail"])
		with patch("trevo.trevo.api.trevo_stock.unpriced_ingredients", return_value=[]):
			self.assertEqual(self.lines()["ingredient_prices"]["status"], "ok")

	def test_only_managers_may_look(self):
		with patch("frappe.get_roles", return_value=["Trevo Captain"]):
			frappe.set_user("Guest")
			with self.assertRaises(frappe.PermissionError):
				r.get_readiness()

	def test_it_changes_nothing(self):
		before = frappe.db.sql("select count(*) from `tabVersion`")[0][0], frappe.db.count("Trevo Menu Item")
		r.get_readiness()
		self.assertEqual((frappe.db.sql("select count(*) from `tabVersion`")[0][0], frappe.db.count("Trevo Menu Item")), before)


if __name__ == "__main__":
	frappe.init(site=sys.argv[1], sites_path=".")
	frappe.connect()
	result = unittest.main(argv=[sys.argv[0]], exit=False, verbosity=1).result
	frappe.destroy()
	sys.exit(0 if result.wasSuccessful() else 1)
