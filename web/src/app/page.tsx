'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { DaySchedule } from '@/components/day-schedule';
import { PatientsPanel } from '@/components/patients-panel';
import { WeekSchedule } from '@/components/week-schedule';
import { WorkingHoursPanel } from '@/components/working-hours-panel';
import { useAuth } from '@/lib/auth-context';

type TabKey = 'schedule' | 'week' | 'patients' | 'hours';

export default function HomePage() {
  const { user, loading, logout } = useAuth();
  const router = useRouter();
  const [tab, setTab] = useState<TabKey>('schedule');

  useEffect(() => {
    if (!loading && !user) {
      router.replace('/login');
    }
  }, [loading, user, router]);

  if (loading || !user) {
    return (
      <main className="min-h-screen flex items-center justify-center bg-[var(--bg-canvas)] text-sm text-[var(--muted)]">
        Loading clinic workspace...
      </main>
    );
  }

  return (
    <div className="min-h-screen flex flex-col bg-[var(--bg-canvas)]">
      <header className="border-b border-[var(--border)] bg-[var(--bg-surface)] px-4 sm:px-6 h-16 flex items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="h-9 w-9 rounded-lg bg-[var(--accent)] text-white flex items-center justify-center font-semibold">
            N
          </div>
          <div>
            <div className="font-semibold text-sm sm:text-base text-[var(--ink)]">
              Noor Dental Studio
            </div>
            <div className="text-[11px] text-[var(--muted)] hidden sm:block">
              Clinic Timezone: Asia/Dhaka (UTC+6)
            </div>
          </div>
        </div>

        <nav className="flex items-center gap-1 rounded-lg bg-[var(--bg-canvas)] p-1 border border-[var(--border)] overflow-x-auto">
          <button
            type="button"
            onClick={() => setTab('schedule')}
            className={`min-h-[34px] rounded-md px-2.5 sm:px-3 text-xs font-medium cursor-pointer transition whitespace-nowrap ${
              tab === 'schedule'
                ? 'bg-[var(--accent)] text-white'
                : 'text-[var(--ink)] hover:bg-[var(--bg-mint)]'
            }`}
          >
            Day View
          </button>
          <button
            type="button"
            onClick={() => setTab('week')}
            className={`min-h-[34px] rounded-md px-2.5 sm:px-3 text-xs font-medium cursor-pointer transition whitespace-nowrap ${
              tab === 'week'
                ? 'bg-[var(--accent)] text-white'
                : 'text-[var(--ink)] hover:bg-[var(--bg-mint)]'
            }`}
          >
            Week View
          </button>
          {user.role === 'RECEPTIONIST' && (
            <button
              type="button"
              onClick={() => setTab('patients')}
              className={`min-h-[34px] rounded-md px-2.5 sm:px-3 text-xs font-medium cursor-pointer transition whitespace-nowrap ${
                tab === 'patients'
                  ? 'bg-[var(--accent)] text-white'
                  : 'text-[var(--ink)] hover:bg-[var(--bg-mint)]'
              }`}
            >
              Patients
            </button>
          )}
          <button
            type="button"
            onClick={() => setTab('hours')}
            className={`min-h-[34px] rounded-md px-2.5 sm:px-3 text-xs font-medium cursor-pointer transition whitespace-nowrap ${
              tab === 'hours'
                ? 'bg-[var(--accent)] text-white'
                : 'text-[var(--ink)] hover:bg-[var(--bg-mint)]'
            }`}
          >
            Hours
          </button>
        </nav>

        <div className="flex items-center gap-3">
          <div className="hidden md:block text-right">
            <div className="text-xs font-medium text-[var(--ink)]">
              {user.dentistName ?? user.email}
            </div>
            <div className="text-[11px] text-[var(--muted)]">{user.role}</div>
          </div>
          <button
            type="button"
            onClick={() => {
              logout();
              router.replace('/login');
            }}
            className="min-h-[40px] rounded-lg border border-[var(--border)] px-3 text-xs font-medium text-[var(--ink)] hover:bg-[var(--bg-mint)] transition cursor-pointer"
          >
            Sign out
          </button>
        </div>
      </header>

      <main className="flex-1 p-4 sm:p-6 max-w-7xl w-full mx-auto">
        {tab === 'patients' && user.role === 'RECEPTIONIST' ? (
          <PatientsPanel />
        ) : tab === 'hours' ? (
          <WorkingHoursPanel user={user} />
        ) : tab === 'week' ? (
          <WeekSchedule user={user} onSelectDay={() => setTab('schedule')} />
        ) : (
          <DaySchedule user={user} />
        )}
      </main>
    </div>
  );
}
