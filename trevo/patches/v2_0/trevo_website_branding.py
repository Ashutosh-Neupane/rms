"""Brand the guest-facing website (login page, "/", 404) as Trevo Restaurant.

Only fills Website Settings fields that are empty or still hold a stock Frappe
default, so anything an operator has customised is left alone. Safe to re-run.
"""

import frappe

APP_NAME = "Trevo Restaurant"
LOGO_192 = "/assets/trevo/brand/icon-192.png"
LOGO_512 = "/assets/trevo/brand/icon-512.png"
FAVICON = "/assets/trevo/brand/favicon-32.png"
APPLE_TOUCH_ICON = "/assets/trevo/brand/apple-touch-icon.png"
HEAD_HTML = f'<link rel="apple-touch-icon" href="{APPLE_TOUCH_ICON}">'

# Values Frappe ships out of the box that we are allowed to replace.
FRAPPE_DEFAULT_APP_NAMES = {"", "Frappe", "Frappe Framework", "ERPNext"}
FRAPPE_DEFAULT_HOME_PAGES = {"", "login"}


def execute():
	settings = frappe.get_single("Website Settings")
	changes = {}

	if (settings.app_name or "").strip() in FRAPPE_DEFAULT_APP_NAMES:
		changes["app_name"] = APP_NAME

	if not settings.app_logo:
		changes["app_logo"] = LOGO_192

	if not settings.banner_image:
		changes["banner_image"] = LOGO_512

	if not settings.splash_image:
		changes["splash_image"] = LOGO_512

	if not settings.favicon:
		changes["favicon"] = FAVICON

	if not settings.head_html:
		changes["head_html"] = HEAD_HTML

	if (settings.home_page or "").strip() in FRAPPE_DEFAULT_HOME_PAGES:
		changes["home_page"] = "index"

	if not changes:
		return

	for fieldname, value in changes.items():
		frappe.db.set_single_value("Website Settings", fieldname, value)

	frappe.clear_cache(doctype="Website Settings")
