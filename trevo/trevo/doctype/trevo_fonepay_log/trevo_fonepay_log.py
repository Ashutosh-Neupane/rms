import frappe
from frappe.model.document import Document
from frappe.utils import add_days, now_datetime

KEEP_DAYS = 120


class TrevoFonepayLog(Document):
	pass


def delete_old_logs():
	"""Daily: Fonepay request/response logs are kept for 120 days, then deleted."""
	frappe.db.delete("Trevo Fonepay Log", {"creation": ["<", add_days(now_datetime(), -KEEP_DAYS)]})
