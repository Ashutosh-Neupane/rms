"""Dishes that do not need the kitchen: cakes, pastries, bottled drinks, anything served from the counter.

A kitchen ticket is made per kitchen (Trevo Production Unit) from the item groups that kitchen cooks.
A dish whose group is in no kitchen gets no ticket. To make that a choice and not a mistake:

* Item Group.custom_no_kitchen marks a group as "served from the counter". Such dishes skip the
  kitchen quietly. A dish in a group that is in neither a kitchen nor a counter group still shows
  the old orange note ("not in any production"), because that is usually a forgotten setting.
* The dish form has one switch, "This dish needs the kitchen". Behind it, this module picks the
  item group: the kitchen's group, or the shared "Counter Items" group.
"""

import frappe
from frappe import _

from trevo.trevo.api.trevo_sample import _dish_group

FIELD = "custom_no_kitchen"
COUNTER_GROUP = "Counter Items"
MANAGER_ROLES = {"Trevo Manager", "Trevo Admin", "System Manager", "Self Ordering Manager"}


def ensure_custom_fields():
	"""Item Group: the 'no kitchen' switch (after_migrate)."""
	from frappe.custom.doctype.custom_field.custom_field import create_custom_fields

	create_custom_fields(
		{
			"Item Group": [
				{
					"fieldname": FIELD,
					"label": "Served from the counter (no kitchen ticket)",
					"fieldtype": "Check",
					"default": "0",
					"insert_after": "parent_item_group",
					"description": "Dishes in this group (cakes, bottled drinks) never go to a kitchen screen.",
				}
			]
		},
		update=True,
	)


def _check_manager():
	if frappe.session.user != "Administrator" and not (MANAGER_ROLES & set(frappe.get_roles())):
		frappe.throw(_("Only managers can change this."), frappe.PermissionError)


def _branch(branch):
	"""'All branches' is fine when the site has one restaurant; with several, the caller must pick."""
	if branch in (None, "", "all"):
		branches = frappe.get_all("Trevo Restaurant", pluck="branch", limit=2)
		if len(branches) == 1:
			return branches[0]
		frappe.throw(_("Pick a branch first."))
	return branch


def counter_groups():
	"""Every item group marked 'served from the counter'."""
	if not frappe.get_meta("Item Group").has_field(FIELD):
		return set()
	return set(frappe.get_all("Item Group", filters={FIELD: 1}, pluck="name"))


def needs_kitchen(item_group):
	return item_group not in counter_groups()


def _counter_group():
	"""The shared 'Counter Items' group, made on first use."""
	if not frappe.db.exists("Item Group", COUNTER_GROUP):
		frappe.get_doc(
			{"doctype": "Item Group", "item_group_name": COUNTER_GROUP, "parent_item_group": "All Item Groups", "is_group": 0, FIELD: 1}
		).insert(ignore_permissions=True)
	elif not frappe.db.get_value("Item Group", COUNTER_GROUP, FIELD):
		frappe.db.set_value("Item Group", COUNTER_GROUP, FIELD, 1)
	return COUNTER_GROUP


def group_for(branch, kitchen):
	"""The item group a new dish gets: the kitchen's group, or the counter group."""
	return _dish_group(branch) if kitchen else _counter_group()


@frappe.whitelist(methods=["POST"])
def get_dish_group(branch=None, kitchen=1):
	"""The item group for a new dish. kitchen=1: the branch's kitchen group. kitchen=0: Counter Items."""
	_check_manager()
	return group_for(_branch(branch), frappe.utils.cint(kitchen))


@frappe.whitelist(methods=["GET"])
def get_needs_kitchen(items):
	"""{item: 1 or 0} for the dish form. 0 means served from the counter."""
	_check_manager()
	items = frappe.parse_json(items) if isinstance(items, str) else items
	if not isinstance(items, list) or not all(isinstance(i, str) for i in items):
		frappe.throw(_("Send a list of dish codes."))
	counters = counter_groups()
	groups = dict(frappe.get_all("Item", filters={"name": ["in", items]}, fields=["name", "item_group"], as_list=True))
	return {i: 0 if groups.get(i) in counters else 1 for i in items}


@frappe.whitelist(methods=["POST"])
def set_kitchen_on(unit, on=1):
	"""Switch a kitchen on or off. Off: no kitchen tickets are made for it and the branch works like a counter cafe
	(POS hides the Kitchen link); the kitchen, its printers and item groups are kept, so On brings it back as it was."""
	_check_manager()
	if not frappe.db.exists("Trevo Production Unit", unit):
		frappe.throw(_("That kitchen does not exist."))
	frappe.db.set_value("Trevo Production Unit", unit, "disable", 0 if frappe.utils.cint(on) else 1)
	return {"unit": unit, "on": 1 if frappe.utils.cint(on) else 0}


@frappe.whitelist(methods=["POST"])
def set_needs_kitchen(item, kitchen, branch=None):
	"""Move a dish (and its size variants) to the kitchen group or the counter group."""
	_check_manager()
	if not frappe.db.exists("Item", item):
		frappe.throw(_("Dish {0} was not found.").format(item))
	kitchen = frappe.utils.cint(kitchen)
	branch = _branch(branch)
	current = frappe.db.get_value("Item", item, "item_group")
	if kitchen and current in _kitchen_groups(branch):
		return current  # already in a kitchen group
	if not kitchen and current in counter_groups():
		return current  # already a counter group
	group = group_for(branch, kitchen)
	frappe.db.set_value("Item", item, "item_group", group)
	# the size variants are marked on their menu rows (Trevo Menu Item.custom_variant_of), not on the Item
	for variant in set(frappe.get_all("Trevo Menu Item", filters={"custom_variant_of": item}, pluck="item")):
		frappe.db.set_value("Item", variant, "item_group", group)
	return group


def _kitchen_groups(branch):
	units = frappe.get_all("Trevo Production Unit", filters={"branch": branch, "disable": 0}, pluck="name")
	return set(frappe.get_all("Trevo Production Item Groups", filters={"parent": ["in", units or [""]]}, pluck="item_group"))


def unrouted_dishes(branch):
	"""Dishes on the menu whose group is in no kitchen and not marked as counter: they would reach nobody."""
	routed = _kitchen_groups(branch) | counter_groups()
	rows = frappe.get_all(
		"Trevo Menu Item", filters={"disabled": 0}, fields=["item"], distinct=True
	)
	groups = dict(
		frappe.get_all("Item", filters={"name": ["in", [r.item for r in rows] or [""]]}, fields=["name", "item_group"], as_list=True)
	)
	return sorted(i for i, g in groups.items() if g not in routed)
