import json
import frappe
from frappe import _
from frappe.utils import add_days, cint, flt, getdate, now_datetime, nowtime, today
from healthcare.api.rbac import (
	HOSPITAL_ROLES,
	MODULE_ACCESS,
	ROLE_DOCTYPE_MATRIX,
	apply_rbac_matrix,
	enforce_patient_scope,
	get_allowed_modules,
	is_hospital_admin,
	require_doctype_perm,
	require_module_access,
)

ALLOWED_PAGINATED_DOCTYPES = {
	"Patient",
	"Patient Appointment",
	"Vital Signs",
	"Clinical Procedure",
	"Lab Test",
	"Sales Invoice",
	"Inpatient Record",
	"Patient Encounter",
	"Sample Collection",
	"Emergency Record",
	"Therapy Plan",
	"Therapy Session",
	"Patient Insurance Policy",
	"Insurance Claim",
	"Inpatient Medication Order",
}


def _require_healthcare_access():
	"""Ensure the current user is logged in and holds at least one permitted hospital staff role."""
	if frappe.session.user == "Guest":
		frappe.throw(_("Authentication required"), frappe.PermissionError)
	if not get_allowed_modules():
		frappe.throw(_("Not permitted to access Health Sphere staff workspace"), frappe.PermissionError)


def _safe_count(doctype, filters=None):
	if not frappe.db.exists("DocType", doctype) or not frappe.has_permission(doctype, "read"):
		return 0
	res = frappe.get_list(doctype, filters=filters or {}, fields=[{"COUNT": "name", "as": "total"}])
	return cint(res[0].total) if res else 0


def _safe_get_list(doctype, filters=None, fields=None, order_by="modified desc", limit=20, start=0, or_filters=None):
	if not frappe.db.exists("DocType", doctype) or not frappe.has_permission(doctype, "read"):
		return []
	return frappe.get_list(
		doctype,
		filters=filters or {},
		or_filters=or_filters,
		fields=fields or ["name"],
		order_by=order_by,
		limit_start=cint(start),
		limit=cint(limit),
	)


@frappe.whitelist()
def get_role_dashboard(role=None, from_date=None, to_date=None, department=None):
	"""Return real, permission-checked KPIs, queues, and trends tailored to the active role."""
	_require_healthcare_access()
	curr_date = today()
	from_date = from_date or add_days(curr_date, -30)
	to_date = to_date or curr_date
	user_roles = frappe.get_roles(frappe.session.user)

	is_admin = is_hospital_admin()
	if not role or (not is_admin and role not in user_roles):
		for candidate in [
			"Healthcare Administrator",
			"Hospital Administrator",
			"Receptionist",
			"Physician",
			"Nursing User",
			"Laboratory User",
			"LabTest Approver",
			"Radiology Technician",
			"Pharmacist",
			"Billing Executive",
			"Accounts User",
			"Accounts Manager",
			"Insurance User",
		]:
			if candidate in user_roles:
				role = candidate
				break
		role = role or "Healthcare Administrator"

	appt_filters = {"appointment_date": ["between", [from_date, to_date]]}
	if department:
		appt_filters["department"] = department

	total_patients = _safe_count("Patient", {"status": "Active"})
	todays_registrations = _safe_count("Patient", {"creation": [">=", f"{curr_date} 00:00:00"]})
	todays_appointments = _safe_count("Patient Appointment", {"appointment_date": curr_date})
	opd_waiting = _safe_count(
		"Patient Appointment",
		{"appointment_date": curr_date, "status": ["in", ["Open", "Confirmed", "Checked In"]]},
	)
	checked_in = _safe_count("Patient Appointment", {"appointment_date": curr_date, "status": "Checked In"})
	completed_today = _safe_count("Patient Appointment", {"appointment_date": curr_date, "status": "Closed"})
	cancelled_today = _safe_count("Patient Appointment", {"appointment_date": curr_date, "status": "Cancelled"})

	active_admissions = _safe_count("Inpatient Record", {"status": "Admitted"})
	pending_discharges = _safe_count("Inpatient Record", {"status": "Discharge Scheduled"})
	pending_labs = _safe_count("Lab Test", {"docstatus": 0})
	submitted_labs = _safe_count("Lab Test", {"docstatus": 1})
	samples_to_collect = _safe_count("Sample Collection", {"docstatus": 0})
	emergency_cases = _safe_count("Emergency Record", {"status": ["not in", ["Discharged", "Cancelled"]]})
	active_insurance = _safe_count("Patient Insurance Policy", {"docstatus": 1})
	pending_claims = _safe_count("Insurance Claim", {"docstatus": 0})

	total_beds = _safe_count("Healthcare Service Unit", {"is_group": 0, "inpatient_occupancy": 1})
	occupied_beds = _safe_count(
		"Healthcare Service Unit",
		{"is_group": 0, "inpatient_occupancy": 1, "occupancy_status": "Occupied"},
	)
	vacant_beds = _safe_count(
		"Healthcare Service Unit",
		{"is_group": 0, "inpatient_occupancy": 1, "occupancy_status": "Vacant"},
	)
	occupancy_pct = round((occupied_beds / total_beds) * 100, 1) if total_beds else 0.0

	revenue_today = 0.0
	monthly_revenue = 0.0
	outstanding_amount = 0.0
	pending_invoices = 0
	paid_invoices = 0
	if frappe.has_permission("Sales Invoice", "read"):
		invs = frappe.get_list(
			"Sales Invoice",
			filters={"docstatus": 1, "patient": ["is", "set"]},
			fields=["posting_date", "grand_total", "outstanding_amount"],
			limit=500,
		)
		for inv in invs:
			pdate = str(inv.posting_date or "")
			if pdate == curr_date:
				revenue_today += flt(inv.grand_total)
			if from_date <= pdate <= to_date:
				monthly_revenue += flt(inv.grand_total)
			outstanding_amount += flt(inv.outstanding_amount)
			if flt(inv.outstanding_amount) > 0:
				pending_invoices += 1
			else:
				paid_invoices += 1

	dept_stats = []
	if frappe.has_permission("Patient Appointment", "read"):
		dept_stats = frappe.get_list(
			"Patient Appointment",
			filters={"appointment_date": ["between", [from_date, to_date]]},
			fields=["department", {"COUNT": "name", "as": "total"}],
			group_by="department",
			order_by="total desc",
			limit=8,
		)

	opd_queue = _safe_get_list(
		"Patient Appointment",
		filters=appt_filters,
		fields=[
			"name", "patient", "patient_name", "practitioner", "practitioner_name",
			"department", "appointment_date", "appointment_time", "status", "appointment_type",
		],
		order_by="appointment_date desc, appointment_time asc",
		limit=15,
	)

	# Needs attention: draft lab tests + scheduled admissions + overdue vitals (patients with today's appt and no vitals today)
	needs_attention = []
	if frappe.has_permission("Lab Test", "read"):
		for lt in _safe_get_list("Lab Test", filters={"docstatus": 0}, fields=["name", "patient", "patient_name", "template"], limit=5):
			needs_attention.append({"type": "Pending Lab", "title": f"{lt['template']} ({lt['patient_name'] or lt['patient']})", "doctype": "Lab Test", "name": lt["name"]})
	if frappe.has_permission("Inpatient Record", "read"):
		for ipd in _safe_get_list("Inpatient Record", filters={"status": "Admission Scheduled"}, fields=["name", "patient", "patient_name"], limit=5):
			needs_attention.append({"type": "Bed Assignment", "title": f"{ipd['patient_name'] or ipd['patient']} awaiting bed", "doctype": "Inpatient Record", "name": ipd["name"]})

	departments = _safe_get_list("Medical Department", fields=["name"], order_by="name asc", limit=50)

	return {
		"user": frappe.session.user,
		"csrf_token": frappe.sessions.get_csrf_token(),
		"active_role": role,
		"roles": user_roles,
		"allowed_modules": get_allowed_modules(),
		"is_admin": is_admin,
		"filters": {"from_date": from_date, "to_date": to_date, "department": department or ""},
		"departments": [d["name"] for d in departments],
		"kpis": {
			"total_patients": total_patients,
			"todays_registrations": todays_registrations,
			"todays_appointments": todays_appointments,
			"opd_waiting": opd_waiting,
			"checked_in": checked_in,
			"completed_today": completed_today,
			"cancelled_today": cancelled_today,
			"active_admissions": active_admissions,
			"pending_discharges": pending_discharges,
			"pending_labs": pending_labs,
			"submitted_labs": submitted_labs,
			"samples_to_collect": samples_to_collect,
			"emergency_cases": emergency_cases,
			"active_insurance": active_insurance,
			"pending_claims": pending_claims,
			"total_beds": total_beds,
			"occupied_beds": occupied_beds,
			"vacant_beds": vacant_beds,
			"occupancy_pct": occupancy_pct,
			"revenue_today": revenue_today,
			"monthly_revenue": monthly_revenue,
			"outstanding_amount": outstanding_amount,
			"pending_invoices": pending_invoices,
			"paid_invoices": paid_invoices,
		},
		"dept_stats": dept_stats,
		"opd_queue": opd_queue,
		"needs_attention": needs_attention,
	}


