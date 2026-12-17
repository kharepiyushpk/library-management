import { readSheet } from 'read-excel-file/node';
import {
  MAX_REPORT_DAYS,
  REPORT_HAS_PERIOD,
  REPORT_KINDS,
  REPORT_LABEL,
  adminLibraryStatusSchema,
  reportQuerySchema,
  studentImportSchema,
  type Report,
} from '@libms/shared';
import { validateEnv } from '../../apps/api/src/config/env.js';
import { reportToXlsx } from '../../apps/api/src/modules/reports/report-xlsx.js';
import { indianDate } from '../../apps/api/src/modules/students/student-import.service.js';
import { formatCell } from '../../apps/web/src/features/reports/format-cell.js';

const uuid = '0b9f3c1e-8d2a-4c7b-9e1f-2a3b4c5d6e7f';

describe('Sprint 6 · report filters', () => {
  it('every kind has a label; only collection and attendance cover a period', () => {
    for (const kind of REPORT_KINDS) expect(REPORT_LABEL[kind]).toBeTruthy();
    expect(REPORT_KINDS.filter((k) => REPORT_HAS_PERIOD[k])).toEqual(['collection', 'attendance']);
  });

  it('takes blank fields as "not chosen"', () => {
    expect(reportQuerySchema.parse({ branchId: '', from: '', to: '' })).toEqual({});
    expect(
      reportQuerySchema.parse({ branchId: uuid, from: '2026-12-01', to: '2026-12-17' }),
    ).toEqual({ branchId: uuid, from: '2026-12-01', to: '2026-12-17' });
  });

  it('refuses "from" after "to", bad dates and more than a year', () => {
    expect(reportQuerySchema.safeParse({ from: '2026-12-10', to: '2026-12-01' }).success).toBe(
      false,
    );
    expect(reportQuerySchema.safeParse({ to: '17-12-2026' }).success).toBe(false);
    expect(reportQuerySchema.safeParse({ branchId: 'abc' }).success).toBe(false);
    expect(reportQuerySchema.safeParse({ from: '2025-01-01', to: '2026-12-17' }).success).toBe(
      false,
    );
    expect(MAX_REPORT_DAYS).toBe(366);
    expect(reportQuerySchema.safeParse({ from: '2026-01-01', to: '2026-12-31' }).success).toBe(
      true,
    );
  });
});

describe('Sprint 6 · Excel import form and admin status', () => {
  it('reads dryRun from a form field and needs a branch', () => {
    expect(studentImportSchema.parse({ branchId: uuid })).toEqual({
      branchId: uuid,
      dryRun: false,
    });
    expect(studentImportSchema.parse({ branchId: uuid, dryRun: 'true' }).dryRun).toBe(true);
    expect(studentImportSchema.parse({ branchId: uuid, dryRun: 'on' }).dryRun).toBe(true);
    expect(studentImportSchema.parse({ branchId: uuid, dryRun: 'false' }).dryRun).toBe(false);
    expect(studentImportSchema.safeParse({ dryRun: 'true' }).success).toBe(false);
  });

  it('turns Indian dates into ISO and leaves the rest alone', () => {
    expect(indianDate('15/08/2004')).toBe('2004-08-15');
    expect(indianDate('5-8-2004')).toBe('2004-08-05');
    expect(indianDate('05.08.2004')).toBe('2004-08-05');
    expect(indianDate('2004-08-15')).toBe('2004-08-15');
    expect(indianDate('next week')).toBe('next week');
  });

  it('admin status must be one of the three', () => {
    expect(adminLibraryStatusSchema.parse({ status: 'SUSPENDED' })).toEqual({
      status: 'SUSPENDED',
    });
    expect(adminLibraryStatusSchema.safeParse({ status: 'DELETED' }).success).toBe(false);
  });

  it('PLATFORM_ADMIN_EMAILS becomes a lowercase list; bad emails stop the start', () => {
    const base = { DATABASE_URL: 'postgresql://u:p@localhost:5432/db', JWT_SECRET: 'x'.repeat(32) };
    expect(validateEnv(base).PLATFORM_ADMIN_EMAILS).toEqual([]);
    expect(
      validateEnv({ ...base, PLATFORM_ADMIN_EMAILS: ' Admin@Example.com , ops@example.com,' })
        .PLATFORM_ADMIN_EMAILS,
    ).toEqual(['admin@example.com', 'ops@example.com']);
    expect(() => validateEnv({ ...base, PLATFORM_ADMIN_EMAILS: 'not-an-email' })).toThrow(
      /PLATFORM_ADMIN_EMAILS/,
    );
  });
});

const report: Report = {
  kind: 'collection',
  title: 'Collection',
  libraryName: 'Gyan Library',
  branchName: 'All branches',
  from: '2026-12-01',
  to: '2026-12-17',
  generatedAt: '2026-12-17T06:30:00.000Z',
  summary: [
    { label: 'Collected', value: 125_050, type: 'money' },
    { label: 'Payments', value: 2, type: 'number' },
  ],
  columns: [
    { key: 'date', label: 'Date', type: 'date' },
    { key: 'student', label: 'Student', type: 'text' },
    { key: 'amount', label: 'Amount', type: 'money' },
  ],
  rows: [
    { date: '2026-12-02', student: 'Riya Sharma', amount: 80_000 },
    { date: '2026-12-15', student: 'Aman Verma', amount: 45_050 },
  ],
  totals: { amount: 125_050 },
  truncated: false,
};

describe('Sprint 6 · report output', () => {
  it('shows cells as people read them', () => {
    expect(formatCell(80_000, 'money')).toMatch(/₹\s?800/);
    expect(formatCell('2026-12-06', 'date')).toBe('6 Dec 2026');
    expect(formatCell(87, 'percent')).toBe('87%');
    expect(formatCell(12345, 'number')).toBe('12,345');
    expect(formatCell(null, 'text')).toBe('—');
    expect(formatCell('', 'money')).toBe('—');
  });

  it('writes the table with rupees, real dates and a totals row, then the summary sheet', async () => {
    const file = await reportToXlsx(report);
    const rows = await readSheet(file);
    expect(rows[0]).toEqual(['Date', 'Student', 'Amount (₹)']);
    expect(rows[1]![0]).toBeInstanceOf(Date);
    expect((rows[1]![0] as Date).toISOString().slice(0, 10)).toBe('2026-12-02');
    expect(rows[1]!.slice(1)).toEqual(['Riya Sharma', 800]);
    expect(rows[2]![2]).toBe(450.5);
    expect(rows[3]).toEqual(['Total', null, 1250.5]);

    const summary = await readSheet(file, 'Summary');
    const flat = summary.map((r) => r.filter((v) => v !== null));
    expect(flat).toContainEqual(['Library', 'Gyan Library']);
    expect(flat).toContainEqual(['Period', '1 Dec 2026 to 17 Dec 2026']);
    expect(flat).toContainEqual(['Collected', 1250.5]);
  });
});
