"""Manager reports: every report counts the same bills, adds up to the books, and shows each manager only
what they may see. Everything is rolled back, so it can run on a live-like site:

cd sites && ../env/bin/python -W ignore -m trevo.trevo.api.test_trevo_reports <site>

The bills are made on a day far in the future (DAY) so nothing on the site mixes with them.
"""

import sys
import unittest
from datetime import datetime
from unittest.mock import patch

import frappe
from frappe.utils import add_days, flt, today

from trevo.trevo.report_api import customers, employees, items, sales
from trevo.trevo.report_api import utils as report_utils

DAY = "2031-03-10"
NEXT = "2031-03-11"


class ReportTestCase(unittest.TestCase):
	def setUp(self):
		self.commit, frappe.db.commit = frappe.db.commit, lambda *a, **k: None
		frappe.set_user("Administrator")
		frappe.db.savepoint("t")
		self.profile = frappe.get_all(
			"POS Profile", filters={"disabled": 0, "branch": ["is", "set"]}, fields=["name", "company", "branch", "customer"], order_by="creation", limit=1
		)[0]
		self.branch = self.profile.branch

	def tearDown(self):
		frappe.set_user("Administrator")
		frappe.db.rollback()
		frappe.db.commit = self.commit
		frappe.clear_cache()

	def bill(self, when=(DAY, "12:00:00"), lines=(), **values):
		"""A submitted POS bill written straight to the tables (only what the reports read)."""
		doc = frappe.get_doc({"doctype": "POS Invoice", "pos_profile": self.profile.name, "company": self.profile.company})
		doc.name = frappe.generate_hash(length=10)
		doc.docstatus, doc.status = 1, values.pop("status", "Paid")
		doc.posting_date, doc.posting_time = when
		doc.branch = values.pop("branch", self.branch)
		doc.order_type = values.pop("order_type", "Take Away")
		doc.customer = values.pop("customer", self.profile.customer or "R2 Walk-in")
		for k, v in values.items():
			doc.set(k, v)
		for code, qty, amount, net_amount in lines:
			row = doc.append("items", {"item_code": code, "item_name": code, "qty": qty, "amount": amount, "net_amount": net_amount})
			row.docstatus = 1
		doc.db_insert()
		for row in doc.items:
			row.parent, row.name = doc.name, frappe.generate_hash(length=10)
			row.db_insert()
		return doc

	def make_user(self, role, branch=None):
		email = f"r2.{frappe.generate_hash(length=6)}@example.com"
		user = frappe.get_doc({"doctype": "User", "email": email, "first_name": "R2", "send_welcome_email": 0, "roles": [{"role": role}]})
		user.flags.ignore_permissions = True
		user.insert()
		if branch:
			frappe.get_doc({"doctype": "User Permission", "user": email, "allow": "Branch", "for_value": branch}).insert(ignore_permissions=True)
		frappe.clear_cache()
		return email


class TestEveryReportCountsTheSameBills(ReportTestCase):
	def setUp(self):
		super().setUp()
		# A sale that is still owed (pay later), and a refund that is not merged into the day's invoice yet.
		self.bill(grand_total=1000, net_total=885, total_taxes_and_charges=115, status="Partly Paid", outstanding_amount=300, waiter="Administrator")
		self.bill(grand_total=-200, net_total=-177, total_taxes_and_charges=-23, status="Return", is_return=1, waiter="Administrator", when=(DAY, "13:00:00"))

	def test_sales_reports_agree(self):
		b = self.branch
		today_ = sales.get_today_sales(branch=b, date=DAY)
		self.assertEqual((today_["grand_total"], today_["item_total"], today_["total_invoices"]), (800, 708, 1))  # the refund is no extra bill
		self.assertEqual(today_["on_account"], 300)
		rows = sales.get_daywise_sales(DAY, DAY, branch=b)["rows"]
		self.assertEqual((rows[0]["grand_total"], rows[0]["total_invoices"]), (800, 1))
		listing = sales.get_daywise_invoices(DAY, DAY, branch=b)
		self.assertEqual(listing["pagination"]["total"], 2)  # the list shows both documents
		self.assertEqual(sum(r["grand_total"] for r in listing["invoices"]), 800)
		timed = sales.get_time_wise_sales(branch=b, date=DAY)["summary"]
		self.assertEqual((timed["total_sales"], timed["total_bills"]), (800, 1))
		service = sales.get_service_wise_sales(DAY, DAY, branch=b)["summary"]
		self.assertEqual((service["total_revenue"], service["total_orders"]), (800, 1))
		abv = sales.get_average_bill_value(DAY, DAY, branch=b)["summary"]
		self.assertEqual((abv["total_sales"], abv["total_bills"], abv["average_abv"]), (800, 1, 800))
		emp = employees.get_employee_sales(DAY, DAY, branch=b)["summary"]
		self.assertEqual((emp["period_total_sales"], emp["period_total_invoices"]), (800, 1))

	def test_all_branches_view_adds_the_same_bills(self):
		self.assertEqual(sales.get_today_sales(date=DAY)["grand_total"], 800)
		self.assertEqual(sales.get_daywise_sales(DAY, DAY)["summary"]["period_total"], 800)

	def test_a_bill_without_a_waiter_is_still_in_employee_sales(self):
		self.bill(grand_total=100, net_total=88, waiter=None, when=(DAY, "14:00:00"))
		summary = employees.get_employee_sales(DAY, DAY, branch=self.branch)
		self.assertEqual(summary["summary"]["period_total_sales"], 900)
		self.assertIn("No waiter", [e["employee_name"] for e in summary["employees"]])


