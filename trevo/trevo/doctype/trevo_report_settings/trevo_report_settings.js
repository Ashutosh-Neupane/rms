// Copyright (c) 2023, Tridz Technologies Pvt. Ltd. and contributors
// For license information, please see license.txt

frappe.ui.form.on('Trevo Report Settings', {
	refresh: function(frm) {
		frm.page.wrapper.find(".comment-box").css({'display':'none'});
	}
});
