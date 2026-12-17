"""Kitchen to table as a Frappe Workflow on the kitchen ticket (Trevo KOT).

Each restaurant chooses its steps: a cafe counter goes straight from Ordered to Ready; a restaurant has the
kitchen start cooking and the waiter confirm the food reached the table; a hotel adds a head chef's quality
check; a takeaway kitchen packs. Trevo writes those steps as the Frappe Workflow "Trevo Kitchen Flow", so:

* Frappe checks who may take each step (kitchen roles, managers for a check, waiters for Served);
* every ticket carries its step in `workflow_state`, and each change is kept in the ticket's history;
* a System Manager can still open the same workflow in Frappe's Workflow builder.

The steps have fixed meanings for Trevo: the first is "Ordered"; the ones in between are kitchen steps;
"Ready" is what the Ready button always did (the ticket leaves the board and the waiter is told); "Served"
(only when the waiter confirms) records that the food reached the table. Old switches (tell the waiter,
payment only after serving) stay in Trevo Workflow Settings.
"""

import json

import frappe
from frappe import _
from frappe.utils import cint

from trevo.trevo.api.trevo_workflow import MANAGER_ROLES, SETTINGS

WORKFLOW = "Trevo Kitchen Flow"
DOCTYPE = "Trevo KOT"
FIELD = "workflow_state"
ORDERED, READY, SERVED = "Ordered", "Ready", "Served"
FIXED = (ORDERED, READY, SERVED)
WHO_ROLES = {
	"kitchen": ["Trevo Kitchen", "Trevo Captain", "Trevo Manager", "Trevo Admin", "System Manager"],
	"manager": ["Trevo Manager", "Trevo Admin", "System Manager"],
	"waiter": ["Trevo Captain", "Trevo Cashier", "Trevo Manager", "Trevo Admin", "System Manager"],
}
MAX_STEPS, MAX_NAME = 5, 30
OLD_PRESETS = {"Simple cafe": "Counter or cafe", "Restaurant": "Restaurant", "Hotel strict": "Hotel or fine dining"}

# Ready-made flows. A step is {"state": what the ticket is now, "action": the button, "who": kitchen | manager}.
TEMPLATES = {
	"Counter or cafe": {
		"text": "Order straight to Ready. Nothing to confirm at the table.",
		"steps": [],
		"track_delivery": 0,
		"serve_before_payment": 0,
	},
	"Restaurant": {
		"text": "The kitchen starts cooking, marks Ready, and the waiter confirms the food reached the table.",
		"steps": [{"state": "Cooking", "action": "Start cooking", "who": "kitchen"}],
		"track_delivery": 1,
		"serve_before_payment": 0,
	},
	"Hotel or fine dining": {
		"text": "The head chef checks each plate before it leaves; the bill is paid only after serving.",
		"steps": [
			{"state": "Cooking", "action": "Start cooking", "who": "kitchen"},
			{"state": "Quality check", "action": "Send for check", "who": "kitchen"},
		],
		"check_by_manager": True,
		"track_delivery": 1,
		"serve_before_payment": 1,
	},
	"Takeaway and delivery": {
		"text": "Cook, then pack and label before the rider or guest takes it.",
		"steps": [
			{"state": "Cooking", "action": "Start cooking", "who": "kitchen"},
			{"state": "Packed", "action": "Pack", "who": "kitchen"},
		],
		"track_delivery": 0,
		"serve_before_payment": 0,
	},
}


def _template_steps(name):
	t = TEMPLATES[name]
	return [dict(s, who="manager") if t.get("check_by_manager") and s["state"] == "Quality check" else dict(s) for s in t["steps"]]


def _check_manager():
	if frappe.session.user != "Administrator" and not (MANAGER_ROLES & set(frappe.get_roles())):
		frappe.throw(_("Only managers can change the kitchen steps."), frappe.PermissionError)


def _ready():
	"""The site has been migrated to the kitchen steps (field on the settings and on the ticket)."""
	return frappe.get_meta(SETTINGS).has_field("kitchen_steps")


def _steps_saved():
	raw = frappe.db.get_single_value(SETTINGS, "kitchen_steps") if _ready() else None
	try:
		steps = json.loads(raw) if raw else None
	except ValueError:
		steps = None
	if steps is None:  # never set: the Restaurant steps
		return [dict(s) for s in TEMPLATES["Restaurant"]["steps"]]
	return steps


