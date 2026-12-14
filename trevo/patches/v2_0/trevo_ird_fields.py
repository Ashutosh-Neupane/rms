"""IRD reports: POS Invoice.custom_return_reason (credit-note reason).

Cancel reason already exists as POS Invoice.cancel_reason, so no second field is added for it."""

from trevo.trevo.api.trevo_ird import make_custom_fields


def execute():
	make_custom_fields()
