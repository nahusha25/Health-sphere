import unittest
import frappe
from frappe.utils import add_days, today

from healthcare.api.izensphere_dashboard import (
	admit_to_bed,
	get_lab_test_items,
	get_paginated_list,
	quick_register_patient,
	submit_lab_test_result,
)


class TestIzensphereDashboardSecurity(unittest.TestCase):
	def setUp(self):
		frappe.set_user("Administrator")
		self._orig_in_test = frappe.flags.in_test
		frappe.flags.in_test = False

	def tearDown(self):
		frappe.db.rollback()
		frappe.flags.in_test = self._orig_in_test
		frappe.set_user("Administrator")

	def test_get_paginated_list_rejects_disallowed_doctype(self):
		with self.assertRaises(frappe.PermissionError):
			get_paginated_list("User")
		with self.assertRaises(frappe.PermissionError):
			get_paginated_list("System Settings")

	def test_get_paginated_list_allows_patient_and_returns_exact_total(self):
		res = get_paginated_list("Patient", page=1, page_size=5)
		self.assertIn("rows", res)
		self.assertIn("total", res)
		self.assertEqual(res["total"], frappe.db.count("Patient"))

	def test_quick_register_patient_requires_gender_and_warns_duplicate_mobile(self):
		with self.assertRaises(frappe.ValidationError):
			quick_register_patient(first_name="NoGender", sex="")

		sex = frappe.db.get_value("Gender", {}, "name") or "Female"
		first = quick_register_patient(first_name="Unique", last_name="One", sex=sex, mobile="8888777766")
		self.assertFalse(first.get("duplicate_mobile"))

		dup = quick_register_patient(first_name="Dup", last_name="Two", sex=sex, mobile="8888777766")
		self.assertTrue(dup.get("duplicate_mobile"))
		self.assertEqual(dup["existing"]["name"], first["name"])

		confirmed = quick_register_patient(
			first_name="Dup", last_name="Two", sex=sex, mobile="8888777766", confirm_duplicate=1
		)
		self.assertFalse(confirmed.get("duplicate_mobile"))

	def test_admit_to_bed_requires_vacant_bed_and_expected_discharge(self):
		sex = frappe.get_all("Gender", pluck="name", limit=1)[0]
		patient = frappe.get_doc({"doctype": "Patient", "first_name": "TestIPD", "last_name": "Case", "sex": sex}).insert(ignore_permissions=True).name
		ipr = frappe.get_doc({
			"doctype": "Inpatient Record",
			"patient": patient,
			"scheduled_date": today(),
			"status": "Admission Scheduled",
		}).insert(ignore_permissions=True)

		occupied_bed = frappe.db.get_value("Healthcare Service Unit", {"is_group": 0, "inpatient_occupancy": 1, "occupancy_status": "Occupied"}, "name")
		vacant_bed = frappe.db.get_value("Healthcare Service Unit", {"is_group": 0, "inpatient_occupancy": 1, "occupancy_status": "Vacant"}, "name")

		with self.assertRaises(frappe.ValidationError):
			admit_to_bed(ipr.name, vacant_bed, expected_discharge="")

		if occupied_bed:
			with self.assertRaises(frappe.ValidationError):
				admit_to_bed(ipr.name, occupied_bed, expected_discharge=add_days(today(), 2))

	def test_submit_lab_test_result_per_row_and_blocks_empty_required(self):
		patient = frappe.db.get_value("Patient", {}, "name")
		template = frappe.db.get_value("Lab Test Template", {}, "name")
		sex = frappe.db.get_value("Patient", patient, "sex")
		lt = frappe.get_doc({
			"doctype": "Lab Test",
			"template": template,
			"patient": patient,
			"patient_sex": sex,
		}).insert(ignore_permissions=True)

		items = get_lab_test_items(lt.name)["items"]
		self.assertGreaterEqual(len(items), 1)

		lt.normal_test_items[0].allow_blank = 0
		lt.save(ignore_permissions=True)
		with self.assertRaises(frappe.ValidationError):
			submit_lab_test_result(lt.name, {items[0]["name"]: ""}, submit=1)

		draft_res = submit_lab_test_result(lt.name, {items[0]["name"]: "95"}, submit=0)
		self.assertEqual(draft_res["docstatus"], 0)
		sub_res = submit_lab_test_result(lt.name, {items[0]["name"]: "95"}, submit=1)
		self.assertEqual(sub_res["docstatus"], 1)

	def test_lab_user_least_privilege_and_no_role_spoofing(self):
		from healthcare.api.izensphere_dashboard import get_billing_insurance_board, get_role_dashboard

		frappe.set_user("labtech@healthsphere.local")
		try:
			dash = get_role_dashboard(role="Healthcare Administrator")
			self.assertEqual(dash["active_role"], "Laboratory User")
			self.assertFalse(dash["is_admin"])
			self.assertNotIn("billing", dash["allowed_modules"])
			self.assertNotIn("security", dash["allowed_modules"])
			self.assertFalse(frappe.has_permission("Patient", "delete"))
			with self.assertRaises(frappe.PermissionError):
				get_billing_insurance_board()
		finally:
			frappe.set_user("Administrator")

	def test_accounts_user_cannot_access_clinical_boards(self):
		from healthcare.api.izensphere_dashboard import get_diagnostics_board, get_emergency_board

		frappe.set_user("accounts@healthsphere.local")
		try:
			with self.assertRaises(frappe.PermissionError):
				get_emergency_board()
			with self.assertRaises(frappe.PermissionError):
				get_diagnostics_board()
		finally:
			frappe.set_user("Administrator")

	def test_patient_user_blocked_from_staff_dashboard(self):
		from healthcare.api.izensphere_dashboard import get_role_dashboard

		frappe.set_user("vikram.nair@example.com")
		try:
			with self.assertRaises(frappe.PermissionError):
				get_role_dashboard()
		finally:
			frappe.set_user("Administrator")

	def test_non_admin_cannot_access_security_matrix_or_apply_rbac(self):
		from healthcare.api.izensphere_dashboard import apply_rbac_changes, get_security_matrix

		frappe.set_user("doctor@healthsphere.local")
		try:
			with self.assertRaises(frappe.PermissionError):
				get_security_matrix()
			with self.assertRaises(frappe.PermissionError):
				apply_rbac_changes(dry_run=1)
		finally:
			frappe.set_user("Administrator")

	def test_multi_role_combination_does_not_grant_admin(self):
		from healthcare.api.rbac import get_allowed_modules, is_hospital_admin

		u = frappe.get_doc("User", "doctor@healthsphere.local")
		orig_roles = [r.role for r in u.roles]
		u.append("roles", {"role": "Accounts User"})
		u.save(ignore_permissions=True)
		try:
			frappe.set_user("doctor@healthsphere.local")
			mods = get_allowed_modules()
			self.assertIn("opd", mods)
			self.assertIn("billing", mods)
			self.assertNotIn("security", mods)
			self.assertFalse(is_hospital_admin())
		finally:
			frappe.set_user("Administrator")
			u = frappe.get_doc("User", "doctor@healthsphere.local")
			u.roles = []
			for r in orig_roles:
				u.append("roles", {"role": r})
			u.save(ignore_permissions=True)

	def test_sales_invoice_no_public_all_leak(self):
		self.assertFalse(frappe.db.exists("Custom DocPerm", {"parent": "Sales Invoice", "role": "All"}))

	def test_workflow_queue_and_notifications(self):
		from healthcare.api.izensphere_dashboard import get_notifications, get_workflow_queue, mark_notification_read

		wf = get_workflow_queue()
		self.assertIn("items", wf)
		self.assertIn("total", wf)
		notifs = get_notifications(limit=10)
		self.assertIn("notifications", notifs)
		self.assertIn("unread", notifs)
		self.assertTrue(mark_notification_read().get("ok"))

	def test_reports_permission_and_pagination(self):
		from healthcare.api.izensphere_dashboard import get_hospital_reports

		res = get_hospital_reports(report_type="operational", page=1, page_size=5)
		self.assertEqual(res["report_type"], "operational")
		self.assertIn("rows", res)
		self.assertIn("total", res)

		frappe.set_user("labtech@healthsphere.local")
		try:
			with self.assertRaises(frappe.PermissionError):
				get_hospital_reports(report_type="financial")
		finally:
			frappe.set_user("Administrator")

	def test_patient_portal_self_scoped(self):
		from healthcare.api.izensphere_dashboard import get_patient_portal_summary

		frappe.set_user("vikram.nair@example.com")
		try:
			res = get_patient_portal_summary()
			self.assertIn("profile", res)
			self.assertIn("appointments", res)
			self.assertIn("invoices", res)
		finally:
			frappe.set_user("Administrator")
