"""Offers and discounts, on ERPNext's own Pricing Rule.

ERPNext applies a selling Pricing Rule when a bill is saved, so Trevo's orders already get it (the
server ignores the price the phone sends). This module gives managers a simple screen for the offers
restaurants run:

* percent off, rupees off or a special price on chosen dishes        (Price rule on the dishes)
* buy 1 get 1 free, buy 2 get 1 free ... of the same dish            (Product rule, same item, repeating)
* buy a dish, get another dish free (a free lassi with a Thakali set) (Product rule, free item, repeating)
* spend Rs X or more: so much percent off the whole bill             (Price rule on the Transaction)
* spend Rs X or more: a dish free (a free dessert)                    (Product rule on the Transaction)

Any of them can be limited to dates, to days of the week ("Momo Tuesday") and to hours (happy hour).
ERPNext has no hours on a Pricing Rule, but it checks the rule's Condition on every save; Trevo stamps
each bill with its weekday and time (`custom_offer_clock`, e.g. "Tue 16:05") just before, and the
condition reads that stamp. ERPNext adds free plates as their own rows; trevo_order sends them to the
kitchen too.
"""

import re

import frappe
from frappe import _
from frappe.utils import cint, flt, getdate, now_datetime

from trevo.trevo.api.trevo_setup import check_branch
from trevo.trevo.api.trevo_stock import MANAGER_ROLES
from trevo.trevo.doctype.trevo_day_expense.trevo_day_expense import company_for

KINDS = {
	"percent": "Discount Percentage",
	"amount": "Discount Amount",
	"price": "Rate",
}
VALUE_FIELD = {"percent": "discount_percentage", "amount": "discount_amount", "price": "rate"}
KIND_OF = {v: k for k, v in KINDS.items()}
FREE_KINDS = ("bogo", "free_dish")  # buy so many of a dish, get plates free
BILL_KINDS = ("bill_percent", "bill_free")  # the whole bill, from a smallest amount
ALL_KINDS = (*KINDS, *FREE_KINDS, *BILL_KINDS)

DAYS = ("Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun")
CLOCK = "custom_offer_clock"
HHMM = re.compile(r"^([01]\d|2[0-3]):[0-5]\d$")
CODE = re.compile(r"^[A-Z0-9][A-Z0-9-]{2,19}$")  # what a guest can type: WELCOME10, EID-2083
POS_STAFF = {"System Manager", "Trevo Admin", "Trevo Manager", "Trevo Cashier", "Trevo Captain"}


def ensure_custom_fields():
	"""The weekday-and-time stamp the offer conditions read (after_migrate)."""
	from frappe.custom.doctype.custom_field.custom_field import create_custom_fields

	create_custom_fields(
		{
			"POS Invoice": [
				{
					"fieldname": CLOCK,
					"label": "Offer clock",
					"fieldtype": "Data",
					"hidden": 1,
					"read_only": 1,
					"no_copy": 1,
					"print_hide": 1,
					"insert_after": "posting_time",
					"description": "Weekday and time of the last save, e.g. 'Tue 16:05'. Read by offers limited to days or hours.",
				}
			]
		},
		update=True,
	)


def stamp_offer_clock(doc, method=None):
	"""POS Invoice before_validate: ERPNext checks the offers during validate."""
	if doc.docstatus == 0 and not doc.get("set_posting_time"):
		moment = now_datetime()
		doc.set(CLOCK, f"{DAYS[moment.weekday()]} {moment:%H:%M}")


def _condition(days, from_time, to_time):
	"""A Pricing Rule condition for the chosen days and hours (None when the offer is on all the time).
	Only Trevo's own checked values go in: days from DAYS, times matching HH:MM."""
	parts = []
	if days and len(days) < 7:
		parts.append(f"{CLOCK}[:3] in ({', '.join(repr(d) for d in days)},)")
	if from_time and to_time:
		t = f"{CLOCK}[4:]"
		if from_time < to_time:
			parts.append(f"{t} >= {from_time!r} and {t} < {to_time!r}")
		else:  # past midnight, e.g. 22:00 to 02:00
			parts.append(f"({t} >= {from_time!r} or {t} < {to_time!r})")
	return f"{CLOCK} and " + " and ".join(parts) if parts else None


def _read_condition(condition):
	days = re.findall(r"'(Mon|Tue|Wed|Thu|Fri|Sat|Sun)'", condition or "")
	times = re.findall(r"'(\d\d:\d\d)'", condition or "")
	return {"days": days or list(DAYS), "from_time": times[0] if len(times) == 2 else None, "to_time": times[1] if len(times) == 2 else None}


def _check_manager():
	if frappe.session.user != "Administrator" and not (MANAGER_ROLES & set(frappe.get_roles())):
		frappe.throw(_("Only managers can change offers."), frappe.PermissionError)


