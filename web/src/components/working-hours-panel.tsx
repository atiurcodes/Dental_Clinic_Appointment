'use client';

import { FormEvent, useCallback, useEffect, useState } from 'react';
import { ApiError, apiFetch } from '@/lib/api';
import type { AuthUser, Dentist } from '@/lib/types';

const WEEKDAYS = [
  { weekday: 0, label: 'Sunday' },
  { weekday: 1, label: 'Monday' },
  { weekday: 2, label: 'Tuesday' },
  { weekday: 3, label: 'Wednesday' },
  { weekday: 4, label: 'Thursday' },
  { weekday: 5, label: 'Friday' },
  { weekday: 6, label: 'Saturday' },
];

interface DayRowState {
  weekday: number;
  enabled: boolean;
  startLocal: string;
  endLocal: string;
  breakStartLocal: string;
  breakEndLocal: string;
}

function buildRowsFromDentist(dentist: Dentist): DayRowState[] {
  const map = new Map(dentist.workingHours.map((w) => [w.weekday, w]));
  return WEEKDAYS.map(({ weekday }) => {
    const existing = map.get(weekday);
    return {
      weekday,
      enabled: Boolean(existing),
      startLocal: existing?.startLocal ?? '09:00',
      endLocal: existing?.endLocal ?? '17:00',
      breakStartLocal: existing?.breakStartLocal ?? '13:00',
      breakEndLocal: existing?.breakEndLocal ?? '14:00',
    };
  });
}

