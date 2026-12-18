"""Kitchen -> waiter events for Trevo KOT.

Kept separate from trevo_kot_display.py so the serve action never depends on
the notification path: every function here swallows and logs its own errors.
"""

import time

import frappe
from frappe import _
from frappe.utils import flt

KOT_READY_EVENT = "trevo_kot_ready"


def check_kot_branch_access(kot_doc):
    """Raise PermissionError unless the session user may work on this KOT's branch/unit."""
    from trevo.trevo_pos.api import getBranch

    user = frappe.session.user
    if user == "Administrator" or "System Manager" in frappe.get_roles():
        return
    try:
        branch = getBranch()
    except Exception:
        frappe.throw(_("Not permitted to access this kitchen"), frappe.PermissionError)
    if kot_doc.branch and branch and kot_doc.branch != branch:
        frappe.throw(_("Not permitted to access KOTs of another branch"), frappe.PermissionError)
    if kot_doc.production and frappe.db.get_value("Trevo Production Unit", kot_doc.production, "branch") not in (
        None,
        "",
        branch,
    ):
        frappe.throw(_("Not permitted to access this production unit"), frappe.PermissionError)


def get_kot_waiter(kot_doc, invoice=None):
    """Waiter of the order: invoice.waiter, then the KOT's user, then the invoice owner."""
    candidates = []
    if invoice:
        candidates.append(invoice.get("waiter"))
    candidates.append(kot_doc.get("user"))
    if invoice:
        candidates.append(invoice.get("owner"))
    for user in candidates:
        if user and frappe.db.exists("User", user):
            return user
    return None


def _qty_label(qty):
    qty = flt(qty)
    return str(int(qty)) if qty == int(qty) else str(qty)


def notify_waiter_kot_ready(kot_doc):
    """Notification Log + realtime event for the order's waiter. Never raises."""
    try:
        if kot_doc.type in ("Cancelled", "Partially cancelled"):
            return
        invoice = None
        if kot_doc.invoice:
            invoice = frappe.db.get_value(
                "POS Invoice", kot_doc.invoice, ["name", "waiter", "owner", "order_type"], as_dict=True
            )
        waiter = get_kot_waiter(kot_doc, invoice)
        if not waiter:
            return

        items = [
            {"item_name": row.item_name, "qty": flt(row.quantity) - flt(row.get("cancelled_qty"))}
            for row in kot_doc.kot_items
        ]
        items = [i for i in items if i["qty"] > 0]
        table = kot_doc.restaurant_table or _("Takeaway")
        summary = ", ".join(f"{i['item_name']} ×{_qty_label(i['qty'])}" for i in items[:3])
        if len(items) > 3:
            summary += f" +{len(items) - 3}"
        subject = f"{table}: {summary} ready" if summary else f"{table}: order ready"

        frappe.get_doc(
            {
                "doctype": "Notification Log",
                "type": "Alert",
                "for_user": waiter,
                "from_user": frappe.session.user,
                "subject": subject,
                "document_type": "POS Invoice" if invoice else None,
                "document_name": invoice.name if invoice else None,
                "email_content": "<ul>"
                + "".join(
                    f"<li>{frappe.utils.escape_html(i['item_name'])} ×{_qty_label(i['qty'])}</li>" for i in items
                )
                + "</ul>",
            }
        ).insert(ignore_permissions=True)

        frappe.db.set_value("Trevo KOT", kot_doc.name, "ready_notified", 1)
        frappe.publish_realtime(
            KOT_READY_EVENT,
            {
                "kot": kot_doc.name,
                "table": kot_doc.restaurant_table or None,
                "order_type": invoice.order_type if invoice else None,
                "invoice": kot_doc.invoice,
                "production": kot_doc.production,
                "items": items,
            },
            user=waiter,
            after_commit=True,
        )
    except Exception:
        frappe.log_error(title="Trevo: kitchen-ready notification failed", message=frappe.get_traceback())