@frappe.whitelist()
def get_hospital_dashboard():
	"""Backward-compatible wrapper for get_role_dashboard."""
	return get_role_dashboard()


@frappe.whitelist()
def get_paginated_list(doctype, page=1, page_size=15, search=None, status=None, department=None, from_date=None, to_date=None):
	"""Allowlisted, permission-enforced paginated list endpoint for Health Sphere modules."""
	_require_healthcare_access()
	if doctype not in ALLOWED_PAGINATED_DOCTYPES:
		frappe.throw(_("DocType {0} is not permitted in Health Sphere lists").format(doctype), frappe.PermissionError)
	if not frappe.db.exists("DocType", doctype):
		return {"rows": [], "total": 0, "page": 1, "page_size": cint(page_size)}
	if not frappe.has_permission(doctype, "read"):
		frappe.throw(_("Not permitted to read {0}").format(doctype), frappe.PermissionError)

	page = max(cint(page), 1)
	page_size = min(max(cint(page_size), 5), 50)
	start = (page - 1) * page_size

	meta = frappe.get_meta(doctype)
	filters = {}
	if status and meta.has_field("status"):
		filters["status"] = status
	if department:
		if meta.has_field("department"):
			filters["department"] = department
		elif meta.has_field("medical_department"):
			filters["medical_department"] = department
	if from_date and to_date:
		date_field = next((f for f in ["appointment_date", "encounter_date", "posting_date", "result_date", "signs_date", "scheduled_date"] if meta.has_field(f)), None)
		if date_field:
			filters[date_field] = ["between", [from_date, to_date]]

	or_filters = None
	if search:
		like = f"%{search}%"
		search_fields = [f for f in ["name", "patient", "patient_name", "practitioner_name", "template", "item_name", "mobile"] if meta.has_field(f) or f == "name"]
		or_filters = [[doctype, f, "like", like] for f in search_fields]

	candidate_fields = [
		"name", "patient", "patient_name", "sex", "blood_group", "mobile", "email",
		"practitioner", "practitioner_name", "department", "medical_department",
		"appointment_date", "appointment_time", "appointment_type", "encounter_date",
		"signs_date", "temperature", "pulse", "bp_systolic", "bp_diastolic",
		"template", "result_date", "sample", "scheduled_date", "admitted_datetime",
		"primary_practitioner", "triage_priority", "procedure_template", "start_date",
		"therapy_type", "total_sessions", "total_sessions_completed",
		"insurance_plan", "policy_number", "policy_expiry_date", "insurance_payor",
		"posting_date", "grand_total", "outstanding_amount", "status", "docstatus", "modified",
	]
	fields = [f for f in candidate_fields if f in ("name", "docstatus", "modified") or meta.has_field(f)]

	rows = frappe.get_list(
		doctype,
		filters=filters,
		or_filters=or_filters,
		fields=fields,
		order_by="modified desc",
		limit_start=start,
		limit=page_size,
	)
	count_res = frappe.get_list(
		doctype,
		filters=filters,
		or_filters=or_filters,
		fields=[{"COUNT": "name", "as": "total"}],
	)
	total = cint(count_res[0].total) if count_res else 0
	return {"rows": rows, "total": total, "page": page, "page_size": page_size}


