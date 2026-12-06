/** "2026-12-25" → the Date Prisma stores in a DATE column. */
export function toDbDate(value: string): Date {
  return new Date(`${value}T00:00:00.000Z`);
}

/** A DATE column's value → "2026-12-25". */
export function fromDbDate(value: Date): string {
  return value.toISOString().slice(0, 10);
}
