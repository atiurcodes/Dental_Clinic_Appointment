const DHAKA_OFFSET_MS = 6 * 60 * 60 * 1000;

/** Parse "HH:mm" into minutes since 00:00 */
export function timeToMinutes(hhmm: string): number {
  const [h, m] = hhmm.split(':').map(Number);
  return h * 60 + m;
}

/** Format minutes since 00:00 into "HH:mm" */
export function minutesToTime(totalMinutes: number): string {
  const h = Math.floor(totalMinutes / 60);
  const m = totalMinutes % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

/** Convert clinic local date ("YYYY-MM-DD") and time ("HH:mm") in Asia/Dhaka (+06:00) to UTC Date */
export function dhakaLocalToUtc(dateStr: string, timeStr: string): Date {
  return new Date(`${dateStr}T${timeStr}:00+06:00`);
}

/** Get { dateStr: "YYYY-MM-DD", weekday: 0..6, minutes: 0..1439 } in Asia/Dhaka for a UTC Date */
export function utcToDhakaParts(utcDate: Date): {
  dateStr: string;
  weekday: number;
  minutes: number;
  hhmm: string;
} {
  const shifted = new Date(utcDate.getTime() + DHAKA_OFFSET_MS);
  const dateStr = shifted.toISOString().slice(0, 10);
  const weekday = shifted.getUTCDay();
  const hours = shifted.getUTCHours();
  const mins = shifted.getUTCMinutes();
  const minutes = hours * 60 + mins;
  return {
    dateStr,
    weekday,
    minutes,
    hhmm: minutesToTime(minutes),
  };
}

/** Half-open interval overlap check: [aStart, aEnd) vs [bStart, bEnd) */
export function intervalsOverlap(
  aStart: number,
  aEnd: number,
  bStart: number,
  bEnd: number,
): boolean {
  return aStart < bEnd && aEnd > bStart;
}
