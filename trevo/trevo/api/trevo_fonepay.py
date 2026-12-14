"""Fonepay dynamic QR for the Trevo POS.

Ported from DnDTS-Tech-NEPAL/SaathimartQr (saathimart_fonepay), adapted to
restaurant bills (POS Invoice) and hardened:

* The API password is never stored in the payment log (Saathimart saved the
  whole request payload, password included).
* A bill whose payments include the Fonepay mode cannot be submitted until
  Fonepay itself has confirmed enough money for it (validate_pos_invoice). The
  browser's word is never enough: the POS only learns "paid" from check_status,
  which asks Fonepay.
* Marking a payment Paid locks the row, so two checks running together cannot
  both act on it.

Fonepay calls (merchantDetailsForThirdParty):
  thirdPartyDynamicQrDownload  dataValidation = HMAC-SHA512(secret, "AMOUNT,PRN,MERCHANT,REMARKS1,REMARKS2")
  thirdPartyDynamicQrGetStatus dataValidation = HMAC-SHA512(secret, "PRN,MERCHANT")
"""

import hashlib
import hmac

import frappe
import requests
from frappe import _
from frappe.utils import add_to_date, cint, flt, now_datetime

SETTINGS = "Trevo Fonepay Settings"
PAYMENT = "Trevo Fonepay Payment"
LIVE_API = "https://merchantapi.fonepay.com/api"
TEST_API = "https://uat-new-merchant-api.fonepay.com/api"  # from Fonepay Dynamic QR doc v1.1 (Jul 2024)
TIMEOUT = 20


def _settings():
	s = frappe.get_cached_doc(SETTINGS)
	if not s.enabled:
		frappe.throw(_("Fonepay is not switched on. Turn it on in Settings > Payments."))
	return s


def _signature(secret, message):
	return hmac.new(secret.encode(), message.encode(), hashlib.sha512).hexdigest()


def _log(path, payload, response=None, http_status=None, error=None, pos_invoice=None):
	"""Keep every request and answer (secrets removed). Deleted after 120 days."""
	try:
		frappe.get_doc(
			{
				"doctype": "Trevo Fonepay Log",
				"call": path,
				"prn": (payload or {}).get("prn"),
				"pos_invoice": pos_invoice,
				"ok": 1 if (response and not error and (response.get("success") or "paymentStatus" in response)) else 0,
				"http_status": http_status,
				"sent_at": now_datetime(),
				"request": frappe.as_json(_redact(payload)),
				"response": frappe.as_json(response) if response is not None else None,
				"error": error,
			}
		).insert(ignore_permissions=True)
		frappe.db.commit()  # keep the log even when the sale step after it fails
	except Exception:
		frappe.log_error(title="Fonepay log failed", message=frappe.get_traceback())


def _post(settings, path, payload, pos_invoice=None):
	base = TEST_API if settings.is_test_mode else LIVE_API
	url = f"{base}/merchant/merchantDetailsForThirdParty/{path}"
	try:
		res = requests.post(url, json=payload, timeout=TIMEOUT)
		data = res.json()
	except (requests.RequestException, ValueError) as e:
		_log(path, payload, error=str(e), pos_invoice=pos_invoice)
		frappe.log_error(title=f"Fonepay {path} failed", message=frappe.get_traceback())
		frappe.throw(_("Could not reach Fonepay: {0}").format(str(e)))
	_log(path, payload, response=_redact(data), http_status=res.status_code, pos_invoice=pos_invoice)
	return data


def _redact(data):
	return {k: v for k, v in (data or {}).items() if k not in ("password", "username", "dataValidation")}


def _is_paid(response):
	return (
		str(response.get("paymentStatus") or "").lower() == "success"
		or response.get("paymentSuccess") is True
	)


@frappe.whitelist(methods=["GET"])
def get_config():
	"""What the POS needs to know: is Fonepay on, and which payment mode is it."""
	s = frappe.get_cached_doc(SETTINGS)
	return {"enabled": cint(s.enabled), "mode_of_payment": s.mode_of_payment if s.enabled else None}


