import { formatDate, formatRupees, type ReportCell, type ReportColumnType } from '@libms/shared';

/** One value as text: money from paise, dates as "6 Dec 2026", percent with %. */
export function formatCell(value: ReportCell, type: ReportColumnType): string {
  if (value === null || value === '') return '—';
  if (type === 'money' && typeof value === 'number') return formatRupees(value);
  if (type === 'date' && typeof value === 'string') return formatDate(value);
  if (type === 'percent') return `${value}%`;
  if (typeof value === 'number') return value.toLocaleString('en-IN');
  return value;
}
