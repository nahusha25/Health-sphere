import React, { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useStore } from '../context/StoreContext';
import { apiService, frappeRequest } from '../services/api';
import { Button, Card, EmptyState, LoadingState, Modal, PageHeader, Pagination, StatusBadge, useToast } from '../components/UI';
import { Consultation } from '../types';

export const SchedulesPage: React.FC = () => {
  const { state, setState } = useStore();
  const [search, setSearch] = useState('');
  const [openAdd, setOpenAdd] = useState(false);
  const [form, setForm] = useState({ doctor: 'Dr. Ananya Sharma', department: 'Cardiology', days: 'Mon - Fri', hours: '09:00 - 17:00', room: 'OPD Room 1' });

  const filtered = state.schedules.filter((s) => !search || s.doctor.toLowerCase().includes(search.toLowerCase()) || s.department.toLowerCase().includes(search.toLowerCase()));

  const handleAdd = (e: React.FormEvent) => {
    e.preventDefault();
    setState((prev) => ({
      ...prev,
      schedules: [{ id: `SCH-0${prev.schedules.length + 1}`, ...form }, ...prev.schedules],
    }));
    setOpenAdd(false);
  };

  return (
    <div>
      <PageHeader title="Practitioner Schedules" help="View doctor clinic hours and room assignments." search={search} onSearch={setSearch} actionLabel="+ Add Schedule" onAction={() => setOpenAdd(true)} />
      <Card className="overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="bg-[var(--hs-surface-subtle)] dark:bg-slate-800 border-b border-[var(--hs-border)] dark:border-slate-700 text-xs font-semibold text-[var(--hs-text-muted)]">
              <tr><th className="px-4 py-3">Doctor</th><th className="px-4 py-3">Department</th><th className="px-4 py-3">Days</th><th className="px-4 py-3">Hours</th><th className="px-4 py-3">Room</th></tr>
            </thead>
            <tbody>
              {filtered.map((s) => (
                <tr key={s.id} className="border-b border-[var(--hs-border)] dark:border-slate-800 last:border-0">
                  <td className="px-4 py-3 font-semibold">{s.doctor}</td>
                  <td className="px-4 py-3 text-[var(--hs-text-muted)]">{s.department}</td>
                  <td className="px-4 py-3">{s.days}</td>
                  <td className="px-4 py-3">{s.hours}</td>
                  <td className="px-4 py-3"><StatusBadge label={s.room} tone="info" /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
      <Modal open={openAdd} title="Add Practitioner Schedule" onClose={() => setOpenAdd(false)}>
        <form onSubmit={handleAdd} className="space-y-3">
          <div><label className="block text-xs font-semibold text-[var(--hs-text-muted)] mb-1">Doctor</label><input required value={form.doctor} onChange={(e) => setForm({ ...form, doctor: e.target.value })} className="w-full px-3 py-2 text-sm border border-[var(--hs-border)] rounded-lg" /></div>
          <div><label className="block text-xs font-semibold text-[var(--hs-text-muted)] mb-1">Department</label><input required value={form.department} onChange={(e) => setForm({ ...form, department: e.target.value })} className="w-full px-3 py-2 text-sm border border-[var(--hs-border)] rounded-lg" /></div>
          <div className="grid grid-cols-2 gap-3">
            <div><label className="block text-xs font-semibold text-[var(--hs-text-muted)] mb-1">Days</label><input required value={form.days} onChange={(e) => setForm({ ...form, days: e.target.value })} className="w-full px-3 py-2 text-sm border border-[var(--hs-border)] rounded-lg" /></div>
            <div><label className="block text-xs font-semibold text-[var(--hs-text-muted)] mb-1">Hours</label><input required value={form.hours} onChange={(e) => setForm({ ...form, hours: e.target.value })} className="w-full px-3 py-2 text-sm border border-[var(--hs-border)] rounded-lg" /></div>
          </div>
          <div className="flex justify-end pt-2"><button type="submit" className="px-4 py-2 text-sm font-semibold rounded-lg bg-[var(--hs-secondary)] text-white cursor-pointer">Save</button></div>
        </form>
      </Modal>
    </div>
  );
};

export const ConsultationsPage: React.FC = () => {
  const { state, setState, isFrappeMode } = useStore();
  const navigate = useNavigate();
  const toast = useToast();
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [openAdd, setOpenAdd] = useState(false);
  const [confirmSignId, setConfirmSignId] = useState<string | null>(null);
  const [liveRows, setLiveRows] = useState<Record<string, unknown>[]>([]);
  const [liveTotal, setLiveTotal] = useState(0);
  const [loading, setLoading] = useState(false);
  const [livePatients, setLivePatients] = useState<{ name: string; patient_name?: string }[]>([]);
  const [practitioners, setPractitioners] = useState<{ name: string; practitioner_name?: string }[]>([]);
  const [form, setForm] = useState({ patientId: state.patients[0]?.id || '', doctor: 'Dr. Ananya Sharma', symptoms: '', diagnosis: '', prescription: '', submitNow: true });

  const loadEncounters = useCallback(async () => {
    if (!isFrappeMode) return;
    setLoading(true);
    try {
      const res = await apiService.fetchPaginated('Patient Encounter', page, 15, search);
      setLiveRows(res.rows || []);
      setLiveTotal(res.total || 0);
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Failed to load consultations');
    } finally {
      setLoading(false);
    }
  }, [isFrappeMode, page, search, toast]);

  useEffect(() => {
    loadEncounters();
  }, [loadEncounters]);

  useEffect(() => {
    if (!isFrappeMode || !openAdd) return;
    apiService.fetchPaginated<{ name: string; patient_name?: string }>('Patient', 1, 50, '').then((r) => {
      setLivePatients(r.rows || []);
      if (r.rows?.[0]?.name) setForm((f) => ({ ...f, patientId: r.rows[0].name }));
    }).catch(() => {});
    frappeRequest<{ name: string; practitioner_name?: string }[]>(
      '/api/resource/Healthcare Practitioner?fields=["name","practitioner_name"]&limit_page_length=50'
    ).then((rows) => {
      const list = Array.isArray(rows) ? rows : (rows as { data?: [] }).data || [];
      setPractitioners(list);
      if (list[0]?.name) setForm((f) => ({ ...f, doctor: list[0].name }));
    }).catch(() => {});
  }, [isFrappeMode, openAdd]);

  const demoFiltered = state.consultations.filter((c) => !search || c.patientName.toLowerCase().includes(search.toLowerCase()) || c.diagnosis.toLowerCase().includes(search.toLowerCase()));

  const rows = isFrappeMode
    ? liveRows.map((c) => ({
        id: String(c.name),
        patientId: String(c.patient || ''),
        patientName: String(c.patient_name || c.patient || ''),
        doctor: String(c.practitioner_name || c.practitioner || ''),
        date: String(c.encounter_date || ''),
        diagnosis: String(c.encounter_comment || 'Clinical Encounter'),
        prescription: String(c.medical_department || '—'),
        status: c.docstatus === 1 ? 'Signed' : 'Draft',
      }))
    : demoFiltered;

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isFrappeMode) {
      try {
        const res = await apiService.quickCreateConsultation({
          patient: form.patientId,
          practitioner: form.doctor,
          symptoms: form.symptoms,
          diagnosis: form.diagnosis,
          notes: form.prescription ? `Rx: ${form.prescription}` : '',
          submit: form.submitNow ? 1 : 0,
        });
        toast(`Saved consultation ${res.name}`);
        setForm({ ...form, symptoms: '', diagnosis: '', prescription: '' });
        setOpenAdd(false);
        loadEncounters();
      } catch (err) {
        toast(err instanceof Error ? err.message : 'Failed to create consultation');
      }
      return;
    }
    const p = state.patients.find((x) => x.id === form.patientId);
    if (!p) return;
    const rec: Consultation = {
      id: `CON-${101 + state.consultations.length}`,
      patientId: p.id,
      patientName: p.name,
      doctor: form.doctor,
      date: new Date().toISOString().slice(0, 10),
      symptoms: form.symptoms,
      diagnosis: form.diagnosis,
      prescription: form.prescription,
      status: 'Draft',
    };
    setState((prev) => ({ ...prev, consultations: [rec, ...prev.consultations] }));
    setForm({ ...form, symptoms: '', diagnosis: '', prescription: '' });
    setOpenAdd(false);
  };

  const signConsultation = () => {
    if (!confirmSignId) return;
    setState((prev) => ({
      ...prev,
      consultations: prev.consultations.map((c) => (c.id === confirmSignId ? { ...c, status: 'Signed' } : c)),
    }));
    setConfirmSignId(null);
  };

  return (
    <div>
      <PageHeader title="Consultations & Prescriptions" help="Record symptoms, diagnosis and prescriptions. Signing locks the note." search={search} onSearch={(v) => { setSearch(v); setPage(1); }} actionLabel="+ New Consultation" onAction={() => setOpenAdd(true)} />
      <Card className="overflow-hidden">
        {loading && rows.length === 0 ? (
          <LoadingState label="Loading consultations..." />
        ) : rows.length === 0 ? (
          <EmptyState title="No consultations found" />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="bg-[var(--hs-surface-subtle)] border-b border-[var(--hs-border)] text-xs font-semibold text-[var(--hs-text-muted)]">
                <tr><th className="px-4 py-3">ID</th><th className="px-4 py-3">Patient</th><th className="px-4 py-3">Notes / Diagnosis</th><th className="px-4 py-3">Dept / Rx</th><th className="px-4 py-3">Status</th><th className="px-4 py-3">Action</th></tr>
              </thead>
              <tbody>
                {rows.map((c) => (
                  <tr key={c.id} className="border-b border-[var(--hs-border)] last:border-0 hover:bg-[var(--hs-surface-subtle)]">
                    <td className="px-4 py-3 font-medium text-[var(--hs-text-muted)]">{c.id}</td>
                    <td className="px-4 py-3">
                      <button type="button" onClick={() => navigate(`/patients/${c.patientId}`)} className="font-semibold text-[var(--hs-secondary)] hover:underline cursor-pointer">
                        {c.patientName}
                      </button>
                      <div className="text-xs text-[var(--hs-text-muted)]">{c.date} · {c.doctor}</div>
                    </td>
                    <td className="px-4 py-3">{c.diagnosis}</td>
                    <td className="px-4 py-3 text-[var(--hs-text-muted)]">{c.prescription || '-'}</td>
                    <td className="px-4 py-3"><StatusBadge label={c.status} /></td>
                    <td className="px-4 py-3">
                      {!isFrappeMode && c.status === 'Draft' ? (
                        <Button size="sm" variant="primary" onClick={() => setConfirmSignId(c.id)}>Sign Note</Button>
                      ) : (
                        <Button size="sm" variant="ghost" onClick={() => navigate(`/patients/${c.patientId}`)}>Patient 360°</Button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {isFrappeMode && <Pagination page={page} pageSize={15} total={liveTotal} onPageChange={setPage} />}
      </Card>

      <Modal open={openAdd} title="New Consultation Note" onClose={() => setOpenAdd(false)}>
        <form onSubmit={handleSave} className="space-y-3">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-[var(--hs-text-muted)] mb-1">Patient *</label>
              <select value={form.patientId} onChange={(e) => setForm({ ...form, patientId: e.target.value })} className="w-full px-3 py-2 text-sm border border-[var(--hs-border)] rounded-lg bg-[var(--hs-surface)]">
                {(isFrappeMode ? livePatients : state.patients).map((p) => {
                  const pid = 'id' in p ? p.id : p.name;
                  const pname = 'name' in p && 'id' in p ? p.name : (p as { patient_name?: string; name: string }).patient_name || p.name;
                  return <option key={pid} value={pid}>{pname}</option>;
                })}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-[var(--hs-text-muted)] mb-1">Practitioner *</label>
              <select value={form.doctor} onChange={(e) => setForm({ ...form, doctor: e.target.value })} className="w-full px-3 py-2 text-sm border border-[var(--hs-border)] rounded-lg bg-[var(--hs-surface)]">
                {isFrappeMode && practitioners.length > 0
                  ? practitioners.map((pr) => <option key={pr.name} value={pr.name}>{pr.practitioner_name || pr.name}</option>)
                  : <option>Dr. Ananya Sharma</option>}
              </select>
            </div>
          </div>
          <div><label className="block text-xs font-semibold text-[var(--hs-text-muted)] mb-1">Symptoms *</label><input required value={form.symptoms} onChange={(e) => setForm({ ...form, symptoms: e.target.value })} className="w-full px-3 py-2 text-sm border border-[var(--hs-border)] rounded-lg bg-[var(--hs-surface)]" /></div>
          <div><label className="block text-xs font-semibold text-[var(--hs-text-muted)] mb-1">Diagnosis *</label><input required value={form.diagnosis} onChange={(e) => setForm({ ...form, diagnosis: e.target.value })} className="w-full px-3 py-2 text-sm border border-[var(--hs-border)] rounded-lg bg-[var(--hs-surface)]" /></div>
          <div><label className="block text-xs font-semibold text-[var(--hs-text-muted)] mb-1">Prescription / Plan</label><input value={form.prescription} onChange={(e) => setForm({ ...form, prescription: e.target.value })} className="w-full px-3 py-2 text-sm border border-[var(--hs-border)] rounded-lg bg-[var(--hs-surface)]" /></div>
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="secondary" onClick={() => setOpenAdd(false)}>Cancel</Button>
            <Button type="submit" variant="primary">{isFrappeMode ? 'Save & Submit Encounter' : 'Save Draft'}</Button>
          </div>
        </form>
      </Modal>

      <Modal open={!!confirmSignId} title="Confirm Signing Consultation" onClose={() => setConfirmSignId(null)}>
        <p className="text-sm text-[var(--hs-text-muted)] mb-4">Are you sure you want to sign consultation <strong>{confirmSignId}</strong>? Signed clinical notes cannot be edited.</p>
        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={() => setConfirmSignId(null)}>Cancel</Button>
          <Button variant="primary" onClick={signConsultation}>Confirm Sign</Button>
        </div>
      </Modal>
    </div>
  );
};

export const QuestionnairesPage: React.FC = () => {
  const { state, setState } = useStore();
  const [search, setSearch] = useState('');
  const [openAdd, setOpenAdd] = useState(false);
  const [form, setForm] = useState({ patientId: state.patients[0]?.id || '', title: 'Pre-Visit Intake', summary: '' });

  const filtered = state.questionnaires.filter((q) => !search || q.patientName.toLowerCase().includes(search.toLowerCase()) || q.title.toLowerCase().includes(search.toLowerCase()));

  const handleAdd = (e: React.FormEvent) => {
    e.preventDefault();
    const p = state.patients.find((x) => x.id === form.patientId);
    if (!p) return;
    setState((prev) => ({
      ...prev,
      questionnaires: [{ id: `QUE-0${prev.questionnaires.length + 1}`, patientId: p.id, patientName: p.name, title: form.title, date: new Date().toISOString().slice(0, 10), summary: form.summary }, ...prev.questionnaires],
    }));
    setForm({ ...form, summary: '' });
    setOpenAdd(false);
  };

  return (
    <div>
      <PageHeader title="Clinical Questionnaires" help="Capture patient intake forms and screening answers." search={search} onSearch={setSearch} actionLabel="+ New Form" onAction={() => setOpenAdd(true)} />
      <Card className="overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="bg-[var(--hs-surface-subtle)] dark:bg-slate-800 border-b border-[var(--hs-border)] dark:border-slate-700 text-xs font-semibold text-[var(--hs-text-muted)]">
              <tr><th className="px-4 py-3">Patient</th><th className="px-4 py-3">Form</th><th className="px-4 py-3">Date</th><th className="px-4 py-3">Summary</th></tr>
            </thead>
            <tbody>
              {filtered.map((q) => (
                <tr key={q.id} className="border-b border-[var(--hs-border)] dark:border-slate-800 last:border-0">
                  <td className="px-4 py-3 font-semibold">{q.patientName}</td>
                  <td className="px-4 py-3">{q.title}</td>
                  <td className="px-4 py-3 text-[var(--hs-text-muted)]">{q.date}</td>
                  <td className="px-4 py-3 text-[var(--hs-text-muted)]">{q.summary}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
      <Modal open={openAdd} title="New Questionnaire" onClose={() => setOpenAdd(false)}>
        <form onSubmit={handleAdd} className="space-y-3">
          <div><label className="block text-xs font-semibold text-[var(--hs-text-muted)] mb-1">Patient</label><select value={form.patientId} onChange={(e) => setForm({ ...form, patientId: e.target.value })} className="w-full px-3 py-2 text-sm border border-[var(--hs-border)] rounded-lg bg-white">{state.patients.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select></div>
          <div><label className="block text-xs font-semibold text-[var(--hs-text-muted)] mb-1">Form Title</label><input required value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} className="w-full px-3 py-2 text-sm border border-[var(--hs-border)] rounded-lg" /></div>
          <div><label className="block text-xs font-semibold text-[var(--hs-text-muted)] mb-1">Responses Summary *</label><input required value={form.summary} onChange={(e) => setForm({ ...form, summary: e.target.value })} className="w-full px-3 py-2 text-sm border border-[var(--hs-border)] rounded-lg" /></div>
          <div className="flex justify-end pt-2"><button type="submit" className="px-4 py-2 text-sm font-semibold rounded-lg bg-[var(--hs-secondary)] text-white cursor-pointer">Save</button></div>
        </form>
      </Modal>
    </div>
  );
};