@frappe.whitelist(methods=["POST"])
def create_qr(invoice, amount):
	"""Ask Fonepay for a QR for `amount` of a draft bill. Returns the QR text to draw."""
	settings = _settings()
	doc = frappe.get_doc("POS Invoice", invoice)
	doc.check_permission("write")
	if doc.docstatus != 0:
		frappe.throw(_("This bill is already settled."))

	amount = flt(amount, 2)
	bill_total = flt(doc.rounded_total or doc.grand_total, 2)
	if amount <= 0:
		frappe.throw(_("Enter the amount to collect by Fonepay."))
	if amount > bill_total + 0.01:
		frappe.throw(_("Fonepay amount {0} is more than the bill total {1}.").format(amount, bill_total))

	# Only one live QR per bill: an older one the guest might still scan is cancelled.
	for old in frappe.get_all(PAYMENT, filters={"pos_invoice": invoice, "status": "Pending"}, pluck="name"):
		frappe.db.set_value(PAYMENT, old, "status", "Cancelled")

	amt = f"{amount:.2f}"
	prn = f"{invoice}-{frappe.generate_hash(length=6)}"[-50:]
	remarks1, remarks2 = "TREVO POS", invoice[:50]
	payload = {
		"amount": amt,
		"remarks1": remarks1,
		"remarks2": remarks2,
		"prn": prn,
		"merchantCode": settings.merchant_code,
		"dataValidation": _signature(
			settings.get_password("secret_key"), f"{amt},{prn},{settings.merchant_code},{remarks1},{remarks2}"
		),
		"username": settings.username,
		"password": settings.get_password("password"),
	}
	data = _post(settings, "thirdPartyDynamicQrDownload", payload, pos_invoice=invoice)
	if not data.get("success") or not data.get("qrMessage"):
		frappe.throw(_("Fonepay refused the QR: {0}").format(data.get("message") or _("unknown error")))

	expires_on = add_to_date(now_datetime(), minutes=cint(settings.qr_validity_minutes) or 5)
	frappe.get_doc(
		{
			"doctype": PAYMENT,
			"prn": prn,
			"pos_invoice": invoice,
			"amount": amount,
			"status": "Pending",
			"initiated_at": now_datetime(),
			"expires_on": expires_on,
			"qr_message": data.get("qrMessage"),
			"ws_url": data.get("thirdpartyQrWebSocketUrl"),
			"response": frappe.as_json(_redact(data)),
		}
	).insert(ignore_permissions=True)
	return {
		"prn": prn,
		"qr_message": data.get("qrMessage"),
		"ws_url": data.get("thirdpartyQrWebSocketUrl"),
		"amount": amount,
		"expires_on": expires_on,
	}


def _payment_for_user(prn):
	pay = frappe.db.get_value(PAYMENT, prn, ["name", "pos_invoice", "status", "trace_id", "amount", "expires_on"], as_dict=True)
	if not pay:
		frappe.throw(_("Unknown Fonepay payment"), frappe.DoesNotExistError)
	frappe.get_doc("POS Invoice", pay.pos_invoice).check_permission("read")
	return pay


@frappe.whitelist(methods=["POST"])
def check_status(prn):
	"""Ask Fonepay whether this QR was paid. Polled by the POS every few seconds."""
	pay = _payment_for_user(prn)
	if pay.status != "Pending":
		return {"status": pay.status, "trace_id": pay.trace_id}

	settings = _settings()
	data = _post(
		settings,
		"thirdPartyDynamicQrGetStatus",
		{
			"prn": prn,
			"merchantCode": settings.merchant_code,
			"dataValidation": _signature(settings.get_password("secret_key"), f"{prn},{settings.merchant_code}"),
			"username": settings.username,
			"password": settings.get_password("password"),
		},
		pos_invoice=pay.pos_invoice,
	)

	if _is_paid(data):
		# Lock the row: only the first check to see "paid" records it.
		current = frappe.db.get_value(PAYMENT, prn, "status", for_update=True)
		if current == "Pending":
			frappe.db.set_value(
				PAYMENT,
				prn,
				{
					"status": "Paid",
					"paid_at": now_datetime(),
					"trace_id": str(data.get("fonepayTraceId") or data.get("traceId") or ""),
					"response": frappe.as_json(_redact(data)),
				},
			)
		return {"status": "Paid", "trace_id": frappe.db.get_value(PAYMENT, prn, "trace_id")}

	# Still waiting. Nothing is written while pending: this is polled often.
	if pay.expires_on and pay.expires_on < now_datetime():
		frappe.db.set_value(PAYMENT, prn, "status", "Expired")
		return {"status": "Expired"}
	return {"status": "Pending"}


@frappe.whitelist(methods=["POST"])
def cancel_qr(prn):
	pay = _payment_for_user(prn)
	if pay.status == "Pending":
		frappe.db.set_value(PAYMENT, prn, "status", "Cancelled")
	return {"status": frappe.db.get_value(PAYMENT, prn, "status")}


# ---------------------------------------------------------------- doc events


