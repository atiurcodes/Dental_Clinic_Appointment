'use client';

import { FormEvent, useCallback, useEffect, useState } from 'react';
import { ApiError, apiFetch } from '@/lib/api';
import { isoToDhakaTime, STATUS_META } from '@/lib/clinic-date';
import type { Appointment, Patient } from '@/lib/types';

interface PatientHistoryResponse {
  patient: Patient;
  upcoming: Appointment[];
  past: Appointment[];
}

function formatDhakaDate(iso: string): string {
  const d = new Date(new Date(iso).getTime() + 6 * 60 * 60 * 1000);
  return d.toISOString().slice(0, 10);
}

export function PatientsPanel() {
  const [search, setSearch] = useState('');
  const [patients, setPatients] = useState<Patient[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [history, setHistory] = useState<PatientHistoryResponse | null>(null);
  const [historyLoading, setHistoryLoading] = useState(false);

  // Add / Edit form
  const [formMode, setFormMode] = useState<'create' | 'edit' | null>(null);
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const loadPatients = useCallback(async (q: string) => {
    setLoading(true);
    setError(null);
    try {
      const list = await apiFetch<Patient[]>(
        `/patients?search=${encodeURIComponent(q)}`,
      );
      setPatients(list);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to load patients.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const timer = setTimeout(() => {
      void loadPatients(search);
    }, 180);
    return () => clearTimeout(timer);
  }, [search, loadPatients]);

  const loadHistory = useCallback(async (patientId: number) => {
    setSelectedId(patientId);
    setHistoryLoading(true);
    try {
      const res = await apiFetch<PatientHistoryResponse>(
        `/patients/${patientId}/appointments`,
      );
      setHistory(res);
    } catch {
      setHistory(null);
    } finally {
      setHistoryLoading(false);
    }
  }, []);

  function openCreate() {
    setFormMode('create');
    setFullName('');
    setPhone('');
    setNotes('');
    setFormError(null);
  }

  function openEdit(p: Patient) {
    setFormMode('edit');
    setSelectedId(p.id);
    setFullName(p.fullName);
    setPhone(p.phone);
    setNotes(p.notes ?? '');
    setFormError(null);
  }

  async function handleSave(e: FormEvent) {
    e.preventDefault();
    setSaving(true);
    setFormError(null);
    try {
      if (formMode === 'create') {
        const created = await apiFetch<Patient>('/patients', {
          method: 'POST',
          body: JSON.stringify({
            fullName: fullName.trim(),
            phone: phone.trim(),
            notes: notes.trim() || undefined,
          }),
        });
        setFormMode(null);
        await loadPatients(search);
        await loadHistory(created.id);
      } else if (formMode === 'edit' && selectedId) {
        await apiFetch<Patient>(`/patients/${selectedId}`, {
          method: 'PATCH',
          body: JSON.stringify({
            fullName: fullName.trim(),
            phone: phone.trim(),
            notes: notes.trim() || null,
          }),
        });
        setFormMode(null);
        await loadPatients(search);
        await loadHistory(selectedId);
      }
    } catch (err) {
      setFormError(err instanceof ApiError ? err.message : 'Unable to save patient.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-4">
      <div className="rounded-xl border border-[var(--border)] bg-[var(--bg-surface)] p-3 sm:p-4 flex flex-wrap items-center justify-between gap-3">
        <input
          type="search"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search patients by name or phone..."
          className="flex-1 min-w-[220px] min-h-[42px] rounded-lg border border-[var(--border)] bg-white px-3 text-sm outline-none focus:border-[var(--accent)]"
        />
        <button
          type="button"
          onClick={openCreate}
          className="min-h-[42px] rounded-lg bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-white px-4 text-xs font-medium cursor-pointer"
        >
          + Add Patient
        </button>
      </div>

      {error && (
        <div role="alert" className="rounded-xl border border-red-200 bg-red-50 p-3 text-xs text-red-700">
          {error}
        </div>
      )}

      {formMode && (
        <form
          onSubmit={handleSave}
          className="rounded-xl border border-[var(--border)] bg-[var(--bg-surface)] p-4 space-y-3"
        >
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-[var(--ink)]">
              {formMode === 'create' ? 'New Patient' : 'Edit Patient'}
            </h2>
            <button
              type="button"
              onClick={() => setFormMode(null)}
              className="text-xs text-[var(--muted)] hover:underline cursor-pointer"
            >
              Cancel
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <input
              type="text"
              required
              minLength={2}
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              placeholder="Full name"
              className="min-h-[40px] rounded-lg border border-[var(--border)] px-3 text-xs"
            />
            <input
              type="text"
              required
              minLength={6}
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="Phone number"
              className="min-h-[40px] rounded-lg border border-[var(--border)] px-3 text-xs"
            />
          </div>
          <input
            type="text"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Optional notes (synthetic only)"
            className="w-full min-h-[40px] rounded-lg border border-[var(--border)] px-3 text-xs"
          />

          {formError && (
            <div role="alert" className="text-xs text-red-600">
              {formError}
            </div>
          )}

          <button
            type="submit"
            disabled={saving}
            className="min-h-[40px] rounded-lg bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-white px-4 text-xs font-medium cursor-pointer disabled:opacity-60"
          >
            {saving ? 'Saving...' : 'Save Patient'}
          </button>
        </form>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-[1fr_360px] gap-4 items-start">
        <div className="rounded-xl border border-[var(--border)] bg-[var(--bg-surface)] divide-y divide-[var(--border)]">
          {loading ? (
            <div className="p-6 text-center text-xs text-[var(--muted)]">
              Loading patients...
            </div>
          ) : patients.length === 0 ? (
            <div className="p-6 text-center text-xs text-[var(--muted)]">
              No patients match your search.
            </div>
          ) : (
            patients.map((p) => {
              const active = selectedId === p.id;
              return (
                <div
                  key={p.id}
                  className={`p-3.5 flex items-center justify-between gap-3 ${
                    active ? 'bg-[var(--bg-mint)]/60' : ''
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => void loadHistory(p.id)}
                    className="flex-1 text-left cursor-pointer"
                  >
                    <div className="text-sm font-semibold text-[var(--ink)]">
                      {p.fullName}
                    </div>
                    <div className="text-xs text-[var(--muted)]">
                      {p.phone}
                      {p.notes ? ` · ${p.notes}` : ''}
                    </div>
                  </button>
                  <button
                    type="button"
                    onClick={() => openEdit(p)}
                    className="min-h-[36px] rounded-lg border border-[var(--border)] px-3 text-xs font-medium hover:bg-[var(--bg-mint)] cursor-pointer"
                  >
                    Edit
                  </button>
                </div>
              );
            })
          )}
        </div>

        <aside className="rounded-xl border border-[var(--border)] bg-[var(--bg-surface)] p-4">
          <h2 className="text-sm font-semibold text-[var(--ink)] mb-3">
            Patient History
          </h2>
          {historyLoading ? (
            <div className="text-xs text-[var(--muted)]">Loading history...</div>
          ) : !history ? (
            <div className="text-xs text-[var(--muted)]">
              Select a patient to view past and upcoming appointments.
            </div>
          ) : (
            <div className="space-y-4">
              <div>
                <div className="text-sm font-semibold text-[var(--ink)]">
                  {history.patient.fullName}
                </div>
                <div className="text-xs text-[var(--muted)]">{history.patient.phone}</div>
              </div>

              <div>
                <h3 className="text-xs font-semibold uppercase tracking-wide text-[var(--accent)] mb-2">
                  Upcoming ({history.upcoming.length})
                </h3>
                {history.upcoming.length === 0 ? (
                  <p className="text-xs text-[var(--muted)]">No upcoming appointments.</p>
                ) : (
                  <div className="space-y-2">
                    {history.upcoming.map((a) => (
                      <div key={a.id} className="rounded-lg border border-[var(--border)] p-2.5 text-xs">
                        <div className="flex justify-between font-medium">
                          <span>
                            {formatDhakaDate(a.startsAt)} · {isoToDhakaTime(a.startsAt)}
                          </span>
                          <span className={`rounded px-1.5 py-0.5 text-[10px] ${STATUS_META[a.status].badgeClass}`}>
                            {STATUS_META[a.status].label}
                          </span>
                        </div>
                        <div className="text-[var(--muted)] mt-0.5">
                          {a.treatment.name} · {a.dentist.displayName}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div>
                <h3 className="text-xs font-semibold uppercase tracking-wide text-[var(--muted)] mb-2">
                  Past &amp; Closed ({history.past.length})
                </h3>
                {history.past.length === 0 ? (
                  <p className="text-xs text-[var(--muted)]">No past appointments.</p>
                ) : (
                  <div className="space-y-2">
                    {history.past.map((a) => (
                      <div key={a.id} className="rounded-lg border border-[var(--border)] p-2.5 text-xs bg-slate-50/70">
                        <div className="flex justify-between font-medium">
                          <span>
                            {formatDhakaDate(a.startsAt)} · {isoToDhakaTime(a.startsAt)}
                          </span>
                          <span className={`rounded px-1.5 py-0.5 text-[10px] ${STATUS_META[a.status].badgeClass}`}>
                            {STATUS_META[a.status].label}
                          </span>
                        </div>
                        <div className="text-[var(--muted)] mt-0.5">
                          {a.treatment.name} · {a.dentist.displayName}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}
        </aside>
      </div>
    </div>
  );
}
