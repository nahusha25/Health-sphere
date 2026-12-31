# Health Sphere React App – Enhancement Notes

## What changed
- Reworked the role home page into a hospital operations command centre with a welcome hero, role-specific KPI cards, appointment activity, bed occupancy, department distribution, quick access actions and a priority worklist.
- Added dedicated KPI sets and quick actions for Admin, Doctor, Nurse, Lab, Pharmacist, Accounts and Patient roles.
- Improved the shared visual system across the existing modules: navigation, page spacing, panels, tables, form controls, responsive behaviour, dark mode surfaces and interaction states.
- Expanded the Patient 360° profile with Clinical, Vitals and Admission tabs, in addition to Overview, Appointments, Labs and Billing.
- Updated page metadata and browser title.

## Existing behaviour retained
- Existing module routes and page components are preserved.
- Existing local demo data store and current CRUD/workflow handlers are preserved.
- Existing role navigation and demo role switcher are preserved.

## Important deployment limitation
This project still uses browser localStorage and seeded sample records. It is a frontend demo and is not connected to a secure hospital backend, real authentication, server-side authorisation, or production patient data. Do not use it for real patient information until those services are implemented and security-reviewed.

## Run locally
```bash
npm ci
npm run dev
```

## Build verification
The source changes were syntax-transpiled for the modified TSX files. A full `npm run build` could not be completed in this environment because dependencies were not available locally and package installation timed out. Run `npm ci && npm run build` in an environment with npm registry access before deployment.
