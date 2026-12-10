"""One-time move of an existing site from the old app name (ury) to trevo.

Run ONCE per site, with the old `ury` app still listed in the site's installed apps,
after taking a backup:

    bench --site <site> execute trevo.rename_from_ury.run

It renames the DocTypes (and their tables), roles, module, workspace, custom fields and
patch log, then swaps `ury` for `trevo` in the installed-apps list. Run `bench migrate` after.
Safe to run twice: it only touches things that still have the old name.
"""
import re

import frappe
from frappe.model.rename_doc import rename_doc

OLD_MODULE, NEW_MODULE = "URY", "Trevo"


def new_name(s):
	s = re.sub(r"\bURY\b", "Trevo", s)
	s = re.sub(r"\bury\b", "trevo", s)
	return s


def new_fieldname(s):
	return re.sub(r"(?<=_)ury(?=_|$)", "trevo", s).replace("ury_", "trevo_") if "ury" in s else s


def new_patch(p):
	p = p.replace("ury.ury_pos", "trevo.trevo_pos").replace("ury.ury.", "trevo.trevo.")
	if p.startswith("ury."):
		p = "trevo." + p[4:]
	return re.sub(r"(?<![A-Za-z])ury_", "trevo_", p)


# (table, column) pairs that hold a DocType name
DOCTYPE_NAME_COLUMNS = [
	("DocField", "parent"), ("DocPerm", "parent"), ("Custom DocPerm", "parent"),
	("DocType Link", "parent"), ("DocType Action", "parent"), ("DocType State", "parent"),
	("Custom Field", "dt"), ("Property Setter", "doc_type"), ("Singles", "doctype"),
	("Version", "ref_doctype"), ("Comment", "reference_doctype"), ("File", "attached_to_doctype"),
	("ToDo", "reference_type"), ("Communication", "reference_doctype"), ("Activity Log", "reference_doctype"),
	("DocShare", "share_doctype"), ("User Permission", "allow"), ("Report", "ref_doctype"),
	("Print Format", "doc_type"), ("Client Script", "dt"), ("Server Script", "reference_doctype"),
	("Deleted Document", "deleted_doctype"), ("Email Queue", "reference_doctype"),
	("Dynamic Link", "link_doctype"), ("Notification Log", "document_type"), ("Workflow", "document_type"),
	("Number Card", "document_type"), ("Dashboard Chart", "document_type"),
]


def rename_doctype(old, new):
	"""Plain SQL rename. Frappe's own rename re-validates the DocType and refuses some of ours."""
	frappe.db.sql_ddl(f"rename table `tab{old}` to `tab{new}`") if frappe.db.table_exists(old) else None
	frappe.db.sql("update tabDocType set name=%s where name=%s", (new, old))
	for table, col in DOCTYPE_NAME_COLUMNS:
		if frappe.db.table_exists(table) and frappe.db.has_column(table, col):
			frappe.db.sql(f"update `tab{table}` set `{col}`=%s where `{col}`=%s", (new, old))
	# fields that point at it
	for table in ("DocField", "Custom Field"):
		frappe.db.sql(
			f"update `tab{table}` set options=%s where options=%s and fieldtype in ('Link','Table','Table MultiSelect')",
			(new, old),
		)
	frappe.db.sql("update `tabProperty Setter` set value=replace(value,%s,%s), name=replace(name,%s,%s) where doc_type=%s or name like %s",
		(old, new, old, new, new, f"{old}-%"))