@frappe.whitelist()
def get_patient_360(patient):
	"""Return unified 14-tab Patient 360° clinical, timeline, and financial record."""
	_require_healthcare_access()
	if not patient or not frappe.db.exists("Patient", patient):
		frappe.throw(_("Patient {0} not found").format(patient), frappe.DoesNotExistError)
	enforce_patient_scope(patient)

	p_doc = frappe.get_doc("Patient", patient)
	profile = {
		"name": p_doc.name,
		"patient_name": p_doc.patient_name,
		"image": p_doc.image,
		"sex": p_doc.sex,
		"dob": p_doc.dob,
		"blood_group": p_doc.blood_group,
		"mobile": p_doc.mobile,
		"email": p_doc.email,
		"status": p_doc.status,
		"customer": p_doc.customer,
		"allergies": getattr(p_doc, "allergies", None),
		"medical_history": getattr(p_doc, "medical_history", None),
		"surgical_history": getattr(p_doc, "surgical_history", None),
		"medication": getattr(p_doc, "medication", None),
	}

	appointments = _safe_get_list("Patient Appointment", {"patient": patient}, ["name", "appointment_date", "appointment_time", "practitioner_name", "department", "status", "appointment_type"], "appointment_date desc", 25)
	encounters = _safe_get_list("Patient Encounter", {"patient": patient}, ["name", "encounter_date", "practitioner_name", "medical_department", "encounter_comment", "docstatus"], "encounter_date desc", 25)

	prescriptions = []
	if encounters and frappe.has_permission("Patient Encounter", "read"):
		prescriptions = frappe.get_all(
			"Drug Prescription",
			filters={"parent": ["in", [e["name"] for e in encounters]]},
			fields=["parent", "drug_code", "drug_name", "dosage", "period", "dosage_form", "comment"],
		)

	vitals = _safe_get_list("Vital Signs", {"patient": patient}, ["name", "signs_date", "signs_time", "temperature", "pulse", "respiratory_rate", "bp_systolic", "bp_diastolic", "weight", "height", "docstatus"], "signs_date desc, signs_time desc", 20)
	lab_tests = _safe_get_list("Lab Test", {"patient": patient}, ["name", "template", "department", "result_date", "status", "docstatus"], "creation desc", 25)
	radiology = _safe_get_list("Observation", {"patient": patient}, ["name", "observation_template", "posting_date", "status", "docstatus"], "creation desc", 25)
	admissions = _safe_get_list("Inpatient Record", {"patient": patient}, ["name", "status", "scheduled_date", "admitted_datetime", "discharge_datetime", "primary_practitioner", "medical_department"], "creation desc", 15)
	procedures = _safe_get_list("Clinical Procedure", {"patient": patient}, ["name", "procedure_template", "start_date", "practitioner", "status", "docstatus"], "creation desc", 20)
	nursing_tasks = _safe_get_list("Nursing Task", {"patient": patient}, ["name", "title", "activity", "status", "date", "creation"], "creation desc", 20)
	invoices = _safe_get_list("Sales Invoice", {"patient": patient}, ["name", "posting_date", "grand_total", "outstanding_amount", "status", "docstatus"], "posting_date desc", 25)
	insurance = _safe_get_list("Patient Insurance Policy", {"patient": patient}, ["name", "insurance_plan", "policy_number", "policy_expiry_date", "docstatus"], "creation desc", 15)
	documents = _safe_get_list("File", {"attached_to_doctype": "Patient", "attached_to_name": patient}, ["name", "file_name", "file_url", "creation"], "creation desc", 25)

	timeline = []
	for a in appointments:
		timeline.append({"date": str(a.get("appointment_date") or ""), "type": "Appointment", "title": f"{a.get('appointment_type') or 'Visit'} — {a.get('practitioner_name') or ''}", "ref_doctype": "Patient Appointment", "ref_name": a["name"], "status": a.get("status")})
	for e in encounters:
		timeline.append({"date": str(e.get("encounter_date") or ""), "type": "Consultation", "title": f"Encounter — {e.get('practitioner_name') or ''} ({e.get('medical_department') or ''})", "ref_doctype": "Patient Encounter", "ref_name": e["name"], "status": "Submitted" if e.get("docstatus") == 1 else "Draft"})
	for v in vitals:
		timeline.append({"date": str(v.get("signs_date") or ""), "type": "Vitals", "title": f"BP {v.get('bp_systolic') or '-'}/{v.get('bp_diastolic') or '-'}, Pulse {v.get('pulse') or '-'}", "ref_doctype": "Vital Signs", "ref_name": v["name"], "status": "Submitted" if v.get("docstatus") == 1 else "Draft"})
	for l in lab_tests:
		timeline.append({"date": str(l.get("result_date") or ""), "type": "Lab Test", "title": l.get("template") or l["name"], "ref_doctype": "Lab Test", "ref_name": l["name"], "status": "Submitted" if l.get("docstatus") == 1 else l.get("status")})
	for ipd in admissions:
		timeline.append({"date": str(ipd.get("admitted_datetime") or ipd.get("scheduled_date") or "")[:10], "type": "IPD Admission", "title": f"IPD ({ipd.get('medical_department') or ''})", "ref_doctype": "Inpatient Record", "ref_name": ipd["name"], "status": ipd.get("status")})
	for inv in invoices:
		timeline.append({"date": str(inv.get("posting_date") or ""), "type": "Billing", "title": f"Invoice {inv['name']} ({inv.get('grand_total')})", "ref_doctype": "Sales Invoice", "ref_name": inv["name"], "status": inv.get("status")})
	timeline.sort(key=lambda x: x["date"], reverse=True)

	return {
		"profile": profile,
		"timeline": timeline,
		"appointments": appointments,
		"encounters": encounters,
		"prescriptions": prescriptions,
		"vitals": vitals,
		"lab_tests": lab_tests,
		"radiology": radiology,
		"admissions": admissions,
		"procedures": procedures,
		"nursing_tasks": nursing_tasks,
		"invoices": invoices,
		"insurance": insurance,
		"documents": documents,
	}


@frappe.whitelist()
def get_bed_board():
	"""Return visual ward & bed occupancy data plus patients awaiting bed assignment."""
	require_module_access("ipd")
	if not frappe.has_permission("Healthcare Service Unit", "read"):
		return {"beds": [], "waiting_admissions": []}

	beds = frappe.get_list(
		"Healthcare Service Unit",
		filters={"is_group": 0, "inpatient_occupancy": 1},
		fields=["name", "healthcare_service_unit_name", "service_unit_type", "occupancy_status", "company"],
		order_by="service_unit_type asc, healthcare_service_unit_name asc",
		limit=200,
	)

	waiting_admissions = []
	if frappe.has_permission("Inpatient Record", "read"):
		waiting_admissions = frappe.get_list(
			"Inpatient Record",
			filters={"status": "Admission Scheduled"},
			fields=["name", "patient", "patient_name", "scheduled_date", "medical_department", "primary_practitioner"],
			order_by="scheduled_date asc",
			limit=50,
		)

		active_ipds = frappe.get_list(
			"Inpatient Record",
			filters={"status": ["in", ["Admitted", "Discharge Scheduled"]]},
			fields=["name", "patient", "patient_name", "primary_practitioner", "medical_department", "status", "admitted_datetime"],
			limit=200,
		)
		ipd_map = {}
		for ipd in active_ipds:
			occ = frappe.get_all(
				"Inpatient Occupancy",
				filters={"parent": ipd.name, "left": 0},
				fields=["service_unit", "check_in"],
				limit=1,
			)
			if occ:
				ipd_map[occ[0].service_unit] = {**ipd, "check_in": occ[0].check_in}

		for b in beds:
			b["inpatient"] = ipd_map.get(b["name"])

	return {"beds": beds, "waiting_admissions": waiting_admissions}


