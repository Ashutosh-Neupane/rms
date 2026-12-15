import frappe
from frappe.tests.utils import FrappeTestCase
from unittest.mock import patch, MagicMock
from trevo.trevo.api.trevo_kot_display import confirm_cancel_kot

class TestTrevoKOTDisplaySEC06(FrappeTestCase):

    @patch("trevo.trevo.api.trevo_kot_display.frappe.db.set_value")
    @patch("trevo.trevo.api.trevo_kot_display.getBranch")
    @patch("trevo.trevo.api.trevo_kot_display.frappe.has_permission")
    @patch("trevo.trevo.api.trevo_kot_display.frappe.get_doc")
    @patch("trevo.trevo.api.trevo_kot_display.frappe.get_roles")
    @patch("trevo.trevo.api.trevo_kot_display.frappe.session")
    def test_normal_user_without_manager_role(self, mock_session, mock_get_roles, mock_get_doc, mock_has_permission, mock_get_branch, mock_set_value):
        mock_session.user = "normal_user@test.com"
        mock_get_roles.return_value = ["Cashier"]
        
        with self.assertRaisesRegex(frappe.PermissionError, "Only a manager can confirm a cancelled KOT"):
            confirm_cancel_kot("KOT-001")

    @patch("trevo.trevo.api.trevo_kot_display.frappe.db.set_value")
    @patch("trevo.trevo.api.trevo_kot_display.getBranch")
    @patch("trevo.trevo.api.trevo_kot_display.frappe.has_permission")
    @patch("trevo.trevo.api.trevo_kot_display.frappe.get_doc")
    @patch("trevo.trevo.api.trevo_kot_display.frappe.get_roles")
    @patch("trevo.trevo.api.trevo_kot_display.frappe.session")
    def test_manager_success(self, mock_session, mock_get_roles, mock_get_doc, mock_has_permission, mock_get_branch, mock_set_value):
        mock_session.user = "manager@test.com"
        mock_get_roles.return_value = ["Trevo Manager"]
        
        mock_doc = MagicMock()
        mock_doc.branch = "Branch A"
        mock_get_doc.return_value = mock_doc
        
        mock_has_permission.return_value = True
        mock_get_branch.return_value = "Branch A"
        
        confirm_cancel_kot("KOT-001")
        
        # Verify set_value was called to set verified and verified_by
        self.assertEqual(mock_set_value.call_count, 2)
        mock_set_value.assert_any_call("Trevo KOT", "KOT-001", "verified", 1)
        mock_set_value.assert_any_call("Trevo KOT", "KOT-001", "verified_by", "manager@test.com")

    @patch("trevo.trevo.api.trevo_kot_display.frappe.db.set_value")
    @patch("trevo.trevo.api.trevo_kot_display.getBranch")
    @patch("trevo.trevo.api.trevo_kot_display.frappe.has_permission")
    @patch("trevo.trevo.api.trevo_kot_display.frappe.get_doc")
    @patch("trevo.trevo.api.trevo_kot_display.frappe.get_roles")
    @patch("trevo.trevo.api.trevo_kot_display.frappe.session")
    def test_document_permission_fails(self, mock_session, mock_get_roles, mock_get_doc, mock_has_permission, mock_get_branch, mock_set_value):
        mock_session.user = "manager@test.com"
        mock_get_roles.return_value = ["Trevo Manager"]
        
        mock_doc = MagicMock()
        mock_get_doc.return_value = mock_doc
        
        mock_has_permission.return_value = False # Document permission denied
        
        with self.assertRaisesRegex(frappe.PermissionError, "You do not have permission to modify this KOT"):
            confirm_cancel_kot("KOT-001")

    @patch("trevo.trevo.api.trevo_kot_display.frappe.db.set_value")
    @patch("trevo.trevo.api.trevo_kot_display.getBranch")
    @patch("trevo.trevo.api.trevo_kot_display.frappe.has_permission")
    @patch("trevo.trevo.api.trevo_kot_display.frappe.get_doc")
    @patch("trevo.trevo.api.trevo_kot_display.frappe.get_roles")
    @patch("trevo.trevo.api.trevo_kot_display.frappe.session")
    def test_branch_permission_fails(self, mock_session, mock_get_roles, mock_get_doc, mock_has_permission, mock_get_branch, mock_set_value):
        mock_session.user = "manager@test.com"
        mock_get_roles.return_value = ["Trevo Manager"]
        
        mock_doc = MagicMock()
        mock_doc.branch = "Branch B"
        mock_get_doc.return_value = mock_doc
        
        mock_has_permission.return_value = True
        mock_get_branch.return_value = "Branch A" # Mismatched branch
        
        with self.assertRaisesRegex(frappe.PermissionError, "You do not have permission to modify KOTs from other branches"):
            confirm_cancel_kot("KOT-001")

    @patch("trevo.trevo.api.trevo_kot_display.frappe.db.set_value")
    @patch("trevo.trevo.api.trevo_kot_display.getBranch")
    @patch("trevo.trevo.api.trevo_kot_display.frappe.has_permission")
    @patch("trevo.trevo.api.trevo_kot_display.frappe.get_doc")
    @patch("trevo.trevo.api.trevo_kot_display.frappe.get_roles")
    @patch("trevo.trevo.api.trevo_kot_display.frappe.session")
    def test_administrator_bypasses_branch(self, mock_session, mock_get_roles, mock_get_doc, mock_has_permission, mock_get_branch, mock_set_value):
        mock_session.user = "Administrator"
        mock_get_roles.return_value = ["Administrator"]
        
        mock_doc = MagicMock()
        mock_doc.branch = "Branch C"
        mock_get_doc.return_value = mock_doc
        
        mock_has_permission.return_value = True
        mock_get_branch.side_effect = frappe.ValidationError("No branch")
        
        confirm_cancel_kot("KOT-001")
        
        # Verify set_value was called to set verified and verified_by
        self.assertEqual(mock_set_value.call_count, 2)
        mock_set_value.assert_any_call("Trevo KOT", "KOT-001", "verified", 1)
        mock_set_value.assert_any_call("Trevo KOT", "KOT-001", "verified_by", "Administrator")


class TestRecallWindow(FrappeTestCase):
    """A cook may recall a ticket only within RECALL_MINUTES of marking it ready."""

    def kot(self, made, ready):
        return frappe._dict(date="2026-12-15", time=made, start_time_serv=ready)

    def at(self, when):
        from unittest.mock import patch
        from frappe.utils import get_datetime

        return patch("trevo.trevo.api.trevo_kot_display.now_datetime", return_value=get_datetime(when))

    def test_inside_and_outside_the_window(self):
        from trevo.trevo.api.trevo_kot_display import can_recall

        k = self.kot("12:00:00", "12:20:00")
        with self.at("2026-12-15 12:45:00"):
            self.assertTrue(can_recall(k))
        with self.at("2026-12-15 12:51:00"):
            self.assertFalse(can_recall(k))

    def test_after_midnight_is_the_next_day(self):
        from trevo.trevo.api.trevo_kot_display import can_recall, served_at

        k = self.kot("23:50:00", "00:10:00")
        self.assertEqual(str(served_at(k)), "2026-12-16 00:10:00")
        with self.at("2026-12-16 00:20:00"):
            self.assertTrue(can_recall(k))

    def test_never_marked_ready(self):
        from trevo.trevo.api.trevo_kot_display import can_recall

        self.assertFalse(can_recall(self.kot("12:00:00", None)))