def _one_branch(branch):
	return branch if isinstance(branch, str) and branch not in ("", "all") else None


def _company(branch):
	branch = _one_branch(branch)
	check_branch(branch)
	company = company_for(branch)
	if not company:
		frappe.throw(_("Set up a company first."))
	return company


def _kind(doc):
	if doc.apply_on == "Transaction":
		return "bill_free" if doc.price_or_product_discount == "Product" else "bill_percent"
	if doc.price_or_product_discount == "Product":
		return "bogo" if cint(doc.same_item) else "free_dish"
	return KIND_OF.get(doc.rate_or_discount, "percent")


def _coupons_of(rules):
	"""{pricing rule: Coupon Code row} for these rules, in one query."""
	if not rules:
		return {}
	rows = frappe.get_all(
		"Coupon Code",
		filters={"pricing_rule": ("in", list(rules))},
		fields=["name", "coupon_code", "maximum_use", "used", "pricing_rule"],
	)
	return {r.pricing_rule: r for r in rows}


def _offer(doc, coupons=None):
	kind = _kind(doc)
	coupons = _coupons_of([doc.name]) if coupons is None else coupons
	coupon = coupons.get(doc.name) if cint(doc.get("coupon_code_based")) else None
	value = flt(doc.get(VALUE_FIELD[kind])) if kind in KINDS else flt(doc.discount_percentage) if kind == "bill_percent" else 0
	return {
		"name": doc.name,
		"title": doc.title,
		"active": not cint(doc.disable),
		"kind": kind,
		"value": value,
		"dishes": [r.item_code for r in doc.items],
		"valid_from": doc.valid_from,
		"valid_upto": doc.valid_upto,
		"min_qty": flt(doc.min_qty),
		"buy": cint(doc.recurse_for or doc.min_qty) if kind in FREE_KINDS else 0,
		"get": cint(doc.free_qty) if doc.price_or_product_discount == "Product" else 0,
		"free_dish": doc.free_item if kind in ("free_dish", "bill_free") else None,
		"min_amount": flt(doc.min_amt) if kind in BILL_KINDS else 0,
		"coupon": coupon.coupon_code if coupon else None,
		"coupon_uses": cint(coupon.maximum_use) if coupon else 0,
		"coupon_used": cint(coupon.used) if coupon else 0,
		**_read_condition(doc.condition),
	}


def _own(name, company):
	if not isinstance(name, str) or not name:
		frappe.throw(_("Pick an offer first."))
	doc = frappe.get_doc("Pricing Rule", name)
	if doc.company != company or not doc.selling:
		frappe.throw(_("This offer is not for this restaurant."), frappe.PermissionError)
	return doc


@frappe.whitelist(methods=["GET"])
def get_dishes(branch=None):
	"""The dishes an offer can be for: those on the branch's menus, with course and menu price."""
	_check_manager()
	branches = check_branch(_one_branch(branch))
	filters = {"enabled": 1}
	if branches is not None:
		filters["branch"] = ("in", branches or [""])
	menus = frappe.get_all("Trevo Menu", filters=filters, pluck="name")
	if not menus:
		return []
	rows = frappe.get_all(
		"Trevo Menu Item",
		filters={"parent": ("in", menus), "parenttype": "Trevo Menu", "disabled": 0},
		fields=["item", "item_name", "course", "rate"],
		order_by="course asc, item_name asc",
	)
	seen, dishes = set(), []
	for r in rows:
		if r.item not in seen:
			seen.add(r.item)
			dishes.append(r)
	return dishes


@frappe.whitelist(methods=["GET"])
def get_offers(branch=None):
	_check_manager()
	company = _company(branch)
	names = frappe.get_all(
		"Pricing Rule",
		filters={"company": company, "selling": 1, "apply_on": ("in", ["Item Code", "Transaction"])},
		pluck="name",
		order_by="disable asc, modified desc",
	)
	coupons = _coupons_of(names)
	return [_offer(frappe.get_doc("Pricing Rule", n), coupons) for n in names]


def _clean_code(code):
	"""The code in capitals, or None when empty or not a code a guest could type."""
	code = code.strip().upper() if isinstance(code, str) else ""
	return code if CODE.match(code) else None


