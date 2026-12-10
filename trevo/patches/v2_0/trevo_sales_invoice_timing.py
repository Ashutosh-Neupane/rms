"""Add POS Profile "Create Sales Invoice" (right after payment / at day close)."""

from trevo.trevo.api.trevo_invoicing import make_custom_fields


def execute():
	make_custom_fields()
