'use client';

import { FormEvent, useCallback, useEffect, useState } from 'react';
import { ApiError, apiFetch } from '@/lib/api';
import type {
  Appointment,
  AvailabilitySlot,
  AvailabilityResponse,
  Dentist,
  Patient,
  Treatment,
} from '@/lib/types';

interface BookingModalProps {
  open: boolean;
  initialDate: string;
  dentists: Dentist[];
  rescheduleAppt?: Appointment | null;
  onClose: () => void;
  onSuccess: (appt: Appointment, targetDate: string) => void;
}

export function BookingModal({
  open,
  initialDate,
  dentists,
  rescheduleAppt,
  onClose,
  onSuccess,
}: BookingModalProps) {
  const isReschedule = Boolean(rescheduleAppt);

  const [treatments, setTreatments] = useState<Treatment[]>([]);
  const [patients, setPatients] = useState<Patient[]>([]);
  const [patientQuery, setPatientQuery] = useState('');
  const [selectedPatient, setSelectedPatient] = useState<Patient | null>(null);

  // Quick add patient inside booking flow
  const [addingPatient, setAddingPatient] = useState(false);
  const [newName, setNewName] = useState('');
  const [newPhone, setNewPhone] = useState('');

  const [dentistId, setDentistId] = useState<number>(
    rescheduleAppt?.dentistId ?? dentists[0]?.id ?? 0,
  );
  const [treatmentId, setTreatmentId] = useState<number>(
    rescheduleAppt?.treatmentId ?? 0,
  );
  const [date, setDate] = useState<string>(initialDate);
  const [slots, setSlots] = useState<AvailabilitySlot[]>([]);
  const [selectedStart, setSelectedStart] = useState<string>('');
  const [slotsLoading, setSlotsLoading] = useState(false);

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    let active = true;
    apiFetch<Treatment[]>('/treatments')
      .then((list) => {
        if (!active) return;
        setTreatments(list);
        if (!rescheduleAppt && list.length > 0) {
          setTreatmentId((prev) => prev || list[0].id);
        }
      })
      .catch(() => {
        // handled on submit if needed
      });
    return () => {
      active = false;
    };
  }, [open, rescheduleAppt]);

  useEffect(() => {
    if (!open || isReschedule) return;
    let active = true;
    const timer = setTimeout(() => {
      apiFetch<Patient[]>(`/patients?search=${encodeURIComponent(patientQuery)}`)
        .then((list) => {
          if (active) setPatients(list);
        })
        .catch(() => {
          if (active) setPatients([]);
        });
    }, 180);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [open, isReschedule, patientQuery]);

  const loadSlots = useCallback(async () => {
    if (!open || !dentistId || !treatmentId || !date) return;
    setSlotsLoading(true);
    try {
      const res = await apiFetch<AvailabilityResponse>(
        `/availability?dentistId=${dentistId}&date=${date}&treatmentId=${treatmentId}`,
      );
      setSlots(res.slots);
      setSelectedStart((prev) =>
        res.slots.some((s) => s.startLocal === prev) ? prev : '',
      );
    } catch {
      setSlots([]);
    } finally {
      setSlotsLoading(false);
    }
  }, [open, dentistId, treatmentId, date]);

  useEffect(() => {
    const t = setTimeout(() => {
      void loadSlots();
    }, 0);
    return () => clearTimeout(t);
  }, [loadSlots]);

  async function handleQuickAddPatient() {
    if (!newName.trim() || !newPhone.trim()) return;
    setError(null);
    try {
      const created = await apiFetch<Patient>('/patients', {
        method: 'POST',
        body: JSON.stringify({ fullName: newName.trim(), phone: newPhone.trim() }),
      });
      setSelectedPatient(created);
      setPatients((prev) => [created, ...prev]);
      setAddingPatient(false);
      setNewName('');
      setNewPhone('');
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to create patient.');
    }
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!selectedStart) {
      setError('Please select a free time slot.');
      return;
    }
    if (!isReschedule && !selectedPatient) {
      setError('Please select or add a patient.');
      return;
    }

    setSubmitting(true);
    setError(null);
    try {
      const saved = isReschedule && rescheduleAppt
        ? await apiFetch<Appointment>(
            `/appointments/${rescheduleAppt.id}/reschedule`,
            {
              method: 'PATCH',
              body: JSON.stringify({ date, startLocal: selectedStart }),
            },
          )
        : await apiFetch<Appointment>('/appointments', {
            method: 'POST',
            body: JSON.stringify({
              patientId: selectedPatient!.id,
              dentistId,
              treatmentId,
              date,
              startLocal: selectedStart,
            }),
          });
      onSuccess(saved, date);
    } catch (err) {
      if (err instanceof ApiError) {
        setError(err.message);
        if (err.status === 409) {
          void loadSlots();
        }
      } else {
        setError('Unable to save appointment.');
      }
    } finally {
      setSubmitting(false);
    }
  }

  if (!open) return null;

  const chosenSlot = slots.find((s) => s.startLocal === selectedStart);

  return (
    <div
      role="dialog"
      aria-modal="true"
      className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4"
    >
      <div className="w-full max-w-lg max-h-[90vh] overflow-y-auto rounded-2xl border border-[var(--border)] bg-[var(--bg-surface)] p-5 sm:p-6 shadow-xl">
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-base font-semibold text-[var(--ink)]">
            {isReschedule ? 'Reschedule Appointment' : 'New Appointment'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[36px] rounded-lg px-2.5 text-xs font-medium text-[var(--muted)] hover:bg-[var(--bg-mint)] cursor-pointer"
          >
            Close
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          {isReschedule && rescheduleAppt ? (
            <div className="rounded-lg bg-[var(--bg-mint)]/70 p-3 text-xs space-y-1">
              <div>
                <span className="text-[var(--muted)]">Patient:</span>{' '}
                <strong>{rescheduleAppt.patient.fullName}</strong>
              </div>
              <div>
                <span className="text-[var(--muted)]">Dentist:</span>{' '}
                <strong>{rescheduleAppt.dentist.displayName}</strong>
              </div>
              <div>
                <span className="text-[var(--muted)]">Treatment:</span>{' '}
                <strong>
                  {rescheduleAppt.treatment.name} ({rescheduleAppt.durationMinutesSnapshot} min)
                </strong>
              </div>
            </div>
          ) : (
            <>
              {/* Patient Search / Quick Add */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-medium text-[var(--ink)]">
                    Patient
                  </label>
                  <button
                    type="button"
                    onClick={() => setAddingPatient((v) => !v)}
                    className="text-xs font-medium text-[var(--accent)] hover:underline cursor-pointer"
                  >
                    {addingPatient ? 'Search existing' : '+ Add new patient'}
                  </button>
                </div>

                {addingPatient ? (
                  <div className="rounded-lg border border-[var(--border)] p-3 space-y-2 bg-[var(--bg-canvas)]">
                    <input
                      type="text"
                      placeholder="Full name"
                      value={newName}
                      onChange={(e) => setNewName(e.target.value)}
                      className="w-full rounded-lg border border-[var(--border)] bg-white px-2.5 py-2 text-xs"
                    />
                    <input
                      type="text"
                      placeholder="Phone number"
                      value={newPhone}
                      onChange={(e) => setNewPhone(e.target.value)}
                      className="w-full rounded-lg border border-[var(--border)] bg-white px-2.5 py-2 text-xs"
                    />
                    <button
                      type="button"
                      onClick={handleQuickAddPatient}
                      className="min-h-[36px] rounded-lg bg-[var(--accent)] px-3 text-xs font-medium text-white cursor-pointer"
                    >
                      Save &amp; Select Patient
                    </button>
                  </div>
                ) : (
                  <div className="space-y-1.5">
                    <input
                      type="text"
                      value={patientQuery}
                      onChange={(e) => setPatientQuery(e.target.value)}
                      placeholder="Search by name or phone..."
                      className="w-full rounded-lg border border-[var(--border)] bg-white px-3 py-2 text-xs"
                    />
                    {selectedPatient && (
                      <div className="rounded-lg bg-[var(--bg-mint)] px-3 py-1.5 text-xs flex items-center justify-between">
                        <span>
                          Selected: <strong>{selectedPatient.fullName}</strong> ({selectedPatient.phone})
                        </span>
                        <button
                          type="button"
                          onClick={() => setSelectedPatient(null)}
                          className="text-[11px] text-[var(--muted)] underline cursor-pointer"
                        >
                          Change
                        </button>
                      </div>
                    )}
                    {!selectedPatient && patients.length > 0 && (
                      <div className="max-h-28 overflow-y-auto rounded-lg border border-[var(--border)] divide-y divide-[var(--border)]">
                        {patients.slice(0, 6).map((p) => (
                          <button
                            key={p.id}
                            type="button"
                            onClick={() => setSelectedPatient(p)}
                            className="w-full text-left px-3 py-1.5 text-xs hover:bg-[var(--bg-mint)] flex justify-between cursor-pointer"
                          >
                            <span className="font-medium">{p.fullName}</span>
                            <span className="text-[var(--muted)]">{p.phone}</span>
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-[var(--ink)] mb-1">
                    Dentist
                  </label>
                  <select
                    value={dentistId}
                    onChange={(e) => setDentistId(Number(e.target.value))}
                    className="w-full min-h-[40px] rounded-lg border border-[var(--border)] bg-white px-2.5 text-xs"
                  >
                    {dentists.map((d) => (
                      <option key={d.id} value={d.id}>
                        {d.displayName}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-[var(--ink)] mb-1">
                    Treatment
                  </label>
                  <select
                    value={treatmentId}
                    onChange={(e) => setTreatmentId(Number(e.target.value))}
                    className="w-full min-h-[40px] rounded-lg border border-[var(--border)] bg-white px-2.5 text-xs"
                  >
                    {treatments.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.name} ({t.durationMinutes}m)
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            </>
          )}

          <div>
            <label className="block text-xs font-medium text-[var(--ink)] mb-1">
              Date (Asia/Dhaka)
            </label>
            <input
              type="date"
              value={date}
              onChange={(e) => setDate(e.target.value)}
              className="w-full min-h-[40px] rounded-lg border border-[var(--border)] bg-white px-3 text-xs"
            />
          </div>

          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label className="text-xs font-medium text-[var(--ink)]">
                Available Free Slots
              </label>
              {chosenSlot && (
                <span className="text-[11px] font-medium text-[var(--accent)]">
                  Ends at {chosenSlot.endLocal}
                </span>
              )}
            </div>

            {slotsLoading ? (
              <div className="text-xs text-[var(--muted)] py-3">
                Checking free slots...
              </div>
            ) : slots.length === 0 ? (
              <div className="rounded-lg border border-[var(--border)] bg-slate-50 p-3 text-xs text-[var(--muted)]">
                No free slots available for this selection.
              </div>
            ) : (
              <div className="grid grid-cols-3 sm:grid-cols-4 gap-2 max-h-44 overflow-y-auto p-0.5">
                {slots.map((slot) => {
                  const active = selectedStart === slot.startLocal;
                  return (
                    <button
                      key={slot.startLocal}
                      type="button"
                      onClick={() => setSelectedStart(slot.startLocal)}
                      className={`min-h-[38px] rounded-lg border text-xs font-medium transition cursor-pointer ${
                        active
                          ? 'bg-[var(--accent)] border-[var(--accent)] text-white'
                          : 'bg-white border-[var(--border)] text-[var(--ink)] hover:bg-[var(--bg-mint)]'
                      }`}
                    >
                      {slot.startLocal}
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {error && (
            <div
              role="alert"
              className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700"
            >
              {error}
            </div>
          )}

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[42px] rounded-lg border border-[var(--border)] px-4 text-xs font-medium cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting || !selectedStart}
              className="min-h-[42px] rounded-lg bg-[var(--accent)] hover:bg-[var(--accent-hover)] px-4 text-xs font-medium text-white disabled:opacity-50 cursor-pointer"
            >
              {submitting
                ? 'Saving...'
                : isReschedule
                  ? 'Confirm Reschedule'
                  : 'Confirm Booking'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