def _clean_steps(steps):
	if isinstance(steps, str):
		steps = frappe.parse_json(steps)
	if not isinstance(steps, list):
		frappe.throw(_("The steps are not readable."))
	if len(steps) > MAX_STEPS:
		frappe.throw(_("Keep it to {0} kitchen steps or fewer.").format(MAX_STEPS))
	out, seen = [], set(FIXED)
	for s in steps:
		s = s if isinstance(s, dict) else {}
		state = str(s.get("state") or "").strip()
		action = str(s.get("action") or "").strip() or state
		who = s.get("who") if s.get("who") in ("kitchen", "manager") else "kitchen"
		if not state or len(state) > MAX_NAME or len(action) > MAX_NAME:
			frappe.throw(_("Give every step a short name (up to {0} letters).").format(MAX_NAME))
		if any(c in state + action for c in "<>{}[]%#\\/\"'"):
			frappe.throw(_("Use only letters, numbers and spaces in step names."))
		if state.lower() in {x.lower() for x in seen}:
			frappe.throw(_("Each step needs its own name; {0} is used twice or is a fixed step.").format(state))
		seen.add(state)
		out.append({"state": state, "action": action, "who": who})
	return out


def _ensure(doctype, name, extra=None):
	if not frappe.db.exists(doctype, name):
		frappe.get_doc({"doctype": doctype, ("workflow_state_name" if doctype == "Workflow State" else "workflow_action_name"): name, **(extra or {})}).insert(ignore_permissions=True)


def _write_workflow(steps, track_delivery):
	"""Write the steps as the active Frappe Workflow on Trevo KOT."""
	states = [ORDERED] + [s["state"] for s in steps] + [READY] + ([SERVED] if track_delivery else [])
	styles = {ORDERED: "Primary", READY: "Success", SERVED: "Success"}
	for st in states:
		_ensure("Workflow State", st, {"style": styles.get(st, "Warning")})
	moves = [(ORDERED if i == 0 else steps[i - 1]["state"], s["action"], s["state"], s["who"]) for i, s in enumerate(steps)]
	moves.append((steps[-1]["state"] if steps else ORDERED, READY, READY, "kitchen"))
	if track_delivery:
		moves.append((READY, SERVED, SERVED, "waiter"))
	for _f, action, _t, _w in moves:
		_ensure("Workflow Action Master", action)

	wf = frappe.get_doc("Workflow", WORKFLOW) if frappe.db.exists("Workflow", WORKFLOW) else frappe.new_doc("Workflow")
	wf.update(
		{
			"workflow_name": WORKFLOW,
			"document_type": DOCTYPE,
			"is_active": 1,
			"workflow_state_field": FIELD,
			"override_status": 1,
			"send_email_alert": 0,
		}
	)
	wf.set("states", [{"state": st, "doc_status": "1", "allow_edit": "Trevo Manager"} for st in states])
	wf.set(
		"transitions",
		[
			{"state": f, "action": a, "next_state": t, "allowed": role, "allow_self_approval": 1}
			for f, a, t, who in moves
			for role in WHO_ROLES[who]
			if frappe.db.exists("Role", role)
		],
	)
	wf.flags.ignore_permissions = True
	wf.save()
	return wf


@frappe.whitelist(methods=["GET"])
def get_kitchen_flow():
	"""The steps, for the settings page, the kitchen screen and the POS (any signed-in staff)."""
	from trevo.trevo.api.trevo_workflow import get_recall_minutes, get_switches

	steps = _steps_saved()
	sw = get_switches()
	return {
		"steps": steps,
		"ready": READY,
		"served": SERVED if sw["track_delivery"] else None,
		"ordered": ORDERED,
		"template": frappe.db.get_single_value(SETTINGS, "preset") or "Restaurant",
		"templates": [{"name": n, "text": t["text"]} for n, t in TEMPLATES.items()],
		"workflow": WORKFLOW if frappe.db.exists("Workflow", WORKFLOW) else None,
		**sw,
		"recall_minutes": get_recall_minutes(),
	}


@frappe.whitelist(methods=["POST"])
def save_kitchen_flow(template=None, steps=None, notify_waiter=1, track_delivery=1, serve_before_payment=0):
	"""Save the steps (from a template, or as edited) and write them as the Frappe Workflow."""
	_check_manager()
	if not _ready():
		frappe.throw(_("Trevo was updated but this site is not yet. Ask the admin to run the update (bench migrate), then try again."), title=_("Update needed"))
	if template and template in TEMPLATES:
		t = TEMPLATES[template]
		steps = _template_steps(template)
		track_delivery, serve_before_payment, name = t["track_delivery"], t["serve_before_payment"], template
	else:
		name = "Custom"
	steps = _clean_steps(steps or [])
	track_delivery, serve_before_payment, notify_waiter = cint(track_delivery), cint(serve_before_payment), cint(notify_waiter)
	if serve_before_payment and not track_delivery:
		frappe.throw(_("Payment after serving needs the waiter to confirm the food reached the table."))

	s = frappe.get_doc(SETTINGS)
	s.preset = name if name in s.meta.get_field("preset").options.split("\n") else "Custom"
	s.notify_waiter, s.track_delivery, s.serve_before_payment = notify_waiter, track_delivery, serve_before_payment
	s.kitchen_steps = json.dumps(steps)
	s.save(ignore_permissions=True)
	frappe.clear_cache(doctype=SETTINGS)
	_write_workflow(steps, track_delivery)
	frappe.clear_cache(doctype=DOCTYPE)
	return get_kitchen_flow()


