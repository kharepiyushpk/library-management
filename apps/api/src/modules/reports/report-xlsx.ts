import writeXlsxFile, { type Cell, type Row } from 'write-excel-file/node';
import {
  formatDate,
  type Report,
  type ReportCell,
  type ReportColumnType,
} from '@libms/shared';

const MONEY_FORMAT = '#,##0.00';
const DATE_FORMAT = 'dd-mm-yyyy';

/** One value as an Excel cell: money in rupees, dates as real dates so Excel can sort them. */
function cell(value: ReportCell, type: ReportColumnType, bold = false): Cell {
  const weight = bold ? { fontWeight: 'bold' as const } : {};
  if (value === null || value === '') return null;
  if (type === 'money' && typeof value === 'number')
    return {
      value: value / 100,
      type: Number,
      format: MONEY_FORMAT,
      ...weight,
    };
  if (type === 'date' && typeof value === 'string')
    return {
      value: new Date(`${value}T00:00:00.000Z`),
      type: Date,
      format: DATE_FORMAT,
      ...weight,
    };
  if (typeof value === 'number') return { value, type: Number, ...weight };
  return { value: String(value), type: String, ...weight };
}

const header = (label: string, type: ReportColumnType) =>
  type === 'money' ? `${label} (₹)` : label;

/** The report as an .xlsx file: the table on the first sheet, the title and summary on the second. */
export async function reportToXlsx(report: Report): Promise<Buffer> {
  const { columns } = report;
  const table: Row[] = [
    columns.map((c) => ({
      value: header(c.label, c.type),
      fontWeight: 'bold' as const,
    })),
    ...report.rows.map((row) =>
      columns.map((c) => cell(row[c.key] ?? null, c.type)),
    ),
  ];
  if (Object.keys(report.totals).length) {
    table.push(
      columns.map((c, i) =>
        c.key in report.totals
          ? cell(report.totals[c.key]!, c.type, true)
          : i === 0
            ? { value: 'Total', fontWeight: 'bold' as const }
            : null,
      ),
    );
  }

  const period =
    report.from === report.to
      ? formatDate(report.to)
      : `${formatDate(report.from)} to ${formatDate(report.to)}`;
  const summary: Row[] = [
    [{ value: report.title, fontWeight: 'bold' as const }],
    ['Library', report.libraryName],
    ['Branch', report.branchName],
    [report.from === report.to ? 'Day' : 'Period', period],
    [
      'Generated',
      new Date(report.generatedAt).toLocaleString('en-IN', {
        timeZone: 'Asia/Kolkata',
      }),
    ],
    [null],
    ...report.summary.map((s): Row => [s.label, cell(s.value, s.type)]),
    ...(report.truncated
      ? [[null], ['Only the first rows are included; narrow the filters.']]
      : []),
  ];

  return writeXlsxFile([
    {
      sheet: 'Report',
      data: table,
      columns: columns.map((c) => ({ width: c.type === 'text' ? 22 : 14 })),
      stickyRowsCount: 1,
    },
    {
      sheet: 'Summary',
      data: summary,
      columns: [{ width: 22 }, { width: 40 }],
    },
  ]).toBuffer();
}