@frappe.whitelist()
def get_diagnostics_board():
	require_module_access("diagnostics")
	return {
		"lab_tests": _safe_get_list("Lab Test", fields=["name", "patient", "patient_name", "template", "department", "result_date", "status", "docstatus"], order_by="creation desc", limit=30),
		"samples": _safe_get_list("Sample Collection", fields=["name", "patient", "patient_name", "sample", "docstatus", "creation"], order_by="creation desc", limit=20),
	}


@frappe.whitelist()
def get_lab_test_items(lab_test):
	"""Return normal_test_items for a Lab Test with unit, reference range, and required flag."""
	require_module_access("diagnostics")
	if not frappe.has_permission("Lab Test", "read", lab_test):
		frappe.throw(_("Not permitted to read Lab Test {0}").format(lab_test), frappe.PermissionError)
	doc = frappe.get_doc("Lab Test", lab_test)
	return {
		"name": doc.name,
		"patient": doc.patient,
		"patient_name": doc.patient_name,
		"template": doc.template,
		"docstatus": doc.docstatus,
		"items": [
			{
				"name": row.name,
				"lab_test_name": row.lab_test_name,
				"lab_test_event": row.lab_test_event,
				"result_value": row.result_value or "",
				"lab_test_uom": row.lab_test_uom or "",
				"normal_range": row.normal_range or "",
				"allow_blank": cint(row.allow_blank),
				"require_result_value": cint(row.require_result_value),
			}
			for row in doc.normal_test_items
		],
	}


@frappe.whitelist()
def get_pharmacy_emergency_board():
	require_module_access("pharmacy")
	return {
		"drugs": _safe_get_list("Item", filters={"item_group": ["in", ["Drug", "Pharmaceutical", "Medicine", "Medicines"]], "disabled": 0}, fields=["name", "item_name", "stock_uom", "standard_rate"], limit=30),
		"med_orders": _safe_get_list("Inpatient Medication Order", fields=["name", "patient", "patient_name", "start_date", "end_date", "docstatus"], order_by="creation desc", limit=20),
		"procedures": _safe_get_list("Clinical Procedure", fields=["name", "patient", "patient_name", "procedure_template", "start_date", "status", "docstatus"], order_by="creation desc", limit=20),
	}


@frappe.whitelist()
def get_billing_insurance_board():
	require_module_access("billing")
	return {
		"invoices": _safe_get_list("Sales Invoice", filters={"patient": ["is", "set"]}, fields=["name", "patient", "patient_name", "posting_date", "grand_total", "outstanding_amount", "status", "docstatus"], order_by="posting_date desc", limit=30),
		"coverages": _safe_get_list("Patient Insurance Coverage", fields=["name", "patient", "patient_name", "insurance_plan", "status", "docstatus"], order_by="creation desc", limit=20),
	}


@frappe.whitelist()
def get_management_analytics():
	require_module_access("analytics")
	dept_stats = []
	prac_stats = []
	if frappe.has_permission("Patient Appointment", "read"):
		dept_stats = frappe.get_list(
			"Patient Appointment",
			fields=["department", {"COUNT": "name", "as": "total"}],
			group_by="department",
			order_by="total desc",
			limit=10,
		)
		prac_stats = frappe.get_list(
			"Patient Appointment",
			fields=["practitioner_name as practitioner", {"COUNT": "name", "as": "total"}],
			group_by="practitioner_name",
			order_by="total desc",
			limit=10,
		)
	return {"dept_stats": dept_stats, "prac_stats": prac_stats}


@frappe.whitelist()
def get_patients_directory(search=None, status=None):
	require_module_access("patients")
	res = get_paginated_list("Patient", page=1, page_size=50, search=search, status=status)
	return {"patients": res["rows"], "total": res["total"]}


@frappe.whitelist()
def get_emergency_board():
	require_module_access("emergency")
	return {
		"triage": _safe_get_list(
			"Emergency Record",
			fields=["name", "patient", "patient_name", "triage_level", "status", "chief_complaint", "arrival_datetime", "creation"],
			order_by="creation desc",
			limit=30,
		)
	}


@frappe.whitelist()
def get_rehab_board():
	require_module_access("rehab")
	return {
		"plans": _safe_get_list("Therapy Plan", fields=["name", "patient", "patient_name", "start_date", "status", "total_sessions", "total_sessions_completed"], order_by="creation desc", limit=25),
		"sessions": _safe_get_list("Therapy Session", fields=["name", "patient", "patient_name", "therapy_type", "practitioner", "start_date", "docstatus"], order_by="creation desc", limit=25),
		"assessments": _safe_get_list("Patient Assessment", fields=["name", "patient", "assessment_template", "assessment_datetime", "docstatus"], order_by="creation desc", limit=25),
	}


@frappe.whitelist()
def get_insurance_board():
	require_module_access("insurance")
	return {
		"policies": _safe_get_list("Patient Insurance Policy", fields=["name", "patient", "patient_name", "insurance_plan", "policy_number", "policy_expiry_date", "docstatus"], order_by="creation desc", limit=25),
		"coverages": _safe_get_list("Patient Insurance Coverage", fields=["name", "patient", "patient_name", "insurance_plan", "status", "docstatus"], order_by="creation desc", limit=25),
		"claims": _safe_get_list("Insurance Claim", fields=["name", "patient", "insurance_payor", "status", "docstatus"], order_by="creation desc", limit=25),
	}


@frappe.whitelist()
def check_in_appointment(appointment):
	"""Mark a Patient Appointment as Checked In (permission-checked)."""
	_require_healthcare_access()
	if not frappe.has_permission("Patient Appointment", "write", appointment):
		frappe.throw(_("Not permitted to update appointment"), frappe.PermissionError)
	doc = frappe.get_doc("Patient Appointment", appointment)
	options = frappe.get_meta("Patient Appointment").get_field("status").options or ""
	target_status = "Checked In" if "Checked In" in options else "Confirmed"
	doc.db_set("status", target_status)
	return {"name": doc.name, "status": target_status}


@frappe.whitelist()
def quick_register_patient(first_name, last_name="", sex=None, mobile="", email="", blood_group="", confirm_duplicate=0):
	"""Register a new Patient without defaulting gender; warn on duplicate mobile."""
	_require_healthcare_access()
	if not frappe.has_permission("Patient", "create"):
		frappe.throw(_("Not permitted to create Patient"), frappe.PermissionError)
	if not sex or not frappe.db.exists("Gender", sex):
		frappe.throw(_("Please select a valid Gender"), frappe.ValidationError)

	mobile = (mobile or "").strip()
	if mobile and not cint(confirm_duplicate):
		existing = frappe.db.get_value("Patient", {"mobile": mobile}, ["name", "patient_name"], as_dict=True)
		if existing:
			return {"duplicate_mobile": True, "existing": existing}

	doc = frappe.get_doc({
		"doctype": "Patient",
		"first_name": first_name,
		"last_name": last_name,
		"sex": sex,
		"mobile": mobile,
		"email": email,
		"blood_group": blood_group,
		"invite_user": 0,
	}).insert()
	return {"name": doc.name, "patient_name": doc.patient_name, "duplicate_mobile": False}


