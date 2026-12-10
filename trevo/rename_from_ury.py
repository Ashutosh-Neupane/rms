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


def run():
	frappe.flags.in_patch = True
	frappe.local.conf.developer_mode = 1  # DocType rename refuses otherwise; in-process only, not saved

	def say(*a):
		print(*a, flush=True)

	# 1. module
	if frappe.db.exists("Module Def", OLD_MODULE):
		if frappe.db.exists("Module Def", NEW_MODULE):
			frappe.delete_doc("Module Def", NEW_MODULE, force=True)
		rename_doc("Module Def", OLD_MODULE, NEW_MODULE, force=True)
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
		rename_doc("DocType", d, n, force=True)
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
