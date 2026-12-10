// Trevo never loads sample data: hide the ERPNext "demo data" tick box in the setup wizard.
frappe.setup.on("before_load", function () {
    if (!window.erpnext || !erpnext.setup?.slides_settings) return;

    const slide = erpnext.setup.slides_settings.find(s => s.name === "organization");
    const field = slide?.fields.find(f => f.fieldname === "setup_demo");
    if (field) field.hidden = 1;
});
