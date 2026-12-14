import click

from trevo.setup_customizations import after_install as setup


def after_install():
    try:
        print("Setting up Trevo Restaurant...")
        setup()
        use_pos_invoice()
        from trevo.trevo.api.trevo_invoicing import make_custom_fields
        make_custom_fields()
        from trevo.trevo.api.trevo_menu import make_custom_fields as make_menu_fields
        make_menu_fields()
        from trevo.trevo.api.trevo_variants import make_custom_fields as make_variant_fields
        make_variant_fields()
        from trevo.trevo.api.trevo_ird import make_custom_fields as make_ird_fields
        make_ird_fields()
        from trevo.patches.v2_0.trevo_print_formats import make_custom_fields as make_print_format_fields
        make_print_format_fields()
        from trevo.patches.v2_0.trevo_payment_first import make_custom_fields as make_estimate_field
        make_estimate_field()
        from trevo.trevo.api.trevo_stock import make_custom_fields as make_stock_fields
        make_stock_fields()
        from trevo.patches.v2_0 import trevo_report_access_defaults, trevo_fonepay_mode_of_payment
        trevo_report_access_defaults.execute()
        trevo_fonepay_mode_of_payment.execute()

        click.secho("Thank you for installing Trevo Restaurant!", fg="green")

        
    except Exception as e:
        print(f"Error during installation: {e}")
        pass


def use_pos_invoice():
    """Trevo bills through POS Invoice. ERPNext v16 added POS Settings > Invoice Type and
    defaults it to Sales Invoice, which makes every POS Invoice fail with
    "Sales Invoice mode is activated in POS". ERPNext v15 has no such field."""
    import frappe

    if not frappe.get_meta("POS Settings").has_field("invoice_type"):
        return
    settings = frappe.get_single("POS Settings")
    if settings.invoice_type == "POS Invoice":
        return
    settings.invoice_type = "POS Invoice"
    try:
        settings.save(ignore_permissions=True)
    except frappe.ValidationError as e:
        # refused while a POS Opening Entry is still open
        frappe.db.rollback()
        print(f"Trevo: could not switch POS Settings > Invoice Type to POS Invoice: {e}")
