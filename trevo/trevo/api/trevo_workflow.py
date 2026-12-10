"""Workflow switches: how food moves from the kitchen to the guest.

Presets set the switches; the owner may also set them one by one (preset becomes Custom).
  Simple cafe   kitchen marks Ready, the waiter is told, nothing more to confirm.
  Restaurant    the waiter is told and confirms the food reached the table.
  Hotel strict  as Restaurant, and the bill can only be paid after the food was served.
"""

import frappe
from frappe import _
from frappe.utils import cint

SETTINGS = "Trevo Workflow Settings"
MANAGER_ROLES = {"System Manager", "Trevo Admin", "Trevo Manager"}
PRESETS = {
	"Simple cafe": {"notify_waiter": 1, "track_delivery": 0, "serve_before_payment": 0},
	"Restaurant": {"notify_waiter": 1, "track_delivery": 1, "serve_before_payment": 0},
	"Hotel strict": {"notify_waiter": 1, "track_delivery": 1, "serve_before_payment": 1},
}
SWITCHES = ("notify_waiter", "track_delivery", "serve_before_payment")


def get_switches():
	"""Current switches. Falls back to the Restaurant preset when never saved."""
	try:
		s = frappe.get_cached_doc(SETTINGS)
	except Exception:
		return dict(PRESETS["Restaurant"])
	if not s.get("preset"):
		return dict(PRESETS["Restaurant"])
	return {k: cint(s.get(k)) for k in SWITCHES}


def _check_manager():
	if frappe.session.user != "Administrator" and not (MANAGER_ROLES & set(frappe.get_roles())):
		frappe.throw(_("Only managers can change the workflow."), frappe.PermissionError)


@frappe.whitelist(methods=["GET"])
def get_workflow():
	_check_manager()
	s = frappe.get_doc(SETTINGS)
	return {"preset": s.preset or "Restaurant", **get_switches(), "presets": list(PRESETS)}


@frappe.whitelist(methods=["POST"])
def save_workflow(preset, notify_waiter=None, track_delivery=None, serve_before_payment=None):
	_check_manager()
	s = frappe.get_doc(SETTINGS)
	if preset in PRESETS:
		values, name = PRESETS[preset], preset
	else:
		values = {
			"notify_waiter": cint(notify_waiter),
			"track_delivery": cint(track_delivery),
			"serve_before_payment": cint(serve_before_payment),
		}
		name = next((p for p, v in PRESETS.items() if v == values), "Custom")
	if values["serve_before_payment"] and not values["track_delivery"]:
		frappe.throw(_("Payment after serving needs the waiter to confirm the food reached the table."))
	s.preset = name
	for k, v in values.items():
		s.set(k, v)
	s.save(ignore_permissions=True)
	frappe.clear_cache(doctype=SETTINGS)
	return get_workflow()


def check_served_before_payment(doc, method=None):
	"""POS Invoice before_submit: with the strict switch on, every kitchen ticket must be confirmed at the table."""
	if doc.get("is_return") or not get_switches()["serve_before_payment"]:
		return
	waiting = frappe.get_all(
		"Trevo KOT",
		filters={
			"invoice": doc.name,
			"docstatus": ["<", 2],
			"type": ["not in", ["Cancelled", "Partially cancelled"]],
			"delivered_at": ["is", "not set"],
		},
		pluck="name",
		limit=3,
	)
	if waiting:
		frappe.throw(
			_("The food is not marked as served yet ({0}). Confirm it reached the table, then take payment.").format(", ".join(waiting)),
			title=_("Food not served"),
		)
