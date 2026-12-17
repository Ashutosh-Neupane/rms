import json
import frappe
from trevo.trevo_pos.api import getBranch
from frappe.utils import add_to_date, get_datetime, get_time, getdate, now_datetime
from frappe import _
from trevo.trevo.api.trevo_kot_events import check_kot_branch_access, notify_waiter_kot_ready

# Function to set order status in a KOT document
@frappe.whitelist(methods=["POST"])
def serve_kot(name, time=None):
    if frappe.request and frappe.request.method != "POST":
        frappe.throw(_("POST requests only"), frappe.PermissionError)

    kot_doc = frappe.get_doc("Trevo KOT", name)
    if not frappe.has_permission("Trevo KOT", "write", doc=kot_doc):
        frappe.throw(_("Not permitted to serve this KOT"), frappe.PermissionError)
    check_kot_branch_access(kot_doc)
    if kot_doc.order_status == "Served":
        return  # already served: no second notification

    current_time = get_datetime()
    creation_time = kot_doc.creation

    production_time = current_time - creation_time
    production_time_minutes = production_time.total_seconds() / 60
    
    server_time_str = current_time.strftime("%H:%M:%S")
    
    from trevo.trevo.api.trevo_kitchen_flow import READY, kitchen_steps_left, mark

    # Ready may skip kitchen steps nobody tapped, but never a manager's check (e.g. the head chef's).
    check = [s for s in kitchen_steps_left(kot_doc) if s["who"] == "manager"]
    if check:
        frappe.throw(_("Waiting for {0}: a manager must approve it first.").format(check[0]["state"]), title=_("Not ready yet"))
    mark(name, READY)
    frappe.db.set_value("Trevo KOT", name, "start_time_serv", server_time_str)
    frappe.db.set_value("Trevo KOT", name, "production_time", production_time_minutes)
    if not kot_doc.start_time_prep:
        frappe.db.set_value("Trevo KOT", name, "start_time_prep", server_time_str)
    frappe.db.set_value("Trevo KOT", name, "order_status", "Served")

    from trevo.trevo.api.trevo_workflow import get_switches

    switches = get_switches()
    if not switches["track_delivery"] and not kot_doc.get("delivered_at"):
        # Simple flow: nobody has to confirm the food reached the table.
        frappe.db.set_value("Trevo KOT", name, {"delivered_at": get_datetime(), "delivered_by": frappe.session.user})
    # Told once only: a recalled and re-served ticket must not ring the waiter again.
    if switches["notify_waiter"] and not kot_doc.get("ready_notified"):
        notify_waiter_kot_ready(kot_doc)


# Kitchen opened/started the ticket: records start_time_prep once (feeds the avg ticket time).
@frappe.whitelist(methods=["POST"])
def start_kot(name):
    kot_doc = frappe.get_doc("Trevo KOT", name)
    if not frappe.has_permission("Trevo KOT", "write", doc=kot_doc):
        frappe.throw(_("Not permitted to start this KOT"), frappe.PermissionError)
    check_kot_branch_access(kot_doc)
    if not kot_doc.start_time_prep:
        frappe.db.set_value("Trevo KOT", name, "start_time_prep", get_datetime().strftime("%H:%M:%S"))


# How long after "Ready" a cook may still recall a ticket (a setting, 30 by default). Recall is for an
# accidental tap or food sent back right away; after this the dish has long left the pass, and a remake
# is a new order (new KOT). A ticket whose bill is paid or cancelled can no longer be recalled.
def recall_minutes():
    from trevo.trevo.api.trevo_workflow import get_recall_minutes

    return get_recall_minutes()


def served_at(kot):
    """When the ticket was marked Ready. The KOT keeps only a time, so a ticket made before midnight and
    finished after it belongs to the next day."""
    if not kot.get("start_time_serv") or not kot.get("date"):
        return None
    day = getdate(kot.date)
    if kot.get("time") and get_time(kot.start_time_serv) < get_time(kot.time):
        day = add_to_date(day, days=1)
    return get_datetime(f"{day} {get_time(kot.start_time_serv)}")


