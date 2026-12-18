"""Mobile numbers for Nepali SIMs.

A Nepali mobile number is 10 digits and starts with 96, 97 or 98 (NTC 984-986 and 974-976, Ncell 980-982 and 970,
Smart Cell 961-962 and 988). People type +977 98..., 977 98..., or put spaces and dashes in: those are fine and are
saved as the plain 10 digits. Letters, short numbers and anything else are refused, so a text can never be saved
as a phone number or sent on to an SMS service.
"""

import re

import frappe
from frappe import _

NEPAL_MOBILE = re.compile(r"^9[678]\d{8}$")


def nepal_mobile(value, required=True):
	"""The 10 digit number, or "" when it is empty and not required. Throws for anything that is not a Nepali mobile."""
	text = (value or "").strip() if isinstance(value, str) else ("" if value is None else str(value))
	if not text:
		if required:
			frappe.throw(_("Enter a mobile number."))
		return ""
	if re.search(r"[^\d\s\-+()]", text):
		frappe.throw(_("A mobile number has digits only, for example 9841234567."))
	digits = re.sub(r"\D", "", text)
	if digits.startswith("977") and len(digits) == 13:
		digits = digits[3:]
	if not NEPAL_MOBILE.match(digits):
		frappe.throw(_("Enter a Nepali mobile number: 10 digits starting with 96, 97 or 98, for example 9841234567."))
	return digits
