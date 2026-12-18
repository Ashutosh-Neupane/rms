"""Nepali mobile numbers, and the kitchen on/off switch.
cd sites && ../env/bin/python -W ignore -m trevo.trevo.api.test_trevo_phone <site>
"""

import sys
import unittest

import frappe

from trevo.trevo.api import trevo_counter_items
from trevo.trevo.api.trevo_phone import nepal_mobile


class TestNepalMobile(unittest.TestCase):
	def test_good_numbers_are_saved_as_ten_digits(self):
		for typed in ("9841234567", "984-123-4567", "+977 9841234567", "977-9741234567", "9611234567", " 9801234567 "):
			self.assertEqual(len(nepal_mobile(typed)), 10, typed)
		self.assertEqual(nepal_mobile("+977 984-123 4567"), "9841234567")

	def test_text_short_and_foreign_numbers_are_refused(self):
		for bad in ("abc", "98412345", "984123456789", "5841234567", "9941234567", "98412x4567", "<script>", "9841234567; drop", "+1 555 0199", "0000000000"):
			with self.assertRaises(frappe.ValidationError, msg=bad):
				nepal_mobile(bad)
		frappe.clear_messages()

	def test_empty_is_refused_only_when_required(self):
		self.assertEqual(nepal_mobile("", required=False), "")
		with self.assertRaises(frappe.ValidationError):
			nepal_mobile("")
		frappe.clear_messages()

	def test_creating_a_customer_checks_the_number(self):
		from trevo.trevo_pos.api import create_customer

		frappe.set_user("Administrator")
		with self.assertRaises(frappe.ValidationError):
			create_customer("Zz Phone Test", "call me")
		frappe.clear_messages()
		frappe.db.rollback()


class TestKitchenSwitch(unittest.TestCase):
	def setUp(self):
		self.commit, frappe.db.commit = frappe.db.commit, lambda *a, **k: None
		frappe.set_user("Administrator")

	def tearDown(self):
		frappe.db.rollback()
		frappe.db.commit = self.commit

	def test_off_means_no_kitchen_for_the_pos_and_on_brings_it_back(self):
		from trevo.trevo_pos import api

		unit = frappe.get_all("Trevo Production Unit", fields=["name", "branch"], limit=1)
		if not unit:
			self.skipTest("this site has no kitchen")
		unit = unit[0]
		trevo_counter_items.set_kitchen_on(unit.name, 0)
		self.assertEqual(frappe.db.get_value("Trevo Production Unit", unit.name, "disable"), 1)
		self.assertFalse(frappe.db.count("Trevo Production Unit", {"branch": unit.branch, "disable": 0}))
		trevo_counter_items.set_kitchen_on(unit.name, 1)
		self.assertEqual(frappe.db.get_value("Trevo Production Unit", unit.name, "disable"), 0)
		with self.assertRaises(frappe.ValidationError):
			trevo_counter_items.set_kitchen_on("no such kitchen", 1)
		frappe.clear_messages()


if __name__ == "__main__":
	frappe.init(site=sys.argv[1])
	frappe.connect()
	unittest.main(argv=["x"])
