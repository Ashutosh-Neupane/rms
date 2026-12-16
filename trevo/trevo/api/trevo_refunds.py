"""Manager-approved POS refunds and their cashier-session accounting."""

import re

import frappe
from frappe import _
from frappe.utils import cint, flt, getdate, now_datetime
from frappe.utils.password import check_password, update_password

REFUND_WINDOW_DAYS = 7
# The credit note becomes a Sales Invoice at closing, and its Return Reason column holds 140 characters
# (a Data field of the compliance app). A longer reason would stop that Sales Invoice from being made.
REASON_MAX_LENGTH = 140
PIN_MAX_ATTEMPTS = 5
PIN_LOCK_SECONDS = 300
PIN_FIELD = "trevo_pin"
PIN_ATTEMPTS_KEY = "trevo_refund_pin_attempts:"
MANAGER_ROLES = {"Trevo Manager", "Trevo Admin"}


def make_custom_fields():
	from frappe.custom.doctype.custom_field.custom_field import create_custom_fields

	create_custom_fields(
		{
			"POS Invoice": [
				{
					"fieldname": "custom_return_requested_by",
					"fieldtype": "Link",
					"options": "User",
					"label": "Return Requested By",
					"insert_after": "return_against",
					"read_only": 1,
					"no_copy": 1,
				},
				{
					"fieldname": "custom_return_approved_by",
					"fieldtype": "Link",
					"options": "User",
					"label": "Return Approved By",
					"insert_after": "custom_return_requested_by",
					"read_only": 1,
					"no_copy": 1,
				},
				{
					"fieldname": "custom_refund_method",
					"fieldtype": "Select",
					"options": "Cash\nOriginal payment methods",
					"label": "Refund Method",
					"insert_after": "custom_return_approved_by",
					"read_only": 1,
					"no_copy": 1,
				},
			]
		}
	)


def ensure_custom_fields():
	make_custom_fields()


def reject_unapproved_return(doc, method=None):
	if doc.get("is_return") and not getattr(frappe.flags, "trevo_refund_authorized", False):
		frappe.throw(
			_("Create returns from the POS and have a manager approve them with their PIN."),
			frappe.PermissionError,
		)


def _branch_membership(user, branch):
	return bool(
		frappe.db.exists(
			"Trevo User",
			{"parent": branch, "parenttype": "Branch", "user": user},
		)
	)


def _require_branch_membership(user, branch):
	roles = set(frappe.get_roles(user))
	if user != "Administrator" and "System Manager" not in roles and not _branch_membership(user, branch):
		frappe.throw(_("You are not allowed to use this branch."), frappe.PermissionError)


def _require_manager(user, branch):
	user_doc = frappe.db.get_value("User", user, ["enabled"], as_dict=True)
	if not user_doc or not cint(user_doc.enabled):
		frappe.throw(_("Choose an enabled manager for this branch."), frappe.PermissionError)
	if not MANAGER_ROLES.intersection(frappe.get_roles(user)) or not _branch_membership(user, branch):
		frappe.throw(_("The approving person must be a manager of this branch."), frappe.PermissionError)


def _current_opening(invoice):
	profile = frappe.get_doc("POS Profile", invoice.pos_profile)
	if profile.branch != invoice.branch:
		frappe.throw(_("This bill's counter does not match its branch."), frappe.PermissionError)

	filters = {
		"pos_profile": invoice.pos_profile,
		"docstatus": 1,
		"status": "Open",
	}
	if cint(profile.get("custom_enable_multiple_cashier")):
		filters["user"] = frappe.session.user

	opening = frappe.db.get_value(
		"POS Opening Entry",
		filters,
		["name", "user"],
		as_dict=True,
		order_by="period_start_date desc",
	)
	if not opening:
		frappe.throw(_("Open your till session before recording a refund."))
	return profile, opening


def _load_refundable_invoice(invoice_name, lock=False):
	if lock:
		frappe.db.get_value("POS Invoice", invoice_name, "name", for_update=True)

	invoice = frappe.get_doc("POS Invoice", invoice_name)
	if not frappe.has_permission("POS Invoice", "read", doc=invoice):
		frappe.throw(_("You are not allowed to view this bill."), frappe.PermissionError)
	if invoice.docstatus != 1 or invoice.get("is_return"):
		frappe.throw(_("Only a paid bill can be returned."))
	if not invoice.branch or not invoice.pos_profile:
		frappe.throw(_("This bill is missing its branch or till."))
	_require_branch_membership(frappe.session.user, invoice.branch)

	age_days = (getdate() - getdate(invoice.posting_date)).days
	if age_days < 0 or age_days > REFUND_WINDOW_DAYS:
		frappe.throw(_("A bill can be returned for up to 7 days after it was paid."))
	# The bill need not be a Sales Invoice yet. A refund is a POS Invoice return; at day close ERPNext merges
	# a bill and its refund of the same session into a Sales Invoice and a credit note against it, and a refund
	# of an earlier day's bill into a credit note against that day's Sales Invoice.

	profile, opening = _current_opening(invoice)
	return invoice, profile, opening


