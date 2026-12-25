'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { ApiError, apiFetch } from '@/lib/api';
import { BookingModal } from './booking-modal';
import {
  formatMinutes,
  getDhakaTodayStr,
  getDhakaWeekday,
  hhmmToMinutes,
  isoToDhakaMinutes,
  isoToDhakaTime,
  shiftDateStr,
  STATUS_META,
} from '@/lib/clinic-date';
import type { Appointment, AppointmentStatus, AuthUser, Dentist } from '@/lib/types';

const GRID_START_MIN = 8 * 60; // 08:00
const GRID_END_MIN = 19 * 60; // 19:00
const PX_PER_MIN = 1.4;
const GRID_HEIGHT = (GRID_END_MIN - GRID_START_MIN) * PX_PER_MIN;
const HOUR_MARKS = Array.from({ length: 12 }, (_, i) => 8 + i); // 08:00..19:00

interface DayScheduleProps {
  user: AuthUser;
}

export function DaySchedule({ user }: DayScheduleProps) {
  const [date, setDate] = useState<string>(getDhakaTodayStr);
  const [dentists, setDentists] = useState<Dentist[]>([]);
  const [appointments, setAppointments] = useState<Appointment[]>([]);
  const [selectedDentistMobile, setSelectedDentistMobile] = useState<number | 'ALL'>('ALL');
  const [selectedAppt, setSelectedAppt] = useState<Appointment | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Status update state
  const [cancelMode, setCancelMode] = useState(false);
  const [cancelReason, setCancelReason] = useState('');
  const [actionBusy, setActionBusy] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [bookingOpen, setBookingOpen] = useState(false);
  const [rescheduleAppt, setRescheduleAppt] = useState<Appointment | null>(null);

  const loadSchedule = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [dentistList, apptList] = await Promise.all([
        apiFetch<Dentist[]>('/dentists'),
        apiFetch<Appointment[]>(`/appointments?date=${date}`),
      ]);
      setDentists(dentistList);
      setAppointments(apptList);
      setSelectedAppt((prev) =>
        prev ? apptList.find((a) => a.id === prev.id) ?? null : null,
      );
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to load schedule.');
    } finally {
      setLoading(false);
    }
  }, [date]);

  useEffect(() => {
    let active = true;
    Promise.resolve().then(() => {
      if (active) void loadSchedule();
    });
    return () => {
      active = false;
    };
  }, [loadSchedule]);

  const weekday = useMemo(() => getDhakaWeekday(date), [date]);

  const visibleDentists = useMemo(() => {
    if (selectedDentistMobile === 'ALL') return dentists;
    return dentists.filter((d) => d.id === selectedDentistMobile);
  }, [dentists, selectedDentistMobile]);

  async function handleStatusChange(nextStatus: AppointmentStatus) {
    if (!selectedAppt) return;
    setActionBusy(true);
    setActionError(null);
    try {
      const updated = await apiFetch<Appointment>(
        `/appointments/${selectedAppt.id}/status`,
        {
          method: 'PATCH',
          body: JSON.stringify({
            status: nextStatus,
            cancellationReason:
              nextStatus === 'CANCELLED' ? cancelReason.trim() : undefined,
          }),
        },
      );
      setAppointments((prev) =>
        prev.map((a) => (a.id === updated.id ? updated : a)),
      );
      setSelectedAppt(updated);
      setCancelMode(false);
      setCancelReason('');
    } catch (err) {
      setActionError(
        err instanceof ApiError ? err.message : 'Unable to update status.',
      );
    } finally {
      setActionBusy(false);
    }
  }

  return (
    <div className="space-y-4">
      {/* Top Date Strip */}
      <div className="rounded-xl border border-[var(--border)] bg-[var(--bg-surface)] p-3 sm:p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setDate((d) => shiftDateStr(d, -1))}
            className="min-h-[40px] rounded-lg border border-[var(--border)] px-3 text-xs font-medium hover:bg-[var(--bg-mint)] cursor-pointer"
          >
            ← Prev
          </button>
          <button
            type="button"
            onClick={() => setDate(getDhakaTodayStr())}
            className="min-h-[40px] rounded-lg border border-[var(--border)] px-3 text-xs font-medium hover:bg-[var(--bg-mint)] cursor-pointer"
          >
            Today
          </button>
          <input
            type="date"
            value={date}
            onChange={(e) => e.target.value && setDate(e.target.value)}
            aria-label="Select schedule date"
            className="min-h-[40px] rounded-lg border border-[var(--border)] px-2.5 text-xs font-medium bg-white"
          />
          <button
            type="button"
            onClick={() => setDate((d) => shiftDateStr(d, 1))}
            className="min-h-[40px] rounded-lg border border-[var(--border)] px-3 text-xs font-medium hover:bg-[var(--bg-mint)] cursor-pointer"
          >
            Next →
          </button>
        </div>

        {user.role === 'RECEPTIONIST' && (
          <button
            type="button"
            onClick={() => {
              setRescheduleAppt(null);
              setBookingOpen(true);
            }}
            className="min-h-[40px] rounded-lg bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-white px-3.5 text-xs font-medium cursor-pointer"
          >
            + New Booking
          </button>
        )}

        {dentists.length > 1 && (
          <div className="flex items-center gap-2">
            <label htmlFor="dentist-filter" className="text-xs text-[var(--muted)]">
              Column:
            </label>
            <select
              id="dentist-filter"
              value={selectedDentistMobile}
              onChange={(e) =>
                setSelectedDentistMobile(
                  e.target.value === 'ALL' ? 'ALL' : Number(e.target.value),
                )
              }
              className="min-h-[40px] rounded-lg border border-[var(--border)] bg-white px-2.5 text-xs font-medium"
            >
              <option value="ALL">All Dentists ({dentists.length})</option>
              {dentists.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.displayName}
                </option>
              ))}
            </select>
          </div>
        )}
      </div>

      {error && (
        <div
          role="alert"
          className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700"
        >
          {error}
        </div>
      )}

      {/* Main Split: Calendar + Right Inspector */}
      <div className="grid grid-cols-1 lg:grid-cols-[1fr_320px] gap-4 items-start">
        {/* Calendar Grid */}
        <div className="rounded-xl border border-[var(--border)] bg-[var(--bg-surface)] overflow-x-auto">
          {loading ? (
            <div className="p-8 text-center text-sm text-[var(--muted)]">
              Loading day schedule...
            </div>
          ) : visibleDentists.length === 0 ? (
            <div className="p-8 text-center text-sm text-[var(--muted)]">
              No dentists available.
            </div>
          ) : (
            <div className="min-w-[340px]">
              {/* Column Headers */}
              <div
                className="grid border-b border-[var(--border)] bg-[var(--bg-mint)]/50"
                style={{
                  gridTemplateColumns: `64px repeat(${visibleDentists.length}, minmax(190px, 1fr))`,
                }}
              >
                <div className="p-3 text-[11px] font-medium text-[var(--muted)] border-r border-[var(--border)]">
                  Dhaka
                </div>
                {visibleDentists.map((dentist) => {
                  const wh = dentist.workingHours.find((w) => w.weekday === weekday);
                  return (
                    <div
                      key={dentist.id}
                      className="p-3 border-r last:border-r-0 border-[var(--border)]"
                    >
                      <div className="text-sm font-semibold text-[var(--ink)] truncate">
                        {dentist.displayName}
                      </div>
                      <div className="text-[11px] text-[var(--muted)]">
                        {wh
                          ? `${wh.startLocal}–${wh.endLocal}${
                              wh.breakStartLocal
                                ? ` · Break ${wh.breakStartLocal}–${wh.breakEndLocal}`
                                : ''
                            }`
                          : 'Off today'}
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Time Body */}
              <div
                className="grid relative"
                style={{
                  gridTemplateColumns: `64px repeat(${visibleDentists.length}, minmax(190px, 1fr))`,
                  height: `${GRID_HEIGHT}px`,
                }}
              >
                {/* Time Axis */}
                <div className="relative border-r border-[var(--border)] bg-white/60">
                  {HOUR_MARKS.map((hour) => {
                    const top = (hour * 60 - GRID_START_MIN) * PX_PER_MIN;
                    return (
                      <div
                        key={hour}
                        style={{ top: `${top}px` }}
                        className="absolute left-0 right-0 px-2 -translate-y-2 text-[11px] font-mono text-[var(--muted)]"
                      >
                        {String(hour).padStart(2, '0')}:00
                      </div>
                    );
                  })}
                </div>

                {/* Dentist Columns */}
                {visibleDentists.map((dentist) => {
                  const wh = dentist.workingHours.find((w) => w.weekday === weekday);
                  const colAppts = appointments.filter((a) => a.dentistId === dentist.id);

                  const workStart = wh ? hhmmToMinutes(wh.startLocal) : null;
                  const workEnd = wh ? hhmmToMinutes(wh.endLocal) : null;
                  const breakStart =
                    wh?.breakStartLocal ? hhmmToMinutes(wh.breakStartLocal) : null;
                  const breakEnd =
                    wh?.breakEndLocal ? hhmmToMinutes(wh.breakEndLocal) : null;

                  return (
                    <div
                      key={dentist.id}
                      className="relative border-r last:border-r-0 border-[var(--border)] bg-white"
                    >
                      {/* Hour horizontal lines */}
                      {HOUR_MARKS.map((hour) => (
                        <div
                          key={hour}
                          style={{
                            top: `${(hour * 60 - GRID_START_MIN) * PX_PER_MIN}px`,
                          }}
                          className="absolute left-0 right-0 border-t border-dashed border-[var(--border)]/70"
                        />
                      ))}

                      {/* Off-hours & Break shading */}
                      {!wh ? (
                        <div className="absolute inset-0 bg-slate-100/80 flex items-center justify-center text-xs text-[var(--muted)]">
                          Not working today
                        </div>
                      ) : (
                        <>
                          {workStart !== null && workStart > GRID_START_MIN && (
                            <div
                              style={{
                                top: 0,
                                height: `${(workStart - GRID_START_MIN) * PX_PER_MIN}px`,
                              }}
                              className="absolute left-0 right-0 bg-slate-100/75"
                            />
                          )}
                          {workEnd !== null && workEnd < GRID_END_MIN && (
                            <div
                              style={{
                                top: `${(workEnd - GRID_START_MIN) * PX_PER_MIN}px`,
                                height: `${(GRID_END_MIN - workEnd) * PX_PER_MIN}px`,
                              }}
                              className="absolute left-0 right-0 bg-slate-100/75"
                            />
                          )}
                          {breakStart !== null && breakEnd !== null && (
                            <div
                              style={{
                                top: `${(breakStart - GRID_START_MIN) * PX_PER_MIN}px`,
                                height: `${(breakEnd - breakStart) * PX_PER_MIN}px`,
                              }}
                              className="absolute left-0 right-0 bg-amber-50/80 border-y border-amber-200/80 flex items-center justify-center text-[10px] font-medium text-amber-800"
                            >
                              Break ({formatMinutes(breakStart)}–{formatMinutes(breakEnd)})
                            </div>
                          )}
                        </>
                      )}

                      {/* Appointment Cards */}
                      {colAppts.map((appt) => {
                        const startMin = isoToDhakaMinutes(appt.startsAt);
                        const top = (startMin - GRID_START_MIN) * PX_PER_MIN;
                        const height = Math.max(
                          appt.durationMinutesSnapshot * PX_PER_MIN,
                          34,
                        );
                        const meta = STATUS_META[appt.status];
                        const isSelected = selectedAppt?.id === appt.id;

                        return (
                          <button
                            key={appt.id}
                            type="button"
                            onClick={() => {
                              setSelectedAppt(appt);
                              setCancelMode(false);
                              setActionError(null);
                            }}
                            style={{ top: `${top}px`, height: `${height}px` }}
                            className={`absolute left-1.5 right-1.5 rounded-lg border-l-4 px-2 py-1 text-left shadow-xs transition cursor-pointer overflow-hidden ${
                              meta.cardClass
                            } ${isSelected ? 'ring-2 ring-[var(--accent)]' : ''}`}
                          >
                            <div className="flex items-center justify-between gap-1">
                              <span className="text-[11px] font-semibold truncate">
                                {appt.patient.fullName}
                              </span>
                              <span
                                className={`shrink-0 rounded px-1.5 py-0.5 text-[9px] font-semibold ${meta.badgeClass}`}
                              >
                                {meta.label}
                              </span>
                            </div>
                            <div className="text-[10px] opacity-80 truncate">
                              {isoToDhakaTime(appt.startsAt)}–{isoToDhakaTime(appt.endsAt)} ·{' '}
                              {appt.treatment.name}
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        {/* Appointment Inspector Panel */}
        <aside className="rounded-xl border border-[var(--border)] bg-[var(--bg-surface)] p-4">
          <h2 className="text-sm font-semibold text-[var(--ink)] mb-3">
            Appointment Inspector
          </h2>

          {!selectedAppt ? (
            <p className="text-xs text-[var(--muted)] leading-relaxed">
              Click any appointment card on the day grid to inspect details or update its status.
            </p>
          ) : (
            <div className="space-y-4">
              <div className="space-y-1">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-base font-semibold text-[var(--ink)]">
                    {selectedAppt.patient.fullName}
                  </span>
                  <span
                    className={`rounded-full px-2 py-0.5 text-[11px] font-medium ${
                      STATUS_META[selectedAppt.status].badgeClass
                    }`}
                  >
                    {STATUS_META[selectedAppt.status].label}
                  </span>
                </div>
                <div className="text-xs text-[var(--muted)]">
                  Phone: {selectedAppt.patient.phone}
                </div>
              </div>

              <div className="rounded-lg bg-[var(--bg-mint)]/60 p-3 text-xs space-y-1">
                <div>
                  <span className="text-[var(--muted)]">Dentist:</span>{' '}
                  <strong className="text-[var(--ink)]">
                    {selectedAppt.dentist.displayName}
                  </strong>
                </div>
                <div>
                  <span className="text-[var(--muted)]">Treatment:</span>{' '}
                  <strong className="text-[var(--ink)]">
                    {selectedAppt.treatment.name} ({selectedAppt.durationMinutesSnapshot} min)
                  </strong>
                </div>
                <div>
                  <span className="text-[var(--muted)]">Time:</span>{' '}
                  <strong className="text-[var(--ink)]">
                    {isoToDhakaTime(selectedAppt.startsAt)} –{' '}
                    {isoToDhakaTime(selectedAppt.endsAt)} (Dhaka)
                  </strong>
                </div>
                {selectedAppt.cancellationReason && (
                  <div className="pt-1 text-red-700">
                    Reason: {selectedAppt.cancellationReason}
                  </div>
                )}
              </div>

              {actionError && (
                <div
                  role="alert"
                  className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700"
                >
                  {actionError}
                </div>
              )}

              {/* Status Actions (Role-aware: Dentist only updates own, enforced on API too) */}
              {selectedAppt.status === 'BOOKED' && (
                <div className="space-y-2">
                  <button
                    type="button"
                    disabled={actionBusy}
                    onClick={() => handleStatusChange('CHECKED_IN')}
                    className="w-full min-h-[42px] rounded-lg bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-white text-xs font-medium transition cursor-pointer disabled:opacity-60"
                  >
                    Mark Checked In
                  </button>

{user.role === 'RECEPTIONIST' && (
                    <button
                      type="button"
                      disabled={actionBusy}
                      onClick={() => {
                        setRescheduleAppt(selectedAppt);
                        setBookingOpen(true);
                      }}
                      className="w-full min-h-[40px] rounded-lg border border-[var(--accent)] text-[var(--accent)] hover:bg-[var(--bg-mint)] text-xs font-medium cursor-pointer"
                    >
                      Reschedule
                    </button>
                  )}

                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      disabled={actionBusy}
                      onClick={() => handleStatusChange('NO_SHOW')}
                      className="min-h-[40px] rounded-lg border border-rose-300 text-rose-700 hover:bg-rose-50 text-xs font-medium cursor-pointer disabled:opacity-60"
                    >
                      No-Show
                    </button>
                    <button
                      type="button"
                      disabled={actionBusy}
                      onClick={() => setCancelMode((v) => !v)}
                      className="min-h-[40px] rounded-lg border border-slate-300 text-slate-700 hover:bg-slate-50 text-xs font-medium cursor-pointer disabled:opacity-60"
                    >
                      Cancel
                    </button>
                  </div>

                  {cancelMode && (
                    <div className="space-y-2 pt-2 border-t border-[var(--border)]">
                      <label
                        htmlFor="cancel-reason"
                        className="block text-xs font-medium text-[var(--ink)]"
                      >
                        Cancellation reason (required)
                      </label>
                      <input
                        id="cancel-reason"
                        type="text"
                        value={cancelReason}
                        onChange={(e) => setCancelReason(e.target.value)}
                        placeholder="e.g. Patient called to cancel"
                        className="w-full rounded-lg border border-[var(--border)] px-2.5 py-2 text-xs"
                      />
                      <button
                        type="button"
                        disabled={actionBusy || cancelReason.trim().length === 0}
                        onClick={() => handleStatusChange('CANCELLED')}
                        className="w-full min-h-[40px] rounded-lg bg-red-600 hover:bg-red-700 text-white text-xs font-medium disabled:opacity-50 cursor-pointer"
                      >
                        Confirm Cancel &amp; Free Slot
                      </button>
                    </div>
                  )}
                </div>
              )}

              {selectedAppt.status === 'CHECKED_IN' && (
                <button
                  type="button"
                  disabled={actionBusy}
                  onClick={() => handleStatusChange('COMPLETED')}
                  className="w-full min-h-[42px] rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-medium transition cursor-pointer disabled:opacity-60"
                >
                  Mark Completed
                </button>
              )}

              {(selectedAppt.status === 'COMPLETED' ||
                selectedAppt.status === 'CANCELLED' ||
                selectedAppt.status === 'NO_SHOW') && (
                <p className="text-[11px] text-[var(--muted)]">
                  This appointment is in a terminal state ({STATUS_META[selectedAppt.status].label}).
                  {user.role === 'RECEPTIONIST' && selectedAppt.status === 'CANCELLED'
                    ? ' The slot is now free.'
                    : ''}
                </p>
              )}
            </div>
          )}
        </aside>
      </div>

      {bookingOpen && (
        <BookingModal
        open={bookingOpen}
        initialDate={date}
        dentists={dentists}
        rescheduleAppt={rescheduleAppt}
        onClose={() => {
          setBookingOpen(false);
          setRescheduleAppt(null);
        }}
        onSuccess={(saved, targetDate) => {
          setBookingOpen(false);
          setRescheduleAppt(null);
          setSelectedAppt(saved);
          if (targetDate !== date) {
            setDate(targetDate);
          } else {
            void loadSchedule();
          }
        }}
        />
      )}
    </div>
  );
}
