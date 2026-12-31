import React, { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Activity,
  AlertTriangle,
  BedDouble,
  Bell,
  CalendarClock,
  CheckCircle2,
  CreditCard,
  Filter,
  FlaskConical,
  HeartPulse,
  IndianRupee,
  Pill,
  RefreshCw,
  ShieldCheck,
  Siren,
  Stethoscope,
  UserCheck,
  Users,
} from 'lucide-react';
import { useStore } from '../context/StoreContext';
import { apiService, DashboardPayload, getAuditLogs, uiRoleToFrappeRole } from '../services/api';
import { Button, Card, EmptyState, LoadingState, StatusBadge, useToast } from '../components/UI';
import { Role } from '../types';

interface KpiItem {
  label: string;
  value: string | number;
  sub: string;
  icon: React.FC<{ className?: string }>;
  iconBg: string;
  wave?: string;
  isDonut?: boolean;
  path: string;
}

const SparkWave: React.FC<{ color: string }> = ({ color }) => (
  <svg viewBox="0 0 120 42" className="w-24 h-10 shrink-0 opacity-75" aria-hidden="true">
    <path d="M0,34 C20,34 25,18 45,22 C65,26 75,10 95,14 C108,17 114,8 120,6 L120,42 L0,42 Z" fill={color} fillOpacity="0.16" />
    <path d="M0,34 C20,34 25,18 45,22 C65,26 75,10 95,14 C108,17 114,8 120,6" fill="none" stroke={color} strokeWidth="2" strokeLinecap="round" />
  </svg>
);

const DonutRing: React.FC<{ pct: number }> = ({ pct }) => {
  const r = 20;
  const c = 2 * Math.PI * r;
  const dash = (Math.min(Math.max(pct, 0), 100) / 100) * c;
  return (
    <svg viewBox="0 0 52 52" className="w-13 h-13 shrink-0 -rotate-90" aria-hidden="true">
      <circle cx="26" cy="26" r={r} fill="none" stroke="#E3EAED" strokeWidth="6" />
      <circle cx="26" cy="26" r={r} fill="none" stroke="#087F8C" strokeWidth="6" strokeDasharray={`${dash} ${c}`} strokeLinecap="round" />
    </svg>
  );
};

