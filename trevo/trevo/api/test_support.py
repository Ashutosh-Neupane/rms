"""For older tests written when a site had one branch: with several branches, "no branch given" means the oldest one."""

from contextlib import ExitStack
from unittest.mock import patch

import frappe


def _oldest():
	return frappe.get_all("Trevo Restaurant", pluck="branch", order_by="creation", limit=1)[0]


def start_single_branch(test):
	"""Call in setUp; stops itself when the test ends."""
	from trevo.trevo.api import trevo_counter_items, trevo_menu_import, trevo_sample, trevo_stock

	oldest = _oldest()
	stack = ExitStack()
	pick = lambda b=None: [b] if b and b != "all" else [oldest]  # noqa: E731
	stack.enter_context(patch.object(trevo_stock, "check_branch", pick))
	stack.enter_context(patch.object(trevo_sample, "check_branch", pick))
	stack.enter_context(patch.object(trevo_counter_items, "_branch", lambda b=None: oldest if b in (None, "", "all") else b))
	stack.enter_context(patch.object(trevo_menu_import, "_only_branch", lambda b=None: oldest if b in (None, "", "all") else b))
	test.addCleanup(stack.close)
