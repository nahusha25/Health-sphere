import json
import frappe
from frappe import _

ADMIN_ROLES = {"System Manager", "Healthcare Administrator", "Hospital Administrator"}

HOSPITAL_ROLES = [
	"System Manager",
	"Healthcare Administrator",
	"Hospital Administrator",
	"Receptionist",
	"Physician",
	"Nursing User",
	"Laboratory User",
	"LabTest Approver",
	"Pharmacist",
	"Radiology Technician",
	"Billing Executive",
	"Accounts Manager",
	"Accounts User",
	"Insurance User",
	"Patient",
]

# Module -> allowed roles (None means any authenticated hospital staff role, excluding Patient-only)
MODULE_ACCESS = {
	"overview": None,
	"patients": {"Healthcare Administrator", "Hospital Administrator", "Receptionist", "Physician", "Nursing User", "Laboratory User", "System Manager"},
	"opd": {"Healthcare Administrator", "Hospital Administrator", "Receptionist", "Physician", "Nursing User", "System Manager"},
	"ipd": {"Healthcare Administrator", "Hospital Administrator", "Physician", "Nursing User", "System Manager"},
	"nursing": {"Healthcare Administrator", "Hospital Administrator", "Nursing User", "Physician", "System Manager"},
	"diagnostics": {"Healthcare Administrator", "Hospital Administrator", "Physician", "Laboratory User", "LabTest Approver", "Radiology Technician", "Nursing User", "System Manager"},
	"emergency": {"Healthcare Administrator", "Hospital Administrator", "Receptionist", "Physician", "Nursing User", "System Manager"},
	"ot": {"Healthcare Administrator", "Hospital Administrator", "Physician", "Nursing User", "Radiology Technician", "System Manager"},
	"rehab": {"Healthcare Administrator", "Hospital Administrator", "Physician", "Nursing User", "System Manager"},
	"pharmacy": {"Healthcare Administrator", "Hospital Administrator", "Physician", "Nursing User", "Pharmacist", "System Manager"},
	"billing": {"Healthcare Administrator", "Hospital Administrator", "Billing Executive", "Accounts User", "Accounts Manager", "Receptionist", "System Manager"},
	"insurance": {"Healthcare Administrator", "Hospital Administrator", "Insurance User", "Accounts User", "Accounts Manager", "Billing Executive", "System Manager"},
	"analytics": {"Healthcare Administrator", "Hospital Administrator", "Accounts Manager", "System Manager"},
	"security": {"Healthcare Administrator", "Hospital Administrator", "System Manager"},
}

PAGE_ROLES = {
	"health-sphere": [
		"System Manager", "Healthcare Administrator", "Hospital Administrator",
		"Receptionist", "Physician", "Nursing User", "Laboratory User",
		"LabTest Approver", "Pharmacist", "Radiology Technician",
		"Billing Executive", "Accounts User", "Accounts Manager", "Insurance User",
	],
	"patient-360": [
		"System Manager", "Healthcare Administrator", "Hospital Administrator",
		"Receptionist", "Physician", "Nursing User", "Laboratory User",
		"LabTest Approver", "Pharmacist", "Radiology Technician",
	],
}

