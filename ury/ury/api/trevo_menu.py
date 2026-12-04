"""Guest-facing digital menu and the QR codes that lead to it.

* get_public_menu: a read-only menu anyone can open by scanning the menu QR
  (no login, no ordering). Only restaurants with "Public QR menu" switched on.
* get_qr_setup / enable_table_ordering: staff side of the /ury "QR Codes" page —
  the menu QR, and per-table ordering QRs from a Self Ordering Profile.
"""

import frappe
from frappe import _
from frappe.utils import cint

FOOD_TYPES = ("Veg", "Non-Veg", "Egg")
STAFF_ROLES = {"URY Manager", "URY Admin", "System Manager", "Self Ordering Manager"}


def _public_restaurant(restaurant=None):
	filters = {"custom_public_menu": 1}
	if restaurant:
		filters["name"] = restaurant
	names = frappe.get_all("URY Restaurant", filters=filters, pluck="name", limit=2)
	if not names or (not restaurant and len(names) > 1):
		frappe.throw(_("This menu is not available."), frappe.DoesNotExistError)
	return names[0]


@frappe.whitelist(allow_guest=True, methods=["GET"])
def get_public_menu(restaurant=None):
	name = _public_restaurant(restaurant)
	r = frappe.db.get_value(
		"URY Restaurant",
		name,
		["name", "image", "branch", "active_menu", "custom_menu_tagline", "address"],
		as_dict=True,
	)
	if not r.active_menu:
		frappe.throw(_("This restaurant has no menu yet."), frappe.DoesNotExistError)

	rows = frappe.db.sql(
		"""SELECT mi.item, mi.item_name, mi.rate, mi.special_dish, mi.course, mi.idx,
			i.image, i.custom_food_type AS food_type, i.custom_prep_time AS prep_time,
			i.custom_guest_description AS description
		FROM `tabURY Menu Item` mi JOIN `tabItem` i ON i.name = mi.item
		WHERE mi.parent = %s AND mi.disabled = 0 AND i.disabled = 0
		ORDER BY mi.idx""",
		r.active_menu,
		as_dict=True,
	)
	course_order = {c: i for i, c in enumerate(frappe.get_all("URY Menu Course", pluck="name", order_by="creation asc"))}
	courses = sorted({row.course or "Other" for row in rows}, key=lambda c: course_order.get(c, 999))
	icons = dict(frappe.get_all("URY Menu Course", fields=["name", "icon"], as_list=True))

	address = None
	if r.address:
		a = frappe.db.get_value("Address", r.address, ["address_line1", "city", "phone"], as_dict=True)
		if a:
			address = {"line": ", ".join(x for x in (a.address_line1, a.city) if x), "phone": a.phone}

	return {
		"restaurant": r.name,
		"tagline": r.custom_menu_tagline,
		"logo": r.image,
		"address": address,
		"currency": frappe.db.get_default("currency"),
		"courses": [{"name": c, "icon": icons.get(c)} for c in courses],
		"items": [
			{
				"item": row.item,
				"name": _(row.item_name),
				"rate": row.rate,
				"course": row.course or "Other",
				"image": row.image,
				"food_type": row.food_type or None,
				"prep_time": cint(row.prep_time) or None,
				"description": row.description,
				"special": cint(row.special_dish),
			}
			for row in rows
		],
	}


def dish_details(item_codes):
	"""Food type, cooking time and guest description for each Item code."""
	if not item_codes:
		return {}
	rows = frappe.get_all(
		"Item",
		filters={"name": ["in", list(item_codes)]},
		fields=["name", "custom_food_type", "custom_prep_time", "custom_guest_description"],
	)
	return {
		r.name: {
			"food_type": r.custom_food_type or None,
			"prep_time": cint(r.custom_prep_time) or None,
			"description": r.custom_guest_description,
		}
		for r in rows
	}


def restaurant_card(restaurant):
	"""Name, logo and tagline shown at the top of guest pages."""
	r = frappe.db.get_value("URY Restaurant", restaurant, ["name", "image", "custom_menu_tagline"], as_dict=True)
	if not r:
		return None
	return {"name": r.name, "logo": r.image, "tagline": r.custom_menu_tagline}


def course_order():
	return frappe.get_all("URY Menu Course", pluck="name", order_by="creation asc")


# ------------------------------------------------------------------- staff side


def _check_staff():
	if frappe.session.user != "Administrator" and not (STAFF_ROLES & set(frappe.get_roles())):
		frappe.throw(_("Only managers can manage QR codes."), frappe.PermissionError)


