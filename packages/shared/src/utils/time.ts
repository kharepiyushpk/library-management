/** Times of day are kept as minutes from midnight (0-1439) and sent over the API as "HH:MM". */
export const MINUTES_PER_DAY = 1440;

const TIME_PATTERN = /^([01]\d|2[0-3]):([0-5]\d)$/;

/** "06:30" → 390. Returns null for anything that is not a 24-hour HH:MM time. "24:00" counts as midnight (0). */
export function parseTime(value: string): number | null {
  const trimmed = value.trim();
  if (trimmed === '24:00') return 0;
  const match = TIME_PATTERN.exec(trimmed);
  if (!match) return null;
  return Number(match[1]) * 60 + Number(match[2]);
}

/** 390 → "06:30". */
export function formatTime(minute: number): string {
  const m = ((minute % MINUTES_PER_DAY) + MINUTES_PER_DAY) % MINUTES_PER_DAY;
  return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
}

/** 390 → "6:30 AM", 0 → "12:00 AM", 720 → "12:00 PM". */
export function formatTime12h(minute: number): string {
  const m = ((minute % MINUTES_PER_DAY) + MINUTES_PER_DAY) % MINUTES_PER_DAY;
  const hours = Math.floor(m / 60);
  const suffix = hours < 12 ? 'AM' : 'PM';
  const hour12 = hours % 12 === 0 ? 12 : hours % 12;
  return `${hour12}:${String(m % 60).padStart(2, '0')} ${suffix}`;
}

export interface TimeRange {
  startMinute: number;
  endMinute: number;
}

/** Length of a shift. An end at or before the start runs past midnight; start == end is a full 24 hours. */
export function shiftDurationMinutes({ startMinute, endMinute }: TimeRange): number {
  const length = (endMinute - startMinute + MINUTES_PER_DAY) % MINUTES_PER_DAY;
  return length === 0 ? MINUTES_PER_DAY : length;
}

/** The shift as half-open [from, to) pieces inside one day; a shift past midnight becomes two pieces. */
export function shiftSegments(range: TimeRange): Array<[number, number]> {
  const end = range.startMinute + shiftDurationMinutes(range);
  if (end <= MINUTES_PER_DAY) return [[range.startMinute, end]];
  return [
    [range.startMinute, MINUTES_PER_DAY],
    [0, end - MINUTES_PER_DAY],
  ];
}

/**
 * Whether two shifts share any minute of the day. A seat sold for one shift cannot be sold for an
 * overlapping one (Sprint 3 uses this for the clash check). Back-to-back shifts (6-12, 12-6) do not overlap.
 */
export function shiftsOverlap(a: TimeRange, b: TimeRange): boolean {
  return shiftSegments(a).some(([aFrom, aTo]) =>
    shiftSegments(b).some(([bFrom, bTo]) => aFrom < bTo && bFrom < aTo),
  );
}

/** "6:00 AM – 12:00 PM", or "24 hours". */
export function formatShiftRange(range: TimeRange): string {
  if (shiftDurationMinutes(range) === MINUTES_PER_DAY) return '24 hours';
  return `${formatTime12h(range.startMinute)} – ${formatTime12h(range.endMinute)}`;
}

/** 25 → "25 min", 90 → "1 hr 30 min", 120 → "2 hr". */
export function formatMinutes(minutes: number): string {
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  if (hours === 0) return `${rest} min`;
  return rest === 0 ? `${hours} hr` : `${hours} hr ${rest} min`;
}