class TestItemsAddUp(ReportTestCase):
	def test_item_wise_sales_equals_the_net_sales_of_the_bills(self):
		# 500 of dishes, Rs 50 off as an amount (not a percent), VAT inside the price.
		self.bill(grand_total=450, net_total=398.23, discount_amount=50, lines=[("R2 Dish A", 2, 300, 238.94), ("R2 Dish B", 1, 200, 159.29)])
		report = items.get_item_wise_sales(DAY, DAY, branch=self.branch)
		self.assertAlmostEqual(report["summary"]["total_amount"], 398.23, places=2)
		self.assertEqual(sales.get_today_sales(branch=self.branch, date=DAY)["item_total"], 398.23)
		one = employees.get_employee_item_wise_sales("Administrator", DAY, DAY, branch=self.branch)
		self.assertEqual(one["summary"]["total_amount"], 0)  # no bill of his on that day

	def test_item_wise_sales_of_one_waiter(self):
		self.bill(waiter="Administrator", grand_total=100, net_total=88.5, lines=[("R2 Dish A", 1, 100, 88.5)])
		one = employees.get_employee_item_wise_sales("Administrator", DAY, DAY, branch=self.branch)
		self.assertEqual(one["summary"]["total_amount"], 88.5)

	def test_dashboard_top_dishes_use_the_same_figures(self):
		from trevo.trevo.api import dashboard

		self.bill(when=(today(), "12:00:00"), grand_total=450, net_total=398.23, lines=[("R2 Top Dish", 3, 500, 398.23)])
		top = {t["item_name"]: t for t in dashboard.get_dashboard_charts(branch=self.branch)["top_items"]}
		self.assertAlmostEqual(top["R2 Top Dish"]["total_amount"], 398.23, places=2)


class TestGuests(ReportTestCase):
	def setUp(self):
		super().setUp()
		frappe.db.set_value("POS Profile", self.profile.name, "customer", "R2 Walk-in")
		self.profile.customer = "R2 Walk-in"

	def test_the_shared_walk_in_record_and_a_bill_without_customer_are_not_guests_either(self):
		shared = frappe.db.get_value("Customer", {"customer_name": "Walk-in Customer"})
		if not shared:
			self.skipTest("no shared Walk-in Customer record on this site")
		frappe.db.set_value("POS Profile", self.profile.name, "customer", None)
		self.bill(customer=shared, grand_total=100, net_total=88)
		self.bill(customer=shared, grand_total=100, net_total=88, when=(DAY, "13:00:00"))
		self.bill(customer="R2 Regular", customer_name="R2 Regular", grand_total=100, net_total=88)
		self.assertEqual(customers.get_repeated_customers(DAY, DAY, branch=self.branch)["summary"]["total_customers"], 1)

	def test_the_walk_in_customer_and_refunds_are_not_guests(self):
		self.bill(customer="R2 Walk-in", grand_total=100, net_total=88)
		self.bill(customer="R2 Walk-in", grand_total=100, net_total=88, when=(DAY, "13:00:00"))
		self.bill(customer="R2 Regular", customer_name="R2 Regular", grand_total=100, net_total=88)
		self.bill(customer="R2 Regular", customer_name="R2 Regular", grand_total=-100, net_total=-88, is_return=1, status="Return", when=(DAY, "15:00:00"))
		repeat = customers.get_repeated_customers(DAY, DAY, branch=self.branch)["summary"]
		self.assertEqual(repeat["total_customers"], 1)
		daywise = customers.get_daywise_customer_details(DAY, DAY, branch=self.branch)
		self.assertEqual([c["customer_id"] for c in daywise["customers"]], ["R2 Regular"])
		one = customers.get_customer_data("R2 Regular", DAY, DAY, branch=self.branch)["summary"]
		self.assertEqual((one["visit_count"], one["total_spend"]), (1, 0))  # one visit, and the refund took the money back


