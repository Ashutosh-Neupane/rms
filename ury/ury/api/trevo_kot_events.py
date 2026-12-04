"""Kitchen -> waiter events for URY KOT.

Kept separate from ury_kot_display.py so the serve action never depends on
the notification path: every function here swallows and logs its own errors.
"""

import frappe
from frappe import _
from frappe.utils import flt

KOT_READY_EVENT = "trevo_kot_ready"


def check_kot_branch_access(kot_doc):
    """Raise PermissionError unless the session user may work on this KOT's branch/unit."""
    from ury.ury_pos.api import getBranch

    user = frappe.session.user
    if user == "Administrator" or "System Manager" in frappe.get_roles():
        return
    try:
        branch = getBranch()
    except Exception:
        frappe.throw(_("Not permitted to access this kitchen"), frappe.PermissionError)
    if kot_doc.branch and branch and kot_doc.branch != branch:
        frappe.throw(_("Not permitted to access KOTs of another branch"), frappe.PermissionError)
    if kot_doc.production and frappe.db.get_value("URY Production Unit", kot_doc.production, "branch") not in (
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