def validate_pos_invoice(doc, method=None):
	"""POS Invoice before_submit: a Fonepay payment row needs confirmed Fonepay money."""
	if doc.is_return:
		return
	settings = frappe.get_cached_doc(SETTINGS)
	if not settings.enabled or not settings.mode_of_payment:
		return
	needed = sum(flt(p.amount) for p in doc.payments if p.mode_of_payment == settings.mode_of_payment)
	if needed <= 0.005:
		return

	# A merged bill can be settled from either bill of the pair (see make_invoice).
	group = {doc.name}
	if doc.get("custom_merged_pos_invoice"):
		group.add(doc.custom_merged_pos_invoice)
	group.update(frappe.get_all("POS Invoice", filters={"custom_merged_pos_invoice": doc.name}, pluck="name"))
	paid = flt(
		frappe.db.sql(
			f"SELECT COALESCE(SUM(amount), 0) FROM `tab{PAYMENT}` WHERE status = 'Paid' AND pos_invoice IN %(group)s",
			{"group": tuple(group)},
		)[0][0],
		2,
	)
	if paid + 0.01 < needed:
		frappe.throw(
			_("{0} of {1} is marked as Fonepay, but Fonepay has confirmed only {2}. Show the Fonepay QR and wait for it to be paid.").format(
				frappe.format_value(needed, {"fieldtype": "Currency"}),
				doc.name,
				frappe.format_value(paid, {"fieldtype": "Currency"}),
			),
			title=_("Fonepay payment not received"),
		)


def ensure_mode_of_payment():
	"""Create the "Fonepay" Mode of Payment (Bank type) if it is missing."""
	if not frappe.db.exists("Mode of Payment", "Fonepay"):
		frappe.get_doc({"doctype": "Mode of Payment", "mode_of_payment": "Fonepay", "type": "Bank", "enabled": 1}).insert(
			ignore_permissions=True
		)


# ------------------------------------------------------------- settings page

MANAGER_ROLES = {"System Manager", "Trevo Admin", "Trevo Manager"}
PLAIN_FIELDS = ("enabled", "mode_of_payment", "is_test_mode", "qr_validity_minutes", "merchant_code", "username")


def _check_manager():
	if frappe.session.user != "Administrator" and not (MANAGER_ROLES & set(frappe.get_roles())):
		frappe.throw(_("Only managers can change payment settings."), frappe.PermissionError)


@frappe.whitelist(methods=["GET"])
def get_settings():
	"""Settings for /trevo Settings > Payments. Secrets are never sent back, only whether they are set."""
	_check_manager()
	s = frappe.get_doc(SETTINGS)
	out = {f: s.get(f) for f in PLAIN_FIELDS}
	out["has_password"] = bool(s.password)
	out["has_secret_key"] = bool(s.secret_key)
	out["profiles"] = [
		{
			"name": p.name,
			"has_fonepay": bool(
				s.mode_of_payment
				and frappe.db.exists("POS Payment Method", {"parent": p.name, "mode_of_payment": s.mode_of_payment})
			),
		}
		for p in frappe.get_all("POS Profile", filters={"disabled": 0}, fields=["name"])
	]
	return out


@frappe.whitelist(methods=["POST"])
def save_settings(values):
	"""Save Fonepay settings and offer the Fonepay mode on every active POS Profile."""
	_check_manager()
	values = frappe.parse_json(values)
	s = frappe.get_doc(SETTINGS)
	for f in PLAIN_FIELDS:
		if f in values:
			s.set(f, values[f])
	# Blank secret boxes mean "keep what is saved".
	for f in ("password", "secret_key"):
		if values.get(f):
			s.set(f, values[f])
	if s.enabled and not s.mode_of_payment:
		ensure_mode_of_payment()
		s.mode_of_payment = "Fonepay"
	s.save()

	if s.enabled:
		for profile in frappe.get_all("POS Profile", filters={"disabled": 0}, fields=["name", "company"]):
			_ensure_mode_account(s.mode_of_payment, profile.company)
			if not frappe.db.exists("POS Payment Method", {"parent": profile.name, "mode_of_payment": s.mode_of_payment}):
				doc = frappe.get_doc("POS Profile", profile.name)
				doc.append("payments", {"mode_of_payment": s.mode_of_payment})
				doc.save()
	return get_settings()


def _ensure_mode_account(mode, company):
	"""A POS payment mode needs a ledger account per company; use the company's bank."""
	if frappe.db.exists("Mode of Payment Account", {"parent": mode, "company": company}):
		return
	account = frappe.db.get_value("Company", company, "default_bank_account") or frappe.db.get_value(
		"Account", {"company": company, "account_type": "Bank", "is_group": 0}, "name"
	)
	if not account:
		frappe.throw(
			_("Company {0} has no bank account for Fonepay money. Add a Bank account in its chart of accounts first.").format(company)
		)
	mop = frappe.get_doc("Mode of Payment", mode)
	mop.append("accounts", {"company": company, "default_account": account})
	mop.save(ignore_permissions=True)