class TestBusinessDay(ReportTestCase):
	def setUp(self):
		super().setUp()
		frappe.get_doc({"doctype": "Trevo Report Settings", "branch": self.branch, "extended_hours": 1, "hours": 5}).insert(ignore_permissions=True)
		self.bill(when=(DAY, "23:00:00"), grand_total=100, net_total=88)
		self.bill(when=(NEXT, "02:00:00"), grand_total=200, net_total=177)  # after midnight: still the evening of DAY
		self.bill(when=(NEXT, "05:00:00"), grand_total=400, net_total=354)  # exactly at the cut-off: the new day only

	def test_the_cut_off_belongs_to_the_new_day_only(self):
		first = sales.get_today_sales(branch=self.branch, date=DAY)
		second = sales.get_today_sales(branch=self.branch, date=NEXT)
		self.assertEqual((first["grand_total"], first["total_invoices"]), (300, 2))
		self.assertEqual((second["grand_total"], second["total_invoices"]), (400, 1))
		rows = {r["date"]: r for r in sales.get_daywise_sales(DAY, NEXT, branch=self.branch)["rows"]}
		self.assertEqual((rows[DAY]["grand_total"], rows[NEXT]["grand_total"]), (300, 400))

	def test_time_wise_sales_follow_the_business_day(self):
		timed = sales.get_time_wise_sales(branch=self.branch, date=DAY, bucket_size_hours=2)
		self.assertEqual(timed["summary"]["total_sales"], 300)
		self.assertEqual(timed["intervals"][0]["start_hour"], 5)  # the day starts at 5 am
		by_label = {i["start_hour"]: i["sales"] for i in timed["intervals"]}
		self.assertEqual(by_label[23], 100)  # 23:00 is in the 23:00-01:00 slot
		self.assertEqual(by_label[1], 200)  # 02:00 falls in the 01:00-03:00 slot

	def test_today_means_the_open_business_day(self):
		night = datetime.strptime(f"{DAY} 01:00:00", "%Y-%m-%d %H:%M:%S")
		with patch("frappe.utils.now_datetime", return_value=night):
			self.assertEqual(str(report_utils.current_business_date(self.branch)), str(add_days(DAY, -1)))  # 1 am: yesterday's day
		frappe.db.set_value("Trevo Report Settings", {"branch": self.branch}, "hours", 0)
		with patch("frappe.utils.now_datetime", return_value=night):
			self.assertEqual(str(report_utils.current_business_date(self.branch)), DAY)


class TestPurchasesOfOneBranch(ReportTestCase):
	def test_purchase_history_for_a_branch_uses_its_stock_room(self):
		own = frappe.db.get_value("POS Profile", self.profile.name, "warehouse")
		other = frappe.db.get_value("Warehouse", {"name": ["!=", own], "is_group": 0})
		invoice = frappe.get_doc({"doctype": "Purchase Invoice", "company": self.profile.company, "supplier": "R2 Supplier"})
		invoice.name, invoice.docstatus, invoice.posting_date = frappe.generate_hash(length=10), 1, DAY
		for warehouse, amount in ((own, 300), (other, 700)):
			invoice.append("items", {"item_code": "R2 Flour", "item_name": "R2 Flour", "qty": 1, "rate": amount, "amount": amount, "warehouse": warehouse})
		invoice.db_insert()
		for row in invoice.items:
			row.parent, row.name = invoice.name, frappe.generate_hash(length=10)
			row.db_insert()
		if frappe.get_meta("Purchase Invoice").has_field("branch"):
			self.skipTest("purchases carry a branch on this site")
		everything = items.get_item_wise_purchase_history(DAY, DAY)["summary"]["total_amount"]
		mine = items.get_item_wise_purchase_history(DAY, DAY, branch=self.branch)["summary"]["total_amount"]
		self.assertEqual((everything, mine), (1000, 300))


