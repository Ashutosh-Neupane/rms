"""Ingredients and recipes (trevo/trevo/api/trevo_stock.py)."""

import frappe

from trevo.trevo.api.trevo_stock import DONE_FIELD, make_custom_fields


def execute():
	make_custom_fields()
	# Bills from before recipes existed must not touch stock.
	frappe.db.sql(f"UPDATE `tabPOS Invoice` SET {DONE_FIELD} = 1 WHERE docstatus = 1")
