"""The "ingredients taken" flag on a paid bill is set by a background job; allow it after submit so ERPNext's
re-save at closing cannot fail on it (trevo/trevo/api/trevo_stock.py)."""

from trevo.trevo.api.trevo_stock import make_custom_fields


def execute():
	make_custom_fields()