def _returned_quantities(invoice_name):
	return_names = frappe.get_all(
		"POS Invoice",
		filters={"return_against": invoice_name, "is_return": 1, "docstatus": 1},
		pluck="name",
	)
	if not return_names:
		return {}

	returned = {}
	for row in frappe.get_all(
		"POS Invoice Item",
		filters={"parent": ["in", return_names]},
		fields=["pos_invoice_item", "qty"],
	):
		if row.pos_invoice_item:
			returned[row.pos_invoice_item] = flt(
				returned.get(row.pos_invoice_item, 0) + abs(flt(row.qty)), 6
			)
	return returned


def _remaining_quantities(invoice):
	returned = _returned_quantities(invoice.name)
	return {
		row.name: max(0, flt(row.qty - returned.get(row.name, 0), 6))
		for row in invoice.items
	}


def _parse_requested_items(invoice, items):
	if isinstance(items, str):
		items = frappe.parse_json(items)
	if not isinstance(items, list) or not items:
		frappe.throw(_("Choose at least one dish to return."))

	remaining = _remaining_quantities(invoice)
	selected = {}
	for row in items:
		if not isinstance(row, dict):
			frappe.throw(_("The selected dishes are not valid."))
		item_name = str(row.get("name") or "").strip()
		if not item_name or item_name in selected or item_name not in remaining:
			frappe.throw(_("The selected dishes are not valid."))
		qty = flt(row.get("qty"))
		if qty <= 0 or qty > remaining[item_name]:
			frappe.throw(_("The return quantity is more than the quantity left to return."))
		selected[item_name] = qty
	return selected


def _has_pin(user):
	return bool(
		frappe.db.sql(
			"""SELECT 1 FROM `__Auth`
			WHERE `doctype` = %s AND `name` = %s AND `fieldname` = %s AND `encrypted` = 0
			LIMIT 1""",
			("User", user, PIN_FIELD),
		)
	)


def _branch_managers(branch):
	"""Managers of the branch who can approve: enabled and with a PIN set."""
	branch_users = frappe.get_all(
		"Trevo User",
		filters={"parent": branch, "parenttype": "Branch"},
		pluck="user",
	)
	managers = []
	for user in branch_users:
		if MANAGER_ROLES.intersection(frappe.get_roles(user)) and _has_pin(user):
			record = frappe.db.get_value("User", user, ["enabled", "full_name"], as_dict=True)
			if record and cint(record.enabled):
				managers.append({"user": user, "full_name": record.full_name or user})
	return sorted(managers, key=lambda manager: manager["full_name"].casefold())


def _cash_payment(profile):
	cash_rows = [
		row
		for row in profile.get("payments") or []
		if row.mode_of_payment
		and frappe.get_cached_value("Mode of Payment", row.mode_of_payment, "type") == "Cash"
	]
	if not cash_rows:
		return None
	return next((row for row in cash_rows if cint(row.default)), cash_rows[0])


@frappe.whitelist(methods=["GET"])
def get_refund_options(invoice):
	doc, profile, _opening = _load_refundable_invoice(invoice)
	remaining = _remaining_quantities(doc)
	return {
		"items": [
			{
				"name": row.name,
				"item_name": row.item_name or row.item_code,
				"qty": remaining[row.name],
			}
			for row in doc.items
			if remaining[row.name] > 0
		],
		"managers": _branch_managers(doc.branch),
		"cash_available": bool(_cash_payment(profile)),
		"original_available": any(flt(payment.amount) > 0 for payment in doc.payments),
	}


def allocate_original_payment_refund(refund_amount, payments, precision=2):
	"""Split a partial refund across the original payment methods without losing cents."""
	payments = [row for row in payments if flt(row.amount) > 0]
	paid_total = sum(flt(row.amount) for row in payments)
	if not payments or paid_total <= 0:
		raise ValueError("The original bill has no recorded payment methods.")

	refund_amount = round(float(refund_amount), precision)
	allocated = 0
	result = []
	for index, payment in enumerate(payments):
		if index == len(payments) - 1:
			amount = round(-refund_amount - allocated, precision)
		else:
			amount = round(-refund_amount * flt(payment.amount) / paid_total, precision)
		allocated = round(allocated + amount, precision)
		result.append({"payment": payment, "amount": amount})
	return result


