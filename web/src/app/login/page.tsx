'use client';

import { useRouter } from 'next/navigation';
import { FormEvent, useEffect, useState } from 'react';
import { ApiError } from '@/lib/api';
import { useAuth } from '@/lib/auth-context';

const DEMO_ACCOUNTS = [
  {
    label: 'Receptionist (Front Desk)',
    email: 'frontdesk@noordental.test',
    role: 'Manages patients & all bookings',
  },
  {
    label: 'Dentist — Dr. Ayesha',
    email: 'dr.ayesha@noordental.test',
    role: 'Own schedule & status updates',
  },
];

export default function LoginPage() {
  const { user, loading, login } = useAuth();
  const router = useRouter();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!loading && user) {
      router.replace('/');
    }
  }, [loading, user, router]);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      await login(email, password);
      router.replace('/');
    } catch (err) {
      if (err instanceof ApiError) {
        setError(err.message);
      } else {
        setError('Unable to reach server. Please check API connection.');
      }
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <main className="min-h-screen flex items-center justify-center p-4 bg-[var(--bg-canvas)]">
      <div className="w-full max-w-md rounded-2xl border border-[var(--border)] bg-[var(--bg-surface)] p-6 sm:p-8 shadow-sm">
        <div className="flex items-center gap-3 mb-6">
          <div className="h-10 w-10 rounded-xl bg-[var(--accent)] text-white flex items-center justify-center font-semibold text-lg">
            N
          </div>
          <div>
            <h1 className="text-xl font-semibold tracking-tight text-[var(--ink)]">
              Noor Dental Studio
            </h1>
            <p className="text-xs text-[var(--muted)]">
              Clinic Diary &amp; Schedule Portal · Asia/Dhaka
            </p>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label
              htmlFor="email"
              className="block text-sm font-medium text-[var(--ink)] mb-1"
            >
              Email
            </label>
            <input
              id="email"
              type="email"
              required
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="frontdesk@noordental.test"
              className="w-full rounded-lg border border-[var(--border)] bg-white px-3 py-2.5 text-sm outline-none focus:border-[var(--accent)] focus:ring-2 focus:ring-[#1e5648]/15"
            />
          </div>

          <div>
            <label
              htmlFor="password"
              className="block text-sm font-medium text-[var(--ink)] mb-1"
            >
              Password
            </label>
            <input
              id="password"
              type="password"
              required
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••"
              className="w-full rounded-lg border border-[var(--border)] bg-white px-3 py-2.5 text-sm outline-none focus:border-[var(--accent)] focus:ring-2 focus:ring-[#1e5648]/15"
            />
          </div>

          {error && (
            <div
              role="alert"
              className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700"
            >
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="w-full min-h-[44px] rounded-lg bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-white font-medium text-sm transition disabled:opacity-60 cursor-pointer"
          >
            {submitting ? 'Signing in...' : 'Sign in'}
          </button>
        </form>

        <div className="mt-6 pt-5 border-t border-[var(--border)]">
          <p className="text-xs font-medium text-[var(--muted)] mb-2.5">
            Demo Test Accounts (Password: <code className="font-mono">DemoPass123!</code>)
          </p>
          <div className="space-y-2">
            {DEMO_ACCOUNTS.map((acc) => (
              <button
                key={acc.email}
                type="button"
                onClick={() => {
                  setEmail(acc.email);
                  setPassword('DemoPass123!');
                }}
                className="w-full text-left rounded-lg border border-[var(--border)] bg-[var(--bg-mint)]/60 hover:bg-[var(--bg-mint)] px-3 py-2 transition cursor-pointer"
              >
                <div className="text-xs font-semibold text-[var(--ink)]">
                  {acc.label}
                </div>
                <div className="text-[11px] text-[var(--muted)]">
                  {acc.email} · {acc.role}
                </div>
              </button>
            ))}
          </div>
        </div>
      </div>
    </main>
  );
}
