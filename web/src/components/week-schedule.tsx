'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { ApiError, apiFetch } from '@/lib/api';
import {
  getDhakaTodayStr,
  getDhakaWeekday,
  isoToDhakaTime,
  shiftDateStr,
  STATUS_META,
} from '@/lib/clinic-date';
import type { Appointment, AuthUser, Dentist } from '@/lib/types';

const DAY_NAMES = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

function getWeekDates(anchorDate: string): string[] {
  const wd = getDhakaWeekday(anchorDate); // 0=Sun..6=Sat
  const sunday = shiftDateStr(anchorDate, -wd);
  return Array.from({ length: 7 }, (_, i) => shiftDateStr(sunday, i));
}

interface WeekScheduleProps {
  user: AuthUser;
  onSelectDay?: (dateStr: string) => void;
}

export function WeekSchedule({ user, onSelectDay }: WeekScheduleProps) {
  const [anchorDate, setAnchorDate] = useState<string>(getDhakaTodayStr);
  const [dentists, setDentists] = useState<Dentist[]>([]);
  const [selectedDentistId, setSelectedDentistId] = useState<number | 'ALL'>('ALL');
  const [byDate, setByDate] = useState<Record<string, Appointment[]>>({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const weekDates = useMemo(() => getWeekDates(anchorDate), [anchorDate]);

  const loadWeek = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const dentistQuery =
        selectedDentistId !== 'ALL' ? `&dentistId=${selectedDentistId}` : '';

      const [dentistList, ...dayLists] = await Promise.all([
        apiFetch<Dentist[]>('/dentists'),
        ...weekDates.map((d) =>
          apiFetch<Appointment[]>(`/appointments?date=${d}${dentistQuery}`),
        ),
      ]);

      setDentists(dentistList);
      const mapped: Record<string, Appointment[]> = {};
      weekDates.forEach((d, idx) => {
        mapped[d] = dayLists[idx] ?? [];
      });
      setByDate(mapped);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to load weekly schedule.');
    } finally {
      setLoading(false);
    }
  }, [weekDates, selectedDentistId]);

  useEffect(() => {
    const t = setTimeout(() => {
      void loadWeek();
    }, 0);
    return () => clearTimeout(t);
  }, [loadWeek]);

  const todayStr = getDhakaTodayStr();

  return (
    <div className="space-y-4">
      <div className="rounded-xl border border-[var(--border)] bg-[var(--bg-surface)] p-3 sm:p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setAnchorDate((d) => shiftDateStr(d, -7))}
            className="min-h-[40px] rounded-lg border border-[var(--border)] px-3 text-xs font-medium hover:bg-[var(--bg-mint)] cursor-pointer"
          >
            ← Prev Week
          </button>
          <button
            type="button"
            onClick={() => setAnchorDate(getDhakaTodayStr())}
            className="min-h-[40px] rounded-lg border border-[var(--border)] px-3 text-xs font-medium hover:bg-[var(--bg-mint)] cursor-pointer"
          >
            This Week
          </button>
          <button
            type="button"
            onClick={() => setAnchorDate((d) => shiftDateStr(d, 7))}
            className="min-h-[40px] rounded-lg border border-[var(--border)] px-3 text-xs font-medium hover:bg-[var(--bg-mint)] cursor-pointer"
          >
            Next Week →
          </button>
          <span className="text-xs font-medium text-[var(--muted)] ml-1 hidden sm:inline">
            {weekDates[0]} to {weekDates[6]}
          </span>
        </div>

        {user.role === 'RECEPTIONIST' && dentists.length > 1 && (
          <div className="flex items-center gap-2">
            <label htmlFor="week-dentist" className="text-xs text-[var(--muted)]">
              Dentist:
            </label>
            <select
              id="week-dentist"
              value={selectedDentistId}
              onChange={(e) =>
                setSelectedDentistId(
                  e.target.value === 'ALL' ? 'ALL' : Number(e.target.value),
                )
              }
              className="min-h-[40px] rounded-lg border border-[var(--border)] bg-white px-2.5 text-xs font-medium"
            >
              <option value="ALL">All Dentists</option>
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
        <div role="alert" className="rounded-xl border border-red-200 bg-red-50 p-4 text-xs text-red-700">
          {error}
        </div>
      )}

      {loading ? (
        <div className="rounded-xl border border-[var(--border)] bg-[var(--bg-surface)] p-8 text-center text-xs text-[var(--muted)]">
          Loading weekly schedule...
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-7 gap-3">
          {weekDates.map((dStr) => {
            const wd = getDhakaWeekday(dStr);
            const appts = byDate[dStr] ?? [];
            const isToday = dStr === todayStr;

            return (
              <div
                key={dStr}
                className={`rounded-xl border bg-[var(--bg-surface)] flex flex-col min-h-[260px] ${
                  isToday ? 'border-[var(--accent)] ring-1 ring-[var(--accent)]/25' : 'border-[var(--border)]'
                }`}
              >
                <button
                  type="button"
                  onClick={() => onSelectDay?.(dStr)}
                  className="p-3 border-b border-[var(--border)] bg-[var(--bg-mint)]/50 text-left hover:bg-[var(--bg-mint)] transition rounded-t-xl cursor-pointer"
                >
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-[var(--ink)]">
                      {DAY_NAMES[wd]}
                    </span>
                    {isToday && (
                      <span className="rounded-full bg-[var(--accent)] px-1.5 py-0.5 text-[9px] font-semibold text-white">
                        Today
                      </span>
                    )}
                  </div>
                  <div className="text-[11px] text-[var(--muted)] mt-0.5">{dStr}</div>
                </button>

                <div className="p-2 space-y-2 flex-1">
                  {appts.length === 0 ? (
                    <div className="text-[11px] text-[var(--muted)] text-center py-6">
                      No bookings
                    </div>
                  ) : (
                    appts.map((appt) => {
                      const meta = STATUS_META[appt.status];
                      return (
                        <div
                          key={appt.id}
                          className={`rounded-lg border-l-4 p-2 text-[11px] ${meta.cardClass}`}
                        >
                          <div className="font-semibold truncate">
                            {isoToDhakaTime(appt.startsAt)}–{isoToDhakaTime(appt.endsAt)}
                          </div>
                          <div className="truncate font-medium">
                            {appt.patient.fullName}
                          </div>
                          <div className="truncate opacity-80 text-[10px]">
                            {appt.treatment.name}
                          </div>
                          <div className="flex items-center justify-between gap-1 mt-1">
                            <span className="truncate text-[10px] opacity-75">
                              {appt.dentist.displayName}
                            </span>
                            <span className={`shrink-0 rounded px-1 py-0.5 text-[9px] font-semibold ${meta.badgeClass}`}>
                              {meta.label}
                            </span>
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
