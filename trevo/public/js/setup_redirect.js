// Fallback if Desk HTML is served before the server-side wizard redirect.
// website_path_resolver is the primary intercept; this covers cached Desk pages.
(() => {
	if (frappe.boot && frappe.boot.trevo_setup_complete === false) {
		window.location.replace(
			frappe.boot.trevo_setup_wizard_target || "/trevo/setup-wizard/0"
		);
	}
})();