@frappe.whitelist(methods=["GET"])
def get_qr_setup(branch=None):
	"""Everything the QR Codes page shows: menu QR per restaurant, table QRs per profile.

	Links are paths; the page adds its own origin so they work behind any proxy or tunnel.
	"""
	_check_staff()
	from ury.ury.api.self_ordering import generate_qr_token

	filters = {"branch": branch} if branch and branch != "all" else {}
	restaurants = []
	for r in frappe.get_all(
		"URY Restaurant", filters=filters, fields=["name", "branch", "image", "custom_public_menu", "custom_menu_tagline"]
	):
		profile = frappe.db.get_value(
			"URY Self Ordering Profile",
			{"restaurant": r.name, "enabled": 1},
			["name", "enable_qr_table_ordering", "enable_qr_pickup_ordering"],
			as_dict=True,
		)
		tables = []
		pickup_url = None
		if profile:
			if profile.enable_qr_table_ordering:
				for t in frappe.get_all(
					"URY Table",
					filters={"restaurant": r.name, "is_take_away": 0},
					fields=["name", "restaurant_room", "no_of_seats"],
					order_by="restaurant_room, name",
				):
					t["url"] = f"/order?t={generate_qr_token(profile.name, t.name)}"
					tables.append(t)
			if profile.enable_qr_pickup_ordering:
				pickup_url = f"/order?t={generate_qr_token(profile.name)}"
		restaurants.append(
			{
				"name": r.name,
				"branch": r.branch,
				"logo": r.image,
				"tagline": r.custom_menu_tagline,
				"public_menu": cint(r.custom_public_menu),
				"menu_url": f"/order/menu?r={frappe.utils.quote(r.name)}",
				"ordering_profile": profile.name if profile else None,
				"pickup_url": pickup_url,
				"tables": tables,
			}
		)
	return restaurants


@frappe.whitelist(methods=["POST"])
def set_public_menu(restaurant, enabled, tagline=None):
	_check_staff()
	doc = frappe.get_doc("URY Restaurant", restaurant)
	doc.check_permission("write")
	doc.custom_public_menu = cint(enabled)
	if tagline is not None:
		doc.custom_menu_tagline = (tagline or "").strip()[:140]
	doc.save()
	return {"ok": True}


@frappe.whitelist(methods=["POST"])
def enable_table_ordering(restaurant):
	"""Create the Self Ordering Profile that table QR codes are signed with."""
	_check_staff()
	existing = frappe.db.get_value("URY Self Ordering Profile", {"restaurant": restaurant}, "name")
	if existing:
		frappe.db.set_value("URY Self Ordering Profile", existing, {"enabled": 1, "enable_qr_table_ordering": 1})
		return existing

	branch = frappe.db.get_value("URY Restaurant", restaurant, "branch")
	pos_profile = frappe.db.get_value("POS Profile", {"branch": branch, "disabled": 0}, "name")
	if not pos_profile:
		frappe.throw(_("Create a POS Profile for branch {0} first.").format(branch))
	customer = frappe.db.get_value("POS Profile", pos_profile, "customer")
	doc = frappe.get_doc(
		{
			"doctype": "URY Self Ordering Profile",
			"profile_name": f"{restaurant} QR",
			"restaurant": restaurant,
			"branch": branch,
			"pos_profile": pos_profile,
			"default_customer": customer,
			"enabled": 1,
			"enable_qr_table_ordering": 1,
			"enable_qr_pickup_ordering": 1,
		}
	)
	doc.name = doc.profile_name  # the doctype is named by prompt
	doc.insert()
	return doc.name


# ----------------------------------------------------------------------- setup


def make_custom_fields():
	from frappe.custom.doctype.custom_field.custom_field import create_custom_fields

	create_custom_fields(
		{
			"Item": [
				{
					"fieldname": "custom_food_type",
					"label": "Food Type",
					"fieldtype": "Select",
					"options": "\n" + "\n".join(FOOD_TYPES),
					"insert_after": "item_group",
				},
				{
					"fieldname": "custom_prep_time",
					"label": "Preparation Time (minutes)",
					"fieldtype": "Int",
					"insert_after": "custom_food_type",
				},
				{
					"fieldname": "custom_guest_description",
					"label": "Menu Description",
					"fieldtype": "Small Text",
					"description": "Shown to guests on the QR menu.",
					"insert_after": "custom_prep_time",
				},
			],
			"URY Restaurant": [
				{
					"fieldname": "custom_public_menu",
					"label": "Public QR Menu",
					"fieldtype": "Check",
					"default": "1",
					"description": "Anyone who scans the menu QR can see the menu and prices (view only).",
					"insert_after": "active_menu",
				},
				{
					"fieldname": "custom_menu_tagline",
					"label": "Menu Tagline",
					"fieldtype": "Data",
					"insert_after": "custom_public_menu",
				},
			],
		},
		update=True,
	)
