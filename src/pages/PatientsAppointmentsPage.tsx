import React, { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Calendar, List } from 'lucide-react';
import { useStore } from '../context/StoreContext';
import { apiService, frappeRequest } from '../services/api';
import { Avatar, Button, Card, EmptyState, LoadingState, Modal, PageHeader, Pagination, StatusBadge, useToast } from '../components/UI';
import { Appointment, Patient } from '../types';

export const PatientsPage: React.FC = () => {
  const { state, setState, isFrappeMode } = useStore();
  const navigate = useNavigate();
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [liveRows, setLiveRows] = useState<Record<string, unknown>[]>([]);
  const [liveTotal, setLiveTotal] = useState(0);
  const [loading, setLoading] = useState(false);
  const [openAdd, setOpenAdd] = useState(false);
  const [dupWarning, setDupWarning] = useState<{ name: string; patient_name: string } | null>(null);
  const toast = useToast();
  const [form, setForm] = useState({ name: '', gender: '' as '' | 'Male' | 'Female' | 'Other', age: '', bloodGroup: 'O+', mobile: '', email: '', allergies: '' });
  const [error, setError] = useState('');

  const loadPatients = useCallback(async () => {
    if (!isFrappeMode) return;
    setLoading(true);
    try {
      const res = await apiService.fetchPaginated('Patient', page, 15, search);
      setLiveRows(res.rows || []);
      setLiveTotal(res.total || 0);
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Failed to load patients');
    } finally {
      setLoading(false);
    }
  }, [isFrappeMode, page, search, toast]);

  useEffect(() => {
    loadPatients();
  }, [loadPatients]);

  const demoFiltered = state.patients.filter(
    (p) =>
      !search ||
      p.name.toLowerCase().includes(search.toLowerCase()) ||
      p.id.toLowerCase().includes(search.toLowerCase()) ||
      p.mobile.includes(search)
  );

  const rows = isFrappeMode
    ? liveRows.map((p) => ({
        id: String(p.name),
        name: String(p.patient_name || p.name),
        gender: String(p.sex || '—'),
        ageLabel: '',
        bloodGroup: String(p.blood_group || '—'),
        mobile: String(p.mobile || '—'),
        status: String(p.status || 'Active'),
      }))
    : demoFiltered.map((p) => ({
        id: p.id,
        name: p.name,
        gender: p.gender,
        ageLabel: `, ${p.age}y`,
        bloodGroup: p.bloodGroup,
        mobile: p.mobile,
        status: p.status,
      }));

  const submitRegistration = async (confirmDup = 0) => {
    if (!form.name.trim() || !form.gender) {
      setError('Patient name and gender are required.');
      return;
    }
    if (isFrappeMode) {
      const parts = form.name.trim().split(/\s+/);
      const first_name = parts[0];
      const last_name = parts.slice(1).join(' ');
      try {
        const res = await apiService.quickRegisterPatient({
          first_name,
          last_name,
          sex: form.gender,
          mobile: form.mobile.trim(),
          email: form.email.trim(),
          blood_group: form.bloodGroup,
          confirm_duplicate: confirmDup,
        });
        if (res.duplicate_mobile && res.existing) {
          setDupWarning(res.existing);
          return;
        }
        setDupWarning(null);
        setForm({ name: '', gender: '', age: '', bloodGroup: 'O+', mobile: '', email: '', allergies: '' });
        setError('');
        setOpenAdd(false);
        toast(`Registered ${res.patient_name || res.name}`);
        loadPatients();
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Registration failed');
      }
      return;
    }

    if (form.mobile && !confirmDup && state.patients.some((p) => p.mobile === form.mobile.trim())) {
      setError(`A patient with mobile ${form.mobile} is already registered.`);
      return;
    }
    const newPatient: Patient = {
      id: `PAT-${1001 + state.patients.length}`,
      name: form.name.trim(),
      gender: form.gender,
      age: Number(form.age) || 30,
      bloodGroup: form.bloodGroup,
      mobile: form.mobile.trim(),
      email: form.email.trim(),
      allergies: form.allergies.trim() || 'None',
      history: 'No chronic conditions',
      status: 'Active',
      registeredAt: new Date().toISOString().slice(0, 10),
    };
    setState((prev) => ({ ...prev, patients: [newPatient, ...prev.patients] }));
    setForm({ name: '', gender: '', age: '', bloodGroup: 'O+', mobile: '', email: '', allergies: '' });
    setError('');
    setOpenAdd(false);
    toast(`Registered ${newPatient.name}`);
  };

  return (
    <div>
      <PageHeader
        title="Patients"
        help="Register new patients, search demographics and open unified Patient 360°."
        search={search}
        onSearch={(v) => { setSearch(v); setPage(1); }}
        searchPlaceholder="Search name, ID or mobile..."
        actionLabel="+ Register Patient"
        onAction={() => { setError(''); setDupWarning(null); setOpenAdd(true); }}
      />

      <Card className="overflow-hidden">
        {loading && rows.length === 0 ? (
          <LoadingState label="Loading patient directory..." />
        ) : rows.length === 0 ? (
          <EmptyState title="No patients found" />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="bg-[var(--hs-surface-subtle)] border-b border-[var(--hs-border)] text-xs font-semibold text-[var(--hs-text-muted)]">
                <tr>
                  <th className="px-4 py-3">ID</th>
                  <th className="px-4 py-3">Name</th>
                  <th className="px-4 py-3">Gender / Age</th>
                  <th className="px-4 py-3">Blood Group</th>
                  <th className="px-4 py-3">Mobile</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Action</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((p) => (
                  <tr key={p.id} className="border-b border-[var(--hs-border)] last:border-0 hover:bg-[var(--hs-surface-subtle)]">
                    <td className="px-4 py-3 font-medium text-[var(--hs-text-muted)]">{p.id}</td>
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-2.5">
                        <Avatar name={p.name} />
                        <span className="font-semibold text-[var(--hs-text)]">{p.name}</span>
                      </div>
                    </td>
                    <td className="px-4 py-3 text-[var(--hs-text-muted)]">{p.gender}{p.ageLabel}</td>
                    <td className="px-4 py-3 text-[var(--hs-text)]">{p.bloodGroup}</td>
                    <td className="px-4 py-3 text-[var(--hs-text-muted)]">{p.mobile}</td>
                    <td className="px-4 py-3"><StatusBadge label={p.status} /></td>
                    <td className="px-4 py-3">
                      <button
                        type="button"
                        onClick={() => navigate(`/patients/${p.id}`)}
                        className="text-xs font-semibold text-[var(--hs-secondary)] hover:underline cursor-pointer"
                      >
                        Open 360°
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {isFrappeMode && <Pagination page={page} pageSize={15} total={liveTotal} onPageChange={setPage} />}
      </Card>

      <Modal open={openAdd} title="Register New Patient" onClose={() => setOpenAdd(false)}>
        <form onSubmit={(e) => { e.preventDefault(); submitRegistration(0); }} className="space-y-3.5">
          {error && <div className="p-2.5 text-xs font-semibold rounded-lg bg-[#FCECEC] text-[#D94B4B] border border-[#F4C4C4]">{error}</div>}
          {dupWarning && (
            <div className="p-3 text-xs rounded-lg bg-[#FDF5E7] text-[#B57614] border border-[#F4DBAF] flex items-center justify-between gap-2">
              <span>Duplicate mobile found for <strong>{dupWarning.patient_name}</strong> ({dupWarning.name}). Register anyway?</span>
              <Button size="sm" variant="primary" onClick={() => submitRegistration(1)}>Confirm</Button>
            </div>
          )}
          <div>
            <label className="block text-xs font-semibold text-[var(--hs-text-muted)] mb-1">Full Name *</label>
            <input required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} className="w-full px-3 py-2 text-sm border border-[var(--hs-border)] rounded-lg bg-[var(--hs-surface)]" />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-[var(--hs-text-muted)] mb-1">Gender *</label>
              <select required value={form.gender} onChange={(e) => setForm({ ...form, gender: e.target.value as 'Male' | 'Female' | 'Other' })} className="w-full px-3 py-2 text-sm border border-[var(--hs-border)] rounded-lg bg-[var(--hs-surface)]">
                <option value="">Select gender</option>
                <option value="Male">Male</option>
                <option value="Female">Female</option>
                <option value="Other">Other</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-[var(--hs-text-muted)] mb-1">Blood Group</label>
              <select value={form.bloodGroup} onChange={(e) => setForm({ ...form, bloodGroup: e.target.value })} className="w-full px-3 py-2 text-sm border border-[var(--hs-border)] rounded-lg bg-[var(--hs-surface)]">
                {['O+', 'O-', 'A+', 'A-', 'B+', 'B-', 'AB+', 'AB-'].map((bg) => <option key={bg} value={bg}>{bg}</option>)}
              </select>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-[var(--hs-text-muted)] mb-1">Mobile</label>
              <input value={form.mobile} onChange={(e) => setForm({ ...form, mobile: e.target.value })} className="w-full px-3 py-2 text-sm border border-[var(--hs-border)] rounded-lg bg-[var(--hs-surface)]" />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[var(--hs-text-muted)] mb-1">Email</label>
              <input type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} className="w-full px-3 py-2 text-sm border border-[var(--hs-border)] rounded-lg bg-[var(--hs-surface)]" />
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="secondary" onClick={() => setOpenAdd(false)}>Cancel</Button>
            <Button type="submit" variant="primary">Register Patient</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
};

export const AppointmentsPage: React.FC = () => {
  const { state, setState, isFrappeMode } = useStore();
  const navigate = useNavigate();
  const toast = useToast();
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [viewMode, setViewMode] = useState<'list' | 'calendar'>('list');
  const [openAdd, setOpenAdd] = useState(false);
  const [liveAppts, setLiveAppts] = useState<Record<string, unknown>[]>([]);
  const [liveTotal, setLiveTotal] = useState(0);
  const [livePatients, setLivePatients] = useState<{ name: string; patient_name?: string }[]>([]);
  const [practitioners, setPractitioners] = useState<{ name: string; practitioner_name?: string; department?: string }[]>([]);
  const [loading, setLoading] = useState(false);

  const [form, setForm] = useState({
    patientId: state.patients[0]?.id || '',
    doctor: 'Dr. Ananya Sharma',
    department: 'Cardiology',
    date: new Date().toISOString().slice(0, 10),
    time: '12:00',
    type: 'General Consultation',
  });

  const loadAppts = useCallback(async () => {
    if (!isFrappeMode) return;
    setLoading(true);
    try {
      const res = await apiService.fetchPaginated('Patient Appointment', page, 15, search);
      setLiveAppts(res.rows || []);
      setLiveTotal(res.total || 0);
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Failed to load appointments');
    } finally {
      setLoading(false);
    }
  }, [isFrappeMode, page, search, toast]);

  useEffect(() => {
    loadAppts();
  }, [loadAppts]);

  useEffect(() => {
    if (!isFrappeMode || !openAdd) return;
    apiService.fetchPaginated<{ name: string; patient_name?: string }>('Patient', 1, 50, '').then((r) => {
      setLivePatients(r.rows || []);
      if (r.rows?.[0]?.name) setForm((f) => ({ ...f, patientId: r.rows[0].name }));
    }).catch(() => {});
    frappeRequest<{ name: string; practitioner_name?: string; department?: string }[]>(
      '/api/resource/Healthcare Practitioner?fields=["name","practitioner_name","department"]&limit_page_length=50'
    ).then((rows) => {
      const list = Array.isArray(rows) ? rows : (rows as { data?: [] }).data || [];
      setPractitioners(list);
      if (list[0]?.name) setForm((f) => ({ ...f, doctor: list[0].name, department: list[0].department || '' }));
    }).catch(() => {});
  }, [isFrappeMode, openAdd]);

  const demoFiltered = state.appointments.filter(
    (a) => !search || a.patientName.toLowerCase().includes(search.toLowerCase()) || a.doctor.toLowerCase().includes(search.toLowerCase())
  );

  const rows = isFrappeMode
    ? liveAppts.map((a) => ({
        id: String(a.name),
        patientId: String(a.patient || ''),
        patientName: String(a.patient_name || a.patient || ''),
        doctor: String(a.practitioner_name || a.practitioner || ''),
        department: String(a.department || ''),
        date: String(a.appointment_date || ''),
        time: String(a.appointment_time || ''),
        status: String(a.status || 'Open'),
      }))
    : demoFiltered;

  const handleQueueAction = async (id: string, action: 'Check In' | 'Complete Visit' | Appointment['status']) => {
    if (isFrappeMode) {
      try {
        if (action === 'Check In') await apiService.checkInAppointment(id);
        else if (action === 'Complete Visit') await apiService.executeWorkflowAction('Patient Appointment', id, 'Complete Visit');
        toast(`Updated appointment ${id}`);
        loadAppts();
      } catch (err) {
        toast(err instanceof Error ? err.message : 'Action failed');
      }
      return;
    }
    const nextStatus = action === 'Check In' ? 'Checked In' : action === 'Complete Visit' ? 'Completed' : action;
    setState((prev) => ({
      ...prev,
      appointments: prev.appointments.map((a) => (a.id === id ? { ...a, status: nextStatus } : a)),
    }));
  };

  const handleBook = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isFrappeMode) {
      try {
        const res = await apiService.quickBookAppointment({
          patient: form.patientId,
          practitioner: form.doctor,
          appointment_date: form.date,
          appointment_time: form.time.length === 5 ? `${form.time}:00` : form.time,
          department: form.department || undefined,
        });
        toast(`Booked appointment ${res.name}`);
        setOpenAdd(false);
        loadAppts();
      } catch (err) {
        toast(err instanceof Error ? err.message : 'Booking failed');
      }
      return;
    }
    const patient = state.patients.find((p) => p.id === form.patientId);
    if (!patient) return;
    const appt: Appointment = {
      id: `APT-${2001 + state.appointments.length}`,
      patientId: patient.id,
      patientName: patient.name,
      doctor: form.doctor,
      department: form.department,
      date: form.date,
      time: form.time,
      type: form.type,
      status: 'Open',
    };
    setState((prev) => ({ ...prev, appointments: [appt, ...prev.appointments] }));
    setOpenAdd(false);
    toast('Appointment booked');
  };

  const groupedByDate = rows.reduce<Record<string, typeof rows>>((acc, row) => {
    const key = row.date || 'Unscheduled';
    acc[key] = acc[key] || [];
    acc[key].push(row);
    return acc;
  }, {});

  return (
    <div>
      <PageHeader
        title="Appointments & OPD Queue"
        help="Book appointments, view daily schedules, and manage OPD Check-In and Consultation."
        search={search}
        onSearch={(v) => { setSearch(v); setPage(1); }}
        searchPlaceholder="Search patient or doctor..."
        actionLabel="+ Book Appointment"
        onAction={() => setOpenAdd(true)}
      />

      <div className="flex items-center justify-end gap-1.5 mb-3">
        <Button variant={viewMode === 'list' ? 'primary' : 'secondary'} size="sm" onClick={() => setViewMode('list')}>
          <List className="w-3.5 h-3.5" /> Queue List
        </Button>
        <Button variant={viewMode === 'calendar' ? 'primary' : 'secondary'} size="sm" onClick={() => setViewMode('calendar')}>
          <Calendar className="w-3.5 h-3.5" /> Schedule View
        </Button>
      </div>

      {viewMode === 'calendar' ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {Object.entries(groupedByDate).map(([dateKey, dayRows]) => (
            <Card key={dateKey} className="overflow-hidden">
              <div className="px-4 py-2.5 bg-[#123B46] text-white text-xs font-semibold flex justify-between">
                <span>{dateKey}</span>
                <span>{dayRows.length} Appointments</span>
              </div>
              <div className="divide-y divide-[var(--hs-border)]">
                {dayRows.map((a) => (
                  <div key={a.id} className="p-3 text-xs space-y-1">
                    <div className="flex justify-between items-center">
                      <button type="button" onClick={() => navigate(`/patients/${a.patientId}`)} className="font-semibold text-sm text-[var(--hs-secondary)] hover:underline cursor-pointer">
                        {a.patientName}
                      </button>
                      <StatusBadge label={a.status} />
                    </div>
                    <div className="text-[var(--hs-text-muted)]">{a.time} · {a.doctor} ({a.department})</div>
                  </div>
                ))}
              </div>
            </Card>
          ))}
        </div>
      ) : (
        <Card className="overflow-hidden">
          {loading && rows.length === 0 ? (
            <LoadingState label="Loading appointments..." />
          ) : rows.length === 0 ? (
            <EmptyState title="No appointments found" />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm text-left">
                <thead className="bg-[var(--hs-surface-subtle)] border-b border-[var(--hs-border)] text-xs font-semibold text-[var(--hs-text-muted)]">
                  <tr>
                    <th className="px-4 py-3">ID</th>
                    <th className="px-4 py-3">Patient</th>
                    <th className="px-4 py-3">Doctor &amp; Dept</th>
                    <th className="px-4 py-3">Schedule</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3">Queue Action</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((a) => (
                    <tr key={a.id} className="border-b border-[var(--hs-border)] last:border-0 hover:bg-[var(--hs-surface-subtle)]">
                      <td className="px-4 py-3 font-medium text-[var(--hs-text-muted)]">{a.id}</td>
                      <td className="px-4 py-3">
                        <button type="button" onClick={() => navigate(`/patients/${a.patientId}`)} className="font-semibold text-[var(--hs-secondary)] hover:underline cursor-pointer">
                          {a.patientName}
                        </button>
                      </td>
                      <td className="px-4 py-3 text-[var(--hs-text-muted)]">{a.doctor} · {a.department}</td>
                      <td className="px-4 py-3 text-[var(--hs-text-muted)]">{a.date} {a.time}</td>
                      <td className="px-4 py-3"><StatusBadge label={a.status} /></td>
                      <td className="px-4 py-3">
                        <div className="flex flex-wrap gap-1.5">
                          {['Open', 'Scheduled', 'Confirmed'].includes(a.status) && (
                            <Button variant="secondary" size="sm" onClick={() => handleQueueAction(a.id, 'Check In')}>
                              Check In
                            </Button>
                          )}
                          {a.status === 'Checked In' && (
                            <Button variant="primary" size="sm" onClick={() => navigate('/consultations')}>
                              Consult
                            </Button>
                          )}
                          {['Checked In', 'In Consultation'].includes(a.status) && (
                            <Button variant="ghost" size="sm" onClick={() => handleQueueAction(a.id, 'Complete Visit')}>
                              Complete
                            </Button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          {isFrappeMode && <Pagination page={page} pageSize={15} total={liveTotal} onPageChange={setPage} />}
        </Card>
      )}

      <Modal open={openAdd} title="Book Appointment" onClose={() => setOpenAdd(false)}>
        <form onSubmit={handleBook} className="space-y-3.5">
          <div>
            <label className="block text-xs font-semibold text-[var(--hs-text-muted)] mb-1">Patient *</label>
            <select required value={form.patientId} onChange={(e) => setForm({ ...form, patientId: e.target.value })} className="w-full px-3 py-2 text-sm border border-[var(--hs-border)] rounded-lg bg-[var(--hs-surface)]">
              {(isFrappeMode ? livePatients : state.patients).map((p) => {
                const pid = 'id' in p ? p.id : p.name;
                const pname = 'name' in p && 'id' in p ? p.name : (p as { patient_name?: string; name: string }).patient_name || p.name;
                return <option key={pid} value={pid}>{pname} ({pid})</option>;
              })}
            </select>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-[var(--hs-text-muted)] mb-1">Practitioner</label>
              <select
                value={form.doctor}
                onChange={(e) => {
                  const pr = practitioners.find((x) => x.name === e.target.value);
                  setForm({ ...form, doctor: e.target.value, department: pr?.department || form.department });
                }}
                className="w-full px-3 py-2 text-sm border border-[var(--hs-border)] rounded-lg bg-[var(--hs-surface)]"
              >
                {isFrappeMode && practitioners.length > 0 ? (
                  practitioners.map((pr) => <option key={pr.name} value={pr.name}>{pr.practitioner_name || pr.name}</option>)
                ) : (
                  <>
                    <option>Dr. Ananya Sharma</option>
                    <option>Dr. Rajesh Menon</option>
                    <option>Dr. Priya Nair</option>
                  </>
                )}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-[var(--hs-text-muted)] mb-1">Department</label>
              <input value={form.department} onChange={(e) => setForm({ ...form, department: e.target.value })} className="w-full px-3 py-2 text-sm border border-[var(--hs-border)] rounded-lg bg-[var(--hs-surface)]" />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-[var(--hs-text-muted)] mb-1">Date</label>
              <input type="date" required value={form.date} onChange={(e) => setForm({ ...form, date: e.target.value })} className="w-full px-3 py-2 text-sm border border-[var(--hs-border)] rounded-lg bg-[var(--hs-surface)]" />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[var(--hs-text-muted)] mb-1">Time</label>
              <input type="time" required value={form.time} onChange={(e) => setForm({ ...form, time: e.target.value })} className="w-full px-3 py-2 text-sm border border-[var(--hs-border)] rounded-lg bg-[var(--hs-surface)]" />
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="secondary" onClick={() => setOpenAdd(false)}>Cancel</Button>
            <Button type="submit" variant="primary">Confirm Booking</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
