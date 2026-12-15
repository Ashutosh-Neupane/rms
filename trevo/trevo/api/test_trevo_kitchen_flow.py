import frappe
from frappe.tests.utils import FrappeTestCase

from trevo.trevo.api import trevo_kitchen_flow as flow


class TestKitchenFlow(FrappeTestCase):
	def setUp(self):
		frappe.set_user("Administrator")
		self.before = frappe.get_doc(flow.SETTINGS).as_dict()

	def tearDown(self):
		frappe.set_user("Administrator")
		s = frappe.get_doc(flow.SETTINGS)
		for k in ("preset", "notify_waiter", "track_delivery", "serve_before_payment", "kitchen_steps"):
			s.set(k, self.before.get(k))
		s.save(ignore_permissions=True)
		frappe.clear_cache(doctype=flow.SETTINGS)
		flow._write_workflow(flow._steps_saved(), s.track_delivery)

	def _transitions(self):
		wf = frappe.get_doc("Workflow", flow.WORKFLOW)
		return {(t.state, t.action, t.next_state) for t in wf.transitions}, [s.state for s in wf.states]

	def test_counter_has_no_kitchen_steps(self):
		r = flow.save_kitchen_flow(template="Counter or cafe")
		self.assertEqual(r["steps"], [])
		moves, states = self._transitions()
		self.assertEqual(states, ["Ordered", "Ready"])
		self.assertEqual(moves, {("Ordered", "Ready", "Ready")})
		self.assertEqual(r["track_delivery"], 0)

	def test_restaurant_cooks_then_ready_then_served(self):
		flow.save_kitchen_flow(template="Restaurant")
		moves, states = self._transitions()
		self.assertEqual(states, ["Ordered", "Cooking", "Ready", "Served"])
		self.assertIn(("Ordered", "Start cooking", "Cooking"), moves)
		self.assertIn(("Cooking", "Ready", "Ready"), moves)
		self.assertIn(("Ready", "Served", "Served"), moves)
		self.assertTrue(frappe.get_meta(flow.DOCTYPE).has_field(flow.FIELD))

	def test_hotel_check_is_for_managers_only(self):
		r = flow.save_kitchen_flow(template="Hotel or fine dining")
		self.assertEqual([s["state"] for s in r["steps"]], ["Cooking", "Quality check"])
		self.assertEqual(r["steps"][1]["who"], "manager")
		self.assertEqual(r["serve_before_payment"], 1)
		wf = frappe.get_doc("Workflow", flow.WORKFLOW)
		roles = {t.allowed for t in wf.transitions if t.next_state == "Quality check"}
		self.assertNotIn("Trevo Kitchen", roles)
		self.assertIn("Trevo Manager", roles)

	def test_own_steps(self):
		steps = [{"state": "Prep", "action": "Start prep", "who": "kitchen"}, {"state": "Plating", "action": "Plate", "who": "kitchen"}]
		r = flow.save_kitchen_flow(steps=frappe.as_json(steps), track_delivery=0)
		self.assertEqual(r["template"], "Custom")
		self.assertEqual(r["steps"], steps)
		_moves, states = self._transitions()
		self.assertEqual(states, ["Ordered", "Prep", "Plating", "Ready"])

	def test_bad_steps_are_refused(self):
		for bad in (
			[{"state": "Ready", "action": "x"}],  # a fixed step
			[{"state": "Cook"}, {"state": "cook"}],  # twice
			[{"state": ""}],
			[{"state": "<b>x</b>"}],
			[{"state": f"S{i}"} for i in range(6)],  # too many
		):
			with self.assertRaises(frappe.ValidationError):
				flow.save_kitchen_flow(steps=frappe.as_json(bad))
		with self.assertRaises(frappe.ValidationError):
			flow.save_kitchen_flow(steps="[]", track_delivery=0, serve_before_payment=1)

	def test_only_managers_change_it(self):
		user = frappe.get_all("Has Role", filters={"role": "Trevo Kitchen", "parenttype": "User"}, pluck="parent", limit=1)
		if not user or frappe.db.exists("Has Role", {"parent": user[0], "role": ("in", list(flow.MANAGER_ROLES))}):
			self.skipTest("no kitchen-only user on this site")
		frappe.set_user(user[0])
		with self.assertRaises(frappe.PermissionError):
			flow.save_kitchen_flow(template="Counter or cafe")

	def test_next_step_and_steps_left(self):
		flow.save_kitchen_flow(template="Hotel or fine dining")
		doc = frappe._dict(workflow_state=None)
		self.assertEqual(flow.next_step(doc)["state"], "Cooking")
		self.assertEqual([s["state"] for s in flow.kitchen_steps_left(doc)], ["Cooking", "Quality check"])
		doc.workflow_state = "Quality check"
		self.assertEqual(flow.next_step(doc)["state"], "Ready")
		self.assertEqual(flow.kitchen_steps_left(doc), [])
		doc.workflow_state = "Ready"
		self.assertIsNone(flow.next_step(doc))

	def test_ticket_moves_through_frappe_workflow(self):
		kot = frappe.get_all("Trevo KOT", filters={"docstatus": 1, "type": "New Order"}, pluck="name", limit=1)
		if not kot:
			self.skipTest("no kitchen ticket on this site")
		kot = kot[0]
		flow.save_kitchen_flow(template="Hotel or fine dining")
		frappe.db.set_value(flow.DOCTYPE, kot, {"workflow_state": "Ordered", "order_status": "Ready For Prepare"})
		self.assertEqual(flow.advance_kot(kot)["state"], "Cooking")
		self.assertEqual(frappe.db.get_value(flow.DOCTYPE, kot, flow.FIELD), "Cooking")

		# Ready is refused while the manager's check is not done
		from trevo.trevo.api.trevo_kot_display import serve_kot

		with self.assertRaises(frappe.ValidationError):
			serve_kot(kot)
		self.assertEqual(flow.advance_kot(kot)["state"], "Quality check")

		# Frappe keeps each step in the ticket's history (Version); it writes no versions inside tests,
		# so check the switch that makes it do so on a real site.
		self.assertTrue(frappe.get_meta(flow.DOCTYPE).track_changes)