# Canonical least-privilege DocType permission matrix:
# flags: R=read, W=write, C=create, D=delete, S=submit, X=cancel, E=export, P=print
ROLE_DOCTYPE_MATRIX = {
	"Patient": {
		"System Manager": "RWCDEP",
		"Healthcare Administrator": "RWCDEP",
		"Hospital Administrator": "RWCDEP",
		"Receptionist": "RWCP",
		"Physician": "RWP",
		"Nursing User": "RP",
		"Laboratory User": "RP",
		"LabTest Approver": "R",
		"Radiology Technician": "R",
		"Pharmacist": "R",
		"Billing Executive": "RP",
		"Accounts User": "R",
		"Accounts Manager": "RP",
		"Insurance User": "R",
	},
	"Patient Appointment": {
		"System Manager": "RWCDEP",
		"Healthcare Administrator": "RWCDEP",
		"Hospital Administrator": "RWCDEP",
		"Receptionist": "RWCP",
		"Physician": "RWP",
		"Nursing User": "RP",
		"Billing Executive": "R",
	},
	"Patient Encounter": {
		"System Manager": "RWCDSXEP",
		"Healthcare Administrator": "RWP",
		"Hospital Administrator": "RWP",
		"Physician": "RWCSXEP",
		"Nursing User": "RP",
		"Pharmacist": "R",
	},
	"Vital Signs": {
		"System Manager": "RWCDSXEP",
		"Healthcare Administrator": "RP",
		"Hospital Administrator": "RP",
		"Physician": "RWCSXEP",
		"Nursing User": "RWCSXEP",
	},
	"Inpatient Record": {
		"System Manager": "RWCDEP",
		"Healthcare Administrator": "RWCDEP",
		"Hospital Administrator": "RWCDEP",
		"Physician": "RWCP",
		"Nursing User": "RWP",
	},
	"Lab Test": {
		"System Manager": "RWCDSXEP",
		"Healthcare Administrator": "RP",
		"Hospital Administrator": "RP",
		"Physician": "RWCP",
		"Nursing User": "RP",
		"Laboratory User": "RWP",
		"LabTest Approver": "RWSP",
		"Radiology Technician": "RWP",
	},
	"Sample Collection": {
		"System Manager": "RWCDSXEP",
		"Healthcare Administrator": "RP",
		"Hospital Administrator": "RP",
		"Physician": "R",
		"Nursing User": "RWCP",
		"Laboratory User": "RWCSXP",
		"LabTest Approver": "R",
	},
	"Emergency Record": {
		"System Manager": "RWCDEP",
		"Healthcare Administrator": "RWCDEP",
		"Hospital Administrator": "RWCDEP",
		"Receptionist": "RCP",
		"Physician": "RWCP",
		"Nursing User": "RWCP",
	},
	"Clinical Procedure": {
		"System Manager": "RWCDSXEP",
		"Healthcare Administrator": "RP",
		"Hospital Administrator": "RP",
		"Physician": "RWCSXEP",
		"Nursing User": "RWP",
		"Radiology Technician": "RP",
	},
	"Therapy Plan": {
		"System Manager": "RWCDEP",
		"Healthcare Administrator": "RP",
		"Hospital Administrator": "RP",
		"Physician": "RWCP",
		"Nursing User": "RP",
	},
	"Therapy Session": {
		"System Manager": "RWCDSXEP",
		"Healthcare Administrator": "RP",
		"Hospital Administrator": "RP",
		"Physician": "RWCSXP",
		"Nursing User": "RWP",
	},
	"Inpatient Medication Order": {
		"System Manager": "RWCDSXEP",
		"Healthcare Administrator": "RP",
		"Hospital Administrator": "RP",
		"Physician": "RWCSXEP",
		"Nursing User": "RP",
		"Pharmacist": "RWSP",
	},
	"Patient Insurance Policy": {
		"System Manager": "RWCDSXEP",
		"Healthcare Administrator": "RP",
		"Hospital Administrator": "RP",
		"Insurance User": "RWCSXP",
		"Billing Executive": "R",
		"Accounts User": "R",
		"Accounts Manager": "RP",
	},
	"Insurance Claim": {
		"System Manager": "RWCDSXEP",
		"Healthcare Administrator": "RP",
		"Hospital Administrator": "RP",
		"Insurance User": "RWCSXP",
		"Billing Executive": "R",
		"Accounts User": "R",
		"Accounts Manager": "RP",
	},
	"Healthcare Service Unit": {
		"System Manager": "RWCDEP",
		"Healthcare Administrator": "RWCDEP",
		"Hospital Administrator": "RWCDEP",
		"Receptionist": "R",
		"Physician": "R",
		"Nursing User": "R",
	},
	"Healthcare Practitioner": {
		"System Manager": "RWCDEP",
		"Healthcare Administrator": "RWCDEP",
		"Hospital Administrator": "RWCDEP",
		"Receptionist": "R",
		"Physician": "R",
		"Nursing User": "R",
		"Laboratory User": "R",
	},
}


def is_hospital_admin(user=None):
	roles = set(frappe.get_roles(user or frappe.session.user))
	return bool(roles & ADMIN_ROLES)


def get_allowed_modules(user=None):
	roles = set(frappe.get_roles(user or frappe.session.user))
	if roles & ADMIN_ROLES:
		return list(MODULE_ACCESS.keys())
	staff_roles = roles & set(PAGE_ROLES["health-sphere"])
	if not staff_roles:
		return []
	allowed = []
	for mod, req_roles in MODULE_ACCESS.items():
		if req_roles is None or (roles & req_roles):
			allowed.append(mod)
	return allowed


def require_module_access(module_id):
	if frappe.session.user == "Guest":
		frappe.throw(_("Login required"), frappe.PermissionError)
	if module_id not in get_allowed_modules():
		frappe.throw(_("Not permitted to access module: {0}").format(module_id), frappe.PermissionError)


def require_doctype_perm(doctype, ptype="read", doc=None):
	if not frappe.has_permission(doctype, ptype, doc=doc):
		frappe.throw(_("Not permitted to {0} {1}").format(ptype, doctype), frappe.PermissionError)


