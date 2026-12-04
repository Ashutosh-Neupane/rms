"""Create the Fonepay Mode of Payment used by Trevo Fonepay Settings."""

from ury.ury.api.trevo_fonepay import ensure_mode_of_payment


def execute():
	ensure_mode_of_payment()
