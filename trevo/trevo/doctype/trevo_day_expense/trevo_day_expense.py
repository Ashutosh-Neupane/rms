"""A running cost (salary, rent, gas...) typed on the Profit page.

Each cost is also an ERPNext Journal Entry (expense account debit, cash credit), so ERPNext's
own Profit and Loss and Trevo's Profit page show the same costs. Saving the cost and posting
the entry happen in one transaction: if the entry cannot be made, the cost is not saved.
Removing the cost cancels the entry; the cancelled entry stays as history.
"""

import frappe
from frappe import _
from frappe.model.document import Document
from frappe.utils import flt

# kind -> standard ERPNext account name (without the company abbreviation)
KIND_ACCOUNTS = {
	"Salary": "Salary",
	"Rent": "Office Rent",
	"Electricity, gas, water": "Utility Expenses",
	"Other": "Miscellaneous Expenses",
}
FALLBACK = "Miscellaneous Expenses"
# a change to any of these makes the journal entry again
POSTED_FIELDS = ("amount", "expense_date", "expense_account", "company", "title", "branch")


class TrevoDayExpense(Document):
	def validate(self):
		if flt(self.amount) <= 0:
			frappe.throw(_("Type an amount more than zero."))
		self.kind = self.kind or "Other"
		# The branch decides the company. A saved document may already hold the user's default company (Frappe
		# fills empty Link fields from it), which is the wrong books for a branch of another company.
		self.company = company_for(self.branch) if self.branch else (self.company or company_for(None))
		# the kind picks the account, unless someone chose the account by hand
		if not self.expense_account or (self.has_value_changed("kind") and not self.has_value_changed("expense_account")):
			self.expense_account = expense_account_for(self.company, self.kind)
		self._check_account()

	def on_update(self):
		if self.journal_entry and not any(self.has_value_changed(f) for f in POSTED_FIELDS):
			return
		self._cancel_entry()
		self.db_set("journal_entry", self._post_entry(), update_modified=False)

	def on_trash(self):
		self._cancel_entry()

	def _check_account(self):
		row = frappe.db.get_value(
			"Account", self.expense_account, ["company", "root_type", "is_group", "disabled"], as_dict=True
		)
		if not row or row.company != self.company or row.root_type != "Expense" or row.is_group or row.disabled:
			frappe.throw(
				_("{0} is not an expense account of {1}.").format(frappe.bold(self.expense_account), self.company)
			)

	def _post_entry(self):
		company = frappe.get_cached_doc("Company", self.company)
		cash = company.default_cash_account or frappe.db.get_value(
			"Mode of Payment Account", {"parent": "Cash", "company": company.name}, "default_account"
		)
		if not cash:
			frappe.throw(_("Set a default Cash account for {0} first.").format(company.name))
		cost_center = _cost_center(self.branch, company)
		entry = frappe.get_doc(
			{
				"doctype": "Journal Entry",
				"voucher_type": "Cash Entry",
				"company": company.name,
				"posting_date": self.expense_date,
				"user_remark": _("{0} (Trevo cost {1})").format(self.title, self.name),
				"accounts": [
					{"account": self.expense_account, "debit_in_account_currency": flt(self.amount), "cost_center": cost_center},
					{"account": cash, "credit_in_account_currency": flt(self.amount), "cost_center": cost_center},
				],
			}
		)
		entry.flags.ignore_permissions = True  # the API checks for a manager; managers need not have Accounts roles
		entry.insert()
		entry.submit()
		return entry.name

	def _cancel_entry(self):
		name = self.journal_entry or (self.get_doc_before_save() or frappe._dict()).get("journal_entry")
		if not name or frappe.db.get_value("Journal Entry", name, "docstatus") != 1:
			return
		entry = frappe.get_doc("Journal Entry", name)
		entry.flags.ignore_permissions = True
		entry.cancel()


def company_for(branch):
	"""The company of the branch's billing counter, else the default company."""
	if branch:
		company = frappe.db.get_value("POS Profile", {"branch": branch, "disabled": 0}, "company", order_by="creation")
		if company:
			return company
	company = frappe.defaults.get_user_default("Company") or frappe.db.get_single_value(
		"Global Defaults", "default_company"
	)
	if not company:
		frappe.throw(_("Set a default company first."))
	return company


def expense_account_for(company, kind):
	abbr = frappe.get_cached_value("Company", company, "abbr")
	for base in (KIND_ACCOUNTS.get(kind, FALLBACK), FALLBACK):
		name = f"{base} - {abbr}"
		if frappe.db.get_value("Account", {"name": name, "company": company, "is_group": 0, "disabled": 0}):
			return name
	# a chart without the standard names: any plain expense account under Indirect Expenses
	name = frappe.db.get_value(
		"Account",
		{"company": company, "root_type": "Expense", "is_group": 0, "disabled": 0, "parent_account": ["like", "Indirect Expenses%"]},
		order_by="lft",
	)
	if not name:
		frappe.throw(_("{0} has no expense account for running costs. Add one under Indirect Expenses.").format(company))
	return name


def _cost_center(branch, company):
	if branch:
		cc = frappe.db.get_value("POS Profile", {"branch": branch, "disabled": 0, "company": company.name}, "cost_center")
		if cc:
			return cc
	return company.cost_center
