import React, { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useStore } from '../context/StoreContext';
import { apiService } from '../services/api';
import { Button, Card, EmptyState, LoadingState, Modal, PageHeader, Pagination, StatusBadge, useToast } from '../components/UI';
import { Bed, EmergencyCase, LabOrder, VitalRecord } from '../types';

export const BedsPage: React.FC = () => {
  const { state, setState, isFrappeMode } = useStore();
  const navigate = useNavigate();
  const toast = useToast();
  const [search, setSearch] = useState('');
  const [wardFilter, setWardFilter] = useState<string>('All');
  const [admitBed, setAdmitBed] = useState<{ id: string; number: string; ward: string } | null>(null);
  const [dischargeBed, setDischargeBed] = useState<Bed | null>(null);
  const [dischargeSummary, setDischargeSummary] = useState('');
  const [patientId, setPatientId] = useState(state.patients[0]?.id || '');
  const [selectedIpr, setSelectedIpr] = useState('');
  const [doctor, setDoctor] = useState('Dr. Rajesh Menon');
  const [expectedDischarge, setExpectedDischarge] = useState(new Date(Date.now() + 2 * 86400000).toISOString().slice(0, 10));

  const [liveBeds, setLiveBeds] = useState<Record<string, unknown>[]>([]);
  const [waitingAdmissions, setWaitingAdmissions] = useState<Record<string, unknown>[]>([]);
  const [loading, setLoading] = useState(false);

  const loadBedBoard = useCallback(async () => {
    if (!isFrappeMode) return;
    setLoading(true);
    try {
      const res = await apiService.fetchBedBoard();
      setLiveBeds(res.beds || []);
      setWaitingAdmissions(res.waiting_admissions || []);
      if (res.waiting_admissions?.[0]?.name) {
        setSelectedIpr(String(res.waiting_admissions[0].name));
      }
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Failed to load bed board');
    } finally {
      setLoading(false);
    }
  }, [isFrappeMode, toast]);

  useEffect(() => {
    loadBedBoard();
  }, [loadBedBoard]);

  const beds = isFrappeMode
    ? liveBeds.map((b) => {
        const inp = b.inpatient as Record<string, unknown> | undefined;
        return {
          id: String(b.name),
          number: String(b.healthcare_service_unit_name || b.name),
          ward: String(b.service_unit_type || 'General Ward'),
          status: String(b.occupancy_status || 'Vacant'),
          patientId: inp ? String(inp.patient || '') : undefined,
          patientName: inp ? String(inp.patient_name || inp.patient || '') : undefined,
          doctor: inp ? String(inp.primary_practitioner || '') : undefined,
          iprName: inp ? String(inp.name || '') : undefined,
          iprStatus: inp ? String(inp.status || '') : undefined,
        };
      })
    : state.beds.map((b) => ({ ...b, iprName: undefined, iprStatus: undefined }));

  const wardOptions = ['All', ...Array.from(new Set(beds.map((b) => b.ward)))];
  const filtered = beds.filter(
    (b) =>
      (wardFilter === 'All' || b.ward === wardFilter) &&
      (!search ||
        b.number.toLowerCase().includes(search.toLowerCase()) ||
        b.ward.toLowerCase().includes(search.toLowerCase()) ||
        (b.patientName || '').toLowerCase().includes(search.toLowerCase()))
  );

  const handleAdmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!admitBed) return;
    if (isFrappeMode) {
      if (!selectedIpr) {
        toast('No scheduled Inpatient Record selected');
        return;
      }
      try {
        await apiService.admitToBed(selectedIpr, admitBed.id, expectedDischarge);
        toast(`Admitted ${selectedIpr} to ${admitBed.number}`);
        setAdmitBed(null);
        loadBedBoard();
      } catch (err) {
        toast(err instanceof Error ? err.message : 'Admission failed');
      }
      return;
    }
    const p = state.patients.find((x) => x.id === patientId);
    if (!p) return;
    setState((prev) => ({
      ...prev,
      beds: prev.beds.map((b) =>
        b.id === admitBed.id
          ? {
              ...b,
              status: 'Occupied',
              patientId: p.id,
              patientName: p.name,
              doctor,
              admittedAt: new Date().toISOString().slice(0, 10),
              expectedDischarge,
            }
          : b
      ),
    }));
    setAdmitBed(null);
  };

  const handleLiveDischarge = async (iprName: string, action: 'Schedule Discharge' | 'Complete Discharge') => {
    try {
      await apiService.executeWorkflowAction('Inpatient Record', iprName, action);
      toast(`${action} completed`);
      loadBedBoard();
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Discharge action failed');
    }
  };

  const confirmDischarge = (e: React.FormEvent) => {
    e.preventDefault();
    if (!dischargeBed) return;
    setState((prev) => ({
      ...prev,
      beds: prev.beds.map((b) =>
        b.id === dischargeBed.id
          ? { ...b, status: 'Under Cleaning', patientId: undefined, patientName: undefined, doctor: undefined, admittedAt: undefined, expectedDischarge: undefined, dischargeSummary }
          : b
      ),
    }));
    setDischargeSummary('');
    setDischargeBed(null);
  };

  const handleMarkVacant = (bedId: string) => {
    setState((prev) => ({
      ...prev,
      beds: prev.beds.map((b) => (b.id === bedId ? { ...b, status: 'Vacant' } : b)),
    }));
  };

  const vacantBeds = beds.filter((b) => b.status === 'Vacant');

  return (
    <div>
      <PageHeader
        title="Beds & Inpatient Management"
        help="Monitor ward occupancy, admit scheduled patients to vacant beds and process discharges."
        search={search}
        onSearch={setSearch}
        searchPlaceholder="Search ward, bed or patient..."
        actionLabel={vacantBeds[0] ? '+ Admit Patient' : undefined}
        onAction={() => vacantBeds[0] && setAdmitBed(vacantBeds[0])}
      />

      {isFrappeMode && waitingAdmissions.length > 0 && (
        <Card className="p-4 mb-5 border-l-4 border-l-[var(--hs-secondary)]">
          <div className="text-xs font-bold uppercase tracking-wide text-[var(--hs-secondary)] mb-2">
            Waiting for Bed Assignment ({waitingAdmissions.length})
          </div>
          <div className="flex flex-wrap gap-2">
            {waitingAdmissions.map((w) => (
              <div key={String(w.name)} className="px-3 py-2 rounded-lg border border-[var(--hs-border)] bg-[var(--hs-surface-subtle)] text-xs flex items-center gap-2">
                <span className="font-semibold">{String(w.patient_name || w.patient)}</span>
                <span className="text-[var(--hs-text-muted)]">({String(w.medical_department || 'IPD')})</span>
                {vacantBeds[0] && (
                  <Button
                    size="sm"
                    variant="primary"
                    onClick={() => {
                      setSelectedIpr(String(w.name));
                      setAdmitBed(vacantBeds[0]);
                    }}
                  >
                    Assign Bed
                  </Button>
                )}
              </div>
            ))}
          </div>
        </Card>
      )}

      <div className="flex flex-wrap items-center justify-between gap-3 mb-5">
        <div className="flex flex-wrap gap-1.5">
          {wardOptions.map((w) => (
            <button
              key={w}
              type="button"
              onClick={() => setWardFilter(w)}
              className={`px-3.5 py-1.5 rounded-xl text-xs font-semibold border cursor-pointer ${
                wardFilter === w
                  ? 'bg-[var(--hs-secondary)] text-white border-[var(--hs-secondary)]'
                  : 'bg-[var(--hs-surface)] text-[var(--hs-text-muted)] border-[var(--hs-border)]'
              }`}
            >
              {w}
            </button>
          ))}
        </div>
        <div className="flex items-center gap-2 text-xs font-semibold">
          <StatusBadge label={`Vacant: ${beds.filter((b) => b.status === 'Vacant').length}`} tone="success" />
          <StatusBadge label={`Occupied: ${beds.filter((b) => b.status === 'Occupied').length}`} tone="danger" />
          <StatusBadge label={`Cleaning: ${beds.filter((b) => b.status === 'Under Cleaning').length}`} tone="warning" />
        </div>
      </div>

      {loading && beds.length === 0 ? (
        <LoadingState label="Loading bed board..." />
      ) : filtered.length === 0 ? (
        <EmptyState title="No beds match filter" />
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {filtered.map((b) => (
            <Card key={b.id} className="p-4 flex flex-col justify-between gap-3">
              <div>
                <div className="flex items-center justify-between">
                  <span className="text-base font-bold text-[var(--hs-text)]">{b.number}</span>
                  <StatusBadge label={b.status} />
                </div>
                <div className="text-xs font-medium text-[var(--hs-text-muted)] mt-0.5">{b.ward}</div>
                {b.status === 'Occupied' && b.patientName ? (
                  <div className="mt-3 p-3 rounded-lg bg-[var(--hs-surface-subtle)] border border-[var(--hs-border)] text-xs space-y-1">
                    <button
                      type="button"
                      onClick={() => b.patientId && navigate(`/patients/${b.patientId}`)}
                      className="font-bold text-sm text-[var(--hs-secondary)] hover:underline cursor-pointer"
                    >
                      {b.patientName}
                    </button>
                    <div className="text-[var(--hs-text-muted)]">Doctor: {b.doctor || '—'}</div>
                    {b.iprStatus && <div className="text-[var(--hs-text-muted)]">Status: {b.iprStatus}</div>}
                  </div>
                ) : (
                  <div className="mt-3 text-xs text-[var(--hs-text-muted)]">
                    {b.status === 'Vacant' ? 'Ready for admission' : 'Housekeeping in progress'}
                  </div>
                )}
              </div>
              <div className="flex gap-2">
                {b.status === 'Vacant' && (
                  <Button size="sm" variant="primary" onClick={() => setAdmitBed(b)}>
                    Admit to Bed
                  </Button>
                )}
                {b.status === 'Occupied' && isFrappeMode && b.iprName && (
                  <>
                    {b.iprStatus === 'Admitted' && (
                      <Button size="sm" variant="secondary" onClick={() => handleLiveDischarge(b.iprName!, 'Schedule Discharge')}>
                        Schedule Discharge
                      </Button>
                    )}
                    {b.iprStatus === 'Discharge Scheduled' && (
                      <Button size="sm" variant="primary" onClick={() => handleLiveDischarge(b.iprName!, 'Complete Discharge')}>
                        Complete Discharge
                      </Button>
                    )}
                  </>
                )}
                {b.status === 'Occupied' && !isFrappeMode && (
                  <Button size="sm" variant="secondary" onClick={() => setDischargeBed(b as Bed)}>
                    Discharge
                  </Button>
                )}
                {b.status === 'Under Cleaning' && !isFrappeMode && (
                  <Button size="sm" variant="secondary" onClick={() => handleMarkVacant(b.id)}>
                    Mark Vacant
                  </Button>
                )}
              </div>
            </Card>
          ))}
        </div>
      )}

      <Modal open={!!admitBed} title={`Admit Patient — ${admitBed?.number || ''}`} onClose={() => setAdmitBed(null)}>
        <form onSubmit={handleAdmit} className="space-y-3.5">
          {isFrappeMode ? (
            <div>
              <label className="block text-xs font-semibold text-[var(--hs-text-muted)] mb-1">Scheduled Inpatient Record *</label>
              <select required value={selectedIpr} onChange={(e) => setSelectedIpr(e.target.value)} className="w-full px-3 py-2 text-sm border border-[var(--hs-border)] rounded-lg bg-[var(--hs-surface)]">
                {waitingAdmissions.length === 0 ? (
                  <option value="">No Admission Scheduled records found</option>
                ) : (
                  waitingAdmissions.map((w) => (
                    <option key={String(w.name)} value={String(w.name)}>
                      {String(w.patient_name || w.patient)} — {String(w.name)}
                    </option>
                  ))
                )}
              </select>
            </div>
          ) : (
            <>
              <div>
                <label className="block text-xs font-semibold text-[var(--hs-text-muted)] mb-1">Patient *</label>
                <select value={patientId} onChange={(e) => setPatientId(e.target.value)} className="w-full px-3 py-2 text-sm border border-[var(--hs-border)] rounded-lg bg-[var(--hs-surface)]">
                  {state.patients.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-[var(--hs-text-muted)] mb-1">Doctor</label>
                <input value={doctor} onChange={(e) => setDoctor(e.target.value)} className="w-full px-3 py-2 text-sm border border-[var(--hs-border)] rounded-lg bg-[var(--hs-surface)]" />
              </div>
            </>
          )}
          <div>
            <label className="block text-xs font-semibold text-[var(--hs-text-muted)] mb-1">Expected Discharge Date *</label>
            <input type="date" required value={expectedDischarge} onChange={(e) => setExpectedDischarge(e.target.value)} className="w-full px-3 py-2 text-sm border border-[var(--hs-border)] rounded-lg bg-[var(--hs-surface)]" />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="secondary" onClick={() => setAdmitBed(null)}>Cancel</Button>
            <Button type="submit" variant="primary">Confirm Admission</Button>
          </div>
        </form>
      </Modal>

      <Modal open={!!dischargeBed} title={`Discharge — ${dischargeBed?.patientName || ''}`} onClose={() => setDischargeBed(null)}>
        <form onSubmit={confirmDischarge} className="space-y-3">
          <div>
            <label className="block text-xs font-semibold text-[var(--hs-text-muted)] mb-1">Discharge Summary *</label>
            <textarea required rows={3} value={dischargeSummary} onChange={(e) => setDischargeSummary(e.target.value)} className="w-full px-3 py-2 text-sm border border-[var(--hs-border)] rounded-lg bg-[var(--hs-surface)]" />
          </div>
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setDischargeBed(null)}>Cancel</Button>
            <Button type="submit" variant="primary">Confirm Discharge</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
};

