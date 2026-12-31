import React, { useCallback, useEffect, useState } from 'react';
import { useStore } from '../context/StoreContext';
import { apiService } from '../services/api';
import { Button, Card, Modal, PageHeader, StatusBadge, useToast } from '../components/UI';

export const InpatientCarePage: React.FC = () => {
  const { state, setState, isFrappeMode } = useStore();
  const toast = useToast();
  const [search, setSearch] = useState('');
  const [openHandover, setOpenHandover] = useState(false);
  const [handoverNote, setHandoverNote] = useState('');
  const [liveMedOrders, setLiveMedOrders] = useState<Record<string, unknown>[]>([]);

  const loadLiveCare = useCallback(async () => {
    if (!isFrappeMode) return;
    try {
      const res = await apiService.fetchPaginated('Inpatient Medication Order', 1, 20, search);
      setLiveMedOrders(res.rows || []);
    } catch {
      // ignore if user lacks Inpatient Medication Order read
    }
  }, [isFrappeMode, search]);

  useEffect(() => {
    loadLiveCare();
  }, [loadLiveCare]);

  const markMedGiven = (id: string) => {
    setState((prev) => ({
      ...prev,
      medRounds: prev.medRounds.map((m) => (m.id === id ? { ...m, status: 'Given' } : m)),
    }));
  };

  const markTaskDone = (id: string) => {
    setState((prev) => ({
      ...prev,
      nursingTasks: prev.nursingTasks.map((t) => (t.id === id ? { ...t, status: 'Done' } : t)),
    }));
  };

  const addHandover = (e: React.FormEvent) => {
    e.preventDefault();
    setState((prev) => ({
      ...prev,
      handovers: [
        { id: `HO-0${prev.handovers.length + 1}`, shift: 'Current Shift', nurse: 'Duty Nurse', summary: handoverNote, time: new Date().toTimeString().slice(0, 5) },
        ...prev.handovers,
      ],
    }));
    setHandoverNote('');
    setOpenHandover(false);
  };

  return (
    <div>
      <PageHeader
        title="Inpatient Nursing Care"
        help="Manage medication rounds, nursing tasks, shift handovers and intake/output."
        search={search}
        onSearch={setSearch}
        actionLabel="+ Shift Handover"
        onAction={() => setOpenHandover(true)}
      />

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 mb-5">
        <Card className="p-5">
          <h2 className="text-base font-bold mb-3">Medication Rounds {isFrappeMode ? '(Live IPD Orders)' : ''}</h2>
          <div className="space-y-2.5">
            {isFrappeMode ? (
              liveMedOrders.length === 0 ? (
                <p className="text-xs text-[var(--hs-text-muted)]">No inpatient medication orders found.</p>
              ) : (
                liveMedOrders.map((m) => (
                  <div key={String(m.name)} className="flex items-center justify-between p-3 rounded-lg border border-[var(--hs-border)]">
                    <div>
                      <div className="font-semibold text-sm">{String(m.patient_name || m.patient)} — {String(m.name)}</div>
                      <div className="text-xs text-[var(--hs-text-muted)]">Start: {String(m.start_date || '—')}</div>
                    </div>
                    <div className="flex items-center gap-2">
                      <StatusBadge label={m.docstatus === 1 ? 'Submitted' : 'Draft'} />
                      {m.docstatus === 0 && (
                        <Button
                          size="sm"
                          variant="primary"
                          onClick={async () => {
                            try {
                              await apiService.executeWorkflowAction('Inpatient Medication Order', String(m.name), 'Approve & Submit');
                              toast('Medication order submitted');
                              loadLiveCare();
                            } catch (err) {
                              toast(err instanceof Error ? err.message : 'Action failed');
                            }
                          }}
                        >
                          Submit
                        </Button>
                      )}
                    </div>
                  </div>
                ))
              )
            ) : (
              state.medRounds.filter((m) => !search || m.patientName.toLowerCase().includes(search.toLowerCase())).map((m) => (
                <div key={m.id} className="flex items-center justify-between p-3 rounded-lg border border-[var(--hs-border)]">
                  <div>
                    <div className="font-semibold text-sm">{m.patientName} — {m.medicine}</div>
                    <div className="text-xs text-[var(--hs-text-muted)]">{m.dose} at {m.scheduledTime}</div>
                  </div>
                  <div className="flex items-center gap-2">
                    <StatusBadge label={m.status} />
                    {m.status === 'Due' && <Button size="sm" variant="primary" onClick={() => markMedGiven(m.id)}>Give</Button>}
                  </div>
                </div>
              ))
            )}
          </div>
        </Card>

        <Card className="p-5">
          <h2 className="text-base font-bold mb-3">Nursing Tasks</h2>
          <div className="space-y-2.5">
            {state.nursingTasks.filter((t) => !search || t.patientName.toLowerCase().includes(search.toLowerCase())).map((t) => (
              <div key={t.id} className="flex items-center justify-between p-3 rounded-lg border border-[var(--hs-border)] dark:border-slate-800">
                <div>
                  <div className="font-semibold text-sm">{t.patientName}</div>
                  <div className="text-xs text-[var(--hs-text-muted)]">{t.task} ({t.shift})</div>
                </div>
                <div className="flex items-center gap-2">
                  <StatusBadge label={t.status} />
                  {t.status === 'Pending' && <button type="button" onClick={() => markTaskDone(t.id)} className="px-2.5 py-1 text-xs font-semibold rounded bg-[#16865B] text-white cursor-pointer">Done</button>}
                </div>
              </div>
            ))}
          </div>
        </Card>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <Card className="p-5">
          <h2 className="text-base font-bold mb-3">Shift Handover Notes</h2>
          <div className="space-y-2">
            {state.handovers.map((h) => (
              <div key={h.id} className="p-3 rounded-lg bg-[var(--hs-surface-subtle)] dark:bg-slate-800 border border-[var(--hs-border)] dark:border-slate-700 text-sm">
                <div className="font-semibold">{h.shift} · {h.nurse} ({h.time})</div>
                <div className="text-[var(--hs-text-muted)] dark:text-slate-300 mt-1">{h.summary}</div>
              </div>
            ))}
          </div>
        </Card>

        <Card className="p-5">
          <h2 className="text-base font-bold mb-3">Intake / Output Log</h2>
          <table className="w-full text-sm text-left">
            <thead><tr className="border-b border-[var(--hs-border)] text-xs font-semibold text-[var(--hs-text-muted)]"><th className="py-2">Patient</th><th className="py-2">Intake (mL)</th><th className="py-2">Output (mL)</th><th className="py-2">Time</th></tr></thead>
            <tbody>
              {state.intakeOutput.map((io) => (
                <tr key={io.id} className="border-b border-[var(--hs-border)] last:border-0"><td className="py-2 font-semibold">{io.patientName}</td><td className="py-2">{io.intakeMl}</td><td className="py-2">{io.outputMl}</td><td className="py-2 text-[var(--hs-text-muted)]">{io.time}</td></tr>
              ))}
            </tbody>
          </table>
        </Card>
      </div>

      <Modal open={openHandover} title="Add Shift Handover" onClose={() => setOpenHandover(false)}>
        <form onSubmit={addHandover} className="space-y-3">
          <div><label className="block text-xs font-semibold text-[var(--hs-text-muted)] mb-1">Handover Summary *</label><textarea required rows={3} value={handoverNote} onChange={(e) => setHandoverNote(e.target.value)} className="w-full px-3 py-2 text-sm border border-[var(--hs-border)] rounded-lg" /></div>
          <div className="flex justify-end"><button type="submit" className="px-4 py-2 text-sm font-semibold rounded-lg bg-[var(--hs-secondary)] text-white cursor-pointer">Save Handover</button></div>
        </form>
      </Modal>
    </div>
  );
};
