"""Seed fictional historical POS sales on an explicitly selected demo site only."""

from datetime import date, timedelta

import frappe


MARKER = "URY DEMO HISTORICAL SALES"
TEMPLATE_INVOICE = "INV-00004"
CUSTOMERS = [f"URY Demo Guest {number:02d}" for number in range(1, 7)]
START_DATE = date(2026, 9, 1)
ORDER_COUNT = 45


def _ensure_customers():
	for name in CUSTOMERS:
		if frappe.db.exists("Customer", name):
			continue
		frappe.get_doc(
			{
				"doctype": "Customer",
				"customer_name": name,
				"customer_type": "Individual",
				"customer_group": "Individual",
				"territory": "Nepal",
			}
		).insert(ignore_permissions=True)


def execute():
	"""Create 45 submitted, paid, take-away checks dated Sep-Nov 2026."""
	if frappe.local.site != "ury-report-demo.localhost":
		frappe.throw("Historical demo sales may only be seeded on ury-report-demo.localhost")

	if frappe.db.exists("POS Invoice", {"remarks": MARKER}):
		return {"created": 0, "message": "Historical URY demo data already exists"}

	template = frappe.get_doc("POS Invoice", TEMPLATE_INVOICE)
	if template.docstatus != 1:
		frappe.throw(f"Template invoice {TEMPLATE_INVOICE} must be submitted")

	_ensure_customers()
	created = []
	for index in range(ORDER_COUNT):
		invoice = frappe.copy_doc(template)
		invoice.name = None
		invoice.docstatus = 0
		invoice.amended_from = None
		invoice.customer = CUSTOMERS[index % len(CUSTOMERS)]
		invoice.restaurant_table = None
		invoice.order_type = "Take Away"
		invoice.posting_date = START_DATE + timedelta(days=index * 2)
		invoice.posting_time = f"{10 + (index % 11):02d}:{(index * 13) % 60:02d}:00"
		invoice.set_posting_time = 1
		# Keep the sales unprinted to represent valid pay-before-print transactions.
		# They are take-away checks, so table-print validation does not apply.
		invoice.invoice_printed = 0
		invoice.remarks = MARKER

		for item in invoice.items:
			item.qty = 1 + (index % 4)
			item.amount = item.qty * item.rate
			item.base_amount = item.qty * item.base_rate

		invoice.set("payments", [])
		invoice.calculate_taxes_and_totals()
		invoice.append(
			"payments",
			{"mode_of_payment": "Cash", "amount": invoice.rounded_total},
		)
		invoice.insert(ignore_permissions=True)
		invoice.submit()
		created.append(invoice.name)

	frappe.db.commit()
	return {
		"created": len(created),
		"first": created[0] if created else None,
		"last": created[-1] if created else None,
		"date_from": str(START_DATE),
		"date_to": str(START_DATE + timedelta(days=(ORDER_COUNT - 1) * 2)),
		"customers": len(CUSTOMERS),
	}


def repair_existing_dates():
	"""Align existing seeded POS and ledger dates after ERPNext's auto-date default."""
	if frappe.local.site != "ury-report-demo.localhost":
		frappe.throw("Historical demo dates may only be repaired on ury-report-demo.localhost")

	invoices = frappe.get_all(
		"POS Invoice",
		filters={"remarks": MARKER, "docstatus": 1},
		fields=["name"],
		order_by="name asc",
		limit_page_length=0,
	)
	for index, row in enumerate(invoices):
		posting_date = START_DATE + timedelta(days=index * 2)
		posting_time = f"{10 + (index % 11):02d}:{(index * 13) % 60:02d}:00"
		frappe.db.set_value(
			"POS Invoice", row.name,
			{"posting_date": posting_date, "posting_time": posting_time},
			update_modified=False,
		)
		for doctype in ("GL Entry", "Payment Ledger Entry"):
			frappe.db.set_value(
				doctype,
				{"voucher_type": "POS Invoice", "voucher_no": row.name},
				"posting_date",
				posting_date,
				update_modified=False,
			)
	frappe.db.commit()
	return {"repaired_invoices": len(invoices), "first_date": str(START_DATE), "last_date": str(START_DATE + timedelta(days=(len(invoices) - 1) * 2))}


def validate_reports():
	"""Summarize seeded records as the monthly sales report should see them."""
	if frappe.local.site != "ury-report-demo.localhost":
		frappe.throw("Demo report validation may only run on ury-report-demo.localhost")

	rows = frappe.db.sql(
		"""
		SELECT DATE_FORMAT(posting_date, '%%Y-%%m') AS month,
		       COUNT(*) AS invoices,
		       ROUND(SUM(grand_total), 2) AS sales
		FROM `tabPOS Invoice`
		WHERE remarks = %s AND docstatus = 1 AND status = 'Paid'
		GROUP BY DATE_FORMAT(posting_date, '%%Y-%%m')
		ORDER BY month
		""",
		(MARKER,),
		as_dict=True,
	)
	return {
		"count": sum(row.invoices for row in rows),
		"monthly_sales": rows,
		"all_paid_and_submitted": all(row.invoices > 0 for row in rows),
	}