def text_fix(s):
	"""Same wording rules as the code rename, for text kept in the database."""
	if not s:
		return s
	for pat, rep in (
		(r"/assets/ury/trevo/", "/assets/trevo/brand/"),
		(r"/assets/ury/", "/assets/trevo/"),
		(r"\bury\.ury_pos\b", "trevo.trevo_pos"),
		(r"\bury\.ury\b", "trevo.trevo"),
		(r"\btabURY\b", "tabTrevo"),
		(r"\bURY(?=[A-Z])", "Trevo"),
		(r"\bURY\b", "Trevo"),
		(r"\bury(?=_)", "trevo"),
		(r"(?<=_)ury(?=_)", "trevo"),
		(r"(?<=_)ury\b", "trevo"),
		(r"\bury\b", "trevo"),
	):
		s = re.sub(pat, rep, s)
	return s


def run():
	frappe.flags.in_patch = True
	frappe.local.conf.developer_mode = 1  # DocType rename refuses otherwise; in-process only, not saved

	def say(*a):
		print(*a, flush=True)

	# 1. module
	if frappe.db.exists("Module Def", OLD_MODULE):
		if frappe.db.exists("Module Def", NEW_MODULE):
			frappe.delete_doc("Module Def", NEW_MODULE, force=True)
		frappe.db.set_value("Module Def", OLD_MODULE, "custom", 1)  # Frappe only renames custom modules
		rename_doc("Module Def", OLD_MODULE, NEW_MODULE, force=True)
		frappe.db.set_value("Module Def", NEW_MODULE, "custom", 0)
	if frappe.db.exists("Module Def", NEW_MODULE):
		frappe.db.set_value("Module Def", NEW_MODULE, "app_name", "trevo")
	say("module done")

	# 2. roles
	for (r,) in frappe.db.sql("select name from tabRole where name like 'URY %'"):
		n = new_name(r)
		if not frappe.db.exists("Role", n):
			rename_doc("Role", r, n, force=True)
	say("roles done")

	# 3. doctypes (tables are renamed with them)
	old = [r[0] for r in frappe.db.sql("select name from tabDocType where name like 'URY %' order by name")]
	for d in old:
		n = new_name(d)
		if frappe.db.exists("DocType", n):
			say("SKIP exists:", n)
			continue
		rename_doctype(d, n)
		say("doctype", d, "->", n)
	frappe.db.commit()

	# 4. other records that carry the name
	for dt in ("Workspace", "Print Format", "Custom HTML Block", "Client Script", "Report", "Page"):
		if not frappe.db.exists("DocType", dt):
			continue
		for (nm,) in frappe.db.sql(f"select name from `tab{dt}` where name like '%%URY%%' or name like '%%ury%%'"):
			n = new_name(nm)
			if n != nm and not frappe.db.exists(dt, n):
				rename_doc(dt, nm, n, force=True)
	for (nm,) in frappe.db.sql("select name from `tabWorkspace` where module=%s", OLD_MODULE):
		pass  # module link already updated by the Module Def rename

	# 5. custom fields: fieldname, record name, and the real column
	for cf, dt, fn in frappe.db.sql("select name, dt, fieldname from `tabCustom Field` where fieldname like '%%ury%%'"):
		nf = new_fieldname(fn)
		if nf == fn:
			continue
		if frappe.db.has_column(dt, fn) and not frappe.db.has_column(dt, nf):
			frappe.db.sql_ddl(f"alter table `tab{dt}` rename column `{fn}` to `{nf}`")
		frappe.db.sql("update `tabCustom Field` set name=%s, fieldname=%s where name=%s", (f"{dt}-{nf}", nf, cf))
		frappe.db.sql("update `tabProperty Setter` set field_name=%s, name=replace(name,%s,%s) where doc_type=%s and field_name=%s", (nf, fn, nf, dt, fn))
		say("custom field", dt, fn, "->", nf)

	# 5b. things that point at the old names: child-row parent types, field hints, sequences
	for (tbl,) in frappe.db.sql("select table_name from information_schema.columns where table_schema=database() and column_name='parenttype'"):
		for (pt,) in frappe.db.sql(f"select distinct parenttype from `{tbl}` where parenttype like 'URY %%'"):
			frappe.db.sql(f"update `{tbl}` set parenttype=%s where parenttype=%s", (new_name(pt), pt))
	for (cf,) in frappe.db.sql("select name from `tabCustom Field` where name like 'URY %%'"):
		frappe.db.sql("update `tabCustom Field` set name=%s where name=%s", (new_name(cf), cf))
	for col in ("insert_after", "depends_on", "mandatory_depends_on", "read_only_depends_on", "default"):
		for (nm, v) in frappe.db.sql(f"select name, `{col}` from `tabCustom Field` where `{col}` like '%%ury%%' or `{col}` like '%%URY%%'"):
			frappe.db.sql(f"update `tabCustom Field` set `{col}`=%s where name=%s", (text_fix(v), nm))
	for (seq,) in frappe.db.sql("show tables like 'ury\\_%%\\_id\\_seq'"):
		frappe.db.sql_ddl(f"rename table `{seq}` to `trevo_{seq[4:]}`")
	for (nm, m) in frappe.db.sql("select name, method from `tabScheduled Job Type` where method like 'ury.%%'"):
		frappe.db.sql("update `tabScheduled Job Type` set method=%s where name=%s", (text_fix(m), nm))
	for tbl, col, key in (
		("Custom HTML Block", "html", "name"), ("Custom HTML Block", "style", "name"),
		("Client Script", "script", "name"), ("Print Format", "html", "name"),
		("Web Form Field", "options", "name"), ("Report", "query", "name"),
		("Workspace", "content", "name"), ("Sidebar Item", "link_to", "name"), ("Workspace Link", "link_to", "name"),
		("Workspace Shortcut", "link_to", "name"),
	):
		if not frappe.db.table_exists(tbl):
			continue
		for (nm, v) in frappe.db.sql(f"select `{key}`, `{col}` from `tab{tbl}` where `{col}` like '%%ury%%'"):
			frappe.db.sql(f"update `tab{tbl}` set `{col}`=%s where `{key}`=%s", (text_fix(v), nm))
	for (dt_, f, v) in frappe.db.sql("select doctype, field, value from tabSingles where value like 'URY %%'"):
		frappe.db.sql("update tabSingles set value=%s where doctype=%s and field=%s", (text_fix(v), dt_, f))
	for (f, v) in frappe.db.sql("select field, value from tabSingles where doctype in ('Website Settings','Navbar Settings','System Settings') and (value like '%%/assets/ury/%%' or value like '%%URY%%')"):
		frappe.db.sql("update tabSingles set value=%s where field=%s and value=%s and doctype in ('Website Settings','Navbar Settings','System Settings')", (text_fix(v), f, v))
	frappe.db.sql("delete from `__global_search` where doctype like 'URY %'")
	frappe.db.sql("delete from `__UserSettings` where doctype like 'URY %'")

	# 6. naming series counters keep counting
	for (nm,) in frappe.db.sql("select name from tabSeries where name like 'URY%%'"):
		n = new_name(nm)
		if not frappe.db.exists("Series", n):
			frappe.db.sql("update tabSeries set name=%s where name=%s", (n, nm))

	# 7. patch log
	for (p,) in frappe.db.sql("select patch from `tabPatch Log` where patch like 'ury.%%'"):
		np_ = new_patch(p)
		if not frappe.db.exists("Patch Log", {"patch": np_}):
			frappe.db.sql("update `tabPatch Log` set patch=%s where patch=%s", (np_, p))

	# 8. installed apps list (stored as one global value, plus a child table)
	import json

	apps = [("trevo" if x == "ury" else x) for x in json.loads(frappe.db.get_global("installed_apps") or "[]")]
	frappe.db.set_global("installed_apps", json.dumps(list(dict.fromkeys(apps))))
	frappe.db.sql("update `tabInstalled Application` set app_name='trevo' where app_name='ury'")
	frappe.db.commit()
	frappe.clear_cache()
	say("installed apps now:", frappe.get_installed_apps())
