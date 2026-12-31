import React, { useCallback, useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  CalendarClock,
  CreditCard,
  FileText,
  FlaskConical,
  HeartPulse,
  Pill,
  Printer,
  Stethoscope,
  Upload,
} from 'lucide-react';
import { useStore } from '../context/StoreContext';
import { Avatar, Button, Card, EmptyState, LoadingState, Modal, StatusBadge, useToast } from '../components/UI';
import { apiService, logAudit } from '../services/api';

type TabId =
  | 'timeline'
  | 'appointments'
  | 'consultations'
  | 'prescriptions'
  | 'vitals'
  | 'labs'
  | 'admissions'
  | 'nursing'
  | 'billing'
  | 'documents';

interface LivePatient360 {
  profile: {
    name: string;
    patient_name: string;
    sex?: string;
    dob?: string;
    blood_group?: string;
    mobile?: string;
    email?: string;
    status?: string;
    allergies?: string;
    medical_history?: string;
    surgical_history?: string;
    medication?: string;
  };
  timeline: { date: string; type: string; title: string; ref_doctype?: string; ref_name?: string; status?: string }[];
  appointments: Record<string, unknown>[];
  encounters: Record<string, unknown>[];
  prescriptions: Record<string, unknown>[];
  vitals: Record<string, unknown>[];
  lab_tests: Record<string, unknown>[];
  radiology: Record<string, unknown>[];
  admissions: Record<string, unknown>[];
  procedures: Record<string, unknown>[];
  nursing_tasks: Record<string, unknown>[];
  invoices: Record<string, unknown>[];
  insurance: Record<string, unknown>[];
  documents: { name: string; file_name: string; file_url: string; creation: string }[];
}