def _sync_coupon(rule, code, uses):
	"""Keep the ERPNext Coupon Code of this offer in line with the code typed on the Offers page."""
	have = frappe.db.get_value("Coupon Code", {"pricing_rule": rule.name}, ["name", "coupon_code", "used"], as_dict=True)
	if have and (not code or have.coupon_code != code):
		if have.used:
			frappe.throw(_("The code {0} was already used, so it cannot be changed. Switch the offer off and make a new one.").format(have.coupon_code))
		frappe.delete_doc("Coupon Code", have.name, ignore_permissions=True)
		have = None
	if not code:
		return
	if not have and (frappe.db.exists("Coupon Code", {"coupon_code": code}) or frappe.db.exists("Coupon Code", code)):
		frappe.throw(_("The code {0} is already used by another offer.").format(code))
	coupon = frappe.get_doc("Coupon Code", have.name) if have else frappe.new_doc("Coupon Code")
	coupon.update(
		{
			"coupon_name": code,
			"coupon_code": code,
			"coupon_type": "Promotional",
			"pricing_rule": rule.name,
			"valid_from": rule.valid_from,
			"valid_upto": rule.valid_upto,
			"maximum_use": uses,
		}
	)
	coupon.flags.ignore_permissions = True
	coupon.save()


def _dish(name, label):
	if not isinstance(name, str) or not name or not frappe.db.exists("Item", name):
		frappe.throw(_("Pick the {0}.").format(label))
	return name


@frappe.whitelist(methods=["POST"])
def save_offer(
	title,
	kind,
	value=0,
	dishes=None,
	valid_from=None,
	valid_upto=None,
	min_qty=0,
	name=None,
	branch=None,
	buy=None,
	get=None,
	free_dish=None,
	min_amount=None,
	days=None,
	from_time=None,
	to_time=None,
	coupon=None,
	coupon_uses=None,
):
	"""Add an offer, or change one (`name`). See the module notes for the kinds."""
	_check_manager()
	company = _company(branch)
	title = (title or "").strip() if isinstance(title, str) else ""
	if not title:
		frappe.throw(_("Give the offer a name."))
	if kind not in ALL_KINDS:
		frappe.throw(_("Pick what kind of offer this is."))
	value = flt(value)
	if kind in (*KINDS, "bill_percent") and value <= 0:
		frappe.throw(_("The offer's amount must be more than zero."))
	if kind in ("percent", "bill_percent") and value > 100:
		frappe.throw(_("A discount cannot be more than 100%."))
	if isinstance(dishes, str):
		dishes = frappe.parse_json(dishes)
	dishes = list(dict.fromkeys(d for d in (dishes or []) if isinstance(d, str) and d))
	if kind not in BILL_KINDS:
		if not dishes:
			frappe.throw(_("Pick at least one dish."))
		for d in dishes:
			if not frappe.db.exists("Item", d):
				frappe.throw(_("Dish {0} was not found.").format(d))
	else:
		dishes = []
	if valid_from and valid_upto and getdate(valid_upto) < getdate(valid_from):
		frappe.throw(_("The offer ends before it starts."))
	if flt(min_qty) < 0:
		frappe.throw(_("The smallest quantity cannot be negative."))

	buy, get = cint(buy), cint(get)
	if kind in FREE_KINDS and (buy < 1 or get < 1):
		frappe.throw(_("Say how many the guest buys and how many they get free (at least 1 each)."))
	if kind == "bill_free" and get < 1:
		frappe.throw(_("Say how many plates are free (at least 1)."))
	free = _dish(free_dish, _("free dish")) if kind in ("free_dish", "bill_free") else None
	min_amount = flt(min_amount)
	if kind in BILL_KINDS and min_amount <= 0:
		frappe.throw(_("Say from what bill amount the offer starts."))

	if isinstance(days, str):
		days = frappe.parse_json(days)
	days = [d for d in DAYS if d in (days or DAYS)]
	if not days:
		frappe.throw(_("Pick at least one day."))
	from_time, to_time = (from_time or None), (to_time or None)
	if bool(from_time) != bool(to_time):
		frappe.throw(_("Give both the start and the end time, or neither."))
	if from_time and (not HHMM.match(str(from_time)) or not HHMM.match(str(to_time)) or from_time == to_time):
		frappe.throw(_("Times look like 16:00, and the end differs from the start."))

	code = _clean_code(coupon)
	if coupon and not code:
		frappe.throw(_("A code is 3 to 20 letters, numbers or dashes, for example WELCOME10."))
	if code and kind in (*FREE_KINDS, "bill_free"):
		frappe.throw(_("A code works with money-off offers. For free dishes, make the offer without a code."))
	uses = cint(coupon_uses)
	if uses < 0:
		frappe.throw(_("How many times a code can be used cannot be negative."))

	doc = _own(name, company) if name else frappe.new_doc("Pricing Rule")
	product = kind in (*FREE_KINDS, "bill_free")
	doc.update(
		{
			"title": title,
			"company": company,
			"selling": 1,
			"buying": 0,
			"apply_on": "Transaction" if kind in BILL_KINDS else "Item Code",
			"price_or_product_discount": "Product" if product else "Price",
			"rate_or_discount": KINDS.get(kind, "Discount Percentage"),
			"discount_percentage": value if kind in ("percent", "bill_percent") else 0,
			"discount_amount": value if kind == "amount" else 0,
			"rate": value if kind == "price" else 0,
			"apply_discount_on": "Grand Total" if kind == "bill_percent" else None,
			"same_item": 1 if kind == "bogo" else 0,
			"free_item": free,
			"free_qty": get if product else 0,
			"free_item_rate": 0,
			"is_recursive": 1 if kind in FREE_KINDS else 0,
			"recurse_for": buy if kind in FREE_KINDS else 0,
			"apply_recursion_over": 0,
			"min_qty": buy if kind in FREE_KINDS else 0 if kind in BILL_KINDS else flt(min_qty),
			"min_amt": min_amount if kind in BILL_KINDS else 0,
			"valid_from": valid_from or None,
			"valid_upto": valid_upto or None,
			"condition": _condition(days, from_time, to_time),
			"coupon_code_based": 1 if code else 0,
		}
	)
	doc.set("items", [{"item_code": d} for d in dishes])
	doc.flags.ignore_permissions = True
	doc.save()
	_sync_coupon(doc, code, uses)
	return _offer(doc)


