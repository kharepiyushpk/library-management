/** Calendar dates are "YYYY-MM-DD" strings everywhere; the library's day is India's (UTC+5:30). */

const IST_OFFSET_MS = 330 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;

/** Today's date in India, e.g. "2026-12-06". */
export function todayInIndia(now: Date = new Date()): string {
  return new Date(now.getTime() + IST_OFFSET_MS).toISOString().slice(0, 10);
}

function toUtc(date: string): Date {
  return new Date(`${date}T00:00:00.000Z`);
}

export function addDays(date: string, days: number): string {
  return new Date(toUtc(date).getTime() + days * DAY_MS).toISOString().slice(0, 10);
}

/** Whole days from `from` to `to` (negative when `to` is earlier). */
export function daysBetween(from: string, to: string): number {
  return Math.round((toUtc(to).getTime() - toUtc(from).getTime()) / DAY_MS);
}

/**
 * Same day `months` later, clamped to the month's last day: 31 Jan + 1 month = 28 Feb
 * (29 in a leap year).
 */
export function addMonths(date: string, months: number): string {
  const d = toUtc(date);
  const year = d.getUTCFullYear();
  const month = d.getUTCMonth() + months;
  const lastDay = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
  return new Date(Date.UTC(year, month, Math.min(d.getUTCDate(), lastDay)))
    .toISOString()
    .slice(0, 10);
}

/**
 * The last day (inclusive) a plan bought on `start` covers: 30 days from 1 Jan ends 30 Jan;
 * 1 month from 15 Jan ends 14 Feb; 1 month from 31 Jan ends 27 Feb (28 Feb is the next start).
 */
export function planEndDate(start: string, unit: 'DAY' | 'MONTH', count: number): string {
  return unit === 'DAY' ? addDays(start, count - 1) : addDays(addMonths(start, count), -1);
}

/** "2026-12-06" → "6 Dec 2026". */
export function formatDate(date: string): string {
  return new Intl.DateTimeFormat('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(toUtc(date));
}
