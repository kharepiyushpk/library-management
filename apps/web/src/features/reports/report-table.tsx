import type { Report, ReportColumnType } from '@libms/shared';
import { formatCell } from './format-cell';
import { getT } from '@/lib/i18n/server';

const numeric = (type: ReportColumnType) => type !== 'text' && type !== 'date';

/** The report's rows with a totals line; wide tables scroll sideways, print shows everything. */
export async function ReportTable({ report }: { report: Report }) {
  const t = await getT();
  if (report.rows.length === 0)
    return <p className="py-8 text-center text-sm text-zinc-500">{t('Nothing in this period.')}</p>;
  const hasTotals = Object.keys(report.totals).length > 0;
  return (
    <div className="overflow-x-auto print:overflow-visible">
      <table className="w-full text-left text-sm print:text-xs">
        <thead className="text-xs text-zinc-500 uppercase">
          <tr className="border-b border-zinc-200 dark:border-zinc-800">
            {report.columns.map((c) => (
              <th
                key={c.key}
                scope="col"
                className={`py-2 pr-4 font-medium whitespace-nowrap ${numeric(c.type) ? 'text-right' : ''}`}
              >
                {t(c.label)}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {report.rows.map((row, i) => (
            <tr key={i} className="border-b border-zinc-100 last:border-0 dark:border-zinc-900">
              {report.columns.map((c) => (
                <td
                  key={c.key}
                  className={`py-1.5 pr-4 ${numeric(c.type) ? 'text-right tabular-nums whitespace-nowrap' : ''}`}
                >
                  {formatCell(row[c.key] ?? null, c.type)}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
        {hasTotals && (
          <tfoot>
            <tr className="border-t-2 border-zinc-300 font-semibold dark:border-zinc-700">
              {report.columns.map((c, i) => (
                <td
                  key={c.key}
                  className={`py-2 pr-4 ${numeric(c.type) ? 'text-right tabular-nums whitespace-nowrap' : ''}`}
                >
                  {c.key in report.totals
                    ? formatCell(report.totals[c.key]!, c.type)
                    : i === 0
                      ? t('Total')
                      : ''}
                </td>
              ))}
            </tr>
          </tfoot>
        )}
      </table>
    </div>
  );
}