def enforce_patient_scope(patient):
	"""Verify the current user is permitted to read the given Patient (including Patient-portal self-only scope)."""
	if not patient:
		frappe.throw(_("Patient is required"), frappe.ValidationError)
	roles = set(frappe.get_roles(frappe.session.user))
	if roles & ADMIN_ROLES:
		return
	staff_roles = roles & set(PAGE_ROLES["health-sphere"])
	if not staff_roles:
		# Patient role or portal user: only own patient record
		linked_user = frappe.db.get_value("Patient", patient, "user_id")
		if linked_user != frappe.session.user:
			frappe.throw(_("Patients may only access their own records"), frappe.PermissionError)
		return
	if not frappe.has_permission("Patient", "read", patient):
		frappe.throw(_("Not permitted to access patient {0}").format(patient), frappe.PermissionError)


def _flags_to_dict(flag_str):
	return {
		"read": 1 if "R" in flag_str else 0,
		"write": 1 if "W" in flag_str else 0,
		"create": 1 if "C" in flag_str else 0,
		"delete": 1 if "D" in flag_str else 0,
		"submit": 1 if "S" in flag_str else 0,
		"cancel": 1 if "X" in flag_str else 0,
		"export": 1 if "E" in flag_str else 0,
		"print": 1 if "P" in flag_str else 0,
	}


def apply_rbac_matrix(dry_run=False):
	"""Idempotently reconcile Roles, Custom DocPerms, and Page Roles to the approved least-privilege matrix."""
	changes = []
	for role_name in HOSPITAL_ROLES:
		if not frappe.db.exists("Role", role_name):
			changes.append({"type": "Role", "target": role_name, "action": "create"})
			if not dry_run:
				frappe.get_doc({"doctype": "Role", "role_name": role_name, "desk_access": 0 if role_name == "Patient" else 1}).insert(ignore_permissions=True)

	# Ensure Healthcare Settings is not readable by Patient role
	if frappe.db.exists("DocPerm", {"parent": "Healthcare Settings", "role": "Patient"}):
		changes.append({"type": "DocPerm", "target": "Healthcare Settings / Patient", "action": "remove_read"})
		if not dry_run:
			frappe.db.delete("Custom DocPerm", {"parent": "Healthcare Settings"})
			frappe.get_doc({
				"doctype": "Custom DocPerm",
				"parent": "Healthcare Settings",
				"parenttype": "DocType",
				"parentfield": "permissions",
				"role": "Healthcare Administrator",
				"read": 1, "write": 1, "create": 1, "delete": 1,
			}).insert(ignore_permissions=True)

	# Reconcile Custom DocPerm for all managed healthcare DocTypes
	for doctype, role_map in ROLE_DOCTYPE_MATRIX.items():
		if not frappe.db.exists("DocType", doctype):
			continue
		changes.append({"type": "DocType", "target": doctype, "action": f"reconcile_{len(role_map)}_roles"})
		if not dry_run:
			frappe.db.delete("Custom DocPerm", {"parent": doctype})
			for role_name, flag_str in role_map.items():
				flags = _flags_to_dict(flag_str)
				frappe.get_doc({
					"doctype": "Custom DocPerm",
					"parent": doctype,
					"parenttype": "DocType",
					"parentfield": "permissions",
					"role": role_name,
					**flags,
				}).insert(ignore_permissions=True)

	# Clean up overly broad Sales Invoice All / Student leaks while keeping existing Accounts/Sales rules
	if frappe.db.exists("Custom DocPerm", {"parent": "Sales Invoice", "role": ["in", ["All", "Student"]]}):
		changes.append({"type": "Custom DocPerm", "target": "Sales Invoice / All,Student", "action": "delete_excessive"})
		if not dry_run:
			frappe.db.delete("Custom DocPerm", {"parent": "Sales Invoice", "role": ["in", ["All", "Student"]]})

	# Reconcile Page roles
	for page_name, roles in PAGE_ROLES.items():
		if frappe.db.exists("Page", page_name):
			changes.append({"type": "Page", "target": page_name, "action": f"set_{len(roles)}_roles"})
			if not dry_run:
				pg = frappe.get_doc("Page", page_name)
				pg.roles = []
				for r in roles:
					pg.append("roles", {"role": r})
				pg.save(ignore_permissions=True)

	if not dry_run:
		frappe.clear_cache()
		frappe.get_doc({
			"doctype": "Comment",
			"comment_type": "Info",
			"reference_doctype": "Healthcare Settings",
			"reference_name": "Healthcare Settings",
			"content": f"Health Sphere RBAC Matrix applied by {frappe.session.user}: {len(changes)} reconciliations.",
		}).insert(ignore_permissions=True)
		frappe.db.commit()

	return {"dry_run": dry_run, "changes": changes}