def bill_is_open(kot):
    """The order is still an unpaid bill, so a cook can still be asked to make it again."""
    if not kot.get("invoice"):
        return True
    return frappe.db.get_value("POS Invoice", kot.invoice, "docstatus") == 0


def can_recall(kot):
    done = served_at(kot)
    return bool(done) and now_datetime() <= add_to_date(done, minutes=recall_minutes()) and bill_is_open(kot)


# Undo an accidental "Served" tap on the kitchen display: the ticket goes back on the board.
@frappe.whitelist(methods=["POST"])
def recall_kot(name):
    kot_doc = frappe.get_doc("Trevo KOT", name)
    if not frappe.has_permission("Trevo KOT", "write", doc=kot_doc):
        frappe.throw(_("Not permitted to recall this KOT"), frappe.PermissionError)
    if kot_doc.order_status != "Served":
        frappe.throw(_("Only a served KOT can be recalled"))
    check_kot_branch_access(kot_doc)
    if not bill_is_open(kot_doc):
        frappe.throw(
            _("This bill is already paid or cancelled. If it must be cooked again, the waiter adds it as a new order."),
            title=_("Cannot recall"),
        )
    if not can_recall(kot_doc):
        frappe.throw(
            _("This order was marked ready more than {0} minutes ago. If it must be cooked again, the waiter adds it as a new order.").format(recall_minutes()),
            title=_("Too late to recall"),
        )

    frappe.db.set_value(
        "Trevo KOT",
        name,
        {"order_status": "Ready For Prepare", "start_time_serv": None, "production_time": None},
    )
    from trevo.trevo.api.trevo_kitchen_flow import last_kitchen_state, mark

    mark(name, last_kitchen_state())


# Function to mark it as verified in a cancel type KOT.
# The verifying user is derived from the session and must hold a manager-level
# role, so confirmation cannot be self-attributed or forged by the caller.
@frappe.whitelist()
def confirm_cancel_kot(name):
    manager_roles = {"Trevo Manager", "Trevo Admin", "System Manager"}
    if not manager_roles.intersection(frappe.get_roles()) and frappe.session.user != "Administrator":
        frappe.throw(
            "Only a manager can confirm a cancelled KOT.",
            frappe.PermissionError,
        )

    # Fetch the KOT document
    try:
        kot_doc = frappe.get_doc("Trevo KOT", name)
    except frappe.DoesNotExistError:
        frappe.throw(f"KOT {name} not found.", frappe.DoesNotExistError)

    # Document-level permission check
    if not frappe.has_permission("Trevo KOT", "write", doc=kot_doc):
        frappe.throw(
            "You do not have permission to modify this KOT.",
            frappe.PermissionError
        )

    # Branch-level permission check
    try:
        session_branch = getBranch()
    except Exception:
        if frappe.session.user == "Administrator" or "System Manager" in frappe.get_roles():
            session_branch = None
        else:
            raise

    if session_branch and kot_doc.branch != session_branch:
        frappe.throw(
            "You do not have permission to modify KOTs from other branches.",
            frappe.PermissionError
        )

    frappe.db.set_value("Trevo KOT", name, "verified", 1)
    frappe.db.set_value("Trevo KOT", name, "verified_by", frappe.session.user)


@frappe.whitelist(allow_guest=True)
def get_site_name():
    return {"site_name": frappe.local.site}

def build_dashboard_summary(kot_list):
    summary = {}

    for kot in kot_list:
        production = kot.get("production")

        if not production:
            continue

        if production not in summary:
            summary[production] = {
                "name": production,
                "active_orders": 0,
                "pending_orders": 0,
                "ready_orders": 0,
                "orders": []
            }

        summary[production]["active_orders"] += 1

        if kot.get("order_status") == "Ready For Prepare":
            summary[production]["ready_orders"] += 1
        else:
            summary[production]["pending_orders"] += 1

        summary[production]["orders"].append(kot)

    return list(summary.values())

