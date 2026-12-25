import type { AppointmentStatus } from './types';

const DHAKA_OFFSET_MS = 6 * 60 * 60 * 1000;

export function getDhakaTodayStr(): string {
  const shifted = new Date(Date.now() + DHAKA_OFFSET_MS);
  return shifted.toISOString().slice(0, 10);
}

export function shiftDateStr(dateStr: string, deltaDays: number): string {
  const d = new Date(`${dateStr}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + deltaDays);
  return d.toISOString().slice(0, 10);
}

export function getDhakaWeekday(dateStr: string): number {
  return new Date(`${dateStr}T12:00:00+06:00`).getUTCDay();
}

export function isoToDhakaMinutes(iso: string): number {
  const d = new Date(iso);
  const shifted = new Date(d.getTime() + DHAKA_OFFSET_MS);
  return shifted.getUTCHours() * 60 + shifted.getUTCMinutes();
}

export function hhmmToMinutes(hhmm: string): number {
  const [h, m] = hhmm.split(':').map(Number);
  return h * 60 + m;
}

export function formatMinutes(totalMin: number): string {
  const h = Math.floor(totalMin / 60);
  const m = totalMin % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

export function isoToDhakaTime(iso: string): string {
  return formatMinutes(isoToDhakaMinutes(iso));
}

export const STATUS_META: Record<
  AppointmentStatus,
  { label: string; cardClass: string; badgeClass: string }
> = {
  BOOKED: {
    label: 'Booked',
    cardClass: 'bg-[#e6f2ee] border-[#1e5648] text-[#14221c]',
    badgeClass: 'bg-[#1e5648] text-white',
  },
  CHECKED_IN: {
    label: 'Checked In',
    cardClass: 'bg-amber-50 border-amber-500 text-amber-950',
    badgeClass: 'bg-amber-600 text-white',
  },
  COMPLETED: {
    label: 'Completed',
    cardClass: 'bg-emerald-50 border-emerald-600 text-emerald-950',
    badgeClass: 'bg-emerald-700 text-white',
  },
  CANCELLED: {
    label: 'Cancelled',
    cardClass: 'bg-slate-100 border-slate-300 text-slate-500 opacity-75',
    badgeClass: 'bg-slate-500 text-white',
  },
  NO_SHOW: {
    label: 'No-Show',
    cardClass: 'bg-rose-50 border-rose-400 text-rose-950',
    badgeClass: 'bg-rose-600 text-white',
  },
};
