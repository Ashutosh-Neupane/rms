import frappe
from frappe.utils import now_datetime, get_datetime
from trevo.trevo.doctype.trevo_order.trevo_order import release_tables_if_settled


def before_insert(doc, method):
    pos_invoice_naming(doc, method)
    order_type_update(doc, method)
    restrict_existing_order(doc, method)


def validate(doc, method):
    set_tax_cost_center(doc)
    validate_invoice(doc, method)
    validate_customer(doc, method)
    validate_price_list(doc, method)
    validate_table_reservation_lock(doc, method)
    reset_stale_estimate(doc)
    validate_return_reason(doc, method)


def set_tax_cost_center(doc):
    """VAT lines take the cost center of the template, which is the company's main one. With several branches
    that put every branch's VAT in the main cost center while the sale itself was in the branch's. Give the
    VAT line the billing counter's cost center, unless someone chose another one for the template on purpose
    (only an empty or the company's own default cost center is replaced)."""
    if not doc.get("taxes") or not doc.get("pos_profile"):
        return
    cost_center = frappe.db.get_value("POS Profile", doc.pos_profile, "cost_center")
    if not cost_center:
        return
    company_default = frappe.get_cached_value("Company", doc.company, "cost_center") if doc.get("company") else None
    for row in doc.taxes:
        if not row.cost_center or row.cost_center == company_default:
            row.cost_center = cost_center


def validate_return_reason(doc, method):
    # IRD sales return register needs a reason for every credit note.
    if doc.get("is_return") and not (doc.get("custom_return_reason") or "").strip():
        frappe.throw(frappe._("Return Reason is required for a return."), title=frappe._("Return Reason"))


def reset_stale_estimate(doc):
    # The guest ordered more after asking for the total, so the printed estimate is out of date.
    if doc.docstatus == 0 and doc.get("custom_estimate_printed") and doc.has_value_changed("grand_total"):
        doc.custom_estimate_printed = 0


def before_submit(doc, method):
    calculate_and_set_times(doc, method)
    ro_reload_submit(doc, method)


def on_trash(doc, method):
    table_status_delete(doc, method)


def validate_invoice(doc, method):
    if doc.waiter == None or doc.waiter == "":
        doc.waiter = doc.modified_by
    if getattr(frappe.flags, "trevo_bill_split", False):
        return
    remove_items = frappe.db.get_value("POS Profile", doc.pos_profile, "remove_items")
    
    if doc.invoice_printed == 1 and remove_items == 0:
        # Get the original items from db
        original_doc = frappe.get_doc("POS Invoice", doc.name)
        
        # Create dictionaries to store both quantities and names
        original_items = {
            item.item_code: {"qty": item.qty, "name": item.item_name} 
            for item in original_doc.items
        }
        current_items = {
            item.item_code: {"qty": item.qty, "name": item.item_name} 
            for item in doc.items
        }
          
        # Check for removed items
        removed_items = set(original_items.keys()) - set(current_items.keys())
        
        # Check for quantity reductions
        reduced_qty_items = []
        for item_code, item_data in original_items.items():
            if (item_code in current_items and 
                current_items[item_code]["qty"] < item_data["qty"]):
                reduced_qty_items.append(
                    f"{item_data['name']} (qty reduced from {item_data['qty']} "
                    f"to {current_items[item_code]['qty']})"
                )
        
        if removed_items or reduced_qty_items:
            error_msg = []
            if removed_items:
                removed_item_names = [
                    original_items[item_code]["name"] 
                    for item_code in removed_items
                ]
                error_msg.append(f"Removed items: {', '.join(removed_item_names)}")
            if reduced_qty_items:
                error_msg.append(f"Modified quantities: {', '.join(reduced_qty_items)}")
                
            frappe.throw(
                ("Cannot modify items after invoice is printed.\n{0}")
                .format("\n".join(error_msg))
            )


def validate_customer(doc, method):
    if doc.customer_name == None or doc.customer_name == "":
        frappe.throw(
            " Failed to load data , Please Refresh the page "
        )