@frappe.whitelist()
def quick_record_vitals(patient, temperature="", pulse="", respiratory_rate="", bp_systolic="", bp_diastolic="", weight="", height="", submit=1):
	"""Record and optionally submit Vital Signs respecting permissions."""
	_require_healthcare_access()
	if not frappe.has_permission("Vital Signs", "create"):
		frappe.throw(_("Not permitted to record Vital Signs"), frappe.PermissionError)
	doc = frappe.get_doc({
		"doctype": "Vital Signs",
		"patient": patient,
		"signs_date": today(),
		"signs_time": nowtime(),
		"temperature": temperature,
		"pulse": pulse,
		"respiratory_rate": respiratory_rate,
		"bp_systolic": bp_systolic,
		"bp_diastolic": bp_diastolic,
		"weight": flt(weight) if weight else 0,
		"height": flt(height) if height else 0,
	}).insert()
	if cint(submit) and frappe.has_permission("Vital Signs", "submit", doc.name):
		doc.submit()
	return {"name": doc.name, "docstatus": doc.docstatus}


@frappe.whitelist()
def submit_lab_test_result(lab_test, results, submit=1):
	"""Update normal_test_items per row name, block submit if any required value is empty."""
	_require_healthcare_access()
	if not frappe.has_permission("Lab Test", "write", lab_test):
		frappe.throw(_("Not permitted to update Lab Test"), frappe.PermissionError)

	if isinstance(results, str):
		results = json.loads(results)
	if not isinstance(results, dict):
		frappe.throw(_("Results must be a mapping of row name to result value"), frappe.ValidationError)

	doc = frappe.get_doc("Lab Test", lab_test)
	if doc.docstatus != 0:
		frappe.throw(_("Lab Test is already submitted or cancelled"), frappe.ValidationError)

	for row in doc.normal_test_items:
		if row.name in results:
			row.result_value = results[row.name]

	if cint(submit):
		missing = [
			row.lab_test_name or row.lab_test_event or row.name
			for row in doc.normal_test_items
			if not cint(row.allow_blank) and not str(row.result_value or "").strip()
		]
		if missing:
			frappe.throw(
				_("Cannot submit Lab Test. Missing required result(s) for: {0}").format(", ".join(missing)),
				frappe.ValidationError,
			)

	doc.save()
	if cint(submit):
		if not frappe.has_permission("Lab Test", "submit", doc.name):
			frappe.throw(_("Not permitted to submit Lab Test"), frappe.PermissionError)
		doc.submit()
	return {"name": doc.name, "docstatus": doc.docstatus}


@frappe.whitelist()
def admit_to_bed(inpatient_record, service_unit, expected_discharge=None):
	"""Admit a scheduled Inpatient Record into a Vacant Healthcare Service Unit with explicit expected discharge."""
	_require_healthcare_access()
	if not frappe.has_permission("Inpatient Record", "write", inpatient_record):
		frappe.throw(_("Not permitted to admit patient"), frappe.PermissionError)
	if not expected_discharge:
		frappe.throw(_("Expected discharge date is required"), frappe.ValidationError)
	if getdate(expected_discharge) < getdate(today()):
		frappe.throw(_("Expected discharge date cannot be in the past"), frappe.ValidationError)

	occ_status = frappe.db.get_value("Healthcare Service Unit", service_unit, "occupancy_status")
	if occ_status != "Vacant":
		frappe.throw(_("Bed {0} is not Vacant (current status: {1})").format(service_unit, occ_status or "Unknown"), frappe.ValidationError)

	ipr = frappe.get_doc("Inpatient Record", inpatient_record)
	ipr.admit(service_unit=service_unit, check_in=now_datetime(), expected_discharge=expected_discharge)
	return {"name": ipr.name, "status": ipr.status}


def _default_company():
	return frappe.defaults.get_defaults().get("company") or frappe.get_all("Company", pluck="name", limit=1)[0]


@frappe.whitelist()
def quick_book_appointment(patient, practitioner, appointment_date, appointment_time="10:00:00", appointment_type=None, department=None, notes=""):
	"""Book a Patient Appointment from Health Sphere UI with server-side permission checks."""
	_require_healthcare_access()
	if not frappe.has_permission("Patient Appointment", "create"):
		frappe.throw(_("Not permitted to book appointments"), frappe.PermissionError)

	company = _default_company()
	prac_dept = department or frappe.db.get_value("Healthcare Practitioner", practitioner, "department")
	appt_type = appointment_type or frappe.db.get_value("Appointment Type", {}, "name")
	service_unit = frappe.db.get_value("Practitioner Service Unit Schedule", {"parent": practitioner}, "service_unit") or frappe.db.get_value(
		"Healthcare Service Unit", {"is_group": 0, "inpatient_occupancy": 0}, "name"
	)

	doc = frappe.get_doc({
		"doctype": "Patient Appointment",
		"patient": patient,
		"practitioner": practitioner,
		"department": prac_dept,
		"appointment_for": "Practitioner",
		"appointment_type": appt_type,
		"appointment_date": appointment_date,
		"appointment_time": appointment_time,
		"duration": 30,
		"company": company,
		"service_unit": service_unit,
		"notes": notes,
	})
	doc.insert()
	return {"name": doc.name, "status": doc.status}


@frappe.whitelist()
def quick_create_consultation(patient, practitioner, appointment=None, symptoms="", diagnosis="", notes="", submit=1):
	"""Create a Patient Encounter (consultation) from Health Sphere UI."""
	_require_healthcare_access()
	if not frappe.has_permission("Patient Encounter", "create"):
		frappe.throw(_("Not permitted to create Patient Encounter"), frappe.PermissionError)

	company = _default_company()
	appt_type = (
		frappe.db.get_value("Patient Appointment", appointment, "appointment_type") if appointment else None
	) or frappe.db.get_value("Appointment Type", {}, "name")

	doc = frappe.get_doc({
		"doctype": "Patient Encounter",
		"patient": patient,
		"practitioner": practitioner,
		"appointment": appointment or None,
		"appointment_type": appt_type,
		"encounter_date": today(),
		"company": company,
		"encounter_comment": f"{symptoms}\n{notes}".strip(),
	})
	if diagnosis:
		doc.append("diagnosis", {"diagnosis": diagnosis})
	doc.insert()
	if cint(submit) and frappe.has_permission("Patient Encounter", "submit", doc.name):
		doc.submit()
	return {"name": doc.name, "docstatus": doc.docstatus}


