import { Role } from '../types';

export interface ApiSession {
  mode: 'demo' | 'frappe';
  user: string;
  roles: string[];
  allowedModules: string[];
  isAdmin: boolean;
  activeFrappeRole: string;
  mappedRole: Role;
}

export interface AuditEntry {
  id: string;
  timestamp: string;
  actor: string;
  action: string;
  doctype: string;
  recordId: string;
}

export interface DashboardPayload {
  user: string;
  csrf_token?: string;
  active_role: string;
  roles: string[];
  allowed_modules: string[];
  is_admin: boolean;
  filters: { from_date: string; to_date: string; department: string };
  departments: string[];
  kpis: {
    total_patients: number;
    todays_registrations: number;
    todays_appointments: number;
    opd_waiting: number;
    checked_in: number;
    completed_today: number;
    cancelled_today: number;
    active_admissions: number;
    pending_discharges: number;
    pending_labs: number;
    submitted_labs: number;
    samples_to_collect: number;
    emergency_cases: number;
    active_insurance: number;
    pending_claims: number;
    total_beds: number;
    occupied_beds: number;
    vacant_beds: number;
    occupancy_pct: number;
    revenue_today: number;
    monthly_revenue: number;
    outstanding_amount: number;
    pending_invoices: number;
    paid_invoices: number;
  };
  dept_stats: { department: string; total: number }[];
  opd_queue: {
    name: string;
    patient: string;
    patient_name: string;
    practitioner: string;
    practitioner_name: string;
    department: string;
    appointment_date: string;
    appointment_time: string;
    status: string;
    appointment_type: string;
  }[];
  needs_attention: {
    type: string;
    title: string;
    doctype: string;
    name: string;
  }[];
}

const AUDIT_KEY = 'health_sphere_audit_v1';
let csrfToken: string | null = null;

export function mapFrappeRolesToUiRole(roles: string[]): Role {
  if (roles.some((r) => ['System Manager', 'Healthcare Administrator', 'Hospital Administrator'].includes(r))) {
    return 'Admin';
  }
  if (roles.includes('Physician')) return 'Doctor';
  if (roles.includes('Nursing User')) return 'Nurse';
  if (roles.some((r) => ['Laboratory User', 'LabTest Approver', 'Radiology Technician'].includes(r))) return 'Lab';
  if (roles.includes('Pharmacist')) return 'Pharmacist';
  if (roles.some((r) => ['Billing Executive', 'Accounts User', 'Accounts Manager', 'Insurance User'].includes(r))) {
    return 'Accounts';
  }
  if (roles.includes('Receptionist')) return 'Admin';
  if (roles.includes('Patient')) return 'Patient';
  return 'Admin';
}

export function uiRoleToFrappeRole(role: Role): string {
  const map: Record<Role, string> = {
    Admin: 'Healthcare Administrator',
    Doctor: 'Physician',
    Nurse: 'Nursing User',
    Lab: 'Laboratory User',
    Pharmacist: 'Pharmacist',
    Accounts: 'Accounts User',
    Patient: 'Patient',
  };
  return map[role];
}

export function logAudit(actor: string, action: string, doctype: string, recordId: string) {
  try {
    const raw = localStorage.getItem(AUDIT_KEY);
    const list: AuditEntry[] = raw ? JSON.parse(raw) : [];
    list.unshift({
      id: `AUD-${Date.now()}`,
      timestamp: new Date().toISOString().slice(0, 19).replace('T', ' '),
      actor,
      action,
      doctype,
      recordId,
    });
    localStorage.setItem(AUDIT_KEY, JSON.stringify(list.slice(0, 100)));
  } catch {
    // ignore storage quota errors
  }
}