export const RoleHomePage: React.FC = () => {
  const { role, state, setState, isFrappeMode } = useStore();
  const navigate = useNavigate();
  const toast = useToast();

  const today = new Date().toISOString().slice(0, 10);
  const thirtyDaysAgo = new Date(Date.now() - 30 * 86400000).toISOString().slice(0, 10);
  const [fromDate, setFromDate] = useState(thirtyDaysAgo);
  const [toDate, setToDate] = useState(today);
  const [deptFilter, setDeptFilter] = useState('');
  const [liveDash, setLiveDash] = useState<DashboardPayload | null>(null);
  const [loading, setLoading] = useState(false);

  const loadLiveDashboard = useCallback(async () => {
    if (!isFrappeMode) return;
    setLoading(true);
    try {
      const data = await apiService.fetchDashboard({
        role: uiRoleToFrappeRole(role),
        from_date: fromDate,
        to_date: toDate,
        department: deptFilter || undefined,
      });
      setLiveDash(data);
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Failed to load dashboard');
    } finally {
      setLoading(false);
    }
  }, [isFrappeMode, role, fromDate, toDate, deptFilter, toast]);

  useEffect(() => {
    loadLiveDashboard();
  }, [loadLiveDashboard]);

  // Compute unified metrics (live Frappe data when connected, Demo Store otherwise)
  const filteredAppts = state.appointments.filter(
    (a) =>
      (!deptFilter || a.department === deptFilter) &&
      (!fromDate || a.date >= fromDate) &&
      (!toDate || a.date <= toDate)
  );
  const occupiedDemo = state.beds.filter((b) => b.status === 'Occupied').length;
  const vacantDemo = state.beds.filter((b) => b.status === 'Vacant').length;
  const occPctDemo = Math.round((occupiedDemo / Math.max(state.beds.length, 1)) * 1000) / 10;

  const kpis = liveDash?.kpis ?? {
    total_patients: state.patients.length,
    todays_registrations: state.patients.filter((p) => p.registeredAt === today).length,
    todays_appointments: filteredAppts.length,
    opd_waiting: filteredAppts.filter((a) => a.status === 'Open' || a.status === 'Checked In').length,
    checked_in: filteredAppts.filter((a) => a.status === 'Checked In').length,
    completed_today: filteredAppts.filter((a) => a.status === 'Completed').length,
    cancelled_today: filteredAppts.filter((a) => a.status === 'Cancelled').length,
    active_admissions: occupiedDemo,
    pending_discharges: 0,
    pending_labs: state.labs.filter((l) => l.status !== 'Signed').length,
    submitted_labs: state.labs.filter((l) => l.status === 'Signed').length,
    samples_to_collect: state.labs.filter((l) => !l.sampleCollected).length,
    emergency_cases: state.emergencies.filter((e) => e.status !== 'Discharged').length,
    active_insurance: state.claims.length,
    pending_claims: state.claims.filter((c) => c.status !== 'Settled' && c.status !== 'Approved').length,
    total_beds: state.beds.length,
    occupied_beds: occupiedDemo,
    vacant_beds: vacantDemo,
    occupancy_pct: occPctDemo,
    revenue_today: state.invoices.filter((i) => i.date === today).reduce((s, i) => s + i.paid, 0),
    monthly_revenue: state.invoices.reduce((s, i) => s + i.paid, 0),
    outstanding_amount: state.invoices.reduce((s, i) => s + Math.max(i.total - i.paid, 0), 0),
    pending_invoices: state.invoices.filter((i) => i.status !== 'Paid').length,
    paid_invoices: state.invoices.filter((i) => i.status === 'Paid').length,
  };

  const departments = liveDash?.departments ?? state.departments;
  const deptStats = liveDash?.dept_stats ?? state.departments.map((d) => ({
    department: d,
    total: state.appointments.filter((a) => a.department === d).length,
  }));

  const opdQueue = liveDash?.opd_queue ?? filteredAppts.map((a) => ({
    name: a.id,
    patient: a.patientId,
    patient_name: a.patientName,
    practitioner: a.doctor,
    practitioner_name: a.doctor,
    department: a.department,
    appointment_date: a.date,
    appointment_time: a.time,
    status: a.status,
    appointment_type: a.type,
  }));

  const needsAttention = liveDash?.needs_attention ?? [
    ...state.labs.filter((l) => l.status !== 'Signed').slice(0, 3).map((l) => ({
      type: 'Pending Lab',
      title: `${l.template} (${l.patientName})`,
      doctype: 'Lab Test',
      name: l.id,
    })),
    ...state.emergencies.filter((e) => e.priority === 'Critical' && e.status !== 'Discharged').slice(0, 2).map((e) => ({
      type: 'Critical Triage',
      title: `${e.patientName} — ${e.complaint}`,
      doctype: 'Emergency Record',
      name: e.id,
    })),
  ];

  // Role-specific KPI sets
  const allKpis: Record<Role, KpiItem[]> = {
    Admin: [
      { label: 'Active Patients', value: kpis.total_patients, sub: `+${kpis.todays_registrations} Today`, icon: Users, iconBg: 'bg-[#EAF2FB] text-[#3679C9]', wave: '#3679C9', path: '/patients' },
      { label: "Today's OPD", value: kpis.todays_appointments, sub: `${kpis.opd_waiting} Waiting · ${kpis.completed_today} Done`, icon: CalendarClock, iconBg: 'bg-[#E8F5EE] text-[#16865B]', wave: '#16865B', path: '/appointments' },
      { label: 'Bed Occupancy', value: `${kpis.occupancy_pct}%`, sub: `${kpis.occupied_beds}/${kpis.total_beds} Beds (${kpis.vacant_beds} Free)`, icon: BedDouble, iconBg: 'bg-[#E0F2FE] text-[#0284C7]', isDonut: true, path: '/beds' },
      { label: 'Pending Labs', value: kpis.pending_labs, sub: `${kpis.samples_to_collect} Samples to Collect`, icon: FlaskConical, iconBg: 'bg-[#F3EEFD] text-[#7C3AED]', wave: '#7C3AED', path: '/lab' },
      { label: 'Emergency Active', value: kpis.emergency_cases, sub: `${kpis.pending_discharges} Pending Discharges`, icon: Siren, iconBg: 'bg-[#FCECEC] text-[#D94B4B]', wave: '#D94B4B', path: '/emergency' },
      { label: 'Period Revenue', value: `INR ${kpis.monthly_revenue.toLocaleString()}`, sub: `Outstanding: INR ${kpis.outstanding_amount.toLocaleString()}`, icon: IndianRupee, iconBg: 'bg-[#EAF4F5] text-[#087F8C]', wave: '#087F8C', path: '/billing' },
    ],
    Doctor: [
      { label: 'OPD Queue', value: kpis.opd_waiting, sub: `${kpis.checked_in} Checked In · ${kpis.todays_appointments} Today`, icon: Stethoscope, iconBg: 'bg-[#EAF4F5] text-[#087F8C]', wave: '#087F8C', path: '/appointments' },
      { label: 'Active Inpatients', value: kpis.active_admissions, sub: `${kpis.pending_discharges} Discharge Scheduled`, icon: BedDouble, iconBg: 'bg-[#E0F2FE] text-[#0284C7]', wave: '#0284C7', path: '/beds' },
      { label: 'Lab Reviews', value: kpis.submitted_labs, sub: `${kpis.pending_labs} Pending Results`, icon: FlaskConical, iconBg: 'bg-[#F3EEFD] text-[#7C3AED]', wave: '#7C3AED', path: '/lab' },
      { label: 'Emergency Cases', value: kpis.emergency_cases, sub: 'Active Triage Board', icon: Siren, iconBg: 'bg-[#FCECEC] text-[#D94B4B]', wave: '#D94B4B', path: '/emergency' },
    ],
    Nurse: [
      { label: 'Bed Occupancy', value: `${kpis.occupancy_pct}%`, sub: `${kpis.occupied_beds} Occupied · ${kpis.vacant_beds} Vacant`, icon: BedDouble, iconBg: 'bg-[#E0F2FE] text-[#0284C7]', isDonut: true, path: '/beds' },
      { label: 'OPD Triage Queue', value: kpis.opd_waiting, sub: `${kpis.checked_in} Checked In`, icon: HeartPulse, iconBg: 'bg-[#EAF4F5] text-[#087F8C]', wave: '#087F8C', path: '/vitals' },
      { label: 'Samples to Collect', value: kpis.samples_to_collect, sub: 'Pending Sample Collection', icon: FlaskConical, iconBg: 'bg-[#FDF5E7] text-[#D99121]', wave: '#D99121', path: '/inpatient-care' },
      { label: 'Emergency Triage', value: kpis.emergency_cases, sub: 'Active Emergency Cases', icon: Siren, iconBg: 'bg-[#FCECEC] text-[#D94B4B]', wave: '#D94B4B', path: '/emergency' },
    ],
    Lab: [
      { label: 'Pending Lab Tests', value: kpis.pending_labs, sub: 'Awaiting Entry / Approval', icon: FlaskConical, iconBg: 'bg-[#FDF5E7] text-[#D99121]', wave: '#D99121', path: '/lab' },
      { label: 'Samples to Collect', value: kpis.samples_to_collect, sub: 'Pending Collection', icon: Activity, iconBg: 'bg-[#EAF2FB] text-[#3679C9]', wave: '#3679C9', path: '/lab' },
      { label: 'Signed Reports', value: kpis.submitted_labs, sub: 'Completed & Verified', icon: CheckCircle2, iconBg: 'bg-[#E8F5EE] text-[#16865B]', wave: '#16865B', path: '/lab' },
      { label: 'Active Patients', value: kpis.total_patients, sub: 'Registered Directory', icon: Users, iconBg: 'bg-[#EAF4F5] text-[#087F8C]', wave: '#087F8C', path: '/patients' },
    ],
    Pharmacist: [
      { label: 'Med Orders', value: state.medRounds.filter((m) => m.status === 'Due').length, sub: 'Due / Active Medication Orders', icon: Pill, iconBg: 'bg-[#EAF4F5] text-[#087F8C]', wave: '#087F8C', path: '/pharmacy' },
      { label: 'Low Stock Items', value: state.medicines.filter((m) => m.stock <= m.reorderLevel).length, sub: 'At or Below Reorder Level', icon: AlertTriangle, iconBg: 'bg-[#FCECEC] text-[#D94B4B]', wave: '#D94B4B', path: '/pharmacy' },
      { label: 'Active Inpatients', value: kpis.active_admissions, sub: 'Ward Medication Coverage', icon: BedDouble, iconBg: 'bg-[#E0F2FE] text-[#0284C7]', wave: '#0284C7', path: '/pharmacy' },
    ],
    Accounts: [
      { label: "Today's Revenue", value: `INR ${kpis.revenue_today.toLocaleString()}`, sub: `Period: INR ${kpis.monthly_revenue.toLocaleString()}`, icon: IndianRupee, iconBg: 'bg-[#E8F5EE] text-[#16865B]', wave: '#16865B', path: '/billing' },
      { label: 'Outstanding Balance', value: `INR ${kpis.outstanding_amount.toLocaleString()}`, sub: `${kpis.pending_invoices} Unpaid Invoices`, icon: CreditCard, iconBg: 'bg-[#FDF5E7] text-[#D99121]', wave: '#D99121', path: '/billing' },
      { label: 'Paid Invoices', value: kpis.paid_invoices, sub: 'Settled Bills', icon: CheckCircle2, iconBg: 'bg-[#EAF4F5] text-[#087F8C]', wave: '#087F8C', path: '/billing' },
      { label: 'Pending Claims', value: kpis.pending_claims, sub: `${kpis.active_insurance} Active Policies`, icon: ShieldCheck, iconBg: 'bg-[#EAF2FB] text-[#3679C9]', wave: '#3679C9', path: '/insurance' },
    ],
    Patient: [],
  };

  const kpiList = allKpis[role] || allKpis.Admin;

  const quickCheckIn = async (id: string) => {
    if (isFrappeMode) {
      try {
        await apiService.checkInAppointment(id);
        toast('Patient checked in');
        loadLiveDashboard();
      } catch (err) {
        toast(err instanceof Error ? err.message : 'Check-in failed');
      }
      return;
    }
    setState((prev) => ({
      ...prev,
      appointments: prev.appointments.map((a) => (a.id === id ? { ...a, status: 'Checked In' } : a)),
    }));
    toast('Patient checked in');
  };

  const auditItems = getAuditLogs();
  const maxDeptTotal = Math.max(1, ...deptStats.map((d) => d.total || 0));

  return (
    <div className="space-y-5">
      {/* Top Title + Role-Authorized Action Strip */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-2xl font-bold text-[var(--hs-text)] tracking-tight">Health Sphere</h1>
            <StatusBadge label={isFrappeMode ? 'Live Frappe' : 'Demo Mode'} tone={isFrappeMode ? 'success' : 'info'} />
          </div>
          <p className="text-sm text-[var(--hs-text-muted)]">
            {role} Operations Command Center · {isFrappeMode ? liveDash?.user || 'Connected' : 'Local Sample Workspace'}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {['Admin', 'Doctor', 'Nurse'].includes(role) && (
            <Button variant="secondary" size="sm" onClick={() => navigate('/patients')}>+ Patient</Button>
          )}
          {['Admin', 'Doctor', 'Nurse'].includes(role) && (
            <Button variant="secondary" size="sm" onClick={() => navigate('/appointments')}>+ Appointment</Button>
          )}
          {role === 'Accounts' && (
            <Button variant="secondary" size="sm" onClick={() => navigate('/billing')}>Open Billing</Button>
          )}
          <Button variant="primary" size="sm" onClick={() => (isFrappeMode ? loadLiveDashboard() : toast('Dashboard refreshed'))}>
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} /> Refresh
          </Button>
        </div>
      </div>

      {/* Hero Banner */}
      <div className="relative overflow-hidden rounded-2xl bg-gradient-to-r from-[#123B46] via-[#0B5C68] to-[#087F8C] text-white p-5 sm:p-6 shadow-sm">
        <div className="relative z-10 flex flex-col md:flex-row md:items-center md:justify-between gap-4">
          <div>
            <h2 className="text-lg sm:text-xl font-bold tracking-tight">{role} Dashboard</h2>
            <p className="text-xs sm:text-sm text-[#EAF4F5]/90 mt-1">
              {liveDash ? `Active Frappe Role: ${liveDash.active_role}` : 'Unified Hospital Operations'} · {fromDate} to {toDate}
            </p>
            <div className="inline-flex items-center gap-2 mt-3 px-3 py-1 rounded-full bg-white/15 text-xs font-medium text-[#EAF4F5]">
              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-300" aria-hidden="true" />
              <span>
                {needsAttention.length > 0
                  ? `${needsAttention.length} operational item(s) need attention`
                  : 'All hospital queues are up to date'}
              </span>
            </div>
          </div>
          <div className="flex flex-wrap gap-2.5">
            {['Admin', 'Doctor', 'Nurse'].includes(role) && (
              <button
                type="button"
                onClick={() => navigate('/vitals')}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white/15 hover:bg-white/25 border border-white/25 text-xs font-semibold text-white cursor-pointer"
              >
                <HeartPulse className="w-4 h-4" /> Record Vitals
              </button>
            )}
            {['Admin', 'Doctor'].includes(role) && (
              <button
                type="button"
                onClick={() => navigate('/consultations')}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white/15 hover:bg-white/25 border border-white/25 text-xs font-semibold text-white cursor-pointer"
              >
                <Stethoscope className="w-4 h-4" /> Consultations
              </button>
            )}
            {role === 'Lab' && (
              <button
                type="button"
                onClick={() => navigate('/lab')}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white text-[#123B46] hover:bg-[#EAF4F5] text-xs font-semibold cursor-pointer"
              >
                <FlaskConical className="w-4 h-4" /> Open Lab Queue
              </button>
            )}
            {role === 'Pharmacist' && (
              <button
                type="button"
                onClick={() => navigate('/pharmacy')}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white text-[#123B46] hover:bg-[#EAF4F5] text-xs font-semibold cursor-pointer"
              >
                <Pill className="w-4 h-4" /> Open Pharmacy
              </button>
            )}
            {['Admin', 'Doctor', 'Nurse', 'Accounts'].includes(role) && (
              <button
                type="button"
                onClick={() => navigate(role === 'Accounts' ? '/reports' : '/patients')}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white text-[#123B46] hover:bg-[#EAF4F5] text-xs font-semibold cursor-pointer"
              >
                <UserCheck className="w-4 h-4" /> {role === 'Accounts' ? 'Financial Reports' : 'Patient Directory'}
              </button>
            )}
          </div>
        </div>
        <svg viewBox="0 0 600 80" className="absolute right-4 top-1/2 -translate-y-1/2 w-80 opacity-20 pointer-events-none hidden lg:block" aria-hidden="true">
          <path d="M0,45 L120,45 L145,20 L165,68 L185,12 L205,60 L225,45 L360,45 L385,24 L405,62 L425,18 L445,55 L465,45 L600,45" fill="none" stroke="#EAF4F5" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </div>

      {/* Filter Bar */}
      <div className="flex flex-wrap items-center gap-2.5">
        <input type="date" value={fromDate} onChange={(e) => setFromDate(e.target.value)} aria-label="From date" className="px-3 py-2 text-xs font-medium bg-[var(--hs-surface)] border border-[var(--hs-border)] rounded-lg text-[var(--hs-text)]" />
        <input type="date" value={toDate} onChange={(e) => setToDate(e.target.value)} aria-label="To date" className="px-3 py-2 text-xs font-medium bg-[var(--hs-surface)] border border-[var(--hs-border)] rounded-lg text-[var(--hs-text)]" />
        {['Admin', 'Doctor', 'Nurse'].includes(role) && (
          <select value={deptFilter} onChange={(e) => setDeptFilter(e.target.value)} aria-label="Department filter" className="px-3 py-2 text-xs font-medium bg-[var(--hs-surface)] border border-[var(--hs-border)] rounded-lg text-[var(--hs-text)]">
            <option value="">All Departments</option>
            {departments.map((d) => <option key={d} value={d}>{d}</option>)}
          </select>
        )}
        <Button variant="primary" size="sm" onClick={() => (isFrappeMode ? loadLiveDashboard() : toast('Filters applied'))}>
          <Filter className="w-3.5 h-3.5" /> Apply Filters
        </Button>
      </div>

      {loading && !liveDash ? (
        <LoadingState label="Loading live hospital metrics..." />
      ) : (
        <>
          {/* Role-Specific KPI Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {kpiList.map((k) => {
              const Icon = k.icon;
              return (
                <button
                  key={k.label}
                  type="button"
                  onClick={() => navigate(k.path)}
                  className="text-left bg-[var(--hs-surface)] border border-[var(--hs-border)] rounded-xl p-4 shadow-[0_1px_4px_rgba(18,59,70,0.05)] hover:border-[var(--hs-secondary)] transition-colors flex items-center justify-between gap-3 cursor-pointer"
                >
                  <div className="flex items-start gap-3">
                    <div className={`w-11 h-11 rounded-xl flex items-center justify-center shrink-0 ${k.iconBg}`}>
                      <Icon className="w-5 h-5" aria-hidden="true" />
                    </div>
                    <div>
                      <div className="text-xs font-semibold text-[var(--hs-text-muted)]">{k.label}</div>
                      <div className="text-2xl font-bold text-[var(--hs-text)] mt-0.5">{k.value}</div>
                      <div className="text-xs font-medium text-[var(--hs-text-muted)] mt-0.5">{k.sub}</div>
                    </div>
                  </div>
                  {k.isDonut ? <DonutRing pct={kpis.occupancy_pct} /> : <SparkWave color={k.wave || '#087F8C'} />}
                </button>
              );
            })}
          </div>

          {/* Role-Tailored Operational Queues & Insights */}
          <div className="grid grid-cols-1 lg:grid-cols-5 gap-5">
            {/* Left 3 cols: OPD Queue (Admin/Doctor/Nurse) or Department Load / Role Queue */}
            <Card className="lg:col-span-3 overflow-hidden">
              <div className="bg-[#123B46] text-white px-4 py-3 flex items-center justify-between">
                <div className="flex items-center gap-2 text-sm font-semibold">
                  <Activity className="w-4 h-4 text-[#EAF4F5]" aria-hidden="true" />
                  <span>
                    {['Admin', 'Doctor', 'Nurse'].includes(role)
                      ? 'OPD & Appointment Queue'
                      : role === 'Accounts'
                        ? 'Department Volume Overview'
                        : 'Operational Worklist'}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => navigate(role === 'Accounts' ? '/billing' : role === 'Lab' ? '/lab' : role === 'Pharmacist' ? '/pharmacy' : '/appointments')}
                  className="px-2.5 py-1 rounded-lg bg-white/15 hover:bg-white/25 text-xs font-medium cursor-pointer"
                >
                  Open Module &rarr;
                </button>
              </div>
              <div className="p-4 space-y-4">
                {['Admin', 'Doctor', 'Nurse'].includes(role) ? (
                  opdQueue.length === 0 ? (
                    <EmptyState title="No appointments in range" description="Adjust date or department filters to view appointments." />
                  ) : (
                    <div className="divide-y divide-[var(--hs-border)]">
                      {opdQueue.slice(0, 6).map((a) => (
                        <div key={a.name} className="py-2.5 flex items-center justify-between gap-3 text-xs">
                          <div className="min-w-0">
                            <button
                              type="button"
                              onClick={() => navigate(`/patients/${a.patient}`)}
                              className="font-semibold text-sm text-[var(--hs-text)] hover:text-[var(--hs-secondary)] cursor-pointer truncate block"
                            >
                              {a.patient_name || a.patient}
                            </button>
                            <div className="text-[var(--hs-text-muted)] truncate">
                              {a.appointment_date} {a.appointment_time || ''} · {a.practitioner_name || a.practitioner} ({a.department || 'General'})
                            </div>
                          </div>
                          <div className="flex items-center gap-2 shrink-0">
                            <StatusBadge label={a.status} />
                            {['Open', 'Scheduled', 'Confirmed'].includes(a.status) && (
                              <Button variant="ghost" size="sm" onClick={() => quickCheckIn(a.name)}>
                                Check In
                              </Button>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  )
                ) : (
                  <div className="space-y-2.5">
                    {deptStats.length === 0 ? (
                      <EmptyState title="No department activity" description="No activity recorded for the selected period." />
                    ) : (
                      deptStats.map((d) => (
                        <div key={d.department || 'General'} className="space-y-1">
                          <div className="flex justify-between text-xs font-medium">
                            <span>{d.department || 'General'}</span>
                            <span className="text-[var(--hs-text-muted)]">{d.total} visits</span>
                          </div>
                          <div className="h-2 rounded-full bg-[var(--hs-surface-subtle)] overflow-hidden">
                            <div
                              className="h-full rounded-full bg-[var(--hs-secondary)]"
                              style={{ width: `${Math.round(((d.total || 0) / maxDeptTotal) * 100)}%` }}
                            />
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                )}
              </div>
            </Card>

            {/* Right 2 cols: Needs Attention & Recent Activities */}
            <Card className="lg:col-span-2 overflow-hidden">
              <div className="bg-[#123B46] text-white px-4 py-3 flex items-center justify-between">
                <div className="flex items-center gap-2 text-sm font-semibold">
                  <Bell className="w-4 h-4 text-[#EAF4F5]" aria-hidden="true" />
                  <span>Needs Attention &amp; Activity</span>
                </div>
                {role === 'Admin' && (
                  <button type="button" onClick={() => navigate('/admin')} className="px-2.5 py-1 rounded-lg bg-white/15 hover:bg-white/25 text-xs font-medium cursor-pointer">
                    Setup &rarr;
                  </button>
                )}
              </div>
              <div className="divide-y divide-[var(--hs-border)]">
                {needsAttention.map((item) => (
                  <button
                    key={`${item.doctype}-${item.name}`}
                    type="button"
                    onClick={() =>
                      navigate(
                        item.doctype === 'Lab Test'
                          ? '/lab'
                          : item.doctype === 'Inpatient Record'
                            ? '/beds'
                            : item.doctype === 'Emergency Record'
                              ? '/emergency'
                              : '/'
                      )
                    }
                    className="w-full text-left px-4 py-3 flex items-center justify-between gap-2 text-xs hover:bg-[var(--hs-surface-subtle)] cursor-pointer"
                  >
                    <div className="min-w-0">
                      <div className="font-semibold text-[var(--hs-text)] truncate">{item.title}</div>
                      <div className="text-[var(--hs-text-muted)]">{item.doctype} · {item.name}</div>
                    </div>
                    <StatusBadge label={item.type} tone="warning" />
                  </button>
                ))}
                {auditItems.slice(0, 3).map((a) => (
                  <div key={a.id} className="px-4 py-3 flex items-center justify-between gap-2 text-xs">
                    <div className="min-w-0">
                      <div className="font-medium text-[var(--hs-text)] truncate">{a.action}: {a.doctype} ({a.recordId})</div>
                      <div className="text-[var(--hs-text-muted)]">{a.actor}</div>
                    </div>
                    <span className="text-[var(--hs-text-muted)] shrink-0">{a.timestamp.slice(11)}</span>
                  </div>
                ))}
                {needsAttention.length === 0 && auditItems.length === 0 && (
                  <EmptyState title="All caught up" description="No pending attention items." />
                )}
              </div>
            </Card>
          </div>
        </>
      )}
    </div>
  );
};