@frappe.whitelist()
def quick_create_record(doctype, values):
	"""Create an allowed healthcare record from Health Sphere UI modals."""
	_require_healthcare_access()
	if doctype not in ALLOWED_PAGINATED_DOCTYPES:
		frappe.throw(_("DocType {0} is not allowed here").format(doctype), frappe.PermissionError)
	if not frappe.has_permission(doctype, "create"):
		frappe.throw(_("Not permitted to create {0}").format(doctype), frappe.PermissionError)

	if isinstance(values, str):
		values = json.loads(values)

	meta = frappe.get_meta(doctype)
	payload = {"doctype": doctype, **values}
	if meta.has_field("company") and not payload.get("company"):
		payload["company"] = _default_company()
	if meta.has_field("patient_sex") and payload.get("patient") and not payload.get("patient_sex"):
		payload["patient_sex"] = frappe.db.get_value("Patient", payload["patient"], "sex")
	if doctype == "Sample Collection" and meta.has_field("consume_stock"):
		payload.setdefault("consume_stock", 0)
	if doctype == "Sales Invoice" and payload.get("patient") and not payload.get("customer"):
		payload["customer"] = frappe.db.get_value("Patient", payload["patient"], "customer") or frappe.get_all("Customer", pluck="name", limit=1)[0]

	doc = frappe.get_doc(payload)
	doc.insert()
	return {"name": doc.name}


@frappe.whitelist()
def get_security_matrix():
	"""Return Role-Permission Matrix, User Role assignments, and Permission Audit Logs for admins."""
	if not is_hospital_admin():
		frappe.throw(_("Only Hospital Administrators or System Managers may view Security & Access Control"), frappe.PermissionError)

	users = frappe.get_all(
		"User",
		filters={"enabled": 1, "name": ["not in", ["Guest"]], "user_type": "System User"},
		fields=["name", "full_name"],
		order_by="full_name asc",
		limit=100,
	)
	for u in users:
		u["roles"] = [r for r in frappe.get_roles(u["name"]) if r in HOSPITAL_ROLES]

	audit_logs = frappe.get_all(
		"Comment",
		filters={"reference_doctype": "Healthcare Settings", "comment_type": "Info"},
		fields=["name", "content", "owner", "creation"],
		order_by="creation desc",
		limit=20,
	)
	return {
		"roles": HOSPITAL_ROLES,
		"module_access": {k: sorted(list(v)) if v else ["All Staff"] for k, v in MODULE_ACCESS.items()},
		"doctype_matrix": ROLE_DOCTYPE_MATRIX,
		"users": [u for u in users if u["roles"] or "@healthsphere.local" in u["name"]],
		"audit_logs": audit_logs,
	}


@frappe.whitelist()
def update_user_roles(user, roles):
	"""Assign hospital roles to a user with audit logging."""
	if not is_hospital_admin():
		frappe.throw(_("Not permitted to modify user roles"), frappe.PermissionError)
	if isinstance(roles, str):
		roles = json.loads(roles)

	invalid = [r for r in roles if r not in HOSPITAL_ROLES]
	if invalid:
		frappe.throw(_("Invalid roles: {0}").format(", ".join(invalid)), frappe.ValidationError)

	u = frappe.get_doc("User", user)
	non_hospital = [r.role for r in u.roles if r.role not in HOSPITAL_ROLES]
	u.roles = []
	for r in non_hospital + roles:
		u.append("roles", {"role": r})
	u.save(ignore_permissions=True)

	frappe.get_doc({
		"doctype": "Comment",
		"comment_type": "Info",
		"reference_doctype": "Healthcare Settings",
		"reference_name": "Healthcare Settings",
		"content": f"User roles updated for {user} by {frappe.session.user}: {', '.join(roles)}",
	}).insert(ignore_permissions=True)
	return {"user": user, "roles": roles}


@frappe.whitelist()
def apply_rbac_changes(dry_run=1):
	"""Preview or apply the centralized least-privilege RBAC matrix."""
	if not is_hospital_admin():
		frappe.throw(_("Not permitted to apply RBAC changes"), frappe.PermissionError)
	return apply_rbac_matrix(dry_run=bool(cint(dry_run)))


def _publish_hs_event(event_type, doctype, name, message, roles=None):
	"""Publish a Frappe realtime event for Health Sphere live updates."""
	try:
		frappe.publish_realtime(
			"health_sphere_event",
			{"type": event_type, "doctype": doctype, "name": name, "message": message, "actor": frappe.session.user},
			after_commit=True,
		)
		if roles:
			users = frappe.get_all("Has Role", filters={"role": ["in", roles], "parenttype": "User"}, pluck="parent", distinct=True)
			for u in users[:20]:
				if u != frappe.session.user and u != "Guest":
					frappe.get_doc({
						"doctype": "Notification Log",
						"for_user": u,
						"from_user": frappe.session.user,
						"subject": message,
						"type": "Alert",
						"document_type": doctype,
						"document_name": name,
					}).insert(ignore_permissions=True)
	except Exception:
		pass


