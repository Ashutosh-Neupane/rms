import click
import frappe

from trevo.setup_customizations import before_uninstall as remove_custom_fields


def before_uninstall():
    try:
        print("Removing customizations created by the Frappe Trevo app...")
        # remove_custom_fields()

    except:
        print("Failed To Remove Customizations.")

def uninstall():
	try:
		print("Removing customizations created by the Frappe Trevo app...")
		remove_custom_fields()
	except Exception as e:
		print(f"Failed To Remove Customizations: {e}")

	ROLES = ["Trevo Manager", "Trevo Captain", "Trevo Cashier", "Trevo Admin"]

	frappe.db.delete("Custom DocPerm",{"role": ["in", ROLES]})

	print ("* removing Trevo Roles...")
	frappe.db.delete("Role", {"name": ["in", ROLES]})