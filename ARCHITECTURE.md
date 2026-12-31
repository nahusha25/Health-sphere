# Health Sphere — Backend & Data Architecture

## 1. Centralized API Integration
`src/services/api.ts` connects to the Frappe / Marley Health backend (`healthcare.api.izensphere_dashboard.*`) via Vite's `/api` proxy (`http://127.0.0.1:8000` by default, configurable via `VITE_FRAPPE_URL`).

## 2. Authentication & Server-Side Permissions
- **Authentication:** `apiService.loginFrappe(usr, pwd)` authenticates via `/api/method/login` using HTTP-only session cookies.
- **Role Permissions:** Every backend endpoint (`get_role_dashboard`, `get_paginated_list`, `get_patient_360`, `quick_register_patient`, `quick_record_vitals`, `submit_lab_test_result`, `admit_to_bed`) enforces `frappe.has_permission(...)` and `frappe.get_list(...)` on the server. Frontend role switching is strictly for demo preview when not authenticated against Frappe.

## 3. Audit Logging & Document Management
- Local demo actions are recorded in `AuditEntry` (`src/services/api.ts`) and viewable in **Hospital Setup -> Audit Log**.
- In connected Frappe mode, Frappe's `Activity Log`, `Version`, and `File` DocTypes manage audit trails and secure file attachments.

## 4. Backup & Recovery
- Production backups are managed on the Frappe bench via `bench --site <site> backup --with-files` and `bench --site <site> restore`.
- Demo mode state is stored in `localStorage` (`health_sphere_demo_v2`) and can be reset via the **Reset demo** button.