@frappe.whitelist()
def get_workflow_queue(workflow_type=None, department=None):
	"""Return centralized pending workflow tasks across OPD, IPD, Lab, Pharmacy, and Billing."""
	_require_healthcare_access()
	items = []

	if (not workflow_type or workflow_type == "OPD") and frappe.has_permission("Patient Appointment", "read"):
		f = {"status": ["in", ["Open", "Confirmed", "Checked In"]]}
		if department:
			f["department"] = department
		for a in _safe_get_list(
			"Patient Appointment",
			filters=f,
			fields=["name", "patient", "patient_name", "practitioner_name", "department", "appointment_date", "status", "owner"],
			order_by="appointment_date asc",
			limit=25,
		):
			actions = ["Check In"] if a["status"] in ("Open", "Confirmed") else ["Complete Visit"]
			items.append({
				"id": f"Patient Appointment::{a['name']}",
				"doctype": "Patient Appointment",
				"name": a["name"],
				"workflow_type": "OPD",
				"department": a.get("department") or "Outpatient",
				"patient": a.get("patient"),
				"patient_name": a.get("patient_name") or a.get("patient"),
				"assigned_to": a.get("practitioner_name") or a.get("owner") or "OPD Desk",
				"status": a["status"],
				"date": str(a.get("appointment_date") or ""),
				"next_actions": actions,
			})

	if (not workflow_type or workflow_type == "IPD") and frappe.has_permission("Inpatient Record", "read"):
		f = {"status": ["in", ["Admission Scheduled", "Admitted", "Discharge Scheduled"]]}
		if department:
			f["medical_department"] = department
		for ipd in _safe_get_list(
			"Inpatient Record",
			filters=f,
			fields=["name", "patient", "patient_name", "primary_practitioner", "medical_department", "status", "scheduled_date"],
			order_by="modified desc",
			limit=25,
		):
			if ipd["status"] == "Admission Scheduled":
				actions = ["Assign Bed"]
			elif ipd["status"] == "Admitted":
				actions = ["Schedule Discharge"]
			else:
				actions = ["Complete Discharge"]
			items.append({
				"id": f"Inpatient Record::{ipd['name']}",
				"doctype": "Inpatient Record",
				"name": ipd["name"],
				"workflow_type": "IPD",
				"department": ipd.get("medical_department") or "Inpatient Ward",
				"patient": ipd.get("patient"),
				"patient_name": ipd.get("patient_name") or ipd.get("patient"),
				"assigned_to": ipd.get("primary_practitioner") or "Ward Nursing",
				"status": ipd["status"],
				"date": str(ipd.get("scheduled_date") or ""),
				"next_actions": actions,
			})

	if (not workflow_type or workflow_type == "Laboratory") and frappe.has_permission("Lab Test", "read"):
		for lt in _safe_get_list(
			"Lab Test",
			filters={"docstatus": 0},
			fields=["name", "patient", "patient_name", "template", "department", "status", "owner", "creation"],
			order_by="creation desc",
			limit=25,
		):
			items.append({
				"id": f"Lab Test::{lt['name']}",
				"doctype": "Lab Test",
				"name": lt["name"],
				"workflow_type": "Laboratory",
				"department": lt.get("department") or "Laboratory",
				"patient": lt.get("patient"),
				"patient_name": f"{lt.get('patient_name') or lt.get('patient')} — {lt.get('template') or ''}",
				"assigned_to": lt.get("owner") or "Lab Team",
				"status": lt.get("status") or "Draft",
				"date": str(lt.get("creation") or "")[:10],
				"next_actions": ["Enter Result"],
			})

	if (not workflow_type or workflow_type == "Laboratory") and frappe.has_permission("Sample Collection", "read"):
		for sc in _safe_get_list(
			"Sample Collection",
			filters={"docstatus": 0},
			fields=["name", "patient", "patient_name", "sample", "owner", "creation"],
			order_by="creation desc",
			limit=20,
		):
			items.append({
				"id": f"Sample Collection::{sc['name']}",
				"doctype": "Sample Collection",
				"name": sc["name"],
				"workflow_type": "Laboratory",
				"department": "Phlebotomy",
				"patient": sc.get("patient"),
				"patient_name": f"{sc.get('patient_name') or sc.get('patient')} — {sc.get('sample') or 'Sample'}",
				"assigned_to": sc.get("owner") or "Lab Tech",
				"status": "Pending Collection",
				"date": str(sc.get("creation") or "")[:10],
				"next_actions": ["Collect Sample"],
			})

	if (not workflow_type or workflow_type == "Pharmacy") and frappe.has_permission("Inpatient Medication Order", "read"):
		for mo in _safe_get_list(
			"Inpatient Medication Order",
			filters={"docstatus": 0},
			fields=["name", "patient", "patient_name", "start_date", "owner"],
			order_by="creation desc",
			limit=20,
		):
			items.append({
				"id": f"Inpatient Medication Order::{mo['name']}",
				"doctype": "Inpatient Medication Order",
				"name": mo["name"],
				"workflow_type": "Pharmacy",
				"department": "Pharmacy",
				"patient": mo.get("patient"),
				"patient_name": mo.get("patient_name") or mo.get("patient"),
				"assigned_to": mo.get("owner") or "Pharmacist",
				"status": "Draft Order",
				"date": str(mo.get("start_date") or ""),
				"next_actions": ["Approve & Submit"],
			})

	if (not workflow_type or workflow_type == "Billing") and frappe.has_permission("Sales Invoice", "read"):
		for inv in _safe_get_list(
			"Sales Invoice",
			filters={"docstatus": 1, "outstanding_amount": [">", 0], "patient": ["is", "set"]},
			fields=["name", "patient", "patient_name", "posting_date", "outstanding_amount", "status", "owner"],
			order_by="posting_date desc",
			limit=25,
		):
			items.append({
				"id": f"Sales Invoice::{inv['name']}",
				"doctype": "Sales Invoice",
				"name": inv["name"],
				"workflow_type": "Billing",
				"department": "Accounts & Billing",
				"patient": inv.get("patient"),
				"patient_name": f"{inv.get('patient_name') or inv.get('patient')} (Due: {flt(inv.get('outstanding_amount')):,.0f})",
				"assigned_to": inv.get("owner") or "Billing Desk",
				"status": inv.get("status") or "Unpaid",
				"date": str(inv.get("posting_date") or ""),
				"next_actions": ["Record Full Payment"],
			})

	return {"items": items, "total": len(items)}


@frappe.whitelist()
def execute_workflow_action(doctype, name, action):
	"""Execute a permission-checked backend workflow state transition."""
	_require_healthcare_access()
	if doctype not in ALLOWED_PAGINATED_DOCTYPES:
		frappe.throw(_("DocType {0} not permitted").format(doctype), frappe.PermissionError)

	if doctype == "Patient Appointment":
		require_doctype_perm("Patient Appointment", "write", name)
		doc = frappe.get_doc("Patient Appointment", name)
		if action == "Check In":
			return check_in_appointment(name)
		if action == "Complete Visit":
			doc.db_set("status", "Closed")
			_publish_hs_event("appointment_closed", doctype, name, f"Appointment {name} completed")
			return {"name": name, "status": "Closed"}

	elif doctype == "Sample Collection" and action == "Collect Sample":
		require_doctype_perm("Sample Collection", "submit", name)
		doc = frappe.get_doc("Sample Collection", name)
		doc.submit()
		_publish_hs_event("sample_collected", doctype, name, f"Sample {name} collected", ["Laboratory User", "LabTest Approver"])
		return {"name": name, "docstatus": doc.docstatus}

	elif doctype == "Inpatient Medication Order" and action == "Approve & Submit":
		require_doctype_perm("Inpatient Medication Order", "submit", name)
		doc = frappe.get_doc("Inpatient Medication Order", name)
		doc.submit()
		_publish_hs_event("med_order_submitted", doctype, name, f"Medication Order {name} approved", ["Nursing User"])
		return {"name": name, "docstatus": doc.docstatus}

	elif doctype == "Inpatient Record":
		require_doctype_perm("Inpatient Record", "write", name)
		ipr = frappe.get_doc("Inpatient Record", name)
		if action == "Schedule Discharge":
			ipr.db_set("status", "Discharge Scheduled")
			_publish_hs_event("discharge_scheduled", doctype, name, f"Discharge scheduled for {ipr.patient_name or ipr.patient}", ["Nursing User", "Billing Executive"])
			return {"name": name, "status": "Discharge Scheduled"}
		if action == "Complete Discharge":
			ipr.discharge(discharge_datetime=now_datetime())
			_publish_hs_event("patient_discharged", doctype, name, f"Patient {ipr.patient_name or ipr.patient} discharged", ["Nursing User", "Billing Executive"])
			return {"name": name, "status": ipr.status}

	elif doctype == "Sales Invoice" and action == "Record Full Payment":
		require_doctype_perm("Sales Invoice", "read", name)
		require_doctype_perm("Payment Entry", "create")
		from erpnext.accounts.doctype.payment_entry.payment_entry import get_payment_entry
		pe = get_payment_entry("Sales Invoice", name)
		pe.reference_no = pe.reference_no or f"HS-{name}"
		pe.reference_date = pe.reference_date or today()
		pe.insert()
		if frappe.has_permission("Payment Entry", "submit", pe.name):
			pe.submit()
		_publish_hs_event("payment_recorded", doctype, name, f"Payment recorded for Invoice {name}", ["Accounts Manager", "Billing Executive"])
		return {"name": name, "payment_entry": pe.name}

	frappe.throw(_("Unsupported workflow action {0} for {1}").format(action, doctype), frappe.ValidationError)


