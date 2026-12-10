"""Drop the legacy "Trevo" token from the KOT naming series on POS Profiles.

New KOTs are named KOT-00001 / CNCL-KOT-00001. Existing documents keep their names.
"""

import frappe


def execute():
	frappe.db.sql(
		"update `tabPOS Profile` set custom_kot_naming_series = 'KOT-' "
		"where custom_kot_naming_series = 'KOT-Trevo-'"
	)