def ensure_workflow():
	"""after_migrate: the workflow exists and matches the saved steps (first install, or an older site)."""
	if not frappe.db.exists("DocType", DOCTYPE) or not frappe.db.exists("DocType", SETTINGS) or not _ready():
		return
	from trevo.trevo.api.trevo_workflow import get_switches

	if frappe.db.exists("Workflow", WORKFLOW):
		return
	# Sites from before the kitchen steps: give them the steps of the template their old preset matches.
	preset = frappe.db.get_single_value(SETTINGS, "preset")
	renamed = OLD_PRESETS.get(preset)
	if renamed:
		steps = _template_steps(renamed)
		frappe.db.set_single_value(SETTINGS, {"preset": renamed, "kitchen_steps": json.dumps(steps)})
	_write_workflow(_steps_saved(), get_switches()["track_delivery"])
	frappe.db.commit()  # after_migrate runs outside a request


# ------------------------------------------------------------------ moving a ticket


def _state_of(doc):
	return doc.get(FIELD) or ORDERED


def _set_state(name, state):
	if frappe.get_meta(DOCTYPE).has_field(FIELD) and frappe.db.exists("Workflow", WORKFLOW):
		frappe.db.set_value(DOCTYPE, name, FIELD, state, update_modified=False)


def next_step(doc):
	"""The step after the ticket's current one, as {"state", "action", "who"}; None at the end."""
	steps = _steps_saved()
	order = [ORDERED] + [s["state"] for s in steps] + [READY]
	current = _state_of(doc)
	if current not in order:
		return None
	i = order.index(current)
	if i + 1 >= len(order):
		return None
	if order[i + 1] == READY:
		return {"state": READY, "action": READY, "who": "kitchen"}
	return steps[i]


@frappe.whitelist(methods=["POST"])
def advance_kot(name):
	"""Kitchen screen: take the ticket's next kitchen step through the Frappe Workflow (it checks the role).
	The last step, Ready, goes through serve_kot as before."""
	from frappe.model.workflow import apply_workflow

	from trevo.trevo.api.trevo_kot_events import check_kot_branch_access

	doc = frappe.get_doc(DOCTYPE, name)
	check_kot_branch_access(doc)
	step = next_step(doc)
	if not step:
		frappe.throw(_("This ticket has no kitchen step left."))
	if step["state"] == READY:
		from trevo.trevo.api.trevo_kot_display import serve_kot

		serve_kot(name)
		return {"state": READY}
	if not doc.get(FIELD):
		_set_state(name, ORDERED)
	from frappe.model.workflow import get_transitions

	doc = frappe.get_doc(DOCTYPE, name)
	if not any(t.action == step["action"] for t in get_transitions(doc)):
		frappe.throw(
			_("Only a manager can do {0}.").format(step["action"]) if step["who"] == "manager" else _("You may not do {0}.").format(step["action"]),
			frappe.PermissionError,
		)
	apply_workflow(doc, step["action"])
	if not doc.start_time_prep:
		frappe.db.set_value(DOCTYPE, name, "start_time_prep", frappe.utils.now_datetime().strftime("%H:%M:%S"))
	return {"state": step["state"]}


def mark(name, state):
	"""serve_kot, recall_kot and mark_delivered keep the ticket's step in line with what they did."""
	_set_state(name, state)


def kitchen_steps_left(doc):
	"""Kitchen steps still to take before Ready (serve_kot refuses Ready until they are done)."""
	steps = _steps_saved()
	order = [s["state"] for s in steps]
	current = _state_of(doc)
	done = order.index(current) + 1 if current in order else (len(order) if current in (READY, SERVED) else 0)
	return steps[done:]


def last_kitchen_state():
	steps = _steps_saved()
	return steps[-1]["state"] if steps else ORDERED


def delete_old_workflow_actions():
	"""Daily: Frappe keeps a to-do row per ticket step; a kitchen makes many, so keep two days."""
	frappe.db.delete(
		"Workflow Action",
		{"reference_doctype": DOCTYPE, "creation": ("<", frappe.utils.add_days(frappe.utils.now_datetime(), -2))},
	)