def calculate_and_set_times(doc, method):
    doc.arrived_time = doc.creation

    if not doc.creation:
        return

    current_time = now_datetime()
    creation_time = get_datetime(doc.creation)

    if current_time and creation_time:
        time_difference = current_time - creation_time
        total_seconds = max(0, int(time_difference.total_seconds()))
        hours, remainder = divmod(total_seconds, 3600)
        minutes, seconds = divmod(remainder, 60)

        formatted_spend_time = f"{hours:02d}:{minutes:02d}:{seconds:02d}"
        doc.total_spend_time = formatted_spend_time


def table_status_delete(doc, method):
    release_tables_if_settled(doc.restaurant_table, ignore={doc.name})


def pos_invoice_naming(doc, method):
    pos_profile = frappe.get_doc("POS Profile", doc.pos_profile)
    restaurant = pos_profile.restaurant

    if not doc.restaurant_table:
        doc.naming_series = frappe.db.get_value(
            "Trevo Restaurant", restaurant, "invoice_series_prefix"
        )
        
        if doc.order_type == "Aggregators":
            doc.naming_series = frappe.db.get_value(
                "Trevo Restaurant", restaurant, "aggregator_series_prefix"
            )
    


def order_type_update(doc, method):
    if doc.restaurant_table:
        if not doc.order_type:
            is_take_away = frappe.db.get_value(
                "Trevo Table", doc.restaurant_table, "is_take_away"
            )
            if is_take_away == 1:
                doc.order_type = "Take Away"
            else:
                doc.order_type = "Dine In"
    


# reload restaurant order page if submitted invoice is open there
def ro_reload_submit(doc, method):
    frappe.publish_realtime("reload_ro", {"name": doc.name})


def validate_price_list(doc, method):
        
    if doc.restaurant:
        
        if doc.restaurant_table:
            room = frappe.db.get_value("Trevo Table", doc.restaurant_table, "restaurant_room")
            menu_name = (
                frappe.db.get_value("Trevo Restaurant", doc.restaurant, "active_menu")
                if not frappe.db.get_value(
                    "Trevo Restaurant", doc.restaurant, "room_wise_menu"
                )
                else frappe.db.get_value(
                    "Menu for Room", {"parent": doc.restaurant, "room": room}, "menu"
                )
            )

            doc.selling_price_list = frappe.db.get_value(
                "Price List", dict(restaurant_menu=menu_name, enabled=1)
            )
        
        if doc.order_type == "Aggregators":
            price_list = frappe.db.get_value("Aggregator Settings",
                {"customer": doc.customer, "parent": doc.branch, "parenttype": "Branch"},
                "price_list",
                )
            
            if not price_list:
                frappe.throw(f"Price list for customer {doc.customer} in branch {doc.branch} not found in Aggregator Settings.")
                
            doc.selling_price_list = price_list
            
        else:
            menu_name = frappe.db.get_value("Trevo Restaurant", doc.restaurant, "active_menu") 

            doc.selling_price_list = frappe.db.get_value(
                "Price List", dict(restaurant_menu=menu_name, enabled=1)
            )
            

def restrict_existing_order(doc, event):
    if not doc.restaurant_table:
        return

    if getattr(frappe.flags, "trevo_bill_split", False):
        return

    if doc.get("custom_split_from"):
        source = frappe.db.get_value(
            "POS Invoice",
            doc.custom_split_from,
            ["docstatus", "restaurant_table"],
            as_dict=True,
        )
        if (
            source
            and source.docstatus == 0
            and (source.restaurant_table or "") == (doc.restaurant_table or "")
        ):
            return

    # Enforce table reservation buffer lock check for Dine In orders
    if (doc.order_type or "Dine In") == "Dine In" and doc.restaurant_table:
        from trevo.trevo.api.table_reservation import check_table_reservation, parse_to_datetime
        active_res = check_table_reservation(doc.restaurant_table)
        if active_res and active_res.get("is_lock_window_active") and active_res.get("status") == "Confirmed":
            res_time_raw = active_res.get("reserved_at")
            formatted_res_time = ""
            if res_time_raw:
                try:
                    res_dt = parse_to_datetime(res_time_raw)
                    formatted_res_time = res_dt.strftime("%I:%M %p").lstrip("0")
                except Exception:
                    formatted_res_time = str(res_time_raw)
            frappe.throw(
                frappe._("Table {0} is reserved for {1}. Please choose another table.").format(
                    doc.restaurant_table, formatted_res_time
                )
            )

    invoice_exist = frappe.db.exists(
        "POS Invoice",
        {
            "restaurant_table": doc.restaurant_table,
            "docstatus": 0,
            "invoice_printed": 0,
        },
    )
    if invoice_exist:
        frappe.throw(
            ("Table {0} has an existing invoice").format(doc.restaurant_table)
        )


