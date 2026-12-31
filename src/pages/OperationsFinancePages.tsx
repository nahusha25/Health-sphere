import React, { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Download, Printer } from 'lucide-react';
import { useStore } from '../context/StoreContext';
import { apiService } from '../services/api';
import { Button, Card, EmptyState, LoadingState, Modal, PageHeader, Pagination, StatusBadge, useToast } from '../components/UI';
import { InsuranceClaim, Invoice, OperationCase, RehabPlan } from '../types';

export const OperationsPage: React.FC = () => {
  const { state, setState, isFrappeMode } = useStore();
  const navigate = useNavigate();
  const toast = useToast();
  const [search, setSearch] = useState('');
  const [openAdd, setOpenAdd] = useState(false);
  const [liveRows, setLiveRows] = useState<Record<string, unknown>[]>([]);
  const [loading, setLoading] = useState(false);
  const [form, setForm] = useState({ patientName: '', procedure: '', otRoom: 'OT-1', surgeon: 'Dr. Rajesh Menon', date: new Date().toISOString().slice(0, 10), time: '10:00' });

  const loadProcedures = useCallback(async () => {
    if (!isFrappeMode) return;
    setLoading(true);
    try {
      const res = await apiService.fetchPaginated('Clinical Procedure', 1, 25, search);
      setLiveRows(res.rows || []);
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Failed to load procedures');
    } finally {
      setLoading(false);
    }
  }, [isFrappeMode, search, toast]);

  useEffect(() => {
    loadProcedures();
  }, [loadProcedures]);

  const rows = isFrappeMode
    ? liveRows.map((p) => ({
        id: String(p.name),
        patientId: String(p.patient || ''),
        patientName: String(p.patient_name || p.patient || ''),
        procedure: String(p.procedure_template || p.name),
        otRoom: String(p.practitioner || 'OT'),
        date: String(p.start_date || ''),
        time: '',
        status: String(p.status || (p.docstatus === 1 ? 'Completed' : 'Scheduled')),
      }))
    : state.operations
        .filter((o) => !search || o.patientName.toLowerCase().includes(search.toLowerCase()) || o.procedure.toLowerCase().includes(search.toLowerCase()))
        .map((o) => ({ ...o, patientId: '' }));

  const updateStatus = (id: string, status: OperationCase['status']) => {
    setState((prev) => ({ ...prev, operations: prev.operations.map((o) => (o.id === id ? { ...o, status } : o)) }));
  };

  const handleSchedule = (e: React.FormEvent) => {
    e.preventDefault();
    const rec: OperationCase = { id: `OT-${6001 + state.operations.length}`, ...form, status: 'Scheduled' };
    setState((prev) => ({ ...prev, operations: [rec, ...prev.operations] }));
    setForm({ ...form, patientName: '', procedure: '' });
    setOpenAdd(false);
  };

  return (
    <div>
      <PageHeader title="Operation Theater & Procedures" help="Schedule surgical procedures, assign OT rooms and track completion." search={search} onSearch={setSearch} actionLabel={!isFrappeMode ? '+ Schedule OT' : undefined} onAction={!isFrappeMode ? () => setOpenAdd(true) : undefined} />
      <Card className="overflow-hidden">
        {loading && rows.length === 0 ? (
          <LoadingState label="Loading procedures..." />
        ) : rows.length === 0 ? (
          <EmptyState title="No scheduled procedures" />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="bg-[var(--hs-surface-subtle)] border-b border-[var(--hs-border)] text-xs font-semibold text-[var(--hs-text-muted)]">
                <tr><th className="px-4 py-3">Case</th><th className="px-4 py-3">Patient</th><th className="px-4 py-3">Procedure</th><th className="px-4 py-3">Surgeon / OT</th><th className="px-4 py-3">Date</th><th className="px-4 py-3">Status</th><th className="px-4 py-3">Action</th></tr>
              </thead>
              <tbody>
                {rows.map((o) => (
                  <tr key={o.id} className="border-b border-[var(--hs-border)] last:border-0">
                    <td className="px-4 py-3 font-medium text-[var(--hs-text-muted)]">{o.id}</td>
                    <td className="px-4 py-3 font-semibold">
                      {o.patientId ? (
                        <button type="button" onClick={() => navigate(`/patients/${o.patientId}`)} className="text-[var(--hs-secondary)] hover:underline cursor-pointer">{o.patientName}</button>
                      ) : o.patientName}
                    </td>
                    <td className="px-4 py-3">{o.procedure}</td>
                    <td className="px-4 py-3">{o.otRoom}</td>
                    <td className="px-4 py-3 text-[var(--hs-text-muted)]">{o.date} {o.time}</td>
                    <td className="px-4 py-3"><StatusBadge label={o.status} /></td>
                    <td className="px-4 py-3">
                      {!isFrappeMode && (
                        <>
                          {o.status === 'Scheduled' && <Button size="sm" variant="primary" onClick={() => updateStatus(o.id, 'In Progress')}>Start</Button>}
                          {o.status === 'In Progress' && <Button size="sm" variant="primary" onClick={() => updateStatus(o.id, 'Completed')}>Complete</Button>}
                        </>
                      )}
                      {isFrappeMode && o.patientId && (
                        <Button size="sm" variant="ghost" onClick={() => navigate(`/patients/${o.patientId}`)}>Patient 360°</Button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
      <Modal open={openAdd} title="Schedule Operation" onClose={() => setOpenAdd(false)}>
        <form onSubmit={handleSchedule} className="space-y-3">
          <div><label className="block text-xs font-semibold text-[var(--hs-text-muted)] mb-1">Patient Name *</label><input required value={form.patientName} onChange={(e) => setForm({ ...form, patientName: e.target.value })} className="w-full px-3 py-2 text-sm border border-[var(--hs-border)] rounded-lg bg-[var(--hs-surface)]" /></div>
          <div><label className="block text-xs font-semibold text-[var(--hs-text-muted)] mb-1">Procedure *</label><input required value={form.procedure} onChange={(e) => setForm({ ...form, procedure: e.target.value })} className="w-full px-3 py-2 text-sm border border-[var(--hs-border)] rounded-lg bg-[var(--hs-surface)]" /></div>
          <div className="grid grid-cols-2 gap-3">
            <div><label className="block text-xs font-semibold text-[var(--hs-text-muted)] mb-1">OT Room</label><select value={form.otRoom} onChange={(e) => setForm({ ...form, otRoom: e.target.value })} className="w-full px-3 py-2 text-sm border border-[var(--hs-border)] rounded-lg bg-[var(--hs-surface)]"><option>OT-1</option><option>OT-2</option></select></div>
            <div><label className="block text-xs font-semibold text-[var(--hs-text-muted)] mb-1">Surgeon</label><input value={form.surgeon} onChange={(e) => setForm({ ...form, surgeon: e.target.value })} className="w-full px-3 py-2 text-sm border border-[var(--hs-border)] rounded-lg bg-[var(--hs-surface)]" /></div>
          </div>
          <div className="flex justify-end pt-2"><Button type="submit" variant="primary">Schedule</Button></div>
        </form>
      </Modal>
    </div>
  );
};

export const RehabPage: React.FC = () => {
  const { state, setState, isFrappeMode } = useStore();
  const navigate = useNavigate();
  const toast = useToast();
  const [search, setSearch] = useState('');
  const [openAdd, setOpenAdd] = useState(false);
  const [livePlans, setLivePlans] = useState<Record<string, unknown>[]>([]);
  const [loading, setLoading] = useState(false);
  const [form, setForm] = useState({ patientName: '', therapyType: 'Physiotherapy', therapist: 'Dr. Kavita Rao', totalSessions: '10' });

  useEffect(() => {
    if (!isFrappeMode) return;
    setLoading(true);
    apiService.fetchRehabBoard().then((res) => setLivePlans(res.plans || [])).catch((err) => toast(err instanceof Error ? err.message : 'Failed to load rehab')).finally(() => setLoading(false));
  }, [isFrappeMode, toast]);

  const rows = isFrappeMode
    ? livePlans
        .filter((r) => !search || String(r.patient_name || r.patient || '').toLowerCase().includes(search.toLowerCase()))
        .map((r) => ({
          id: String(r.name),
          patientId: String(r.patient || ''),
          patientName: String(r.patient_name || r.patient || ''),
          therapyType: String(r.start_date || 'Therapy Plan'),
          therapist: 'Rehab Team',
          completedSessions: Number(r.total_sessions_completed || 0),
          totalSessions: Number(r.total_sessions || 1),
          status: String(r.status || 'Active'),
        }))
    : state.rehab
        .filter((r) => !search || r.patientName.toLowerCase().includes(search.toLowerCase()) || r.therapyType.toLowerCase().includes(search.toLowerCase()))
        .map((r) => ({ ...r, patientId: '' }));

  const recordSession = (id: string) => {
    setState((prev) => ({
      ...prev,
      rehab: prev.rehab.map((r) => {
        if (r.id !== id) return r;
        const done = Math.min(r.completedSessions + 1, r.totalSessions);
        return { ...r, completedSessions: done, status: done >= r.totalSessions ? 'Completed' : 'Active' };
      }),
    }));
  };

  const handleAdd = (e: React.FormEvent) => {
    e.preventDefault();
    const plan: RehabPlan = { id: `REH-0${state.rehab.length + 1}`, patientName: form.patientName, therapyType: form.therapyType, therapist: form.therapist, completedSessions: 0, totalSessions: Number(form.totalSessions) || 10, status: 'Active' };
    setState((prev) => ({ ...prev, rehab: [plan, ...prev.rehab] }));
    setForm({ ...form, patientName: '' });
    setOpenAdd(false);
  };

  return (
    <div>
      <PageHeader title="Rehabilitation & Therapy" help="Manage therapy plans and record session progress." search={search} onSearch={setSearch} actionLabel={!isFrappeMode ? '+ New Therapy Plan' : undefined} onAction={!isFrappeMode ? () => setOpenAdd(true) : undefined} />
      <Card className="overflow-hidden">
        {loading && rows.length === 0 ? <LoadingState label="Loading therapy plans..." /> : rows.length === 0 ? <EmptyState title="No therapy plans found" /> : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="bg-[var(--hs-surface-subtle)] border-b border-[var(--hs-border)] text-xs font-semibold text-[var(--hs-text-muted)]">
                <tr><th className="px-4 py-3">Patient</th><th className="px-4 py-3">Plan / Start Date</th><th className="px-4 py-3">Progress</th><th className="px-4 py-3">Status</th><th className="px-4 py-3">Action</th></tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.id} className="border-b border-[var(--hs-border)] last:border-0">
                    <td className="px-4 py-3 font-semibold">
                      {r.patientId ? <button type="button" onClick={() => navigate(`/patients/${r.patientId}`)} className="text-[var(--hs-secondary)] hover:underline cursor-pointer">{r.patientName}</button> : r.patientName}
                    </td>
                    <td className="px-4 py-3">{r.therapyType}</td>
                    <td className="px-4 py-3">{r.completedSessions} / {r.totalSessions} sessions</td>
                    <td className="px-4 py-3"><StatusBadge label={r.status} /></td>
                    <td className="px-4 py-3">
                      {!isFrappeMode && r.status === 'Active' && <Button size="sm" variant="primary" onClick={() => recordSession(r.id)}>+1 Session</Button>}
                      {isFrappeMode && r.patientId && <Button size="sm" variant="ghost" onClick={() => navigate(`/patients/${r.patientId}`)}>Patient 360°</Button>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
      <Modal open={openAdd} title="New Rehab Plan" onClose={() => setOpenAdd(false)}>
        <form onSubmit={handleAdd} className="space-y-3">
          <div><label className="block text-xs font-semibold text-[var(--hs-text-muted)] mb-1">Patient Name *</label><input required value={form.patientName} onChange={(e) => setForm({ ...form, patientName: e.target.value })} className="w-full px-3 py-2 text-sm border border-[var(--hs-border)] rounded-lg bg-[var(--hs-surface)]" /></div>
          <div><label className="block text-xs font-semibold text-[var(--hs-text-muted)] mb-1">Therapy Type *</label><input required value={form.therapyType} onChange={(e) => setForm({ ...form, therapyType: e.target.value })} className="w-full px-3 py-2 text-sm border border-[var(--hs-border)] rounded-lg bg-[var(--hs-surface)]" /></div>
          <div><label className="block text-xs font-semibold text-[var(--hs-text-muted)] mb-1">Total Sessions</label><input type="number" value={form.totalSessions} onChange={(e) => setForm({ ...form, totalSessions: e.target.value })} className="w-full px-3 py-2 text-sm border border-[var(--hs-border)] rounded-lg bg-[var(--hs-surface)]" /></div>
          <div className="flex justify-end pt-2"><Button type="submit" variant="primary">Create Plan</Button></div>
        </form>
      </Modal>
    </div>
  );
};

export const PharmacyPage: React.FC = () => {
  const { state, setState, isFrappeMode } = useStore();
  const toast = useToast();
  const [search, setSearch] = useState('');
  const [openAdd, setOpenAdd] = useState(false);
  const [liveDrugs, setLiveDrugs] = useState<Record<string, unknown>[]>([]);
  const [liveOrders, setLiveOrders] = useState<Record<string, unknown>[]>([]);
  const [loading, setLoading] = useState(false);
  const [form, setForm] = useState({ name: '', batch: '', expiry: '2027-06-30', stock: '100', reorderLevel: '20', price: '15' });

  const loadPharmacy = useCallback(async () => {
    if (!isFrappeMode) return;
    setLoading(true);
    try {
      const res = await apiService.fetchPharmacyBoard();
      setLiveDrugs(res.drugs || []);
      setLiveOrders(res.med_orders || []);
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Failed to load pharmacy board');
    } finally {
      setLoading(false);
    }
  }, [isFrappeMode, toast]);

  useEffect(() => {
    loadPharmacy();
  }, [loadPharmacy]);

  const dispense = (id: string) => {
    setState((prev) => ({ ...prev, medicines: prev.medicines.map((m) => (m.id === id && m.stock > 0 ? { ...m, stock: m.stock - 1 } : m)) }));
  };

  const handleAdd = (e: React.FormEvent) => {
    e.preventDefault();
    setState((prev) => ({
      ...prev,
      medicines: [{ id: `MED-0${prev.medicines.length + 1}`, name: form.name, batch: form.batch || 'B-900', expiry: form.expiry, stock: Number(form.stock) || 50, reorderLevel: Number(form.reorderLevel) || 15, price: Number(form.price) || 10 }, ...prev.medicines],
    }));
    setForm({ ...form, name: '', batch: '' });
    setOpenAdd(false);
  };

  return (
    <div className="space-y-5">
      <PageHeader title="Pharmacy & Stock" help="Track drug inventory, inpatient medication orders, and dispense items." search={search} onSearch={setSearch} searchPlaceholder="Search medicine or patient..." actionLabel={!isFrappeMode ? '+ Add Medicine' : undefined} onAction={!isFrappeMode ? () => setOpenAdd(true) : undefined} />

      {isFrappeMode && liveOrders.length > 0 && (
        <Card className="p-4">
          <h2 className="text-sm font-bold mb-3">Inpatient Medication Orders ({liveOrders.length})</h2>
          <div className="space-y-2">
            {liveOrders.map((mo) => (
              <div key={String(mo.name)} className="flex items-center justify-between p-3 rounded-lg border border-[var(--hs-border)] text-sm">
                <div>
                  <strong>{String(mo.patient_name || mo.patient)}</strong> — {String(mo.name)}
                  <div className="text-xs text-[var(--hs-text-muted)]">{String(mo.start_date || '')} to {String(mo.end_date || '')}</div>
                </div>
                <div className="flex items-center gap-2">
                  <StatusBadge label={mo.docstatus === 1 ? 'Submitted' : 'Draft'} />
                  {mo.docstatus === 0 && (
                    <Button
                      size="sm"
                      variant="primary"
                      onClick={async () => {
                        try {
                          await apiService.executeWorkflowAction('Inpatient Medication Order', String(mo.name), 'Approve & Submit');
                          toast('Medication order submitted');
                          loadPharmacy();
                        } catch (err) {
                          toast(err instanceof Error ? err.message : 'Submit failed');
                        }
                      }}
                    >
                      Approve &amp; Submit
                    </Button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </Card>
      )}

      <Card className="overflow-hidden">
        {loading && isFrappeMode && liveDrugs.length === 0 ? <LoadingState label="Loading drug catalog..." /> : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="bg-[var(--hs-surface-subtle)] border-b border-[var(--hs-border)] text-xs font-semibold text-[var(--hs-text-muted)]">
                <tr><th className="px-4 py-3">Medicine</th><th className="px-4 py-3">Batch / Code</th><th className="px-4 py-3">UOM / Expiry</th><th className="px-4 py-3">Rate / Stock</th><th className="px-4 py-3">Status</th>{!isFrappeMode && <th className="px-4 py-3">Action</th>}</tr>
              </thead>
              <tbody>
                {isFrappeMode
                  ? liveDrugs
                      .filter((d) => !search || String(d.item_name || d.name).toLowerCase().includes(search.toLowerCase()))
                      .map((d) => (
                        <tr key={String(d.name)} className="border-b border-[var(--hs-border)] last:border-0">
                          <td className="px-4 py-3 font-semibold">{String(d.item_name || d.name)}</td>
                          <td className="px-4 py-3 text-[var(--hs-text-muted)]">{String(d.name)}</td>
                          <td className="px-4 py-3 text-[var(--hs-text-muted)]">{String(d.stock_uom || 'Nos')}</td>
                          <td className="px-4 py-3 font-medium">INR {Number(d.standard_rate || 0).toLocaleString()}</td>
                          <td className="px-4 py-3"><StatusBadge label="Active" tone="success" /></td>
                        </tr>
                      ))
                  : state.medicines
                      .filter((m) => !search || m.name.toLowerCase().includes(search.toLowerCase()) || m.batch.toLowerCase().includes(search.toLowerCase()))
                      .map((m) => {
                        const status = m.stock === 0 ? 'Out of Stock' : m.stock <= m.reorderLevel ? 'Low Stock' : 'In Stock';
                        return (
                          <tr key={m.id} className="border-b border-[var(--hs-border)] last:border-0">
                            <td className="px-4 py-3 font-semibold">{m.name}</td>
                            <td className="px-4 py-3 text-[var(--hs-text-muted)]">{m.batch}</td>
                            <td className="px-4 py-3 text-[var(--hs-text-muted)]">{m.expiry}</td>
                            <td className="px-4 py-3 font-medium">{m.stock}</td>
                            <td className="px-4 py-3"><StatusBadge label={status} /></td>
                            <td className="px-4 py-3"><Button size="sm" variant="primary" disabled={m.stock === 0} onClick={() => dispense(m.id)}>Dispense</Button></td>
                          </tr>
                        );
                      })}
              </tbody>
            </table>
          </div>
        )}
      </Card>
      <Modal open={openAdd} title="Add Medicine Stock" onClose={() => setOpenAdd(false)}>
        <form onSubmit={handleAdd} className="space-y-3">
          <div><label className="block text-xs font-semibold text-[var(--hs-text-muted)] mb-1">Medicine Name *</label><input required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} className="w-full px-3 py-2 text-sm border border-[var(--hs-border)] rounded-lg bg-[var(--hs-surface)]" /></div>
          <div className="grid grid-cols-2 gap-3">
            <div><label className="block text-xs font-semibold text-[var(--hs-text-muted)] mb-1">Batch</label><input value={form.batch} onChange={(e) => setForm({ ...form, batch: e.target.value })} className="w-full px-3 py-2 text-sm border border-[var(--hs-border)] rounded-lg bg-[var(--hs-surface)]" /></div>
            <div><label className="block text-xs font-semibold text-[var(--hs-text-muted)] mb-1">Stock</label><input type="number" value={form.stock} onChange={(e) => setForm({ ...form, stock: e.target.value })} className="w-full px-3 py-2 text-sm border border-[var(--hs-border)] rounded-lg bg-[var(--hs-surface)]" /></div>
          </div>
          <div className="flex justify-end pt-2"><Button type="submit" variant="primary">Save Medicine</Button></div>
        </form>
      </Modal>
    </div>
  );
};

export const InsurancePage: React.FC = () => {
  const { state, setState, isFrappeMode } = useStore();
  const toast = useToast();
  const [search, setSearch] = useState('');
  const [openAdd, setOpenAdd] = useState(false);
  const [livePolicies, setLivePolicies] = useState<Record<string, unknown>[]>([]);
  const [liveClaims, setLiveClaims] = useState<Record<string, unknown>[]>([]);
  const [loading, setLoading] = useState(false);
  const [form, setForm] = useState({ patientName: '', insurer: 'Star Health', policyNo: '', amount: '25000' });

  useEffect(() => {
    if (!isFrappeMode) return;
    setLoading(true);
    apiService.fetchInsuranceBoard().then((res) => {
      setLivePolicies(res.policies || []);
      setLiveClaims(res.claims || []);
    }).catch((err) => toast(err instanceof Error ? err.message : 'Failed to load insurance')).finally(() => setLoading(false));
  }, [isFrappeMode, toast]);

  const updateStatus = (id: string, status: InsuranceClaim['status']) => {
    setState((prev) => ({ ...prev, claims: prev.claims.map((c) => (c.id === id ? { ...c, status } : c)) }));
  };

  const handleAdd = (e: React.FormEvent) => {
    e.preventDefault();
    const rec: InsuranceClaim = { id: `CLM-${7001 + state.claims.length}`, patientName: form.patientName, insurer: form.insurer, policyNo: form.policyNo || 'POL-900', amount: Number(form.amount) || 25000, status: 'Submitted' };
    setState((prev) => ({ ...prev, claims: [rec, ...prev.claims] }));
    setForm({ ...form, patientName: '', policyNo: '' });
    setOpenAdd(false);
  };

  return (
    <div className="space-y-5">
      <PageHeader title="Insurance Policies & Claims" help="Manage patient insurance policies, coverages and claim status." search={search} onSearch={setSearch} actionLabel={!isFrappeMode ? '+ Submit Claim' : undefined} onAction={!isFrappeMode ? () => setOpenAdd(true) : undefined} />
      {isFrappeMode && livePolicies.length > 0 && (
        <Card className="p-4">
          <h2 className="text-sm font-bold mb-2">Active Patient Insurance Policies ({livePolicies.length})</h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
            {livePolicies.map((p) => (
              <div key={String(p.name)} className="p-3 rounded-lg border border-[var(--hs-border)] text-xs flex justify-between items-center">
                <div>
                  <div className="font-semibold text-sm">{String(p.patient_name || p.patient)}</div>
                  <div className="text-[var(--hs-text-muted)]">{String(p.insurance_plan || '')} · Policy: {String(p.policy_number || p.name)}</div>
                </div>
                <StatusBadge label={p.docstatus === 1 ? 'Active' : 'Draft'} />
              </div>
            ))}
          </div>
        </Card>
      )}
      <Card className="overflow-hidden">
        {loading && isFrappeMode && liveClaims.length === 0 ? <LoadingState label="Loading claims..." /> : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="bg-[var(--hs-surface-subtle)] border-b border-[var(--hs-border)] text-xs font-semibold text-[var(--hs-text-muted)]">
                <tr><th className="px-4 py-3">Claim</th><th className="px-4 py-3">Patient</th><th className="px-4 py-3">Insurer / Payor</th><th className="px-4 py-3">Status</th>{!isFrappeMode && <th className="px-4 py-3">Action</th>}</tr>
              </thead>
              <tbody>
                {isFrappeMode ? (
                  liveClaims.length === 0 ? (
                    <tr><td colSpan={4}><EmptyState title="No insurance claims filed" /></td></tr>
                  ) : (
                    liveClaims.map((c) => (
                      <tr key={String(c.name)} className="border-b border-[var(--hs-border)] last:border-0">
                        <td className="px-4 py-3 font-medium text-[var(--hs-text-muted)]">{String(c.name)}</td>
                        <td className="px-4 py-3 font-semibold">{String(c.patient || '')}</td>
                        <td className="px-4 py-3">{String(c.insurance_payor || '—')}</td>
                        <td className="px-4 py-3"><StatusBadge label={String(c.status || 'Draft')} /></td>
                      </tr>
                    ))
                  )
                ) : (
                  state.claims.filter((c) => !search || c.patientName.toLowerCase().includes(search.toLowerCase()) || c.insurer.toLowerCase().includes(search.toLowerCase())).map((c) => (
                    <tr key={c.id} className="border-b border-[var(--hs-border)] last:border-0">
                      <td className="px-4 py-3 font-medium text-[var(--hs-text-muted)]">{c.id}</td>
                      <td className="px-4 py-3 font-semibold">{c.patientName}</td>
                      <td className="px-4 py-3">{c.insurer} ({c.policyNo}) · INR {c.amount.toLocaleString()}</td>
                      <td className="px-4 py-3"><StatusBadge label={c.status} /></td>
                      <td className="px-4 py-3">
                        <div className="flex gap-1.5">
                          {c.status === 'Submitted' && <Button size="sm" variant="primary" onClick={() => updateStatus(c.id, 'Approved')}>Approve</Button>}
                          {c.status === 'Approved' && <Button size="sm" variant="primary" onClick={() => updateStatus(c.id, 'Settled')}>Settle</Button>}
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        )}
      </Card>
      <Modal open={openAdd} title="Submit Insurance Claim" onClose={() => setOpenAdd(false)}>
        <form onSubmit={handleAdd} className="space-y-3">
          <div><label className="block text-xs font-semibold text-[var(--hs-text-muted)] mb-1">Patient Name *</label><input required value={form.patientName} onChange={(e) => setForm({ ...form, patientName: e.target.value })} className="w-full px-3 py-2 text-sm border border-[var(--hs-border)] rounded-lg bg-[var(--hs-surface)]" /></div>
          <div className="grid grid-cols-2 gap-3">
            <div><label className="block text-xs font-semibold text-[var(--hs-text-muted)] mb-1">Insurer</label><input value={form.insurer} onChange={(e) => setForm({ ...form, insurer: e.target.value })} className="w-full px-3 py-2 text-sm border border-[var(--hs-border)] rounded-lg bg-[var(--hs-surface)]" /></div>
            <div><label className="block text-xs font-semibold text-[var(--hs-text-muted)] mb-1">Amount (INR)</label><input type="number" value={form.amount} onChange={(e) => setForm({ ...form, amount: e.target.value })} className="w-full px-3 py-2 text-sm border border-[var(--hs-border)] rounded-lg bg-[var(--hs-surface)]" /></div>
          </div>
          <div className="flex justify-end pt-2"><Button type="submit" variant="primary">Submit Claim</Button></div>
        </form>
      </Modal>
    </div>
  );
};

export const BillingPage: React.FC = () => {
  const { state, setState, isFrappeMode } = useStore();
  const navigate = useNavigate();
  const toast = useToast();
  const [search, setSearch] = useState('');
  const [openAdd, setOpenAdd] = useState(false);
  const [liveInvoices, setLiveInvoices] = useState<Record<string, unknown>[]>([]);
  const [loading, setLoading] = useState(false);
  const [form, setForm] = useState({ patientId: state.patients[0]?.id || '', description: 'OPD Consultation', total: '1500' });

  const loadBilling = useCallback(async () => {
    if (!isFrappeMode) return;
    setLoading(true);
    try {
      const res = await apiService.fetchBillingBoard();
      setLiveInvoices(res.invoices || []);
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Failed to load billing');
    } finally {
      setLoading(false);
    }
  }, [isFrappeMode, toast]);

  useEffect(() => {
    loadBilling();
  }, [loadBilling]);

  const rows = isFrappeMode
    ? liveInvoices
        .filter((i) => !search || String(i.patient_name || i.patient || '').toLowerCase().includes(search.toLowerCase()) || String(i.name).toLowerCase().includes(search.toLowerCase()))
        .map((i) => ({
          id: String(i.name),
          patientId: String(i.patient || ''),
          patientName: String(i.patient_name || i.patient || ''),
          date: String(i.posting_date || ''),
          total: Number(i.grand_total || 0),
          outstanding: Number(i.outstanding_amount || 0),
          status: String(i.status || 'Unpaid'),
        }))
    : state.invoices
        .filter((i) => !search || i.patientName.toLowerCase().includes(search.toLowerCase()) || i.id.toLowerCase().includes(search.toLowerCase()))
        .map((i) => ({
          id: i.id,
          patientId: i.patientId,
          patientName: i.patientName,
          date: i.date,
          total: i.total,
          outstanding: Math.max(i.total - i.paid, 0),
          status: i.status,
        }));

  const payFull = async (id: string) => {
    if (isFrappeMode) {
      try {
        await apiService.executeWorkflowAction('Sales Invoice', id, 'Record Full Payment');
        toast(`Payment recorded for ${id}`);
        loadBilling();
      } catch (err) {
        toast(err instanceof Error ? err.message : 'Payment failed');
      }
      return;
    }
    setState((prev) => ({ ...prev, invoices: prev.invoices.map((i) => (i.id === id ? { ...i, paid: i.total, status: 'Paid' } : i)) }));
  };

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    const p = state.patients.find((x) => x.id === form.patientId);
    if (!p) return;
    const inv: Invoice = { id: `INV-${8001 + state.invoices.length}`, patientId: p.id, patientName: p.name, date: new Date().toISOString().slice(0, 10), description: form.description, total: Number(form.total) || 1000, paid: 0, status: 'Unpaid' };
    setState((prev) => ({ ...prev, invoices: [inv, ...prev.invoices] }));
    setOpenAdd(false);
  };

  return (
    <div>
      <PageHeader title="Billing & Payments" help="Generate patient invoices, collect payments via ERPNext Payment Entry, and print receipts." search={search} onSearch={setSearch} actionLabel={!isFrappeMode ? '+ New Invoice' : undefined} onAction={!isFrappeMode ? () => setOpenAdd(true) : undefined} />
      <Card className="overflow-hidden">
        {loading && rows.length === 0 ? <LoadingState label="Loading invoices..." /> : rows.length === 0 ? <EmptyState title="No invoices found" /> : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="bg-[var(--hs-surface-subtle)] border-b border-[var(--hs-border)] text-xs font-semibold text-[var(--hs-text-muted)]">
                <tr><th className="px-4 py-3">Invoice</th><th className="px-4 py-3">Patient</th><th className="px-4 py-3">Date</th><th className="px-4 py-3">Total</th><th className="px-4 py-3">Outstanding</th><th className="px-4 py-3">Status</th><th className="px-4 py-3">Action</th></tr>
              </thead>
              <tbody>
                {rows.map((i) => (
                  <tr key={i.id} className="border-b border-[var(--hs-border)] last:border-0">
                    <td className="px-4 py-3 font-medium text-[var(--hs-text-muted)]">{i.id}</td>
                    <td className="px-4 py-3 font-semibold">
                      <button type="button" onClick={() => navigate(`/patients/${i.patientId}`)} className="text-[var(--hs-secondary)] hover:underline cursor-pointer">{i.patientName}</button>
                    </td>
                    <td className="px-4 py-3 text-[var(--hs-text-muted)]">{i.date}</td>
                    <td className="px-4 py-3 font-medium">INR {i.total.toLocaleString()}</td>
                    <td className="px-4 py-3 font-medium text-[#D94B4B]">INR {i.outstanding.toLocaleString()}</td>
                    <td className="px-4 py-3"><StatusBadge label={i.status} /></td>
                    <td className="px-4 py-3">
                      <div className="flex gap-1.5">
                        {i.outstanding > 0 && <Button size="sm" variant="primary" onClick={() => payFull(i.id)}>Record Payment</Button>}
                        <Button size="sm" variant="secondary" onClick={() => window.print()}><Printer className="w-3.5 h-3.5" /></Button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
      <Modal open={openAdd} title="New Invoice" onClose={() => setOpenAdd(false)}>
        <form onSubmit={handleCreate} className="space-y-3">
          <div><label className="block text-xs font-semibold text-[var(--hs-text-muted)] mb-1">Patient</label><select value={form.patientId} onChange={(e) => setForm({ ...form, patientId: e.target.value })} className="w-full px-3 py-2 text-sm border border-[var(--hs-border)] rounded-lg bg-[var(--hs-surface)]">{state.patients.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select></div>
          <div><label className="block text-xs font-semibold text-[var(--hs-text-muted)] mb-1">Description *</label><input required value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} className="w-full px-3 py-2 text-sm border border-[var(--hs-border)] rounded-lg bg-[var(--hs-surface)]" /></div>
          <div><label className="block text-xs font-semibold text-[var(--hs-text-muted)] mb-1">Amount (INR)</label><input type="number" required value={form.total} onChange={(e) => setForm({ ...form, total: e.target.value })} className="w-full px-3 py-2 text-sm border border-[var(--hs-border)] rounded-lg bg-[var(--hs-surface)]" /></div>
          <div className="flex justify-end pt-2"><Button type="submit" variant="primary">Create Invoice</Button></div>
        </form>
      </Modal>
    </div>
  );
};

export const ReportsPage: React.FC = () => {
  const { state, isFrappeMode } = useStore();
  const navigate = useNavigate();
  const toast = useToast();
  const today = new Date().toISOString().slice(0, 10);
  const thirtyDaysAgo = new Date(Date.now() - 30 * 86400000).toISOString().slice(0, 10);
  const [reportType, setReportType] = useState<'operational' | 'clinical' | 'financial'>('operational');
  const [fromDate, setFromDate] = useState(thirtyDaysAgo);
  const [toDate, setToDate] = useState(today);
  const [page, setPage] = useState(1);
  const [liveRows, setLiveRows] = useState<Record<string, unknown>[]>([]);
  const [liveTotal, setLiveTotal] = useState(0);
  const [loading, setLoading] = useState(false);

  const loadReports = useCallback(async () => {
    if (!isFrappeMode) return;
    setLoading(true);
    try {
      const res = await apiService.fetchHospitalReports({ report_type: reportType, from_date: fromDate, to_date: toDate, page, page_size: 20 });
      setLiveRows(res.rows || []);
      setLiveTotal(res.total || 0);
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Failed to load report');
    } finally {
      setLoading(false);
    }
  }, [isFrappeMode, reportType, fromDate, toDate, page, toast]);

  useEffect(() => {
    loadReports();
  }, [loadReports]);

  const exportCsv = () => {
    const data = isFrappeMode ? liveRows : state.invoices;
    if (!data.length) return;
    const keys = Object.keys(data[0]);
    const csv = [keys.join(','), ...data.map((r) => keys.map((k) => JSON.stringify((r as Record<string, unknown>)[k] ?? '')).join(','))].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `health-sphere-${reportType}-report.csv`;
    a.click();
    URL.revokeObjectURL(url);
    toast('CSV exported');
  };

  return (
    <div className="space-y-5">
      <PageHeader title="Reports & Analytics" help="Operational, clinical, and financial reports with filters, drill-down, and CSV export." />

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-1.5">
          {(['operational', 'clinical', 'financial'] as const).map((rt) => (
            <button
              key={rt}
              type="button"
              onClick={() => { setReportType(rt); setPage(1); }}
              className={`px-3.5 py-1.5 rounded-xl text-xs font-semibold capitalize border cursor-pointer ${
                reportType === rt
                  ? 'bg-[var(--hs-secondary)] text-white border-[var(--hs-secondary)]'
                  : 'bg-[var(--hs-surface)] text-[var(--hs-text-muted)] border-[var(--hs-border)]'
              }`}
            >
              {rt} Report
            </button>
          ))}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <input type="date" value={fromDate} onChange={(e) => setFromDate(e.target.value)} className="px-2.5 py-1.5 text-xs border border-[var(--hs-border)] rounded-lg bg-[var(--hs-surface)]" />
          <input type="date" value={toDate} onChange={(e) => setToDate(e.target.value)} className="px-2.5 py-1.5 text-xs border border-[var(--hs-border)] rounded-lg bg-[var(--hs-surface)]" />
          <Button size="sm" variant="secondary" onClick={exportCsv}><Download className="w-3.5 h-3.5" /> Export CSV</Button>
          <Button size="sm" variant="primary" onClick={() => window.print()}><Printer className="w-3.5 h-3.5" /> Print</Button>
        </div>
      </div>

      {isFrappeMode ? (
        <Card className="overflow-hidden">
          {loading && liveRows.length === 0 ? <LoadingState label="Generating report..." /> : liveRows.length === 0 ? <EmptyState title="No records in selected date range" /> : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm text-left">
                <thead className="bg-[var(--hs-surface-subtle)] border-b border-[var(--hs-border)] text-xs font-semibold text-[var(--hs-text-muted)]">
                  <tr>
                    <th className="px-4 py-3">ID</th>
                    <th className="px-4 py-3">Patient</th>
                    <th className="px-4 py-3">{reportType === 'financial' ? 'Posting Date' : reportType === 'clinical' ? 'Test Template' : 'Department & Doctor'}</th>
                    <th className="px-4 py-3">{reportType === 'financial' ? 'Grand Total / Due' : 'Date'}</th>
                    <th className="px-4 py-3">Status</th>
                  </tr>
                </thead>
                <tbody>
                  {liveRows.map((r) => (
                    <tr key={String(r.name)} className="border-b border-[var(--hs-border)] last:border-0 hover:bg-[var(--hs-surface-subtle)]">
                      <td className="px-4 py-3 font-medium text-[var(--hs-text-muted)]">{String(r.name)}</td>
                      <td className="px-4 py-3 font-semibold">
                        <button type="button" onClick={() => r.patient && navigate(`/patients/${r.patient}`)} className="text-[var(--hs-secondary)] hover:underline cursor-pointer">
                          {String(r.patient_name || r.patient || '—')}
                        </button>
                      </td>
                      <td className="px-4 py-3 text-[var(--hs-text-muted)]">
                        {reportType === 'financial'
                          ? String(r.posting_date || '')
                          : reportType === 'clinical'
                            ? `${String(r.template || '')} (${String(r.department || 'Lab')})`
                            : `${String(r.department || 'OPD')} · ${String(r.practitioner_name || '')}`}
                      </td>
                      <td className="px-4 py-3">
                        {reportType === 'financial'
                          ? `INR ${Number(r.grand_total || 0).toLocaleString()} (Due: ${Number(r.outstanding_amount || 0).toLocaleString()})`
                          : String(r.appointment_date || r.result_date || '—')}
                      </td>
                      <td className="px-4 py-3"><StatusBadge label={r.docstatus === 1 && reportType === 'clinical' ? 'Signed' : String(r.status || 'Active')} /></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          <Pagination page={page} pageSize={20} total={liveTotal} onPageChange={setPage} />
        </Card>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          <Card className="p-5">
            <h2 className="text-base font-bold mb-3">Department Load</h2>
            <div className="space-y-2.5 text-sm">
              {state.departments.map((d) => {
                const count = state.appointments.filter((a) => a.department === d).length;
                return (
                  <div key={d} className="flex justify-between items-center p-2.5 rounded-lg bg-[var(--hs-surface-subtle)]">
                    <span className="font-medium">{d}</span>
                    <StatusBadge label={`${count} visits`} tone="info" />
                  </div>
                );
              })}
            </div>
          </Card>
          <Card className="p-5">
            <h2 className="text-base font-bold mb-3">Financial Summary</h2>
            <div className="space-y-2.5 text-sm">
              <div className="flex justify-between p-2.5 rounded-lg bg-[var(--hs-surface-subtle)]"><span>Total Billed</span><strong>INR {state.invoices.reduce((s, i) => s + i.total, 0).toLocaleString()}</strong></div>
              <div className="flex justify-between p-2.5 rounded-lg bg-[var(--hs-surface-subtle)]"><span>Collected</span><strong className="text-[#16865B]">INR {state.invoices.reduce((s, i) => s + i.paid, 0).toLocaleString()}</strong></div>
              <div className="flex justify-between p-2.5 rounded-lg bg-[var(--hs-surface-subtle)]"><span>Pending Claims</span><strong>{state.claims.filter((c) => c.status !== 'Settled').length}</strong></div>
            </div>
          </Card>
        </div>
      )}
    </div>
  );
};
