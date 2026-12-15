"""Move each tablet staff PIN out of the profile row into Frappe's encrypted password store.

The field became a Password field; until this runs, the old PIN still sits in plain text in the
column. Safe to run again: a column holding only the mask is skipped.
"""

import frappe
from frappe.utils.password import set_encrypted_password

DOCTYPE = "Trevo Self Ordering Profile"


def execute():
	if not frappe.db.has_column(DOCTYPE, "staff_pin"):
		return
	for name, pin in frappe.db.sql(f"SELECT name, staff_pin FROM `tab{DOCTYPE}` WHERE IFNULL(staff_pin, '') != ''"):
		if set(pin) == {"*"}:
			continue  # already moved
		set_encrypted_password(DOCTYPE, name, pin, "staff_pin")
		frappe.db.set_value(DOCTYPE, name, "staff_pin", "*" * len(pin), update_modified=False)
