import React, { useCallback, useEffect, useState } from 'react';
import { ShieldCheck } from 'lucide-react';
import { useStore } from '../context/StoreContext';
import { apiService, getAuditLogs } from '../services/api';
import { Button, Card, EmptyState, LoadingState, PageHeader, StatusBadge, useToast } from '../components/UI';

export const AdminMastersPage: React.FC = () => {
  const { state, isFrappeMode } = useStore();
  const toast = useToast();
  const [tab, setTab] = useState<'departments' | 'practitioners' | 'units' | 'security' | 'audit'>('departments');
  const [security, setSecurity] = useState<Record<string, unknown> | null>(null);
  const [loadingSec, setLoadingSec] = useState(false);
  const auditLogs = getAuditLogs();

  const loadSecurity = useCallback(async () => {
    if (!isFrappeMode) return;
    setLoadingSec(true);
    try {
      const res = await apiService.fetchSecurityMatrix();
      setSecurity(res);
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Unable to load security matrix');
    } finally {
      setLoadingSec(false);
    }
  }, [isFrappeMode, toast]);

  useEffect(() => {
    if (tab === 'security') loadSecurity();
  }, [tab, loadSecurity]);

  return (
    <div className="space-y-4">
      <PageHeader title="Hospital Setup, RBAC & Audit" help="Departments, practitioners, service units, role-permission security, and audit log." />

      <div className="flex flex-wrap gap-2">
        {(['departments', 'practitioners', 'units', 'security', 'audit'] as const).map((t) => (
          <button
            key={t}
            type="button"
            onClick={() => setTab(t)}
            className={`px-3.5 py-2 rounded-xl text-xs font-semibold capitalize border cursor-pointer ${
              tab === t
                ? 'bg-[var(--hs-secondary)] text-white border-[var(--hs-secondary)]'
                : 'bg-[var(--hs-surface)] text-[var(--hs-text-muted)] border-[var(--hs-border)]'
            }`}
          >
            {t === 'units' ? 'Service Units' : t === 'security' ? 'RBAC & Security' : t === 'audit' ? 'Audit Log' : t}
          </button>
        ))}
      </div>

      {tab === 'departments' && (
        <Card className="p-5">
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3">
            {state.departments.map((d) => (
              <div key={d} className="p-3 rounded-lg border border-[var(--hs-border)] font-semibold text-sm flex justify-between items-center">
                <span>{d}</span>
                <StatusBadge label="Active" />
              </div>
            ))}
          </div>
        </Card>
      )}

      {tab === 'practitioners' && (
        <Card className="overflow-hidden">
          <table className="w-full text-sm text-left">
            <thead className="bg-[var(--hs-surface-subtle)] border-b border-[var(--hs-border)] text-xs font-semibold text-[var(--hs-text-muted)]">
              <tr><th className="px-4 py-3">Name</th><th className="px-4 py-3">Department</th><th className="px-4 py-3">Consultation Fee</th></tr>
            </thead>
            <tbody>
              {state.practitioners.map((pr) => (
                <tr key={pr.id} className="border-b border-[var(--hs-border)] last:border-0">
                  <td className="px-4 py-3 font-semibold">{pr.name}</td>
                  <td className="px-4 py-3 text-[var(--hs-text-muted)]">{pr.department}</td>
                  <td className="px-4 py-3">INR {pr.fee.toLocaleString()}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      )}

      {tab === 'units' && (
        <Card className="overflow-hidden">
          <table className="w-full text-sm text-left">
            <thead className="bg-[var(--hs-surface-subtle)] border-b border-[var(--hs-border)] text-xs font-semibold text-[var(--hs-text-muted)]">
              <tr><th className="px-4 py-3">Service Unit</th><th className="px-4 py-3">Type</th></tr>
            </thead>
            <tbody>
              {state.serviceUnits.map((su) => (
                <tr key={su.id} className="border-b border-[var(--hs-border)] last:border-0">
                  <td className="px-4 py-3 font-semibold">{su.name}</td>
                  <td className="px-4 py-3"><StatusBadge label={su.type} tone="info" /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      )}

      {tab === 'security' && (
        <Card className="p-5 space-y-4">
          {!isFrappeMode ? (
            <EmptyState title="Connect to Frappe Backend" description="Sign in as Hospital Administrator to view and reconcile live RBAC permissions." />
          ) : loadingSec ? (
            <LoadingState label="Loading RBAC security matrix..." />
          ) : security ? (
            <>
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2 text-sm font-bold">
                  <ShieldCheck className="w-4 h-4 text-[var(--hs-secondary)]" />
                  <span>Staff Role Assignments ({((security.users as unknown[]) || []).length})</span>
                </div>
                <Button
                  size="sm"
                  variant="primary"
                  onClick={async () => {
                    try {
                      await apiService.applyRbacChanges(0);
                      toast('Least-privilege RBAC matrix applied');
                      loadSecurity();
                    } catch (err) {
                      toast(err instanceof Error ? err.message : 'RBAC apply failed');
                    }
                  }}
                >
                  Reconcile RBAC Matrix
                </Button>
              </div>
              <div className="divide-y divide-[var(--hs-border)] text-xs">
                {((security.users as { name: string; full_name: string; roles: string[] }[]) || []).map((u) => (
                  <div key={u.name} className="py-2.5 flex flex-wrap justify-between items-center gap-2">
                    <div>
                      <span className="font-semibold text-sm">{u.full_name || u.name}</span>
                      <span className="text-[var(--hs-text-muted)] ml-2">({u.name})</span>
                    </div>
                    <div className="flex flex-wrap gap-1">
                      {u.roles.map((r) => <StatusBadge key={r} label={r} tone="info" />)}
                    </div>
                  </div>
                ))}
              </div>
            </>
          ) : null}
        </Card>
      )}

      {tab === 'audit' && (
        <Card className="overflow-hidden">
          {auditLogs.length === 0 ? (
            <div className="p-6 text-sm text-[var(--hs-text-muted)]">No actions recorded in this browser session yet.</div>
          ) : (
            <table className="w-full text-sm text-left">
              <thead className="bg-[var(--hs-surface-subtle)] border-b border-[var(--hs-border)] text-xs font-semibold text-[var(--hs-text-muted)]">
                <tr><th className="px-4 py-3">Time</th><th className="px-4 py-3">Actor</th><th className="px-4 py-3">Action</th><th className="px-4 py-3">DocType</th><th className="px-4 py-3">Record</th></tr>
              </thead>
              <tbody>
                {auditLogs.map((a) => (
                  <tr key={a.id} className="border-b border-[var(--hs-border)] last:border-0">
                    <td className="px-4 py-3 text-xs text-[var(--hs-text-muted)]">{a.timestamp}</td>
                    <td className="px-4 py-3 font-medium">{a.actor}</td>
                    <td className="px-4 py-3">{a.action}</td>
                    <td className="px-4 py-3 text-[var(--hs-text-muted)]">{a.doctype}</td>
                    <td className="px-4 py-3 font-semibold">{a.recordId}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </Card>
      )}
    </div>
  );
};

export const PatientPortalPage: React.FC = () => {
  const { state, isFrappeMode } = useStore();
  const toast = useToast();
  const [livePortal, setLivePortal] = useState<{
    profile: Record<string, unknown>;
    appointments: Record<string, unknown>[];
    labs: Record<string, unknown>[];
    invoices: Record<string, unknown>[];
  } | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!isFrappeMode) return;
    setLoading(true);
    apiService.fetchPatientPortal().then(setLivePortal).catch((err) => toast(err instanceof Error ? err.message : 'Unable to load portal')).finally(() => setLoading(false));
  }, [isFrappeMode, toast]);

  if (isFrappeMode && loading && !livePortal) {
    return <LoadingState label="Loading your patient portal..." />;
  }

  const demoPatient = state.patients[0];
  const profileName = isFrappeMode && livePortal ? String(livePortal.profile.patient_name || livePortal.profile.name) : demoPatient?.name || 'Patient';
  const myAppts = isFrappeMode && livePortal ? livePortal.appointments : state.appointments.filter((a) => a.patientId === demoPatient?.id);
  const myLabs = isFrappeMode && livePortal ? livePortal.labs : state.labs.filter((l) => l.patientId === demoPatient?.id && l.status === 'Signed');
  const myInvoices = isFrappeMode && livePortal ? livePortal.invoices : state.invoices.filter((i) => i.patientId === demoPatient?.id);

  return (
    <div className="space-y-5">
      <PageHeader title="Patient Self-Service Portal" help={`Welcome back, ${profileName}. View your appointments, lab reports and invoices.`} />

      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        <Card className="p-5">
          <h2 className="text-base font-bold mb-3">My Appointments</h2>
          <div className="space-y-2.5 text-sm">
            {myAppts.length === 0 ? <EmptyState title="No appointments" /> : myAppts.map((a, idx) => (
              <div key={String((a as Record<string, unknown>).name || (a as Record<string, unknown>).id || idx)} className="flex justify-between items-center p-3 rounded-lg border border-[var(--hs-border)]">
                <div>
                  <div className="font-semibold">{String((a as Record<string, unknown>).practitioner_name || (a as Record<string, unknown>).doctor || '')}</div>
                  <div className="text-xs text-[var(--hs-text-muted)]">
                    {String((a as Record<string, unknown>).appointment_date || (a as Record<string, unknown>).date || '')} {String((a as Record<string, unknown>).appointment_time || (a as Record<string, unknown>).time || '')} · {String((a as Record<string, unknown>).department || '')}
                  </div>
                </div>
                <StatusBadge label={String((a as Record<string, unknown>).status || 'Open')} />
              </div>
            ))}
          </div>
        </Card>

        <Card className="p-5">
          <h2 className="text-base font-bold mb-3">Signed Lab Reports</h2>
          <div className="space-y-2.5 text-sm">
            {myLabs.length === 0 ? <EmptyState title="No signed lab reports yet" /> : myLabs.map((l, idx) => (
              <div key={String((l as Record<string, unknown>).name || (l as Record<string, unknown>).id || idx)} className="p-3 rounded-lg border border-[var(--hs-border)] flex justify-between items-center">
                <div>
                  <div className="font-semibold">{String((l as Record<string, unknown>).template || '')}</div>
                  <div className="text-xs text-[var(--hs-text-muted)]">{String((l as Record<string, unknown>).result_date || (l as Record<string, unknown>).date || '')}</div>
                </div>
                <StatusBadge label="Signed" tone="success" />
              </div>
            ))}
          </div>
        </Card>
      </div>

      <Card className="p-5">
        <h2 className="text-base font-bold mb-3">My Invoices</h2>
        <div className="space-y-2 text-sm">
          {myInvoices.length === 0 ? <EmptyState title="No invoices" /> : myInvoices.map((i, idx) => (
            <div key={String((i as Record<string, unknown>).name || (i as Record<string, unknown>).id || idx)} className="flex justify-between items-center p-3 rounded-lg border border-[var(--hs-border)]">
              <span><strong>{String((i as Record<string, unknown>).name || (i as Record<string, unknown>).id || '')}</strong> · INR {Number((i as Record<string, unknown>).grand_total ?? (i as Record<string, unknown>).total ?? 0).toLocaleString()}</span>
              <StatusBadge label={String((i as Record<string, unknown>).status || 'Paid')} />
            </div>
          ))}
        </div>
      </Card>
    </div>
  );
};
