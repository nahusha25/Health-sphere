import React, { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { CheckCircle2, GitBranch, RefreshCw } from 'lucide-react';
import { useStore } from '../context/StoreContext';
import { apiService, logAudit } from '../services/api';
import { Button, Card, EmptyState, LoadingState, PageHeader, StatusBadge, useToast } from '../components/UI';

interface WorkflowItem {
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
}

const WORKFLOW_TYPES = ['All', 'OPD', 'IPD', 'Laboratory', 'Pharmacy', 'Billing'];

export const WorkflowsPage: React.FC = () => {
  const { state, setState, role, isFrappeMode } = useStore();
  const navigate = useNavigate();
  const toast = useToast();
  const [wfType, setWfType] = useState('All');
  const [search, setSearch] = useState('');
  const [items, setItems] = useState<WorkflowItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [acting, setActing] = useState<string | null>(null);

  const loadWorkflows = useCallback(async () => {
    if (!isFrappeMode) return;
    setLoading(true);
    try {
      const res = await apiService.fetchWorkflowQueue(wfType === 'All' ? undefined : wfType);
      setItems(res.items || []);
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Failed to load workflow queue');
    } finally {
      setLoading(false);
    }
  }, [isFrappeMode, wfType, toast]);

  useEffect(() => {
    loadWorkflows();
  }, [loadWorkflows]);

  // Demo mode fallback queue derived from StoreContext
  const demoItems: WorkflowItem[] = [
    ...state.appointments
      .filter((a) => a.status === 'Open' || a.status === 'Checked In')
      .map((a) => ({
        id: `Patient Appointment::${a.id}`,
        doctype: 'Patient Appointment',
        name: a.id,
        workflow_type: 'OPD',
        department: a.department,
        patient: a.patientId,
        patient_name: a.patientName,
        assigned_to: a.doctor,
        status: a.status,
        date: a.date,
        next_actions: a.status === 'Open' ? ['Check In'] : ['Complete Visit'],
      })),
    ...state.labs
      .filter((l) => l.status !== 'Signed')
      .map((l) => ({
        id: `Lab Test::${l.id}`,
        doctype: 'Lab Test',
        name: l.id,
        workflow_type: 'Laboratory',
        department: 'Laboratory',
        patient: l.patientId,
        patient_name: `${l.patientName} — ${l.template}`,
        assigned_to: l.orderedBy,
        status: l.status,
        date: l.date,
        next_actions: ['Enter Result'],
      })),
    ...state.invoices
      .filter((i) => i.status !== 'Paid')
      .map((i) => ({
        id: `Sales Invoice::${i.id}`,
        doctype: 'Sales Invoice',
        name: i.id,
        workflow_type: 'Billing',
        department: 'Accounts & Billing',
        patient: i.patientId,
        patient_name: `${i.patientName} (Due: INR ${Math.max(i.total - i.paid, 0).toLocaleString()})`,
        assigned_to: 'Billing Desk',
        status: i.status,
        date: i.date,
        next_actions: ['Record Full Payment'],
      })),
  ];

  const activeItems = (isFrappeMode ? items : demoItems).filter((item) => {
    const matchType = wfType === 'All' || item.workflow_type === wfType;
    const q = search.toLowerCase();
    const matchSearch =
      !q ||
      item.patient_name.toLowerCase().includes(q) ||
      item.name.toLowerCase().includes(q) ||
      item.department.toLowerCase().includes(q) ||
      item.assigned_to.toLowerCase().includes(q);
    return matchType && matchSearch;
  });

  const handleAction = async (item: WorkflowItem, action: string) => {
    if (action === 'Assign Bed') {
      navigate('/beds');
      return;
    }
    if (action === 'Enter Result') {
      navigate('/lab');
      return;
    }

    if (isFrappeMode) {
      setActing(item.id);
      try {
        await apiService.executeWorkflowAction(item.doctype, item.name, action);
        toast(`${action} completed for ${item.name}`);
        loadWorkflows();
      } catch (err) {
        toast(err instanceof Error ? err.message : 'Action failed');
      } finally {
        setActing(null);
      }
      return;
    }

    if (item.doctype === 'Patient Appointment') {
      const nextStatus = action === 'Check In' ? 'Checked In' : 'Completed';
      setState((prev) => ({
        ...prev,
        appointments: prev.appointments.map((a) => (a.id === item.name ? { ...a, status: nextStatus } : a)),
      }));
    } else if (item.doctype === 'Sales Invoice' && action === 'Record Full Payment') {
      setState((prev) => ({
        ...prev,
        invoices: prev.invoices.map((i) => (i.id === item.name ? { ...i, paid: i.total, status: 'Paid' } : i)),
      }));
    }
    logAudit(role, action, item.doctype, item.name);
    toast(`${action} completed`);
  };

  return (
    <div className="space-y-5">
      <PageHeader
        title="Workflow & Pending Tasks"
        help="Centralized hospital task queue with live backend state transitions"
        search={search}
        onSearch={setSearch}
        searchPlaceholder="Filter by patient, department, ID..."
        actionLabel={isFrappeMode ? 'Refresh Queue' : undefined}
        onAction={isFrappeMode ? loadWorkflows : undefined}
      />

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-1.5">
          {WORKFLOW_TYPES.map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => setWfType(t)}
              className={`px-3.5 py-1.5 rounded-xl text-xs font-semibold border cursor-pointer transition-colors ${
                wfType === t
                  ? 'bg-[var(--hs-secondary)] text-white border-[var(--hs-secondary)]'
                  : 'bg-[var(--hs-surface)] text-[var(--hs-text-muted)] border-[var(--hs-border)] hover:bg-[var(--hs-surface-subtle)]'
              }`}
            >
              {t}
            </button>
          ))}
        </div>
        <div className="text-xs font-semibold text-[var(--hs-text-muted)] flex items-center gap-1.5">
          <GitBranch className="w-3.5 h-3.5 text-[var(--hs-secondary)]" />
          <span>{activeItems.length} Pending Tasks</span>
          {loading && <RefreshCw className="w-3.5 h-3.5 animate-spin text-[var(--hs-secondary)]" />}
        </div>
      </div>

      <Card className="overflow-hidden">
        {loading && items.length === 0 ? (
          <LoadingState label="Loading hospital workflow queue..." />
        ) : activeItems.length === 0 ? (
          <EmptyState title="No pending workflow tasks" description="All tasks in this category are completed." />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-[var(--hs-surface-subtle)] border-b border-[var(--hs-border)] text-xs uppercase text-[var(--hs-text-muted)]">
                <tr>
                  <th className="px-4 py-3 font-semibold">Workflow / ID</th>
                  <th className="px-4 py-3 font-semibold">Patient / Subject</th>
                  <th className="px-4 py-3 font-semibold">Department</th>
                  <th className="px-4 py-3 font-semibold">Assigned To</th>
                  <th className="px-4 py-3 font-semibold">Status</th>
                  <th className="px-4 py-3 font-semibold text-right">Next Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--hs-border)]">
                {activeItems.map((item) => (
                  <tr key={item.id} className="hover:bg-[var(--hs-surface-subtle)]/60">
                    <td className="px-4 py-3">
                      <div className="font-semibold text-[var(--hs-text)]">{item.workflow_type}</div>
                      <div className="text-xs text-[var(--hs-text-muted)]">{item.doctype} · {item.name}</div>
                    </td>
                    <td className="px-4 py-3">
                      {item.patient ? (
                        <button
                          type="button"
                          onClick={() => navigate(`/patients/${item.patient}`)}
                          className="font-semibold text-[var(--hs-secondary)] hover:underline text-left cursor-pointer"
                        >
                          {item.patient_name}
                        </button>
                      ) : (
                        <span className="font-semibold">{item.patient_name}</span>
                      )}
                      <div className="text-xs text-[var(--hs-text-muted)]">{item.date || '—'}</div>
                    </td>
                    <td className="px-4 py-3 text-xs font-medium">{item.department}</td>
                    <td className="px-4 py-3 text-xs text-[var(--hs-text-muted)]">{item.assigned_to}</td>
                    <td className="px-4 py-3">
                      <StatusBadge label={item.status} />
                    </td>
                    <td className="px-4 py-3 text-right">
                      <div className="inline-flex flex-wrap gap-1.5 justify-end">
                        {item.next_actions.map((act) => (
                          <Button
                            key={act}
                            variant="primary"
                            size="sm"
                            disabled={acting === item.id}
                            onClick={() => handleAction(item, act)}
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            {acting === item.id ? 'Processing...' : act}
                          </Button>
                        ))}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </div>
  );
};
