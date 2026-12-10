"""Create the Fonepay Mode of Payment used by Trevo Fonepay Settings."""

from trevo.trevo.api.trevo_fonepay import ensure_mode_of_payment


def execute():
	ensure_mode_of_payment()