@frappe.whitelist(methods=["POST"])
def set_offer_active(name, active, branch=None):
	_check_manager()
	doc = _own(name, _company(branch))
	doc.disable = 0 if cint(active) else 1
	doc.flags.ignore_permissions = True
	doc.save()
	return _offer(doc)


@frappe.whitelist(methods=["POST"])
def delete_offer(name, branch=None):
	_check_manager()
	doc = _own(name, _company(branch))
	try:
		frappe.delete_doc("Pricing Rule", doc.name, ignore_permissions=True)
	except frappe.LinkExistsError:
		frappe.clear_last_message()
		frappe.throw(_("Bills already used this offer, so it stays on record. Switch it off instead."))
	return {"deleted": doc.name}


# ------------------------------------------------------------------ a code on the bill


def _bill_for_code(invoice):
	if not isinstance(invoice, str) or not invoice:
		frappe.throw(_("Pick the bill first."))
	doc = frappe.get_doc("POS Invoice", invoice)
	if not (POS_STAFF & set(frappe.get_roles())) or not frappe.has_permission("POS Invoice", "write", doc=doc):
		frappe.throw(_("You may not change this bill."), frappe.PermissionError)
	if doc.docstatus != 0:
		frappe.throw(_("This bill is already paid or cancelled."))
	return doc


def _numbers(doc):
	return (flt(doc.grand_total, 2), flt(doc.discount_amount, 2), flt(doc.net_total, 2))


def _code_state(doc):
	coupon = doc.get("coupon_code")
	rule = frappe.db.get_value("Coupon Code", coupon, "pricing_rule") if coupon else None
	return {
		"code": frappe.db.get_value("Coupon Code", coupon, "coupon_code") if coupon else None,
		"title": frappe.db.get_value("Pricing Rule", rule, "title") if rule else None,
		"grand_total": flt(doc.grand_total),
		"discount_amount": flt(doc.discount_amount),
	}


@frappe.whitelist(methods=["POST"])
def apply_coupon(invoice, code):
	"""The cashier types a guest's code. It sticks to the open bill only if it really lowers it."""
	from erpnext.accounts.doctype.pricing_rule.utils import validate_coupon_code

	typed = _clean_code(code)
	if not typed:
		frappe.throw(_("Type the code exactly as the guest has it."))
	doc = _bill_for_code(invoice)
	name = frappe.db.get_value("Coupon Code", {"coupon_code": typed}, "name")
	if not name:
		frappe.throw(_("The code {0} is not known. Check the letters and numbers.").format(typed), title=_("Code not found"))
	validate_coupon_code(name, doc.customer)
	rule = frappe.db.get_value("Coupon Code", name, "pricing_rule", as_dict=False)
	row = frappe.db.get_value("Pricing Rule", rule, ["disable", "company"], as_dict=True) if rule else None
	if not row or row.disable or row.company != doc.company:
		frappe.throw(_("The offer behind {0} is switched off.").format(typed), title=_("Offer is off"))

	before = _numbers(doc)
	doc.coupon_code = name
	doc.save()
	if _numbers(doc) == before:
		doc.coupon_code = None
		doc.save()
		frappe.throw(
			_("{0} gives nothing on this bill yet. Check the smallest bill amount, the dishes, the days and the hours of the offer.").format(typed),
			title=_("Code does not apply"),
		)
	return _code_state(doc)


@frappe.whitelist(methods=["GET"])
def get_coupon(invoice):
	"""The code already on this open bill, if any (the payment screen shows it so it can be taken off)."""
	return _code_state(_bill_for_code(invoice))


@frappe.whitelist(methods=["POST"])
def remove_coupon(invoice):
	doc = _bill_for_code(invoice)
	if doc.get("coupon_code"):
		doc.coupon_code = None
		doc.save()
	return _code_state(doc)