export const Patient360Page: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const { state, setState, role, isFrappeMode } = useStore();
  const navigate = useNavigate();
  const toast = useToast();
  const [tab, setTab] = useState<TabId>('timeline');
  const [liveData, setLiveData] = useState<LivePatient360 | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [vitalsModal, setVitalsModal] = useState(false);
  const [vForm, setVForm] = useState({ temp: '98.6', pulse: '76', resp: '16', sys: '120', dia: '80', weight: '' });
  const [docs, setDocs] = useState<{ name: string; uploadedAt: string; url?: string }[]>([
    { name: 'Initial_Intake_Summary.pdf', uploadedAt: new Date().toISOString().slice(0, 10) },
  ]);

  const loadLive360 = useCallback(async () => {
    if (!isFrappeMode || !id) return;
    setLoading(true);
    setError('');
    try {
      const res = (await apiService.fetchPatient360(id)) as unknown as LivePatient360;
      setLiveData(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load Patient 360°');
    } finally {
      setLoading(false);
    }
  }, [isFrappeMode, id]);

  useEffect(() => {
    loadLive360();
  }, [loadLive360]);

  if (isFrappeMode && loading && !liveData) {
    return <LoadingState label={`Loading Patient 360° (${id})...`} />;
  }

  if (isFrappeMode && error) {
    return (
      <Card className="p-8 text-center">
        <h1 className="text-lg font-bold mb-2 text-[#D94B4B]">Unable to open Patient 360°</h1>
        <p className="text-sm text-[var(--hs-text-muted)] mb-4">{error}</p>
        <Button onClick={() => navigate('/patients')}>Back to Patients</Button>
      </Card>
    );
  }

  const demoPatient = state.patients.find((p) => p.id === id);
  if (!isFrappeMode && !demoPatient) {
    return (
      <Card className="p-8 text-center">
        <h1 className="text-lg font-bold mb-2">Patient not found</h1>
        <p className="text-sm text-[var(--hs-text-muted)] mb-4">No patient record matches ID {id}.</p>
        <Button onClick={() => navigate('/patients')}>Back to Patients</Button>
      </Card>
    );
  }

  const profile = isFrappeMode && liveData
    ? {
        id: liveData.profile.name,
        name: liveData.profile.patient_name || liveData.profile.name,
        gender: liveData.profile.sex || '—',
        dobOrAge: liveData.profile.dob || '—',
        bloodGroup: liveData.profile.blood_group || '—',
        mobile: liveData.profile.mobile || '—',
        email: liveData.profile.email || '—',
        status: liveData.profile.status || 'Active',
        allergies: liveData.profile.allergies || 'None',
        history: [liveData.profile.medical_history, liveData.profile.surgical_history].filter(Boolean).join(' · ') || 'No recorded history',
        medication: liveData.profile.medication || '',
      }
    : {
        id: demoPatient!.id,
        name: demoPatient!.name,
        gender: demoPatient!.gender,
        dobOrAge: `${demoPatient!.age} yrs`,
        bloodGroup: demoPatient!.bloodGroup,
        mobile: demoPatient!.mobile,
        email: demoPatient!.email,
        status: demoPatient!.status,
        allergies: demoPatient!.allergies,
        history: demoPatient!.history,
        medication: '',
      };

  const appts = (isFrappeMode && liveData ? liveData.appointments : state.appointments.filter((a) => a.patientId === profile.id)) as Record<string, unknown>[];
  const consults = (isFrappeMode && liveData ? liveData.encounters : state.consultations.filter((c) => c.patientId === profile.id)) as Record<string, unknown>[];
  const prescriptions = (isFrappeMode && liveData
    ? liveData.prescriptions
    : state.consultations.filter((c) => c.patientId === profile.id && c.prescription).map((c) => ({
        parent: c.id,
        drug_name: c.prescription,
        dosage: 'As directed',
        period: c.date,
      }))) as Record<string, unknown>[];
  const vitals = (isFrappeMode && liveData ? liveData.vitals : state.vitals.filter((v) => v.patientId === profile.id)) as Record<string, unknown>[];
  const labs = (isFrappeMode && liveData ? liveData.lab_tests : state.labs.filter((l) => l.patientId === profile.id)) as Record<string, unknown>[];
  const radiology = (isFrappeMode && liveData ? liveData.radiology : []) as Record<string, unknown>[];
  const admissions = (isFrappeMode && liveData ? liveData.admissions : state.beds.filter((b) => b.patientId === profile.id)) as Record<string, unknown>[];
  const procedures = (isFrappeMode && liveData ? liveData.procedures : []) as Record<string, unknown>[];
  const nursing = (isFrappeMode && liveData
    ? liveData.nursing_tasks
    : [
        ...state.medRounds.filter((m) => m.patientName === profile.name),
        ...state.nursingTasks.filter((n) => n.patientName === profile.name),
      ]) as Record<string, unknown>[];
  const invoices = (isFrappeMode && liveData ? liveData.invoices : state.invoices.filter((i) => i.patientId === profile.id)) as Record<string, unknown>[];
  const insurance = (isFrappeMode && liveData ? liveData.insurance : state.claims.filter((c) => c.patientName === profile.name)) as Record<string, unknown>[];
  const liveDocs = isFrappeMode && liveData
    ? liveData.documents.map((d) => ({ name: d.file_name, uploadedAt: String(d.creation || '').slice(0, 10), url: d.file_url }))
    : docs;

  const timeline = isFrappeMode && liveData
    ? liveData.timeline
    : [
        ...state.appointments.filter((a) => a.patientId === profile.id).map((a) => ({ date: `${a.date} ${a.time}`, type: 'Appointment', title: `${a.type} with ${a.doctor}`, status: a.status })),
        ...state.consultations.filter((c) => c.patientId === profile.id).map((c) => ({ date: c.date, type: 'Consultation', title: `${c.diagnosis} — Rx: ${c.prescription || 'None'}`, status: c.status })),
        ...state.vitals.filter((v) => v.patientId === profile.id).map((v) => ({ date: v.recordedAt, type: 'Vitals', title: `BP ${v.bp}, Pulse ${v.pulse}, SpO2 ${v.spo2}`, status: 'Recorded' })),
        ...state.labs.filter((l) => l.patientId === profile.id).map((l) => ({ date: l.date, type: 'Lab', title: l.template, status: l.status })),
        ...state.beds.filter((b) => b.patientId === profile.id).map((b) => ({ date: b.admittedAt || '', type: 'IPD Bed', title: `Admitted to ${b.number} (${b.ward})`, status: b.status })),
        ...state.invoices.filter((i) => i.patientId === profile.id).map((i) => ({ date: i.date, type: 'Billing', title: `${i.id}: INR ${i.total.toLocaleString()} (${i.description})`, status: i.status })),
      ].sort((a, b) => b.date.localeCompare(a.date));

  const tabs: { id: TabId; label: string; count: number }[] = [
    { id: 'timeline', label: 'Overview & Timeline', count: timeline.length },
    { id: 'appointments', label: 'Appointments', count: appts.length },
    { id: 'consultations', label: 'Consultations', count: consults.length },
    { id: 'prescriptions', label: 'Prescriptions', count: prescriptions.length },
    { id: 'vitals', label: 'Vitals', count: vitals.length },
    { id: 'labs', label: 'Lab & Radiology', count: labs.length + radiology.length },
    { id: 'admissions', label: 'IPD & Procedures', count: admissions.length + procedures.length },
    { id: 'nursing', label: 'Nursing', count: nursing.length },
    { id: 'billing', label: 'Billing & Insurance', count: invoices.length + insurance.length },
    { id: 'documents', label: 'Documents', count: liveDocs.length },
  ];

  const handleUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (isFrappeMode) {
      try {
        await apiService.uploadPatientFile(profile.id, file);
        toast(`Uploaded ${file.name}`);
        loadLive360();
      } catch (err) {
        toast(err instanceof Error ? err.message : 'File upload failed');
      }
      return;
    }
    setDocs((prev) => [{ name: file.name, uploadedAt: new Date().toISOString().slice(0, 10) }, ...prev]);
    logAudit(role, 'Upload Document', 'Patient', profile.id);
    toast(`Attached ${file.name}`);
  };

  const handleSaveVitals = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isFrappeMode) {
      try {
        await apiService.quickRecordVitals({
          patient: profile.id,
          temperature: vForm.temp,
          pulse: vForm.pulse,
          respiratory_rate: vForm.resp,
          bp_systolic: vForm.sys,
          bp_diastolic: vForm.dia,
          weight: vForm.weight,
          submit: 1,
        });
        toast('Vital Signs recorded');
        setVitalsModal(false);
        loadLive360();
      } catch (err) {
        toast(err instanceof Error ? err.message : 'Failed to save vitals');
      }
      return;
    }
    setState((prev) => ({
      ...prev,
      vitals: [
        {
          id: `VIT-${Date.now().toString().slice(-4)}`,
          patientId: profile.id,
          patientName: profile.name,
          recordedAt: new Date().toISOString().slice(0, 16).replace('T', ' '),
          temperature: `${vForm.temp}°F`,
          pulse: `${vForm.pulse} bpm`,
          bp: `${vForm.sys}/${vForm.dia}`,
          spo2: '98%',
          weight: vForm.weight || '-',
          notes: 'Recorded from Patient 360°',
        },
        ...prev.vitals,
      ],
    }));
    toast('Vitals recorded');
    setVitalsModal(false);
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <button type="button" onClick={() => navigate('/patients')} className="inline-flex items-center gap-1.5 text-sm font-semibold text-[var(--hs-secondary)] hover:underline cursor-pointer">
          <ArrowLeft className="w-4 h-4" /> Back to Patients
        </button>
        <div className="flex flex-wrap gap-2">
          {['Admin', 'Doctor', 'Nurse'].includes(role) && (
            <Button variant="secondary" size="sm" onClick={() => setVitalsModal(true)}>
              <HeartPulse className="w-3.5 h-3.5 text-[var(--hs-secondary)]" /> Record Vitals
            </Button>
          )}
          {['Admin', 'Doctor', 'Nurse'].includes(role) && (
            <Button variant="secondary" size="sm" onClick={() => navigate('/appointments')}>
              <CalendarClock className="w-3.5 h-3.5 text-[var(--hs-secondary)]" /> Appointments
            </Button>
          )}
          {['Admin', 'Doctor'].includes(role) && (
            <Button variant="secondary" size="sm" onClick={() => navigate('/consultations')}>
              <Stethoscope className="w-3.5 h-3.5 text-[var(--hs-secondary)]" /> Consultations
            </Button>
          )}
          {['Admin', 'Doctor', 'Lab'].includes(role) && (
            <Button variant="secondary" size="sm" onClick={() => navigate('/lab')}>
              <FlaskConical className="w-3.5 h-3.5 text-[var(--hs-secondary)]" /> Lab Orders
            </Button>
          )}
          {['Admin', 'Accounts'].includes(role) && (
            <Button variant="secondary" size="sm" onClick={() => navigate('/billing')}>
              <CreditCard className="w-3.5 h-3.5 text-[var(--hs-secondary)]" /> Billing
            </Button>
          )}
          <Button variant="primary" size="sm" onClick={() => window.print()}>
            <Printer className="w-3.5 h-3.5" /> Print Summary
          </Button>
        </div>
      </div>

      {/* Unified Patient Header */}
      <Card className="p-5">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex items-start gap-4">
            <Avatar name={profile.name} size="md" />
            <div>
              <div className="flex items-center gap-2.5 flex-wrap">
                <h1 className="text-xl font-bold">{profile.name}</h1>
                <StatusBadge label={profile.status} />
                <StatusBadge label={isFrappeMode ? 'Live EHR' : 'Demo'} tone={isFrappeMode ? 'success' : 'info'} />
              </div>
              <p className="text-sm text-[var(--hs-text-muted)] mt-0.5">
                {profile.id} · {profile.gender} · {profile.dobOrAge} · Blood Group: <strong>{profile.bloodGroup}</strong> · {profile.mobile} {profile.email && profile.email !== '—' ? `· ${profile.email}` : ''}
              </p>
              <p className="text-xs text-[var(--hs-text-muted)] mt-1.5">
                <strong>Medical &amp; Surgical History:</strong> {profile.history}
                {profile.medication ? ` · Current Meds: ${profile.medication}` : ''}
              </p>
            </div>
          </div>
          <StatusBadge
            label={!profile.allergies || profile.allergies === 'None' ? 'No Known Allergies' : `Allergy: ${profile.allergies}`}
            tone={!profile.allergies || profile.allergies === 'None' ? 'neutral' : 'danger'}
          />
        </div>
      </Card>

      <div className="flex flex-wrap gap-1.5">
        {tabs.map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id)}
            className={`px-3.5 py-2 rounded-xl text-xs font-semibold border cursor-pointer transition-colors ${
              tab === t.id
                ? 'bg-[var(--hs-secondary)] text-white border-[var(--hs-secondary)]'
                : 'bg-[var(--hs-surface)] text-[var(--hs-text-muted)] border-[var(--hs-border)] hover:bg-[var(--hs-surface-subtle)]'
            }`}
          >
            {t.label} ({t.count})
          </button>
        ))}
      </div>

      <Card className="p-5">
        {tab === 'timeline' && (
          <div className="space-y-3">
            <h2 className="text-base font-bold mb-2">Patient Journey Timeline</h2>
            {timeline.length === 0 ? (
              <EmptyState title="No clinical events yet" description="Appointments, vitals, labs, and invoices will appear here." />
            ) : (
              timeline.map((ev, idx) => (
                <div key={idx} className="flex items-center justify-between gap-3 p-3 rounded-xl border border-[var(--hs-border)] bg-[var(--hs-surface-subtle)]">
                  <div>
                    <div className="text-xs font-semibold text-[var(--hs-text-muted)]">{ev.date || '—'} · {ev.type}</div>
                    <div className="text-sm font-semibold mt-0.5">{ev.title}</div>
                  </div>
                  <StatusBadge label={ev.status || 'Recorded'} />
                </div>
              ))
            )}
          </div>
        )}

        {tab === 'appointments' && (
          <div className="space-y-2">
            {appts.length === 0 ? <EmptyState title="No appointments" /> : appts.map((a, idx) => (
              <div key={String(a.name || a.id || idx)} className="flex justify-between items-center p-3 rounded-xl border border-[var(--hs-border)] text-sm">
                <div>
                  <strong>{String(a.appointment_date || a.date || '')} {String(a.appointment_time || a.time || '')}</strong> — {String(a.practitioner_name || a.doctor || '')} ({String(a.department || '')})
                </div>
                <StatusBadge label={String(a.status || 'Open')} />
              </div>
            ))}
          </div>
        )}

        {tab === 'consultations' && (
          <div className="space-y-2">
            {consults.length === 0 ? <EmptyState title="No consultations recorded" /> : consults.map((c, idx) => (
              <div key={String(c.name || c.id || idx)} className="p-3 rounded-xl border border-[var(--hs-border)] text-sm space-y-1">
                <div className="flex justify-between">
                  <strong>{String(c.encounter_date || c.date || '')} — {String(c.practitioner_name || c.doctor || '')}</strong>
                  <StatusBadge label={c.docstatus === 1 || c.status === 'Signed' ? 'Signed' : 'Draft'} />
                </div>
                {Boolean(c.medical_department) && <div className="text-xs text-[var(--hs-text-muted)]">{String(c.medical_department)}</div>}
                <div><span className="text-[var(--hs-text-muted)]">Notes / Diagnosis:</span> {String(c.encounter_comment || c.diagnosis || '—')}</div>
              </div>
            ))}
          </div>
        )}

        {tab === 'prescriptions' && (
          <div className="space-y-2">
            {prescriptions.length === 0 ? <EmptyState title="No prescriptions" /> : prescriptions.map((rx, idx) => (
              <div key={idx} className="p-3 rounded-xl border border-[var(--hs-border)] text-sm flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <Pill className="w-4 h-4 text-[var(--hs-secondary)] shrink-0" />
                  <div>
                    <div className="font-semibold">{String(rx.drug_name || rx.drug_code || 'Medication')}</div>
                    <div className="text-xs text-[var(--hs-text-muted)]">
                      {String(rx.dosage || '—')} · {String(rx.period || '—')} {rx.comment ? `· ${String(rx.comment)}` : ''}
                    </div>
                  </div>
                </div>
                <StatusBadge label={String(rx.parent || 'Rx')} tone="info" />
              </div>
            ))}
          </div>
        )}

        {tab === 'vitals' && (
          <div className="space-y-2">
            {vitals.length === 0 ? <EmptyState title="No vitals recorded" /> : vitals.map((v, idx) => (
              <div key={String(v.name || v.id || idx)} className="p-3 rounded-xl border border-[var(--hs-border)] text-sm flex flex-wrap justify-between gap-2">
                <span>
                  <strong>{String(v.signs_date || v.recordedAt || '')} {String(v.signs_time || '')}</strong> — Temp: {String(v.temperature || '—')}, Pulse: {String(v.pulse || '—')}, BP: {v.bp_systolic ? `${v.bp_systolic}/${v.bp_diastolic}` : String(v.bp || '—')}
                </span>
                <StatusBadge label={v.docstatus === 1 ? 'Submitted' : 'Recorded'} tone="success" />
              </div>
            ))}
          </div>
        )}

        {tab === 'labs' && (
          <div className="space-y-3">
            {labs.length === 0 && radiology.length === 0 ? <EmptyState title="No lab or radiology reports" /> : (
              <>
                {labs.map((l, idx) => (
                  <div key={String(l.name || l.id || idx)} className="p-3 rounded-xl border border-[var(--hs-border)] text-sm flex justify-between items-center">
                    <div>
                      <strong>{String(l.template || l.name)}</strong>
                      <div className="text-xs text-[var(--hs-text-muted)]">{String(l.department || 'Laboratory')} · {String(l.result_date || l.date || 'Pending')}</div>
                    </div>
                    <StatusBadge label={l.docstatus === 1 ? 'Signed' : String(l.status || 'Draft')} />
                  </div>
                ))}
                {radiology.map((r, idx) => (
                  <div key={String(r.name || idx)} className="p-3 rounded-xl border border-[var(--hs-border)] text-sm flex justify-between items-center">
                    <div>
                      <strong>Radiology / Observation: {String(r.observation_template || r.name)}</strong>
                      <div className="text-xs text-[var(--hs-text-muted)]">{String(r.posting_date || '')}</div>
                    </div>
                    <StatusBadge label={String(r.status || 'Recorded')} />
                  </div>
                ))}
              </>
            )}
          </div>
        )}

        {tab === 'admissions' && (
          <div className="space-y-2">
            {admissions.length === 0 && procedures.length === 0 ? <EmptyState title="No admissions or procedures" /> : (
              <>
                {admissions.map((b, idx) => (
                  <div key={String(b.name || b.id || idx)} className="p-3 rounded-xl border border-[var(--hs-border)] text-sm flex justify-between items-center">
                    <div>
                      <strong>{String(b.name || b.number)}</strong> — {String(b.medical_department || b.ward || 'IPD')} ({String(b.primary_practitioner || b.doctor || '—')})
                    </div>
                    <StatusBadge label={String(b.status || 'Admitted')} />
                  </div>
                ))}
                {procedures.map((p, idx) => (
                  <div key={String(p.name || idx)} className="p-3 rounded-xl border border-[var(--hs-border)] text-sm flex justify-between items-center">
                    <div>
                      <strong>Procedure: {String(p.procedure_template || p.name)}</strong> · {String(p.start_date || '')}
                    </div>
                    <StatusBadge label={String(p.status || 'Scheduled')} />
                  </div>
                ))}
              </>
            )}
          </div>
        )}

        {tab === 'nursing' && (
          <div className="space-y-2">
            {nursing.length === 0 ? <EmptyState title="No nursing tasks" /> : nursing.map((n, idx) => (
              <div key={idx} className="p-3 rounded-xl border border-[var(--hs-border)] text-sm flex justify-between">
                <span>{String(n.title || n.activity || n.medicine || n.task || 'Task')}</span>
                <StatusBadge label={String(n.status || 'Pending')} />
              </div>
            ))}
          </div>
        )}

        {tab === 'billing' && (
          <div className="space-y-2">
            {invoices.length === 0 && insurance.length === 0 ? <EmptyState title="No invoices or insurance policies" /> : (
              <>
                {invoices.map((i, idx) => (
                  <div key={String(i.name || i.id || idx)} className="p-3 rounded-xl border border-[var(--hs-border)] text-sm flex justify-between items-center">
                    <div>
                      <strong>{String(i.name || i.id)}</strong> — {String(i.posting_date || i.date || '')} · Total: INR {Number(i.grand_total ?? i.total ?? 0).toLocaleString()}
                      {Number(i.outstanding_amount || 0) > 0 && (
                        <span className="text-xs text-[#D94B4B] ml-2">(Due: INR {Number(i.outstanding_amount).toLocaleString()})</span>
                      )}
                    </div>
                    <StatusBadge label={String(i.status || 'Unpaid')} />
                  </div>
                ))}
                {insurance.map((ins, idx) => (
                  <div key={String(ins.name || ins.id || idx)} className="p-3 rounded-xl border border-[var(--hs-border)] text-sm flex justify-between items-center">
                    <span><strong>{String(ins.insurance_plan || ins.insurer || 'Policy')}</strong> — {String(ins.policy_number || ins.policyNo || ins.name)}</span>
                    <StatusBadge label={ins.docstatus === 1 ? 'Active' : String(ins.status || 'Draft')} />
                  </div>
                ))}
              </>
            )}
          </div>
        )}

        {tab === 'documents' && (
          <div className="space-y-3">
            <label className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-semibold rounded-xl bg-[var(--hs-secondary)] text-white cursor-pointer">
              <Upload className="w-3.5 h-3.5" /> Attach Clinical Document
              <input type="file" className="hidden" onChange={handleUpload} />
            </label>
            {liveDocs.length === 0 ? <EmptyState title="No documents attached" /> : (
              <ul className="space-y-2">
                {liveDocs.map((d, i) => (
                  <li key={i} className="p-3 rounded-xl border border-[var(--hs-border)] text-sm flex items-center justify-between">
                    <span className="inline-flex items-center gap-2">
                      <FileText className="w-4 h-4 text-[var(--hs-secondary)]" />
                      {d.url ? (
                        <a href={d.url} target="_blank" rel="noreferrer" className="hover:underline text-[var(--hs-secondary)] font-medium">
                          {d.name}
                        </a>
                      ) : (
                        d.name
                      )}
                    </span>
                    <span className="text-xs text-[var(--hs-text-muted)]">{d.uploadedAt}</span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}
      </Card>

      <Modal open={vitalsModal} title={`Record Vitals — ${profile.name}`} onClose={() => setVitalsModal(false)}>
        <form onSubmit={handleSaveVitals} className="grid grid-cols-2 gap-3">
          <div><label className="block text-xs font-semibold text-[var(--hs-text-muted)] mb-1">Temp (°F)</label><input value={vForm.temp} onChange={(e) => setVForm({ ...vForm, temp: e.target.value })} className="w-full px-3 py-2 text-sm border border-[var(--hs-border)] rounded-lg bg-[var(--hs-surface)]" /></div>
          <div><label className="block text-xs font-semibold text-[var(--hs-text-muted)] mb-1">Pulse (bpm)</label><input value={vForm.pulse} onChange={(e) => setVForm({ ...vForm, pulse: e.target.value })} className="w-full px-3 py-2 text-sm border border-[var(--hs-border)] rounded-lg bg-[var(--hs-surface)]" /></div>
          <div><label className="block text-xs font-semibold text-[var(--hs-text-muted)] mb-1">BP Systolic</label><input value={vForm.sys} onChange={(e) => setVForm({ ...vForm, sys: e.target.value })} className="w-full px-3 py-2 text-sm border border-[var(--hs-border)] rounded-lg bg-[var(--hs-surface)]" /></div>
          <div><label className="block text-xs font-semibold text-[var(--hs-text-muted)] mb-1">BP Diastolic</label><input value={vForm.dia} onChange={(e) => setVForm({ ...vForm, dia: e.target.value })} className="w-full px-3 py-2 text-sm border border-[var(--hs-border)] rounded-lg bg-[var(--hs-surface)]" /></div>
          <div><label className="block text-xs font-semibold text-[var(--hs-text-muted)] mb-1">Resp. Rate</label><input value={vForm.resp} onChange={(e) => setVForm({ ...vForm, resp: e.target.value })} className="w-full px-3 py-2 text-sm border border-[var(--hs-border)] rounded-lg bg-[var(--hs-surface)]" /></div>
          <div><label className="block text-xs font-semibold text-[var(--hs-text-muted)] mb-1">Weight (kg)</label><input value={vForm.weight} onChange={(e) => setVForm({ ...vForm, weight: e.target.value })} className="w-full px-3 py-2 text-sm border border-[var(--hs-border)] rounded-lg bg-[var(--hs-surface)]" /></div>
          <div className="col-span-2 flex justify-end gap-2 pt-2">
            <Button variant="secondary" onClick={() => setVitalsModal(false)}>Cancel</Button>
            <Button type="submit" variant="primary">Save &amp; Submit Vitals</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