export function getAuditLogs(): AuditEntry[] {
  try {
    const raw = localStorage.getItem(AUDIT_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

export async function frappeRequest<T>(path: string, options: RequestInit = {}): Promise<T> {
  const method = (options.method || 'GET').toUpperCase();
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    Accept: 'application/json',
    ...(options.headers as Record<string, string> | undefined),
  };
  if (csrfToken && method !== 'GET' && method !== 'HEAD') {
    headers['X-Frappe-CSRF-Token'] = csrfToken;
  }

  const res = await fetch(path, {
    credentials: 'include',
    ...options,
    headers,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || data.exc) {
    let msg = data.exception || `HTTP ${res.status}`;
    if (data._server_messages) {
      try {
        const parsed = JSON.parse(data._server_messages);
        const first = typeof parsed[0] === 'string' ? JSON.parse(parsed[0]) : parsed[0];
        if (first?.message) msg = first.message;
      } catch {
        // fallback to exception string
      }
    }
    throw new Error(msg);
  }
  return (data.message ?? data) as T;
}

const BASE = '/api/method/healthcare.api.izensphere_dashboard';

export const apiService = {
  async checkSession(): Promise<ApiSession | null> {
    try {
      const user = await frappeRequest<string>('/api/method/frappe.auth.get_logged_user');
      if (!user || user === 'Guest') return null;
      const dash = await this.fetchDashboard();
      if (dash.csrf_token) csrfToken = dash.csrf_token;
      return {
        mode: 'frappe',
        user: dash.user,
        roles: dash.roles,
        allowedModules: dash.allowed_modules,
        isAdmin: dash.is_admin,
        activeFrappeRole: dash.active_role,
        mappedRole: mapFrappeRolesToUiRole(dash.roles),
      };
    } catch {
      return null;
    }
  },

  async loginFrappe(usr: string, pwd: string): Promise<ApiSession> {
    await frappeRequest('/api/method/login', {
      method: 'POST',
      body: JSON.stringify({ usr, pwd }),
    });
    const dash = await this.fetchDashboard();
    if (dash.csrf_token) csrfToken = dash.csrf_token;
    return {
      mode: 'frappe',
      user: dash.user,
      roles: dash.roles,
      allowedModules: dash.allowed_modules,
      isAdmin: dash.is_admin,
      activeFrappeRole: dash.active_role,
      mappedRole: mapFrappeRolesToUiRole(dash.roles),
    };
  },

  async logoutFrappe(): Promise<void> {
    await frappeRequest('/api/method/logout', { method: 'POST' });
    csrfToken = null;
  },

  async fetchDashboard(params?: { role?: string; from_date?: string; to_date?: string; department?: string }) {
    const qs = new URLSearchParams();
    if (params?.role) qs.set('role', params.role);
    if (params?.from_date) qs.set('from_date', params.from_date);
    if (params?.to_date) qs.set('to_date', params.to_date);
    if (params?.department) qs.set('department', params.department);
    const query = qs.toString();
    const res = await frappeRequest<DashboardPayload>(`${BASE}.get_role_dashboard${query ? `?${query}` : ''}`);
    if (res.csrf_token) csrfToken = res.csrf_token;
    return res;
  },

  async fetchPatient360(patient: string) {
    return frappeRequest<Record<string, unknown>>(`${BASE}.get_patient_360?patient=${encodeURIComponent(patient)}`);
  },

  async fetchPaginated<T = Record<string, unknown>>(
    doctype: string,
    page = 1,
    pageSize = 15,
    search = '',
    filters?: { status?: string; department?: string; from_date?: string; to_date?: string }
  ) {
    const qs = new URLSearchParams({
      doctype,
      page: String(page),
      page_size: String(pageSize),
      search,
    });
    if (filters?.status) qs.set('status', filters.status);
    if (filters?.department) qs.set('department', filters.department);
    if (filters?.from_date) qs.set('from_date', filters.from_date);
    if (filters?.to_date) qs.set('to_date', filters.to_date);
    return frappeRequest<{ rows: T[]; total: number; page: number; page_size: number }>(
      `${BASE}.get_paginated_list?${qs.toString()}`
    );
  },

  async checkInAppointment(appointment: string) {
    return frappeRequest<{ name: string; status: string }>(`${BASE}.check_in_appointment`, {
      method: 'POST',
      body: JSON.stringify({ appointment }),
    });
  },

  async quickRegisterPatient(payload: {
    first_name: string;
    last_name?: string;
    sex: string;
    mobile?: string;
    email?: string;
    blood_group?: string;
    confirm_duplicate?: number;
  }) {
    return frappeRequest<{ name?: string; patient_name?: string; duplicate_mobile: boolean; existing?: { name: string; patient_name: string } }>(
      `${BASE}.quick_register_patient`,
      { method: 'POST', body: JSON.stringify(payload) }
    );
  },

  async quickBookAppointment(payload: {
    patient: string;
    practitioner: string;
    appointment_date: string;
    appointment_time?: string;
    appointment_type?: string;
    department?: string;
    notes?: string;
  }) {
    return frappeRequest<{ name: string; status: string }>(`${BASE}.quick_book_appointment`, {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  async quickCreateConsultation(payload: {
    patient: string;
    practitioner: string;
    appointment?: string;
    symptoms?: string;
    diagnosis?: string;
    notes?: string;
    submit?: number;
  }) {
    return frappeRequest<{ name: string; docstatus: number }>(`${BASE}.quick_create_consultation`, {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  async quickRecordVitals(payload: {
    patient: string;
    temperature?: string;
    pulse?: string;
    respiratory_rate?: string;
    bp_systolic?: string;
    bp_diastolic?: string;
    weight?: string;
    height?: string;
    submit?: number;
  }) {
    return frappeRequest<{ name: string; docstatus: number }>(`${BASE}.quick_record_vitals`, {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  async fetchBedBoard() {
    return frappeRequest<{ beds: Record<string, unknown>[]; waiting_admissions: Record<string, unknown>[] }>(`${BASE}.get_bed_board`);
  },

  async admitToBed(inpatient_record: string, service_unit: string, expected_discharge: string) {
    return frappeRequest<{ name: string; status: string }>(`${BASE}.admit_to_bed`, {
      method: 'POST',
      body: JSON.stringify({ inpatient_record, service_unit, expected_discharge }),
    });
  },

  async fetchDiagnosticsBoard() {
    return frappeRequest<{ lab_tests: Record<string, unknown>[]; samples: Record<string, unknown>[] }>(`${BASE}.get_diagnostics_board`);
  },

  async fetchLabTestItems(lab_test: string) {
    return frappeRequest<Record<string, unknown>>(`${BASE}.get_lab_test_items?lab_test=${encodeURIComponent(lab_test)}`);
  },

  async submitLabTestResult(lab_test: string, results: Record<string, string>, submit = 1) {
    return frappeRequest<{ name: string; docstatus: number }>(`${BASE}.submit_lab_test_result`, {
      method: 'POST',
      body: JSON.stringify({ lab_test, results, submit }),
    });
  },

  async fetchPharmacyBoard() {
    return frappeRequest<Record<string, Record<string, unknown>[]>>(`${BASE}.get_pharmacy_emergency_board`);
  },

  async fetchEmergencyBoard() {
    return frappeRequest<{ triage: Record<string, unknown>[] }>(`${BASE}.get_emergency_board`);
  },

  async fetchRehabBoard() {
    return frappeRequest<Record<string, Record<string, unknown>[]>>(`${BASE}.get_rehab_board`);
  },

  async fetchBillingBoard() {
    return frappeRequest<Record<string, Record<string, unknown>[]>>(`${BASE}.get_billing_insurance_board`);
  },

  async fetchInsuranceBoard() {
    return frappeRequest<Record<string, Record<string, unknown>[]>>(`${BASE}.get_insurance_board`);
  },

  async fetchManagementAnalytics() {
    return frappeRequest<{ dept_stats: { department: string; total: number }[]; prac_stats: { practitioner: string; total: number }[] }>(
      `${BASE}.get_management_analytics`
    );
  },

  async fetchSecurityMatrix() {
    return frappeRequest<Record<string, unknown>>(`${BASE}.get_security_matrix`);
  },

  async updateUserRoles(user: string, roles: string[]) {
    return frappeRequest<{ user: string; roles: string[] }>(`${BASE}.update_user_roles`, {
      method: 'POST',
      body: JSON.stringify({ user, roles }),
    });
  },

  async applyRbacChanges(dry_run = 1) {
    return frappeRequest<Record<string, unknown>>(`${BASE}.apply_rbac_changes`, {
      method: 'POST',
      body: JSON.stringify({ dry_run }),
    });
  },

  async quickCreateRecord(doctype: string, values: Record<string, unknown>) {
    return frappeRequest<{ name: string }>(`${BASE}.quick_create_record`, {
      method: 'POST',
      body: JSON.stringify({ doctype, values }),
    });
  },

  async uploadPatientFile(patient: string, file: File) {
    const form = new FormData();
    form.append('file', file);
    form.append('doctype', 'Patient');
    form.append('docname', patient);
    form.append('is_private', '1');
    const headers: Record<string, string> = {};
    if (csrfToken) headers['X-Frappe-CSRF-Token'] = csrfToken;
    const res = await fetch('/api/method/upload_file', {
      method: 'POST',
      credentials: 'include',
      headers,
      body: form,
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || data.exc) {
      throw new Error(data.exception || `Upload failed (HTTP ${res.status})`);
    }
    return (data.message ?? data) as { name: string; file_name: string; file_url: string };
  },

  async fetchWorkflowQueue(workflow_type?: string, department?: string) {
    const qs = new URLSearchParams();
    if (workflow_type) qs.set('workflow_type', workflow_type);
    if (department) qs.set('department', department);
    const query = qs.toString();
    return frappeRequest<{
      items: {
        id: string;
        doctype: string;
        name: string;
        workflow_type: string;
        department: string;
        patient?: string;
        patient_name: string;
        assigned_to: string;
        status: string;
        date: string;
        next_actions: string[];
      }[];
      total: number;
    }>(`${BASE}.get_workflow_queue${query ? `?${query}` : ''}`);
  },

  async executeWorkflowAction(doctype: string, name: string, action: string) {
    return frappeRequest<Record<string, unknown>>(`${BASE}.execute_workflow_action`, {
      method: 'POST',
      body: JSON.stringify({ doctype, name, action }),
    });
  },

  async fetchNotifications(limit = 25) {
    return frappeRequest<{
      notifications: {
        name: string;
        subject: string;
        type: string;
        document_type?: string;
        document_name?: string;
        read: number;
        creation: string;
        from_user?: string;
      }[];
      unread: number;
    }>(`${BASE}.get_notifications?limit=${limit}`);
  },

  async markNotificationRead(name?: string) {
    return frappeRequest<{ ok: boolean }>(`${BASE}.mark_notification_read`, {
      method: 'POST',
      body: JSON.stringify(name ? { name } : {}),
    });
  },

  async fetchHospitalReports(params: {
    report_type: 'operational' | 'clinical' | 'financial';
    from_date?: string;
    to_date?: string;
    department?: string;
    page?: number;
    page_size?: number;
  }) {
    const qs = new URLSearchParams({
      report_type: params.report_type,
      page: String(params.page || 1),
      page_size: String(params.page_size || 20),
    });
    if (params.from_date) qs.set('from_date', params.from_date);
    if (params.to_date) qs.set('to_date', params.to_date);
    if (params.department) qs.set('department', params.department);
    return frappeRequest<{
      report_type: string;
      rows: Record<string, unknown>[];
      total: number;
      page: number;
      page_size: number;
    }>(`${BASE}.get_hospital_reports?${qs.toString()}`);
  },

  async fetchPatientPortal() {
    return frappeRequest<{
      profile: Record<string, unknown>;
      appointments: Record<string, unknown>[];
      labs: Record<string, unknown>[];
      invoices: Record<string, unknown>[];
    }>(`${BASE}.get_patient_portal_summary`);
  },
};
