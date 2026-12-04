"""Add dish food type / prep time / menu description and the public QR menu switch."""

from ury.ury.api.trevo_menu import make_custom_fields


def execute():
	make_custom_fields()
