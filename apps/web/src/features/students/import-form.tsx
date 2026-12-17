'use client';

import Link from 'next/link';
import { useRef, useState } from 'react';
import { MAX_IMPORT_ROWS, type BranchSummary, type ImportResult } from '@libms/shared';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { SelectField, controlClass } from '@/components/ui/field';
import { useT } from '@/lib/i18n/client';

const MAX_BYTES = 5 * 1024 * 1024;

/**
 * Bulk admission from Excel in two steps: "Check file" reads every row and lists mistakes without
 * saving; "Import" then saves the good rows. Changing the file or branch goes back to step one.
 */
export function ImportForm({ branches }: { branches: BranchSummary[] }) {
  const t = useT();
  const fileInput = useRef<HTMLInputElement>(null);
  const [branchId, setBranchId] = useState(branches[0]?.id ?? '');
  const [file, setFile] = useState<File | null>(null);
  const [checked, setChecked] = useState<ImportResult | null>(null);
  const [done, setDone] = useState<ImportResult | null>(null);
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);

  const reset = () => {
    setChecked(null);
    setDone(null);
    setError(undefined);
  };

  const send = async (dryRun: boolean) => {
    if (!file) {
      setError('Choose the Excel file first');
      return;
    }
    setBusy(true);
    setError(undefined);
    const form = new FormData();
    form.set('file', file);
    form.set('branchId', branchId);
    form.set('dryRun', String(dryRun));
    try {
      const res = await fetch('/files/student-import', { method: 'POST', body: form });
      const data = (await res.json().catch(() => null)) as
        (ImportResult & { message?: string | string[] }) | null;
      if (!res.ok || !data) {
        const message = data?.message;
        setError(
          (Array.isArray(message) ? message[0] : message) ?? 'Could not read the file. Try again.',
        );
        return;
      }
      if (dryRun) setChecked(data);
      else {
        setDone(data);
        setChecked(null);
        setFile(null);
        if (fileInput.current) fileInput.current.value = '';
      }
    } catch {
      setError('Server is not reachable. Please try again.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex flex-col gap-5">
      <ol className="list-decimal space-y-1 pl-5 text-sm text-zinc-700 dark:text-zinc-300">
        <li>
          <a href="/files/student-import/template" className="font-medium underline">
            {t('Download the template')}
          </a>{' '}
          and fill one student per row. Name and Mobile are needed; other columns are optional.
          Dates like 15-08-2004 work.
        </li>
        <li>{t('Choose the branch and the file, then check it. Nothing is saved yet.')}</li>
        <li>
          {t('Fix the rows it lists, or import the good rows. Book seats from each profile later.')}
        </li>
      </ol>

      <div className="grid gap-4 sm:grid-cols-2">
        {branches.length > 1 && (
          <SelectField
            label={t('Branch the students join')}
            name="branchId"
            value={branchId}
            onChange={(e) => {
              setBranchId(e.target.value);
              reset();
            }}
            required
          >
            {branches.map((b) => (
              <option key={b.id} value={b.id}>
                {b.name}
              </option>
            ))}
          </SelectField>
        )}
        <div className="flex flex-col gap-1.5">
          <label htmlFor="import-file" className="text-sm font-medium">
            Excel file (.xlsx)
            <span className="text-red-600" aria-hidden="true">
              {' '}
              *
            </span>
          </label>
          <input
            ref={fileInput}
            id="import-file"
            type="file"
            accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
            className={controlClass}
            onChange={(e) => {
              const chosen = e.target.files?.[0] ?? null;
              reset();
              if (chosen && chosen.size > MAX_BYTES) {
                setError('The file is larger than 5 MB');
                e.target.value = '';
                setFile(null);
                return;
              }
              setFile(chosen);
            }}
          />
          <p className="text-xs text-zinc-500">Up to {MAX_IMPORT_ROWS} students at a time.</p>
        </div>
      </div>

      {error && <Alert kind="error">{t(error)}</Alert>}

      {done && (
        <Alert kind="success">
          {t(done.imported === 1 ? '{n} student imported' : '{n} students imported', {
            n: done.imported,
          })}
          {done.duplicates
            ? `; ${t('{n} already in the library were skipped', { n: done.duplicates })}`
            : ''}
          {done.problems.length
            ? `; ${t('{n} rows with mistakes were skipped', { n: done.problems.length })}`
            : ''}
          .{' '}
          <Link href="/dashboard/students" className="font-medium underline">
            {t('See the students')}
          </Link>
        </Alert>
      )}

      {checked && (
        <div className="flex flex-col gap-3">
          <Alert kind={checked.problems.length ? 'warning' : 'info'}>
            {t('{total} rows read: {n} can be imported', { total: checked.total, n: checked.imported })}
            {checked.duplicates
              ? `, ${t('{n} already in the library (skipped)', { n: checked.duplicates })}`
              : ''}
            {checked.problems.length
              ? `, ${t('{n} with mistakes (skipped)', { n: checked.problems.length })}`
              : ''}
            .
          </Alert>
          {checked.problems.length > 0 && (
            <div className="max-h-80 overflow-y-auto rounded-md border border-zinc-200 dark:border-zinc-800">
              <table className="w-full text-left text-sm">
                <thead className="sticky top-0 bg-zinc-50 text-xs text-zinc-500 uppercase dark:bg-zinc-900">
                  <tr>
                    <th className="px-3 py-2 font-medium">{t('Row')}</th>
                    <th className="px-3 py-2 font-medium">{t('What to fix')}</th>
                  </tr>
                </thead>
                <tbody>
                  {checked.problems.map((p) => (
                    <tr
                      key={p.row}
                      className="border-t border-zinc-100 align-top dark:border-zinc-900"
                    >
                      <td className="px-3 py-1.5 tabular-nums">{p.row}</td>
                      <td className="px-3 py-1.5 text-red-700 dark:text-red-400">
                        {p.messages.join(' · ')}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      <div className="flex flex-wrap gap-2">
        <Button
          variant={checked ? 'secondary' : 'primary'}
          disabled={busy || !file}
          onClick={() => send(true)}
        >
          {busy && !checked ? t('Checking…') : t('Check file')}
        </Button>
        {checked && checked.imported > 0 && (
          <Button disabled={busy} onClick={() => send(false)}>
            {busy
              ? t('Importing…')
              : `Import ${checked.imported} student${checked.imported === 1 ? '' : 's'}`}
          </Button>
        )}
      </div>
    </div>
  );
}
