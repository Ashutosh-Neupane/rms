import frappe

no_cache = 1

DEFAULT_RESTAURANT_NAME = "Trevo Restaurant"
DESCRIPTION = "See our menu, dishes and prices."


def get_context(context):
	restaurant_name = (
		frappe.db.get_value("Trevo Restaurant", {}, "name", order_by="creation asc") or DEFAULT_RESTAURANT_NAME
	)
	logged_in = frappe.session.user != "Guest"
	logo = "/assets/trevo/brand/icon-512.png"

	context.restaurant_name = restaurant_name
	context.logged_in = logged_in
	context.logo = logo
	context.title = restaurant_name
	context.metatags = {
		"description": DESCRIPTION,
		"og:title": restaurant_name,
		"og:description": DESCRIPTION,
		"og:type": "website",
		"og:image": logo,
		"twitter:card": "summary",
	}
	return context