export function WorkingHoursPanel({ user }: { user: AuthUser }) {
  const [dentists, setDentists] = useState<Dentist[]>([]);
  const [selectedDentistId, setSelectedDentistId] = useState<number>(0);
  const [rows, setRows] = useState<DayRowState[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [savedMsg, setSavedMsg] = useState<string | null>(null);

  const isReceptionist = user.role === 'RECEPTIONIST';

  const loadDentists = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const list = await apiFetch<Dentist[]>('/dentists');
      setDentists(list);
      if (list.length > 0) {
        const first = list[0];
        setSelectedDentistId(first.id);
        setRows(buildRowsFromDentist(first));
      }
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to load working hours.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const t = setTimeout(() => {
      void loadDentists();
    }, 0);
    return () => clearTimeout(t);
  }, [loadDentists]);

  function handleSelectDentist(id: number) {
    setSelectedDentistId(id);
    setError(null);
    setSavedMsg(null);
    const found = dentists.find((d) => d.id === id);
    if (found) setRows(buildRowsFromDentist(found));
  }

  function updateRow(weekday: number, patch: Partial<DayRowState>) {
    setSavedMsg(null);
    setRows((prev) =>
      prev.map((r) => (r.weekday === weekday ? { ...r, ...patch } : r)),
    );
  }

  async function handleSave(e: FormEvent) {
    e.preventDefault();
    if (!isReceptionist || !selectedDentistId) return;
    setSaving(true);
    setError(null);
    setSavedMsg(null);

    try {
      const days = rows
        .filter((r) => r.enabled)
        .map((r) => ({
          weekday: r.weekday,
          startLocal: r.startLocal,
          endLocal: r.endLocal,
          breakStartLocal: r.breakStartLocal.trim() || null,
          breakEndLocal: r.breakEndLocal.trim() || null,
        }));

      const updated = await apiFetch<Dentist>(
        `/dentists/${selectedDentistId}/working-hours`,
        {
          method: 'PATCH',
          body: JSON.stringify({ days }),
        },
      );

      setDentists((prev) =>
        prev.map((d) => (d.id === updated.id ? updated : d)),
      );
      setRows(buildRowsFromDentist(updated));
      setSavedMsg('Working hours saved.');
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Unable to save working hours.');
    } finally {
      setSaving(false);
    }
  }

  if (loading) {
    return (
      <div className="rounded-xl border border-[var(--border)] bg-[var(--bg-surface)] p-6 text-center text-xs text-[var(--muted)]">
        Loading working hours...
      </div>
    );
  }

  return (
    <form
      onSubmit={handleSave}
      className="rounded-xl border border-[var(--border)] bg-[var(--bg-surface)] p-4 sm:p-6 space-y-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-semibold text-[var(--ink)]">
            Weekly Working Hours &amp; Breaks
          </h2>
          <p className="text-xs text-[var(--muted)]">
            {isReceptionist
              ? 'Changes conflicting with future active appointments will be rejected.'
              : 'Your assigned clinic schedule (read-only).'}
          </p>
        </div>

        {dentists.length > 1 && (
          <select
            value={selectedDentistId}
            onChange={(e) => handleSelectDentist(Number(e.target.value))}
            className="min-h-[40px] rounded-lg border border-[var(--border)] bg-white px-3 text-xs font-medium"
          >
            {dentists.map((d) => (
              <option key={d.id} value={d.id}>
                {d.displayName}
              </option>
            ))}
          </select>
        )}
      </div>

      {error && (
        <div role="alert" className="rounded-lg border border-red-200 bg-red-50 p-3 text-xs text-red-700">
          {error}
        </div>
      )}
      {savedMsg && (
        <div className="rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-xs text-emerald-800">
          {savedMsg}
        </div>
      )}

      <div className="divide-y divide-[var(--border)] border border-[var(--border)] rounded-xl overflow-hidden">
        {rows.map((row) => {
          const dayLabel = WEEKDAYS.find((w) => w.weekday === row.weekday)?.label ?? '';
          return (
            <div
              key={row.weekday}
              className="p-3 flex flex-wrap items-center gap-3 bg-white"
            >
              <label className="w-28 flex items-center gap-2 text-xs font-medium text-[var(--ink)]">
                <input
                  type="checkbox"
                  disabled={!isReceptionist}
                  checked={row.enabled}
                  onChange={(e) => updateRow(row.weekday, { enabled: e.target.checked })}
                  className="h-4 w-4 accent-[var(--accent)]"
                />
                {dayLabel}
              </label>

              {row.enabled ? (
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <span className="text-[var(--muted)]">Shift:</span>
                  <input
                    type="time"
                    disabled={!isReceptionist}
                    value={row.startLocal}
                    onChange={(e) => updateRow(row.weekday, { startLocal: e.target.value })}
                    className="rounded border border-[var(--border)] px-2 py-1"
                  />
                  <span>–</span>
                  <input
                    type="time"
                    disabled={!isReceptionist}
                    value={row.endLocal}
                    onChange={(e) => updateRow(row.weekday, { endLocal: e.target.value })}
                    className="rounded border border-[var(--border)] px-2 py-1"
                  />

                  <span className="text-[var(--muted)] ml-2">Break:</span>
                  <input
                    type="time"
                    disabled={!isReceptionist}
                    value={row.breakStartLocal}
                    onChange={(e) =>
                      updateRow(row.weekday, { breakStartLocal: e.target.value })
                    }
                    className="rounded border border-[var(--border)] px-2 py-1"
                  />
                  <span>–</span>
                  <input
                    type="time"
                    disabled={!isReceptionist}
                    value={row.breakEndLocal}
                    onChange={(e) =>
                      updateRow(row.weekday, { breakEndLocal: e.target.value })
                    }
                    className="rounded border border-[var(--border)] px-2 py-1"
                  />
                </div>
              ) : (
                <span className="text-xs text-[var(--muted)]">Off day</span>
              )}
            </div>
          );
        })}
      </div>

      {isReceptionist && (
        <div className="flex justify-end">
          <button
            type="submit"
            disabled={saving}
            className="min-h-[42px] rounded-lg bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-white px-5 text-xs font-medium cursor-pointer disabled:opacity-60"
          >
            {saving ? 'Saving...' : 'Save Working Hours'}
          </button>
        </div>
      )}
    </form>
  );
}