@frappe.whitelist()
def kot_list():
    today = frappe.utils.now()
    branch = getBranch()
    kot_alert_time = frappe.db.get_value(
        "POS Profile", {"branch": branch}, "custom_kot_warning_time"
    )
    daily_order_number = frappe.db.get_value(
        "POS Profile", {"branch": branch}, "custom_reset_order_number_daily"
    )
    three_hours_ago = frappe.utils.add_to_date(today, hours=-3)
    audio_alert = frappe.db.get_value(
        "POS Profile", {"branch": branch}, "custom_kot_alert"
    )
    kotList = frappe.get_list(
        "Trevo KOT",
        fields=["name"],
        filters={
            "order_status": "Ready For Prepare",
            "branch": branch,
            "type": [
                "in",
                [
                    "New Order",
                    "Order Modified",
                    "Duplicate",
                    "Cancelled",
                    "Partially cancelled",
                ],
            ],
            "docstatus": 1,
            "verified": 0,
            "creation": (">=", three_hours_ago),
        },
        order_by="creation desc",
    )
    production_filters = {}
    KOT = []
    for kot in kotList:
        kotdoc = frappe.get_doc("Trevo KOT", kot.name)
        
        if kotdoc.production:
            if kotdoc.production not in production_filters:
                prod_doc = frappe.get_doc("Trevo Production Unit", kotdoc.production)
                if prod_doc.enable_order_type_wise_display_on_mosaic:
                    production_filters[kotdoc.production] = [row.order_type for row in prod_doc.get("order_type", [])]
                else:
                    production_filters[kotdoc.production] = None
            
            allowed_order_types = production_filters[kotdoc.production]
            if allowed_order_types is not None:
                invoice_order_type = frappe.db.get_value("POS Invoice", kotdoc.invoice, "order_type")
                if invoice_order_type not in allowed_order_types:
                    continue

        kotjson = json.loads(frappe.as_json(kotdoc))
        KOT.append(kotjson)
    dashboard = build_dashboard_summary(KOT)
    return {
        "KOT": KOT,
        "Dashboard": dashboard,
        "Branch": branch,
        "kot_alert_time": kot_alert_time,
        "audio_alert": audio_alert,
        "daily_order_number":daily_order_number
    }

@frappe.whitelist()
def served_kot_list():
    today = frappe.utils.now()
    branch = getBranch()
    kot_alert_time = frappe.db.get_value(
        "POS Profile", {"branch": branch}, "custom_kot_warning_time"
    )
    daily_order_number = frappe.db.get_value(
        "POS Profile", {"branch": branch}, "custom_reset_order_number_daily"
    )
    three_hours_ago = frappe.utils.add_to_date(today, hours=-3)
    audio_alert = frappe.db.get_value(
        "POS Profile", {"branch": branch}, "custom_kot_alert"
    )
    kotList = frappe.get_list(
        "Trevo KOT",
        fields=["name"],
        filters={
            "order_status": "Served",
            "branch": branch,
            "type": [
                "in",
                [
                    "New Order",
                    "Order Modified",
                    "Duplicate",
                    "Cancelled",
                    "Partially cancelled",
                ],
            ],
            "docstatus": 1,
            "verified": 0,
            "creation": (">=", three_hours_ago),
        },
        order_by="creation desc",
    )
    production_filters = {}

    KOT = []
    for kot in kotList:
        kotdoc = frappe.get_doc("Trevo KOT", kot.name)
        
        if kotdoc.production:
            if kotdoc.production not in production_filters:
                prod_doc = frappe.get_doc("Trevo Production Unit", kotdoc.production)
                if prod_doc.enable_order_type_wise_display_on_mosaic:
                    production_filters[kotdoc.production] = [row.order_type for row in prod_doc.get("order_type", [])]
                else:
                    production_filters[kotdoc.production] = None
            
            allowed_order_types = production_filters[kotdoc.production]
            if allowed_order_types is not None:
                invoice_order_type = frappe.db.get_value("POS Invoice", kotdoc.invoice, "order_type")
                if invoice_order_type not in allowed_order_types:
                    continue

        if not can_recall(kotdoc):
            continue
        kotjson = json.loads(frappe.as_json(kotdoc))
        KOT.append(kotjson)
    return {
        "KOT": KOT,
        "Branch": branch,
        "kot_alert_time": kot_alert_time,
        "audio_alert": audio_alert,
        "daily_order_number":daily_order_number,
        "recall_minutes": recall_minutes(),
    }