@frappe.whitelist()
def get_waiting_delivery():
    """Tickets the kitchen marked ready that nobody has carried to the table yet."""
    from trevo.trevo_pos.api import getBranch

    branch = getBranch()
    since = frappe.utils.add_to_date(frappe.utils.now_datetime(), hours=-18)
    kots = frappe.get_all(
        "Trevo KOT",
        filters={
            "branch": branch,
            "order_status": "Served",
            "delivered_at": ["is", "not set"],
            "type": ["not in", ["Cancelled", "Partially cancelled"]],
            "docstatus": ["<", 2],
            "creation": [">", since],
        },
        fields=["name", "restaurant_table", "invoice", "production", "start_time_serv", "modified"],
        order_by="modified asc",
        limit=100,
    )
    out = []
    for k in kots:
        rows = frappe.get_all(
            "Trevo KOT Items", filters={"parent": k.name}, fields=["item_name", "quantity", "cancelled_qty"]
        )
        items = [
            {"item_name": r.item_name, "qty": flt(r.quantity) - flt(r.cancelled_qty)}
            for r in rows
            if flt(r.quantity) - flt(r.cancelled_qty) > 0
        ]
        if not items:
            continue
        out.append(
            {
                "kot": k.name,
                "table": k.restaurant_table or None,
                "invoice": k.invoice,
                "production": k.production,
                "ready_at": str(k.modified),
                "items": items,
            }
        )
    return out


@frappe.whitelist(methods=["POST"])
def mark_delivered(kot):
    """The waiter carried the food to the table."""
    doc = frappe.get_doc("Trevo KOT", kot)
    if not frappe.has_permission("Trevo KOT", "read", doc=doc):
        frappe.throw(_("Not permitted"), frappe.PermissionError)
    check_kot_branch_access(doc)
    if doc.get("delivered_at"):
        return
    frappe.db.set_value(
        "Trevo KOT", kot, {"delivered_at": frappe.utils.now_datetime(), "delivered_by": frappe.session.user}
    )
    from trevo.trevo.api.trevo_kitchen_flow import SERVED, mark

    mark(kot, SERVED)


# ------------------------------------------------------ retry a lost kitchen ticket

KOT_FAILED_EVENT = "trevo_kot_failed"
KOT_RETRY_DELAYS = (20, 60, 180)  # seconds before attempts 1, 2, 3
KOT_RETRY_HOP = 2  # seconds a retry job may hold the worker before it steps aside


def count_kots(invoice):
	return frappe.db.count("Trevo KOT", {"invoice": invoice})


def retry_kot_later(invoice, customer, table, items, past_item, comments, kots_before, attempt=0, due_at=None):
	"""Queue another try. Only retried while no new ticket exists: if some were made before the failure
	(for example the printer failed afterwards) retrying would make duplicates, so it stops and warns."""
	try:
		frappe.enqueue(
			"trevo.trevo.api.trevo_kot_events.run_kot_retry",
			queue="short",
			enqueue_after_commit=True,
			job_id=f"trevo-kot-{invoice}-{attempt}" + (f"-{time.time():.2f}" if due_at is not None else ""),
			deduplicate=True,
			invoice=invoice,
			customer=customer,
			table=table,
			items=items,
			past_item=past_item,
			comments=comments,
			kots_before=kots_before,
			attempt=attempt,
			waiter=frappe.session.user,
			# The wait is spread over many tiny jobs: a sleeping job would hold the shared worker
			# and delay bills and stock posting behind it.
			due_at=due_at if due_at is not None else time.time() + KOT_RETRY_DELAYS[min(attempt, len(KOT_RETRY_DELAYS) - 1)],
		)
	except Exception:
		frappe.log_error(title="Trevo: could not queue kitchen ticket retry", message=frappe.get_traceback())


def run_kot_retry(invoice, customer, table, items, past_item, comments, kots_before, attempt, waiter, due_at=None):
	"""Background job. Not due yet: wait a moment and queue the next small hop behind the other jobs."""
	from trevo.trevo.api.trevo_kot_generate import kot_execute

	if due_at is not None and time.time() < due_at:
		time.sleep(min(KOT_RETRY_HOP, max(0.0, due_at - time.time())))
		retry_kot_later(invoice, customer, table, items, past_item, comments, kots_before, attempt, due_at=due_at)
		return
	if count_kots(invoice) > kots_before:
		# A ticket exists now (made late, or before the failure). Do not make another.
		return
	try:
		kot_execute(invoice, customer, table, items, past_item, comments)
		frappe.db.commit()
	except Exception:
		frappe.db.rollback()
		frappe.log_error(title=f"Trevo: kitchen ticket retry {attempt + 1} failed", message=frappe.get_traceback())
		if attempt + 1 < len(KOT_RETRY_DELAYS):
			retry_kot_later(invoice, customer, table, items, past_item, comments, kots_before, attempt + 1)
			return
		frappe.publish_realtime(
			KOT_FAILED_EVENT,
			{"invoice": invoice, "table": table},
			user=waiter,
		)