def validate_table_reservation_lock(doc, method):
    if not doc.restaurant_table or (doc.order_type or "Dine In") != "Dine In":
        return

    # Check on new document or if table was changed
    if doc.is_new() or doc.has_value_changed("restaurant_table"):
        from trevo.trevo.api.table_reservation import check_table_reservation, parse_to_datetime
        active_res = check_table_reservation(doc.restaurant_table)
        if active_res and active_res.get("is_lock_window_active") and active_res.get("status") == "Confirmed":
            res_time_raw = active_res.get("reserved_at")
            formatted_res_time = ""
            if res_time_raw:
                try:
                    res_dt = parse_to_datetime(res_time_raw)
                    formatted_res_time = res_dt.strftime("%I:%M %p").lstrip("0")
                except Exception:
                    formatted_res_time = str(res_time_raw)
            frappe.throw(
                frappe._("Table {0} is reserved for {1}. Please choose another table.").format(
                    doc.restaurant_table, formatted_res_time
                )
            )


def sync_merged_invoice(doc):
    if getattr(frappe.flags, "in_bill_merge_sync", False):
        return

    linked_invoice = doc.custom_merged_pos_invoice
    if not linked_invoice:
        return

    frappe.flags.in_bill_merge_sync = True

    try:
        if not frappe.db.exists("POS Invoice", linked_invoice):
            return

        target = frappe.get_doc("POS Invoice", linked_invoice)

        # sync invoice printed
        target.invoice_printed = doc.invoice_printed

        # sync payment
        if doc.paid_amount > 0 and not getattr(doc.flags, "ignore_payment_sync", False):

            target.set("payments", [])

            for p in doc.payments:
                target.append("payments", {
                    "mode_of_payment": p.mode_of_payment,
                    "amount": target.rounded_total,
                    "base_amount": target.rounded_total,
                    "account": getattr(p, "account", None)
                })

            target.paid_amount = target.rounded_total

        # sync submit/payment status
        if doc.docstatus == 1 and target.docstatus == 0:

            target.flags.ignore_validate_update_after_submit = True

            if target.docstatus == 0:
                target.save(ignore_permissions=True)
                target.submit()

        else:
            target.save(ignore_permissions=True)

        frappe.publish_realtime(
            "pos_invoice_updated",
            {
                "name": target.name,
                "docstatus": target.docstatus,
                "paid_amount": target.paid_amount,
                "invoice_printed": target.invoice_printed
            }
        )

    except Exception:
        frappe.log_error(
            frappe.get_traceback(),
            "Merged Invoice Sync Failed"
        )

    finally:
        frappe.flags.in_bill_merge_sync = False


def on_update(doc, method):
    sync_merged_invoice(doc)


def on_submit(doc, method):
    sync_merged_invoice(doc)
    release_merged_tables(doc)

def release_merged_tables(doc):

    invoices = [doc]

    if doc.custom_merged_pos_invoice:
        try:
            invoices.append(
                frappe.get_doc(
                    "POS Invoice",
                    doc.custom_merged_pos_invoice
                )
            )
        except Exception:
            pass

    settled = {invoice.name for invoice in invoices}
    for invoice in invoices:
        # only release dine in tables
        if invoice.order_type == "Dine In":
            release_tables_if_settled(
                invoice.restaurant_table, invoice.custom_merged_tables, ignore=settled
            )