def _set_partial_discount(return_doc, source):
	return_doc.additional_discount_percentage = flt(source.additional_discount_percentage)
	discount = abs(flt(source.discount_amount))
	if return_doc.additional_discount_percentage or not discount:
		return_doc.discount_amount = 0
		return_doc.calculate_taxes_and_totals()
		return

	return_doc.discount_amount = 0
	return_doc.calculate_taxes_and_totals()
	if source.apply_discount_on == "Net Total":
		source_base = abs(flt(source.net_total)) + discount
		return_base = abs(flt(return_doc.net_total))
	else:
		source_base = abs(flt(source.grand_total)) + discount
		return_base = abs(flt(return_doc.grand_total))

	if source_base <= 0:
		frappe.throw(_("The original bill's discount cannot be calculated."))
	precision = return_doc.precision("discount_amount")
	return_doc.discount_amount = -flt(discount * return_base / source_base, precision)
	return_doc.calculate_taxes_and_totals()


def _get_payment_account(mode_of_payment, company):
	"""Resolve the GL account for a mode of payment, same way ERPNext POS does."""
	account = frappe.db.get_value(
		"Mode of Payment Account",
		{"parent": mode_of_payment, "company": company},
		"default_account",
	)
	if not account:
		frappe.throw(
			_("No account is set for payment method {0} in company {1}.").format(mode_of_payment, company)
		)
	return account


def _append_refund_payment(return_doc, mode, amount, is_default=False):
	account = _get_payment_account(mode, return_doc.company)
	return_doc.append(
		"payments",
		{
			"mode_of_payment": mode,
			"type": frappe.get_cached_value("Mode of Payment", mode, "type"),
			"amount": amount,
			"base_amount": flt(amount * flt(return_doc.conversion_rate), return_doc.precision("base_amount")),
			"account": account,
			"default": cint(is_default),
		},
	)


def _set_refund_payments(return_doc, source, profile, refund_method):
	precision = return_doc.precision("rounded_total")
	refund_amount = abs(flt(return_doc.rounded_total, precision))
	if refund_amount <= 0:
		frappe.throw(_("The selected dishes have no refundable amount."))

	return_doc.set("payments", [])
	if refund_method == "cash":
		payment = _cash_payment(profile)
		if not payment:
			frappe.throw(_("Cash refunds are not set up on this till."))
		_append_refund_payment(return_doc, payment.mode_of_payment, -refund_amount, cint(payment.default))
	elif refund_method == "original":
		try:
			allocations = allocate_original_payment_refund(refund_amount, source.payments, precision)
		except ValueError as error:
			frappe.throw(_(str(error)), frappe.ValidationError)
		for allocation in allocations:
			payment = allocation["payment"]
			_append_refund_payment(
				return_doc,
				payment.mode_of_payment,
				allocation["amount"],
				cint(payment.default),
			)
	else:
		frappe.throw(_("Choose Cash or the original payment methods."))

	return_doc.paid_amount = flt(-refund_amount, precision)
	return_doc.base_paid_amount = flt(
		return_doc.paid_amount * flt(return_doc.conversion_rate),
		return_doc.precision("base_paid_amount"),
	)
	return_doc.change_amount = 0
	return_doc.base_change_amount = 0


def _build_return_doc(
	source,
	selected,
	profile,
	opening,
	reason=None,
	refund_method=None,
	manager=None,
):
	from erpnext.controllers.sales_and_purchase_return import make_return_doc

	return_doc = make_return_doc("POS Invoice", source.name)
	mapped_items = {row.pos_invoice_item: row for row in return_doc.items}
	if not set(selected).issubset(mapped_items):
		frappe.throw(_("Some dishes have already been returned. Refresh the bill and try again."))

	for row in list(return_doc.items):
		if row.pos_invoice_item not in selected:
			return_doc.remove(row)
		else:
			row.qty = -selected[row.pos_invoice_item]

	if not return_doc.items:
		frappe.throw(_("Choose at least one dish to return."))

	# Full time, fractions of a second included: ERPNext refuses a return timed before its bill, and a bill
	# paid at 07:35:52.4 is "after" a refund written as 07:35:52 in the same second.
	now = now_datetime()
	return_doc.posting_date = now.date()
	return_doc.posting_time = now.strftime("%H:%M:%S.%f")
	return_doc.pos_profile = profile.name
	return_doc.branch = source.branch
	return_doc.cashier = frappe.session.user
	if return_doc.meta.has_field("pos_opening_entry"):
		return_doc.pos_opening_entry = opening.name

	# A credit note must not make a cleared table look occupied again.
	for field in (
		"restaurant_table",
		"custom_merged_tables",
		"custom_merged_pos_invoice",
		"custom_split_group",
		"custom_split_from",
	):
		if return_doc.meta.has_field(field):
			return_doc.set(field, None)
	if return_doc.meta.has_field("invoice_printed"):
		return_doc.invoice_printed = 0

	if reason is not None:
		if not return_doc.meta.has_field("custom_return_reason"):
			frappe.throw(_("Return reasons are not set up on POS Invoice. Run bench migrate."))
		return_doc.custom_return_reason = reason
		return_doc.custom_return_requested_by = frappe.session.user
		return_doc.custom_return_approved_by = manager
		return_doc.custom_refund_method = "Cash" if refund_method == "cash" else "Original payment methods"

	_set_partial_discount(return_doc, source)
	if refund_method:
		_set_refund_payments(return_doc, source, profile, refund_method)
	else:
		return_doc.set("payments", [])
	return return_doc