export const NursingPage: React.FC = () => {
  const { state, setState, isFrappeMode } = useStore();
  const navigate = useNavigate();
  const toast = useToast();
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [liveVitals, setLiveVitals] = useState<Record<string, unknown>[]>([]);
  const [liveTotal, setLiveTotal] = useState(0);
  const [livePatients, setLivePatients] = useState<{ name: string; patient_name?: string }[]>([]);
  const [loading, setLoading] = useState(false);
  const [openAdd, setOpenAdd] = useState(false);
  const [form, setForm] = useState({ patientId: state.patients[0]?.id || '', temperature: '98.6', pulse: '76', sys: '120', dia: '80', spo2: '99%', weight: '70', notes: '' });

  const loadVitals = useCallback(async () => {
    if (!isFrappeMode) return;
    setLoading(true);
    try {
      const res = await apiService.fetchPaginated('Vital Signs', page, 15, search);
      setLiveVitals(res.rows || []);
      setLiveTotal(res.total || 0);
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Failed to load vital signs');
    } finally {
      setLoading(false);
    }
  }, [isFrappeMode, page, search, toast]);

  useEffect(() => {
    loadVitals();
  }, [loadVitals]);

  useEffect(() => {
    if (!isFrappeMode || !openAdd) return;
    apiService.fetchPaginated<{ name: string; patient_name?: string }>('Patient', 1, 50, '').then((r) => {
      setLivePatients(r.rows || []);
      if (r.rows?.[0]?.name) setForm((f) => ({ ...f, patientId: r.rows[0].name }));
    }).catch(() => {});
  }, [isFrappeMode, openAdd]);

  const rows = isFrappeMode
    ? liveVitals.map((v) => ({
        id: String(v.name),
        patientId: String(v.patient || ''),
        patientName: String(v.patient_name || v.patient || ''),
        recordedAt: String(v.signs_date || ''),
        temperature: String(v.temperature || '—'),
        pulse: String(v.pulse || '—'),
        bp: v.bp_systolic ? `${v.bp_systolic}/${v.bp_diastolic || ''}` : '—',
        status: v.docstatus === 1 ? 'Submitted' : 'Draft',
      }))
    : state.vitals
        .filter((v) => !search || v.patientName.toLowerCase().includes(search.toLowerCase()) || v.notes.toLowerCase().includes(search.toLowerCase()))
        .map((v) => ({
          id: v.id,
          patientId: v.patientId,
          patientName: v.patientName,
          recordedAt: v.recordedAt,
          temperature: v.temperature,
          pulse: v.pulse,
          bp: v.bp,
          status: v.spo2,
        }));

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isFrappeMode) {
      try {
        await apiService.quickRecordVitals({
          patient: form.patientId,
          temperature: form.temperature,
          pulse: form.pulse,
          bp_systolic: form.sys,
          bp_diastolic: form.dia,
          weight: form.weight,
          submit: 1,
        });
        toast('Vital Signs recorded & submitted');
        setOpenAdd(false);
        loadVitals();
      } catch (err) {
        toast(err instanceof Error ? err.message : 'Failed to save vitals');
      }
      return;
    }
    const p = state.patients.find((x) => x.id === form.patientId);
    if (!p) return;
    const rec: VitalRecord = {
      id: `VIT-${3001 + state.vitals.length}`,
      patientId: p.id,
      patientName: p.name,
      recordedAt: new Date().toISOString().slice(0, 16).replace('T', ' '),
      temperature: `${form.temperature} F`,
      pulse: `${form.pulse} bpm`,
      bp: `${form.sys}/${form.dia}`,
      spo2: form.spo2,
      weight: `${form.weight} kg`,
      notes: form.notes || 'Routine check',
    };
    setState((prev) => ({ ...prev, vitals: [rec, ...prev.vitals] }));
    setOpenAdd(false);
  };

  return (
    <div>
      <PageHeader
        title="Nursing Station & Vitals"
        help="Record patient vital signs, monitor parameters and maintain nursing records."
        search={search}
        onSearch={(v) => { setSearch(v); setPage(1); }}
        searchPlaceholder="Search patient..."
        actionLabel="+ Record Vitals"
        onAction={() => setOpenAdd(true)}
      />

      <Card className="overflow-hidden">
        {loading && rows.length === 0 ? (
          <LoadingState label="Loading vital signs..." />
        ) : rows.length === 0 ? (
          <EmptyState title="No vital signs recorded" />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="bg-[var(--hs-surface-subtle)] border-b border-[var(--hs-border)] text-xs font-semibold text-[var(--hs-text-muted)]">
                <tr>
                  <th className="px-4 py-3">Patient</th>
                  <th className="px-4 py-3">Recorded At</th>
                  <th className="px-4 py-3">Temp</th>
                  <th className="px-4 py-3">Pulse</th>
                  <th className="px-4 py-3">BP</th>
                  <th className="px-4 py-3">Status / SpO2</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((v) => (
                  <tr key={v.id} className="border-b border-[var(--hs-border)] last:border-0 hover:bg-[var(--hs-surface-subtle)]">
                    <td className="px-4 py-3">
                      <button type="button" onClick={() => navigate(`/patients/${v.patientId}`)} className="font-semibold text-[var(--hs-secondary)] hover:underline cursor-pointer">
                        {v.patientName}
                      </button>
                    </td>
                    <td className="px-4 py-3 text-[var(--hs-text-muted)]">{v.recordedAt}</td>
                    <td className="px-4 py-3">{v.temperature}</td>
                    <td className="px-4 py-3">{v.pulse}</td>
                    <td className="px-4 py-3">{v.bp}</td>
                    <td className="px-4 py-3"><StatusBadge label={v.status} tone="success" /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {isFrappeMode && <Pagination page={page} pageSize={15} total={liveTotal} onPageChange={setPage} />}
      </Card>

      <Modal open={openAdd} title="Record Patient Vitals" onClose={() => setOpenAdd(false)}>
        <form onSubmit={handleSave} className="space-y-3.5">
          <div>
            <label className="block text-xs font-semibold text-[var(--hs-text-muted)] mb-1">Patient *</label>
            <select required value={form.patientId} onChange={(e) => setForm({ ...form, patientId: e.target.value })} className="w-full px-3 py-2 text-sm border border-[var(--hs-border)] rounded-lg bg-[var(--hs-surface)]">
              {(isFrappeMode ? livePatients : state.patients).map((p) => {
                const pid = 'id' in p ? p.id : p.name;
                const pname = 'name' in p && 'id' in p ? p.name : (p as { patient_name?: string; name: string }).patient_name || p.name;
                return <option key={pid} value={pid}>{pname}</option>;
              })}
            </select>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div><label className="block text-xs font-semibold text-[var(--hs-text-muted)] mb-1">Temperature (°F)</label><input value={form.temperature} onChange={(e) => setForm({ ...form, temperature: e.target.value })} className="w-full px-3 py-2 text-sm border border-[var(--hs-border)] rounded-lg bg-[var(--hs-surface)]" /></div>
            <div><label className="block text-xs font-semibold text-[var(--hs-text-muted)] mb-1">Pulse (bpm)</label><input value={form.pulse} onChange={(e) => setForm({ ...form, pulse: e.target.value })} className="w-full px-3 py-2 text-sm border border-[var(--hs-border)] rounded-lg bg-[var(--hs-surface)]" /></div>
            <div><label className="block text-xs font-semibold text-[var(--hs-text-muted)] mb-1">BP Systolic</label><input value={form.sys} onChange={(e) => setForm({ ...form, sys: e.target.value })} className="w-full px-3 py-2 text-sm border border-[var(--hs-border)] rounded-lg bg-[var(--hs-surface)]" /></div>
            <div><label className="block text-xs font-semibold text-[var(--hs-text-muted)] mb-1">BP Diastolic</label><input value={form.dia} onChange={(e) => setForm({ ...form, dia: e.target.value })} className="w-full px-3 py-2 text-sm border border-[var(--hs-border)] rounded-lg bg-[var(--hs-surface)]" /></div>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="secondary" onClick={() => setOpenAdd(false)}>Cancel</Button>
            <Button type="submit" variant="primary">Save Vitals</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
};

export const LabPage: React.FC = () => {
  const { state, setState, isFrappeMode } = useStore();
  const navigate = useNavigate();
  const toast = useToast();
  const [search, setSearch] = useState('');
  const [activeLab, setActiveLab] = useState<LabOrder | null>(null);
  const [confirmSign, setConfirmSign] = useState(false);
  const [paramValues, setParamValues] = useState<Record<string, string>>({});
  const [labError, setLabError] = useState('');
  const [openNew, setOpenNew] = useState(false);
  const [newOrder, setNewOrder] = useState({ patientId: state.patients[0]?.id || '', template: 'Blood Glucose (Fasting)' });
  const [liveLabs, setLiveLabs] = useState<Record<string, unknown>[]>([]);
  const [liveSamples, setLiveSamples] = useState<Record<string, unknown>[]>([]);
  const [loading, setLoading] = useState(false);

  const loadDiagnostics = useCallback(async () => {
    if (!isFrappeMode) return;
    setLoading(true);
    try {
      const res = await apiService.fetchDiagnosticsBoard();
      setLiveLabs(res.lab_tests || []);
      setLiveSamples(res.samples || []);
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Failed to load diagnostics board');
    } finally {
      setLoading(false);
    }
  }, [isFrappeMode, toast]);

  useEffect(() => {
    loadDiagnostics();
  }, [loadDiagnostics]);

  const openLiveEntry = async (labId: string) => {
    try {
      const doc = await apiService.fetchLabTestItems(labId);
      const items = (doc.items as Record<string, unknown>[]) || [];
      const order: LabOrder = {
        id: String(doc.name),
        patientId: String(doc.patient || ''),
        patientName: String(doc.patient_name || doc.patient || ''),
        template: String(doc.template || ''),
        orderedBy: 'Physician',
        date: '',
        sampleCollected: true,
        status: doc.docstatus === 1 ? 'Signed' : 'Draft',
        parameters: items.map((it) => ({
          id: String(it.name),
          name: String(it.lab_test_name || it.lab_test_event || it.name),
          result: String(it.result_value || ''),
          unit: String(it.lab_test_uom || ''),
          range: String(it.normal_range || ''),
          required: !it.allow_blank,
        })),
      };
      const init: Record<string, string> = {};
      order.parameters.forEach((p) => { init[p.id] = p.result; });
      setParamValues(init);
      setLabError('');
      setConfirmSign(false);
      setActiveLab(order);
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Failed to load lab parameters');
    }
  };

  const openEntry = (lab: LabOrder) => {
    const init: Record<string, string> = {};
    lab.parameters.forEach((p) => { init[p.id] = p.result; });
    setParamValues(init);
    setLabError('');
    setConfirmSign(false);
    setActiveLab(lab);
  };

  const saveLab = async (submit: boolean) => {
    if (!activeLab) return;
    if (submit) {
      const missing = activeLab.parameters.filter((p) => p.required && !(paramValues[p.id] || '').trim());
      if (missing.length > 0) {
        setLabError(`Required result missing for: ${missing.map((m) => m.name).join(', ')}`);
        return;
      }
      if (!confirmSign) {
        setConfirmSign(true);
        return;
      }
    }
    if (isFrappeMode) {
      try {
        await apiService.submitLabTestResult(activeLab.id, paramValues, submit ? 1 : 0);
        toast(submit ? `Submitted & Approved ${activeLab.id}` : `Saved draft ${activeLab.id}`);
        setConfirmSign(false);
        setActiveLab(null);
        loadDiagnostics();
      } catch (err) {
        setLabError(err instanceof Error ? err.message : 'Failed to save lab results');
        setConfirmSign(false);
      }
      return;
    }
    setState((prev) => ({
      ...prev,
      labs: prev.labs.map((l) =>
        l.id === activeLab.id
          ? {
              ...l,
              status: submit ? 'Signed' : 'Draft',
              parameters: l.parameters.map((p) => ({ ...p, result: paramValues[p.id] ?? '' })),
            }
          : l
      ),
    }));
    setConfirmSign(false);
    setActiveLab(null);
  };

  const collectSample = async (id: string) => {
    if (isFrappeMode) {
      try {
        await apiService.executeWorkflowAction('Sample Collection', id, 'Collect Sample');
        toast(`Sample ${id} collected`);
        loadDiagnostics();
      } catch (err) {
        toast(err instanceof Error ? err.message : 'Sample collection failed');
      }
      return;
    }
    setState((prev) => ({ ...prev, labs: prev.labs.map((l) => (l.id === id ? { ...l, sampleCollected: true } : l)) }));
  };

  const createLabOrder = (e: React.FormEvent) => {
    e.preventDefault();
    const p = state.patients.find((x) => x.id === newOrder.patientId);
    if (!p) return;
    const params =
      newOrder.template === 'Complete Blood Count (CBC)'
        ? [
            { id: 'p1', name: 'Hemoglobin', result: '', unit: 'g/dL', range: '13.5 - 17.5', required: true },
            { id: 'p2', name: 'WBC Count', result: '', unit: 'cells/mcL', range: '4500 - 11000', required: true },
          ]
        : [{ id: 'p1', name: 'Fasting Glucose', result: '', unit: 'mg/dL', range: '70 - 100', required: true }];
    const order: LabOrder = {
      id: `LAB-${4001 + state.labs.length}`,
      patientId: p.id,
      patientName: p.name,
      template: newOrder.template,
      orderedBy: 'Dr. Ananya Sharma',
      date: new Date().toISOString().slice(0, 10),
      sampleCollected: false,
      status: 'Pending',
      parameters: params,
    };
    setState((prev) => ({ ...prev, labs: [order, ...prev.labs] }));
    setOpenNew(false);
  };

  const labRows = isFrappeMode
    ? liveLabs
        .filter((l) => !search || String(l.patient_name || l.patient || '').toLowerCase().includes(search.toLowerCase()) || String(l.template || '').toLowerCase().includes(search.toLowerCase()))
        .map((l) => ({
          id: String(l.name),
          patientId: String(l.patient || ''),
          patientName: String(l.patient_name || l.patient || ''),
          template: String(l.template || ''),
          date: String(l.result_date || 'Pending'),
          status: l.docstatus === 1 ? 'Signed' : String(l.status || 'Draft'),
          docstatus: Number(l.docstatus || 0),
          raw: undefined as LabOrder | undefined,
        }))
    : state.labs
        .filter((l) => !search || l.patientName.toLowerCase().includes(search.toLowerCase()) || l.template.toLowerCase().includes(search.toLowerCase()))
        .map((l) => ({
          id: l.id,
          patientId: l.patientId,
          patientName: l.patientName,
          template: l.template,
          date: l.date,
          status: l.status,
          docstatus: l.status === 'Signed' ? 1 : 0,
          raw: l,
        }));

  return (
    <div className="space-y-5">
      <PageHeader
        title="Laboratory & Diagnostics"
        help="Collect samples, enter individual parameter results, save drafts and submit/approve reports."
        search={search}
        onSearch={setSearch}
        searchPlaceholder="Search patient or test..."
        actionLabel={!isFrappeMode ? '+ Order Lab Test' : undefined}
        onAction={!isFrappeMode ? () => setOpenNew(true) : undefined}
      />

      {isFrappeMode && liveSamples.filter((s) => s.docstatus === 0).length > 0 && (
        <Card className="p-4 border-l-4 border-l-[#D99121]">
          <div className="text-xs font-bold uppercase text-[#B57614] mb-2">
            Samples Pending Collection ({liveSamples.filter((s) => s.docstatus === 0).length})
          </div>
          <div className="flex flex-wrap gap-2">
            {liveSamples.filter((s) => s.docstatus === 0).map((s) => (
              <div key={String(s.name)} className="px-3 py-2 rounded-lg border border-[var(--hs-border)] bg-[var(--hs-surface-subtle)] text-xs flex items-center gap-2">
                <span className="font-semibold">{String(s.patient_name || s.patient)}</span>
                <span className="text-[var(--hs-text-muted)]">({String(s.sample || s.name)})</span>
                <Button size="sm" variant="primary" onClick={() => collectSample(String(s.name))}>Collect</Button>
              </div>
            ))}
          </div>
        </Card>
      )}

      <Card className="overflow-hidden">
        {loading && labRows.length === 0 ? (
          <LoadingState label="Loading lab queue..." />
        ) : labRows.length === 0 ? (
          <EmptyState title="No lab tests found" />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="bg-[var(--hs-surface-subtle)] border-b border-[var(--hs-border)] text-xs font-semibold text-[var(--hs-text-muted)]">
                <tr>
                  <th className="px-4 py-3">Order ID</th>
                  <th className="px-4 py-3">Patient</th>
                  <th className="px-4 py-3">Test Template</th>
                  <th className="px-4 py-3">Date</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Action</th>
                </tr>
              </thead>
              <tbody>
                {labRows.map((l) => (
                  <tr key={l.id} className="border-b border-[var(--hs-border)] last:border-0 hover:bg-[var(--hs-surface-subtle)]">
                    <td className="px-4 py-3 font-medium text-[var(--hs-text-muted)]">{l.id}</td>
                    <td className="px-4 py-3">
                      <button type="button" onClick={() => navigate(`/patients/${l.patientId}`)} className="font-semibold text-[var(--hs-secondary)] hover:underline cursor-pointer">
                        {l.patientName}
                      </button>
                    </td>
                    <td className="px-4 py-3">{l.template}</td>
                    <td className="px-4 py-3 text-[var(--hs-text-muted)]">{l.date}</td>
                    <td className="px-4 py-3"><StatusBadge label={l.status} /></td>
                    <td className="px-4 py-3">
                      <Button
                        size="sm"
                        variant={l.docstatus === 1 ? 'secondary' : 'primary'}
                        onClick={() => (isFrappeMode ? openLiveEntry(l.id) : l.raw && openEntry(l.raw))}
                      >
                        {l.docstatus === 1 ? 'View Results' : 'Enter Results'}
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <Modal open={!!activeLab} title={`Lab Results — ${activeLab?.template || ''}`} onClose={() => setActiveLab(null)}>
        {activeLab && (
          <div className="space-y-4">
            <div className="text-xs text-[var(--hs-text-muted)]">
              Patient: <strong>{activeLab.patientName}</strong> · Order: <strong>{activeLab.id}</strong>
            </div>
            {labError && <div className="p-2.5 text-xs font-semibold rounded-lg bg-[#FCECEC] text-[#D94B4B] border border-[#F4C4C4]">{labError}</div>}
            <div className="space-y-3">
              {activeLab.parameters.map((p) => (
                <div key={p.id} className="grid grid-cols-1 sm:grid-cols-3 gap-2 items-center p-3 rounded-lg border border-[var(--hs-border)]">
                  <div>
                    <div className="text-sm font-semibold">{p.name} {p.required && <span className="text-[#D94B4B]">*</span>}</div>
                    <div className="text-xs text-[var(--hs-text-muted)]">Normal: {p.range || '—'} {p.unit}</div>
                  </div>
                  <div className="sm:col-span-2">
                    <input
                      disabled={activeLab.status === 'Signed'}
                      value={paramValues[p.id] ?? ''}
                      onChange={(e) => setParamValues({ ...paramValues, [p.id]: e.target.value })}
                      placeholder={`Enter value (${p.unit || 'result'})`}
                      className="w-full px-3 py-2 text-sm border border-[var(--hs-border)] rounded-lg bg-[var(--hs-surface)] disabled:opacity-60"
                    />
                  </div>
                </div>
              ))}
            </div>
            {confirmSign && (
              <div className="p-3 rounded-lg bg-[#FDF5E7] border border-[#F4DBAF] text-xs text-[#B57614]">
                Confirm final submission &amp; clinical approval? Once submitted, results are locked.
              </div>
            )}
            {activeLab.status !== 'Signed' && (
              <div className="flex justify-end gap-2 pt-2">
                <Button variant="secondary" onClick={() => saveLab(false)}>Save Draft</Button>
                <Button variant="primary" onClick={() => saveLab(true)}>
                  {confirmSign ? 'Confirm Submit & Approve' : 'Submit & Approve'}
                </Button>
              </div>
            )}
          </div>
        )}
      </Modal>

      <Modal open={openNew} title="New Lab Order" onClose={() => setOpenNew(false)}>
        <form onSubmit={createLabOrder} className="space-y-3">
          <div>
            <label className="block text-xs font-semibold text-[var(--hs-text-muted)] mb-1">Patient</label>
            <select value={newOrder.patientId} onChange={(e) => setNewOrder({ ...newOrder, patientId: e.target.value })} className="w-full px-3 py-2 text-sm border border-[var(--hs-border)] rounded-lg bg-[var(--hs-surface)]">
              {state.patients.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold text-[var(--hs-text-muted)] mb-1">Test Template</label>
            <select value={newOrder.template} onChange={(e) => setNewOrder({ ...newOrder, template: e.target.value })} className="w-full px-3 py-2 text-sm border border-[var(--hs-border)] rounded-lg bg-[var(--hs-surface)]">
              <option>Blood Glucose (Fasting)</option>
              <option>Complete Blood Count (CBC)</option>
            </select>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="secondary" onClick={() => setOpenNew(false)}>Cancel</Button>
            <Button type="submit" variant="primary">Create Order</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
};

export const EmergencyPage: React.FC = () => {
  const { state, setState, isFrappeMode } = useStore();
  const navigate = useNavigate();
  const toast = useToast();
  const [search, setSearch] = useState('');
  const [openAdd, setOpenAdd] = useState(false);
  const [liveRows, setLiveRows] = useState<Record<string, unknown>[]>([]);
  const [livePatients, setLivePatients] = useState<{ name: string; patient_name?: string }[]>([]);
  const [loading, setLoading] = useState(false);
  const [form, setForm] = useState({ patientId: '', patientName: '', age: '35', priority: 'High' as EmergencyCase['priority'], complaint: '', assignedDoctor: 'Dr. Ananya Sharma' });

  const loadEmergency = useCallback(async () => {
    if (!isFrappeMode) return;
    setLoading(true);
    try {
      const res = await apiService.fetchEmergencyBoard();
      setLiveRows(res.triage || []);
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Failed to load emergency board');
    } finally {
      setLoading(false);
    }
  }, [isFrappeMode, toast]);

  useEffect(() => {
    loadEmergency();
  }, [loadEmergency]);

  useEffect(() => {
    if (!isFrappeMode || !openAdd) return;
    apiService.fetchPaginated<{ name: string; patient_name?: string }>('Patient', 1, 50, '').then((r) => {
      setLivePatients(r.rows || []);
      if (r.rows?.[0]?.name) setForm((f) => ({ ...f, patientId: r.rows[0].name }));
    }).catch(() => {});
  }, [isFrappeMode, openAdd]);

  const priorityRank: Record<string, number> = { Critical: 0, High: 1, Moderate: 2 };
  const rows = isFrappeMode
    ? liveRows
        .filter((e) => !search || String(e.patient_name || e.patient || '').toLowerCase().includes(search.toLowerCase()) || String(e.chief_complaint || '').toLowerCase().includes(search.toLowerCase()))
        .map((e) => ({
          id: String(e.name),
          patientId: String(e.patient || ''),
          patientName: String(e.patient_name || e.patient || ''),
          priority: String(e.triage_level || 'High'),
          complaint: String(e.chief_complaint || '—'),
          doctor: String(e.arrival_datetime || '').slice(0, 16),
          status: String(e.status || 'Waiting'),
        }))
    : [...state.emergencies]
        .sort((a, b) => (priorityRank[a.priority] ?? 9) - (priorityRank[b.priority] ?? 9))
        .filter((e) => !search || e.patientName.toLowerCase().includes(search.toLowerCase()) || e.complaint.toLowerCase().includes(search.toLowerCase()))
        .map((e) => ({
          id: e.id,
          patientId: '',
          patientName: `${e.patientName} (${e.age}y)`,
          priority: e.priority,
          complaint: e.complaint,
          doctor: e.assignedDoctor,
          status: e.status,
        }));

  const updateStatus = (id: string, status: EmergencyCase['status']) => {
    setState((prev) => ({ ...prev, emergencies: prev.emergencies.map((e) => (e.id === id ? { ...e, status } : e)) }));
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isFrappeMode) {
      try {
        await apiService.quickCreateRecord('Emergency Record', {
          patient: form.patientId,
          triage_level: form.priority,
          chief_complaint: form.complaint,
        });
        toast('Emergency case registered');
        setOpenAdd(false);
        loadEmergency();
      } catch (err) {
        toast(err instanceof Error ? err.message : 'Failed to register emergency case');
      }
      return;
    }
    const rec: EmergencyCase = {
      id: `EMG-${5001 + state.emergencies.length}`,
      patientName: form.patientName,
      age: Number(form.age) || 35,
      priority: form.priority,
      complaint: form.complaint,
      assignedDoctor: form.assignedDoctor,
      arrivedAt: new Date().toISOString().slice(0, 16).replace('T', ' '),
      status: 'Waiting',
    };
    setState((prev) => ({ ...prev, emergencies: [rec, ...prev.emergencies] }));
    setForm({ patientId: '', patientName: '', age: '35', priority: 'High', complaint: '', assignedDoctor: 'Dr. Ananya Sharma' });
    setOpenAdd(false);
  };

  return (
    <div>
      <PageHeader
        title="Emergency Triage"
        help="Triage incoming emergency patients by priority and track immediate care."
        search={search}
        onSearch={setSearch}
        searchPlaceholder="Search patient or complaint..."
        actionLabel="+ New Emergency"
        onAction={() => setOpenAdd(true)}
      />

      <Card className="overflow-hidden">
        {loading && rows.length === 0 ? (
          <LoadingState label="Loading emergency triage..." />
        ) : rows.length === 0 ? (
          <EmptyState title="No active emergency cases" />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="bg-[var(--hs-surface-subtle)] border-b border-[var(--hs-border)] text-xs font-semibold text-[var(--hs-text-muted)]">
                <tr>
                  <th className="px-4 py-3">Case</th>
                  <th className="px-4 py-3">Patient</th>
                  <th className="px-4 py-3">Priority</th>
                  <th className="px-4 py-3">Complaint</th>
                  <th className="px-4 py-3">Arrival / Doctor</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Action</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((em) => (
                  <tr key={em.id} className="border-b border-[var(--hs-border)] last:border-0">
                    <td className="px-4 py-3 font-medium text-[var(--hs-text-muted)]">{em.id}</td>
                    <td className="px-4 py-3 font-semibold text-[var(--hs-text)]">
                      {em.patientId ? (
                        <button type="button" onClick={() => navigate(`/patients/${em.patientId}`)} className="text-[var(--hs-secondary)] hover:underline cursor-pointer">
                          {em.patientName}
                        </button>
                      ) : em.patientName}
                    </td>
                    <td className="px-4 py-3"><StatusBadge label={em.priority} tone={em.priority === 'Critical' ? 'danger' : em.priority === 'High' ? 'warning' : 'info'} /></td>
                    <td className="px-4 py-3 text-[var(--hs-text-muted)]">{em.complaint}</td>
                    <td className="px-4 py-3 text-[var(--hs-text-muted)]">{em.doctor}</td>
                    <td className="px-4 py-3"><StatusBadge label={em.status} /></td>
                    <td className="px-4 py-3">
                      {!isFrappeMode && (
                        <div className="flex gap-1.5">
                          {em.status === 'Waiting' && <Button size="sm" variant="secondary" onClick={() => updateStatus(em.id, 'Under Treatment')}>Treat</Button>}
                          {em.status === 'Under Treatment' && <Button size="sm" variant="primary" onClick={() => updateStatus(em.id, 'Admitted')}>Admit</Button>}
                          {em.status !== 'Discharged' && <Button size="sm" variant="ghost" onClick={() => updateStatus(em.id, 'Discharged')}>Discharge</Button>}
                        </div>
                      )}
                      {isFrappeMode && em.patientId && (
                        <Button size="sm" variant="ghost" onClick={() => navigate(`/patients/${em.patientId}`)}>Patient 360°</Button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <Modal open={openAdd} title="Register Emergency Case" onClose={() => setOpenAdd(false)}>
        <form onSubmit={handleCreate} className="space-y-3.5">
          {isFrappeMode ? (
            <div>
              <label className="block text-xs font-semibold text-[var(--hs-text-muted)] mb-1">Patient *</label>
              <select required value={form.patientId} onChange={(e) => setForm({ ...form, patientId: e.target.value })} className="w-full px-3 py-2 text-sm border border-[var(--hs-border)] rounded-lg bg-[var(--hs-surface)]">
                {livePatients.map((p) => <option key={p.name} value={p.name}>{p.patient_name || p.name}</option>)}
              </select>
            </div>
          ) : (
            <div><label className="block text-xs font-semibold text-[var(--hs-text-muted)] mb-1">Patient Name *</label><input required value={form.patientName} onChange={(e) => setForm({ ...form, patientName: e.target.value })} className="w-full px-3 py-2 text-sm border border-[var(--hs-border)] rounded-lg bg-[var(--hs-surface)]" /></div>
          )}
          <div className="grid grid-cols-2 gap-3">
            <div><label className="block text-xs font-semibold text-[var(--hs-text-muted)] mb-1">Priority</label><select value={form.priority} onChange={(e) => setForm({ ...form, priority: e.target.value as EmergencyCase['priority'] })} className="w-full px-3 py-2 text-sm border border-[var(--hs-border)] rounded-lg bg-[var(--hs-surface)]"><option>Critical</option><option>High</option><option>Moderate</option></select></div>
            <div><label className="block text-xs font-semibold text-[var(--hs-text-muted)] mb-1">Age</label><input type="number" value={form.age} onChange={(e) => setForm({ ...form, age: e.target.value })} className="w-full px-3 py-2 text-sm border border-[var(--hs-border)] rounded-lg bg-[var(--hs-surface)]" /></div>
          </div>
          <div><label className="block text-xs font-semibold text-[var(--hs-text-muted)] mb-1">Chief Complaint *</label><input required value={form.complaint} onChange={(e) => setForm({ ...form, complaint: e.target.value })} className="w-full px-3 py-2 text-sm border border-[var(--hs-border)] rounded-lg bg-[var(--hs-surface)]" /></div>
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="secondary" onClick={() => setOpenAdd(false)}>Cancel</Button>
            <Button type="submit" variant="primary">Register Case</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