class TestWhoMaySee(ReportTestCase):
	def setUp(self):
		super().setUp()
		self.bill(grand_total=500, net_total=442)

	def test_a_waiter_or_cashier_cannot_open_manager_reports(self):
		from trevo.trevo.api import trevo_pnl
		from trevo.trevo.report_api import ird

		for role in ("Trevo Captain", "Trevo Cashier", "Trevo Kitchen"):
			frappe.set_user(self.make_user(role))
			for call in (
				lambda: sales.get_today_sales(branch=self.branch),
				lambda: sales.get_daywise_sales(DAY, DAY),
				lambda: items.get_item_wise_sales(DAY, DAY),
				lambda: employees.get_employee_sales(DAY, DAY),
				lambda: customers.get_repeated_customers(DAY, DAY),
				lambda: trevo_pnl.get_profit(DAY, DAY),
				lambda: ird.get_sales_register(DAY, DAY),
			):
				with self.assertRaises(frappe.PermissionError):
					call()
			frappe.set_user("Administrator")

	def test_a_manager_limited_to_one_branch_sees_only_that_branch(self):
		from trevo.trevo.api import dashboard, trevo_pnl
		from trevo.trevo.report_api import ird

		other = frappe.db.get_value("Branch", {"name": ["!=", self.branch]})
		if not other:
			self.skipTest("only one branch on this site")
		self.bill(branch=other, grand_total=7000, net_total=6195)
		frappe.set_user(self.make_user("Trevo Manager", branch=self.branch))
		# "all branches" is only his own branch
		self.assertEqual(sales.get_today_sales(date=DAY)["grand_total"], 500)
		self.assertEqual(sales.get_daywise_sales(DAY, DAY)["summary"]["period_total"], 500)
		self.assertEqual(trevo_pnl.get_profit(DAY, DAY)["bills"], 1)
		self.assertEqual(ird.get_sales_register(DAY, DAY)["totals"]["bills"], 1)
		self.assertEqual(employees.get_employee_sales(DAY, DAY)["summary"]["period_total_sales"], 500)
		for call in (
			lambda: sales.get_today_sales(branch=other, date=DAY),
			lambda: trevo_pnl.get_profit(DAY, DAY, branch=other),
			lambda: dashboard.get_dashboard_summary(branch=other),
			lambda: ird.get_sales_register(DAY, DAY, branch=other),
			lambda: customers.get_repeated_customers(DAY, DAY, branch=other),
		):
			with self.assertRaises(frappe.PermissionError):
				call()


class TestDatesAndRanges(ReportTestCase):
	def test_empty_and_one_day_ranges(self):
		empty = sales.get_daywise_sales("2031-01-01", "2031-01-31", branch=self.branch)
		self.assertEqual((empty["summary"]["period_total"], empty["summary"]["total_invoices"]), (0, 0))
		self.assertEqual(sales.get_today_sales(branch=self.branch, date="2031-01-05")["grand_total"], 0)
		self.assertEqual(items.get_item_wise_sales("2031-01-01", "2031-01-02", branch=self.branch)["items"], [])

	def test_a_range_over_a_year_is_refused_and_two_months_add_up(self):
		with self.assertRaises(frappe.ValidationError):
			sales.get_daywise_sales("2029-01-01", "2031-01-01")
		self.bill(when=("2031-02-28", "23:50:00"), grand_total=100, net_total=88)
		self.bill(when=("2031-03-01", "00:10:00"), grand_total=200, net_total=177)
		rows = {r["date"]: r["grand_total"] for r in sales.get_daywise_sales("2031-02-27", "2031-03-02", branch=self.branch)["rows"]}
		self.assertEqual((rows["2031-02-28"], rows["2031-03-01"]), (100, 200))  # 23:50 and 00:10 are different days

	def test_the_fiscal_year_starts_on_shrawan_1(self):
		from trevo.trevo.utils import nepali_date as bs
		from datetime import date

		self.assertEqual(bs.fiscal_year_start(date(2025, 7, 16)), 2081)
		self.assertEqual(bs.fiscal_year_start(date(2025, 7, 17)), 2082)
		self.assertEqual(bs.format_bs(date(2025, 7, 17)), "2082-04-01")


if __name__ == "__main__":
	frappe.init(site=sys.argv[1], sites_path=".")
	frappe.connect()
	result = unittest.main(argv=[sys.argv[0]], exit=False, verbosity=1).result
	frappe.destroy()
	sys.exit(0 if result.wasSuccessful() else 1)
