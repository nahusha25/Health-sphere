import React from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { StoreProvider, useStore } from './context/StoreContext';
import { ToastProvider } from './components/UI';
import { Layout } from './components/Layout';
import { RoleHomePage } from './pages/RoleHomePage';
import { WorkflowsPage } from './pages/WorkflowsPage';
import { AppointmentsPage, PatientsPage } from './pages/PatientsAppointmentsPage';
import { ConsultationsPage, QuestionnairesPage, SchedulesPage } from './pages/FrontDeskClinicalPages';
import { BedsPage, EmergencyPage, LabPage, NursingPage } from './pages/ClinicalPages';
import { InpatientCarePage } from './pages/InpatientCarePage';
import { BillingPage, InsurancePage, OperationsPage, PharmacyPage, RehabPage, ReportsPage } from './pages/OperationsFinancePages';
import { AdminMastersPage, PatientPortalPage } from './pages/AdminPortalPages';
import { Patient360Page } from './pages/Patient360Page';
import { PageKey, ROLE_PAGES } from './types';

const PATH_FOR_KEY: Record<PageKey, string> = {
  home: '/',
  workflows: '/workflows',
  portal: '/portal',
  patients: '/patients',
  appointments: '/appointments',
  schedules: '/schedules',
  consultations: '/consultations',
  vitals: '/vitals',
  questionnaires: '/questionnaires',
  beds: '/beds',
  inpatient_care: '/inpatient-care',
  emergency: '/emergency',
  operations: '/operations',
  rehab: '/rehab',
  lab: '/lab',
  pharmacy: '/pharmacy',
  billing: '/billing',
  insurance: '/insurance',
  admin_masters: '/admin',
  reports: '/reports',
};

const Guard: React.FC<{ pageKey: PageKey; element: React.ReactElement }> = ({ pageKey, element }) => {
  const { role, canAccessPage } = useStore();
  if (!canAccessPage(pageKey)) {
    const allowed = ROLE_PAGES[role].filter((k) => canAccessPage(k));
    const fallback = allowed[0] || 'home';
    return <Navigate to={PATH_FOR_KEY[fallback]} replace />;
  }
  return element;
};

const AppRoutes: React.FC = () => (
  <Layout>
    <Routes>
      <Route path="/" element={<Guard pageKey="home" element={<RoleHomePage />} />} />
      <Route path="/workflows" element={<Guard pageKey="workflows" element={<WorkflowsPage />} />} />
      <Route path="/portal" element={<Guard pageKey="portal" element={<PatientPortalPage />} />} />
      <Route path="/patients" element={<Guard pageKey="patients" element={<PatientsPage />} />} />
      <Route path="/patients/:id" element={<Guard pageKey="patients" element={<Patient360Page />} />} />
      <Route path="/appointments" element={<Guard pageKey="appointments" element={<AppointmentsPage />} />} />
      <Route path="/schedules" element={<Guard pageKey="schedules" element={<SchedulesPage />} />} />
      <Route path="/consultations" element={<Guard pageKey="consultations" element={<ConsultationsPage />} />} />
      <Route path="/vitals" element={<Guard pageKey="vitals" element={<NursingPage />} />} />
      <Route path="/questionnaires" element={<Guard pageKey="questionnaires" element={<QuestionnairesPage />} />} />
      <Route path="/beds" element={<Guard pageKey="beds" element={<BedsPage />} />} />
      <Route path="/inpatient-care" element={<Guard pageKey="inpatient_care" element={<InpatientCarePage />} />} />
      <Route path="/emergency" element={<Guard pageKey="emergency" element={<EmergencyPage />} />} />
      <Route path="/operations" element={<Guard pageKey="operations" element={<OperationsPage />} />} />
      <Route path="/rehab" element={<Guard pageKey="rehab" element={<RehabPage />} />} />
      <Route path="/lab" element={<Guard pageKey="lab" element={<LabPage />} />} />
      <Route path="/pharmacy" element={<Guard pageKey="pharmacy" element={<PharmacyPage />} />} />
      <Route path="/billing" element={<Guard pageKey="billing" element={<BillingPage />} />} />
      <Route path="/insurance" element={<Guard pageKey="insurance" element={<InsurancePage />} />} />
      <Route path="/admin" element={<Guard pageKey="admin_masters" element={<AdminMastersPage />} />} />
      <Route path="/reports" element={<Guard pageKey="reports" element={<ReportsPage />} />} />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  </Layout>
);

export default function App() {
  return (
    <BrowserRouter>
      <ToastProvider>
        <StoreProvider>
          <AppRoutes />
        </StoreProvider>
      </ToastProvider>
    </BrowserRouter>
  );
}