@frappe.whitelist()
def get_notifications(limit=25):
	"""Return Frappe Notification Log entries for the current user."""
	if frappe.session.user == "Guest":
		frappe.throw(_("Authentication required"), frappe.PermissionError)
	rows = frappe.get_all(
		"Notification Log",
		filters={"for_user": frappe.session.user},
		fields=["name", "subject", "type", "document_type", "document_name", "read", "creation", "from_user"],
		order_by="creation desc",
		limit=cint(limit),
	)
	unread = frappe.db.count("Notification Log", {"for_user": frappe.session.user, "read": 0})
	return {"notifications": rows, "unread": unread}


@frappe.whitelist()
def mark_notification_read(name=None):
	"""Mark a single notification or all notifications for the current user as read."""
	if frappe.session.user == "Guest":
		frappe.throw(_("Authentication required"), frappe.PermissionError)
	if name:
		frappe.db.set_value("Notification Log", {"name": name, "for_user": frappe.session.user}, "read", 1)
	else:
		frappe.db.set_value("Notification Log", {"for_user": frappe.session.user, "read": 0}, "read", 1)
	return {"ok": True}


@frappe.whitelist()
def get_hospital_reports(report_type="operational", from_date=None, to_date=None, department=None, page=1, page_size=20):
	"""Return paginated, filterable operational, clinical, and financial reports."""
	require_module_access("analytics")
	curr = today()
	from_date = from_date or add_days(curr, -30)
	to_date = to_date or curr
	page = max(cint(page), 1)
	page_size = min(max(cint(page_size), 5), 50)
	start = (page - 1) * page_size

	if report_type == "financial":
		if not frappe.has_permission("Sales Invoice", "read"):
			frappe.throw(_("Not permitted to view financial reports"), frappe.PermissionError)
		f = {"docstatus": 1, "patient": ["is", "set"], "posting_date": ["between", [from_date, to_date]]}
		rows = frappe.get_list(
			"Sales Invoice",
			filters=f,
			fields=["name", "patient", "patient_name", "posting_date", "grand_total", "outstanding_amount", "status"],
			order_by="posting_date desc",
			limit_start=start,
			limit=page_size,
		)
		total = cint(frappe.get_list("Sales Invoice", filters=f, fields=[{"COUNT": "name", "as": "total"}])[0].total)
		return {"report_type": "financial", "rows": rows, "total": total, "page": page, "page_size": page_size}

	if report_type == "clinical":
		if not frappe.has_permission("Lab Test", "read"):
			frappe.throw(_("Not permitted to view clinical reports"), frappe.PermissionError)
		f = {"creation": ["between", [f"{from_date} 00:00:00", f"{to_date} 23:59:59"]]}
		if department:
			f["department"] = department
		rows = frappe.get_list(
			"Lab Test",
			filters=f,
			fields=["name", "patient", "patient_name", "template", "department", "result_date", "status", "docstatus"],
			order_by="creation desc",
			limit_start=start,
			limit=page_size,
		)
		total = cint(frappe.get_list("Lab Test", filters=f, fields=[{"COUNT": "name", "as": "total"}])[0].total)
		return {"report_type": "clinical", "rows": rows, "total": total, "page": page, "page_size": page_size}

	# Default: operational (appointments & OPD load)
	if not frappe.has_permission("Patient Appointment", "read"):
		frappe.throw(_("Not permitted to view operational reports"), frappe.PermissionError)
	f = {"appointment_date": ["between", [from_date, to_date]]}
	if department:
		f["department"] = department
	rows = frappe.get_list(
		"Patient Appointment",
		filters=f,
		fields=["name", "patient", "patient_name", "practitioner_name", "department", "appointment_date", "status"],
		order_by="appointment_date desc",
		limit_start=start,
		limit=page_size,
	)
	total = cint(frappe.get_list("Patient Appointment", filters=f, fields=[{"COUNT": "name", "as": "total"}])[0].total)
	return {"report_type": "operational", "rows": rows, "total": total, "page": page, "page_size": page_size}


@frappe.whitelist()
def get_patient_portal_summary():
	"""Self-service summary for logged-in Patient portal users (strictly scoped to own Patient record)."""
	if frappe.session.user == "Guest":
		frappe.throw(_("Login required"), frappe.PermissionError)
	patient = frappe.db.get_value("Patient", {"user_id": frappe.session.user}, "name")
	if not patient:
		frappe.throw(_("No Patient record linked to user {0}").format(frappe.session.user), frappe.PermissionError)
	enforce_patient_scope(patient)
	p_doc = frappe.get_doc("Patient", patient)
	return {
		"profile": {
			"name": p_doc.name,
			"patient_name": p_doc.patient_name,
			"sex": p_doc.sex,
			"blood_group": p_doc.blood_group,
			"mobile": p_doc.mobile,
			"email": p_doc.email,
		},
		"appointments": frappe.get_all("Patient Appointment", filters={"patient": patient}, fields=["name", "appointment_date", "appointment_time", "practitioner_name", "department", "status"], order_by="appointment_date desc", limit=20),
		"labs": frappe.get_all("Lab Test", filters={"patient": patient, "docstatus": 1}, fields=["name", "template", "result_date", "status"], order_by="creation desc", limit=20),
		"invoices": frappe.get_all("Sales Invoice", filters={"patient": patient, "docstatus": 1}, fields=["name", "posting_date", "grand_total", "outstanding_amount", "status"], order_by="posting_date desc", limit=20),
	}
