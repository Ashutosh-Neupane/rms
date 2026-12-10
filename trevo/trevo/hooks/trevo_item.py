import frappe


def validate(doc,method):
    update_menu_item(doc,method)
    update_variants_add_on(doc, method)
    
    
def update_menu_item(doc, event):
    menu_items = frappe.get_all('Trevo Menu Item', filters={'item': doc.item_code})
    for menu_item in menu_items:
        frappe.db.set_value('Trevo Menu Item', menu_item.name, 'item_name', doc.item_name)

def update_variants_add_on(doc, event):
    if doc.custom_pos_add_on_items:
        for row in doc.custom_pos_add_on_items:
            if not frappe.db.exists("Trevo Menu Item", {"item": row.item}):
                frappe.throw(f"Item '{row.item}' in POS Add On Items is not in the Restaurant Menu")

    if doc.custom_pos_item_variants:
        for row in doc.custom_pos_item_variants:
            if not frappe.db.exists("Trevo Menu Item", {"item": row.item}):
                frappe.throw(f"Item '{row.item}' in POS Item Variants is not in the Restaurant Menu")