def _verify_manager_pin(manager, pin, branch, invoice):
	_require_manager(manager, branch)
	if not _has_pin(manager):
		frappe.throw(_("This manager has not set a refund PIN. Set one in Settings > Staff."))
	if not isinstance(pin, str) or not re.fullmatch(r"\d{4,6}", pin):
		frappe.throw(_("Enter the manager's 4 to 6 digit PIN."), frappe.ValidationError)

	cache = frappe.cache()
	key = f"{PIN_ATTEMPTS_KEY}{manager}"
	cache_key = cache.make_key(key)
	attempts = cache.get(cache_key)
	if attempts and int(attempts) >= PIN_MAX_ATTEMPTS:
		frappe.throw(_("Too many wrong PIN tries. Wait 5 minutes and try again."), frappe.PermissionError)

	try:
		check_password(
			manager,
			pin,
			doctype="User",
			fieldname=PIN_FIELD,
			delete_tracker_cache=False,
		)
	except frappe.AuthenticationError:
		attempts = cache.incr(cache_key)
		if attempts == 1 or attempts >= PIN_MAX_ATTEMPTS:
			cache.expire(cache_key, PIN_LOCK_SECONDS)
		if attempts >= PIN_MAX_ATTEMPTS:
			frappe.log_error(
				title=f"Trevo refund PIN locked for {manager}",
				message=f"Five incorrect refund PIN attempts for {manager} on bill {invoice}.",
			)
			frappe.throw(_("Too many wrong PIN tries. Wait 5 minutes and try again."), frappe.PermissionError)
		frappe.throw(_("The manager PIN is not correct."), frappe.PermissionError)

	cache.delete(cache_key)


@frappe.whitelist(methods=["POST"])
def preview_refund(invoice, items):
	source, profile, opening = _load_refundable_invoice(invoice)
	selected = _parse_requested_items(source, items)
	return_doc = _build_return_doc(source, selected, profile, opening)
	return {
		"refund_amount": abs(flt(return_doc.rounded_total, return_doc.precision("rounded_total"))),
	}


def clean_reason(reason):
	reason = str(reason or "").strip()
	if not reason:
		frappe.throw(_("Enter a reason for this return."))
	if len(reason) > REASON_MAX_LENGTH:
		frappe.throw(
			_("The return reason must be {0} characters or less (it is {1}).").format(REASON_MAX_LENGTH, len(reason))
		)
	return reason


@frappe.whitelist(methods=["POST"])
def create_refund(invoice, items, reason, refund_method, manager, pin):
	source, profile, opening = _load_refundable_invoice(invoice, lock=True)
	reason = clean_reason(reason)
	if refund_method not in {"cash", "original"}:
		frappe.throw(_("Choose Cash or the original payment methods."))

	selected = _parse_requested_items(source, items)
	_verify_manager_pin(manager, pin, source.branch, source.name)
	return_doc = _build_return_doc(
		source,
		selected,
		profile,
		opening,
		reason,
		refund_method,
		manager,
	)

	frappe.flags.trevo_refund_authorized = True
	try:
		return_doc.insert(ignore_permissions=True)
		return_doc.submit()
	finally:
		frappe.flags.trevo_refund_authorized = False

	return {
		"return_invoice": return_doc.name,
		"refund_amount": abs(flt(return_doc.rounded_total, return_doc.precision("rounded_total"))),
	}


@frappe.whitelist(methods=["POST"])
def set_manager_pin(branch, manager, pin, confirmation):
	_require_branch_membership(frappe.session.user, branch)
	_require_manager(frappe.session.user, branch)
	_require_manager(manager, branch)

	if not isinstance(pin, str) or not re.fullmatch(r"\d{4,6}", pin):
		frappe.throw(_("Choose a 4 to 6 digit PIN."), frappe.ValidationError)
	if pin != confirmation:
		frappe.throw(_("The PINs do not match."), frappe.ValidationError)

	update_password(manager, pin, doctype="User", fieldname=PIN_FIELD)
	frappe.cache().delete(frappe.cache().make_key(f"{PIN_ATTEMPTS_KEY}{manager}"))
	return {"saved": True}
