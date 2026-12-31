import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { AlertCircle, BedDouble, CalendarClock, CreditCard, FlaskConical, Siren, Users } from 'lucide-react';
import { useStore } from '../context/StoreContext';
import { Card, PageHeader, StatusBadge } from '../components/UI';

export const DashboardPage: React.FC = () => {
  const { state } = useStore();
  const navigate = useNavigate();
  const [search, setSearch] = useState('');

  const occupiedBeds = state.beds.filter((b) => b.status === 'Occupied').length;
  const vacantBeds = state.beds.filter((b) => b.status === 'Vacant').length;
  const pendingLabs = state.labs.filter((l) => l.status !== 'Signed').length;
  const openEmergencies = state.emergencies.filter((e) => e.status !== 'Discharged').length;
  const outstanding = state.invoices.reduce((sum, inv) => sum + Math.max(inv.total - inv.paid, 0), 0);

  const kpis = [
    { label: 'Active Patients', value: state.patients.length, sub: 'Total registered', icon: Users, path: '/patients' },
    { label: "Today's Appointments", value: state.appointments.length, sub: `${state.appointments.filter((a) => a.status === 'Checked In').length} Checked In`, icon: CalendarClock, path: '/appointments' },
    { label: 'Bed Occupancy', value: `${occupiedBeds}/${state.beds.length}`, sub: `${vacantBeds} Vacant`, icon: BedDouble, path: '/beds' },
    { label: 'Pending Lab Reports', value: pendingLabs, sub: 'Awaiting completion', icon: FlaskConical, path: '/lab' },
    { label: 'Active Emergencies', value: openEmergencies, sub: `${state.emergencies.filter((e) => e.priority === 'Critical').length} Critical`, icon: Siren, path: '/emergency' },
    { label: 'Outstanding Billing', value: `INR ${outstanding.toLocaleString()}`, sub: `${state.invoices.filter((i) => i.status !== 'Paid').length} Unpaid invoices`, icon: CreditCard, path: '/billing' },
  ];

  const queue = state.appointments.filter(
    (a) =>
      !search ||
      a.patientName.toLowerCase().includes(search.toLowerCase()) ||
      a.doctor.toLowerCase().includes(search.toLowerCase()) ||
      a.department.toLowerCase().includes(search.toLowerCase())
  );

  const alerts = [
    ...state.emergencies
      .filter((e) => e.priority === 'Critical' && e.status !== 'Discharged')
      .map((e) => ({ id: e.id, text: `Critical emergency: ${e.patientName} (${e.complaint})`, tone: 'danger' as const, path: '/emergency' })),
    ...state.labs
      .filter((l) => l.status !== 'Signed')
      .map((l) => ({ id: l.id, text: `Lab pending: ${l.template} for ${l.patientName}`, tone: 'warning' as const, path: '/lab' })),
    ...state.medicines
      .filter((m) => m.stock <= m.reorderLevel)
      .map((m) => ({ id: m.id, text: `${m.stock === 0 ? 'Out of stock' : 'Low stock'}: ${m.name} (${m.stock} left)`, tone: 'warning' as const, path: '/pharmacy' })),
  ];

  return (
    <div>
      <PageHeader
        title="Hospital Command Center"
        help="Monitor hospital operations, patient queue, bed occupancy and alerts."
        search={search}
        onSearch={setSearch}
        searchPlaceholder="Filter queue..."
        actionLabel="+ New Appointment"
        onAction={() => navigate('/appointments')}
      />

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 mb-6">
        {kpis.map((k) => {
          const Icon = k.icon;
          return (
            <button
              key={k.label}
              type="button"
              onClick={() => navigate(k.path)}
              className="text-left bg-white border border-[var(--hs-border)] rounded-[14px] p-4 shadow-[0_1px_3px_rgba(20,35,59,0.05)] hover:border-[var(--hs-secondary)] transition-colors cursor-pointer"
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold uppercase tracking-wide text-[var(--hs-text-muted)]">{k.label}</span>
                <Icon className="w-4 h-4 text-[var(--hs-secondary)]" aria-hidden="true" />
              </div>
              <div className="text-2xl font-bold text-[var(--hs-text)] mt-2">{k.value}</div>
              <div className="text-xs font-medium text-[var(--hs-text-muted)] mt-1">{k.sub}</div>
            </button>
          );
        })}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <Card className="p-5">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-base font-bold text-[var(--hs-text)] flex items-center gap-2">
              <AlertCircle className="w-4 h-4 text-[#D99121]" aria-hidden="true" />
              Needs Attention ({alerts.length})
            </h2>
          </div>
          {alerts.length === 0 ? (
            <p className="text-sm text-[var(--hs-text-muted)]">No pending alerts.</p>
          ) : (
            <div className="space-y-2.5">
              {alerts.map((al) => (
                <div
                  key={al.id}
                  className="flex items-center justify-between gap-3 p-3 rounded-lg border border-[var(--hs-border)] bg-[var(--hs-surface-subtle)]"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <StatusBadge label={al.tone === 'danger' ? 'Critical' : 'Attention'} tone={al.tone} />
                    <span className="text-sm text-[var(--hs-text)] truncate">{al.text}</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => navigate(al.path)}
                    className="text-xs font-semibold text-[var(--hs-secondary)] hover:underline shrink-0 cursor-pointer"
                  >
                    Open
                  </button>
                </div>
              ))}
            </div>
          )}
        </Card>

        <Card className="p-5">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-base font-bold text-[var(--hs-text)]">Today&apos;s OPD Queue ({queue.length})</h2>
            <button
              type="button"
              onClick={() => navigate('/appointments')}
              className="text-xs font-semibold text-[var(--hs-secondary)] hover:underline cursor-pointer"
            >
              Manage Queue
            </button>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead>
                <tr className="border-b border-[var(--hs-border)] text-xs font-semibold text-[var(--hs-text-muted)]">
                  <th className="py-2 pr-3">Patient</th>
                  <th className="py-2 pr-3">Doctor</th>
                  <th className="py-2 pr-3">Time</th>
                  <th className="py-2">Status</th>
                </tr>
              </thead>
              <tbody>
                {queue.map((a) => (
                  <tr key={a.id} className="border-b border-[var(--hs-border)] last:border-0">
                    <td className="py-2.5 pr-3 font-semibold text-[var(--hs-text)]">{a.patientName}</td>
                    <td className="py-2.5 pr-3 text-[var(--hs-text-muted)]">{a.doctor}</td>
                    <td className="py-2.5 pr-3 text-[var(--hs-text-muted)]">{a.time}</td>
                    <td className="py-2.5">
                      <StatusBadge label={a.status} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      </div>
    </div>
  );
};
