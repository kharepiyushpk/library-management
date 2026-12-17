'use client';

import { useRouter } from 'next/navigation';
import { useRef, useState, useTransition } from 'react';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { removeStudentFileAction } from './actions';
import { StudentAvatar } from './student-badges';
import { ACCEPT, uploadStudentFile, type FileKind } from './upload';
import { useT } from '@/lib/i18n/client';

/** Photo and ID proof: view, upload or replace, remove. */
export function StudentFiles({
  studentId,
  name,
  hasPhoto,
  hasIdProof,
}: {
  studentId: string;
  name: string;
  hasPhoto: boolean;
  hasIdProof: boolean;
}) {
  const t = useT();
  const router = useRouter();
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState<FileKind | null>(null);
  const [pending, startTransition] = useTransition();
  // Bust the browser's copy after a new upload.
  const [version, setVersion] = useState(0);

  const upload = (kind: FileKind, file: File) =>
    startTransition(async () => {
      setBusy(kind);
      const problem = await uploadStudentFile(studentId, kind, file);
      setBusy(null);
      setError(problem);
      if (!problem) {
        setVersion((v) => v + 1);
        router.refresh();
      }
    });

  const remove = (kind: FileKind) =>
    startTransition(async () => {
      const result = await removeStudentFileAction(studentId, kind);
      setError(result.error);
    });

  return (
    <div className="flex flex-col gap-4">
      {error && <Alert kind="error">{t(error)}</Alert>}
      <div className="flex flex-wrap gap-8">
        <div className="flex items-center gap-4">
          {hasPhoto ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={`/files/students/${studentId}/photo?v=${version}`}
              alt={`Photo of ${name}`}
              className="h-24 w-24 rounded-md object-cover"
            />
          ) : (
            <StudentAvatar id={studentId} name={name} hasPhoto={false} size="h-24 w-24 text-xl" />
          )}
          <FileButtons
            kind="photo"
            has={hasPhoto}
            busy={busy === 'photo'}
            disabled={pending}
            onFile={(file) => upload('photo', file)}
            onRemove={() => remove('photo')}
          />
        </div>
        <div className="flex items-center gap-4">
          <div className="flex h-24 w-20 flex-col items-center justify-center rounded-md border border-dashed border-zinc-300 text-xs text-zinc-500 dark:border-zinc-700">
            {hasIdProof ? (
              <a
                href={`/files/students/${studentId}/id-proof?v=${version}`}
                target="_blank"
                rel="noreferrer"
                className="font-medium text-zinc-900 underline dark:text-zinc-100"
              >
                {t('View ID')}
              </a>
            ) : (
              t('No ID scan')
            )}
          </div>
          <FileButtons
            kind="id-proof"
            has={hasIdProof}
            busy={busy === 'id-proof'}
            disabled={pending}
            onFile={(file) => upload('id-proof', file)}
            onRemove={() => remove('id-proof')}
          />
        </div>
      </div>
    </div>
  );
}

function FileButtons({
  kind,
  has,
  busy,
  disabled,
  onFile,
  onRemove,
}: {
  kind: FileKind;
  has: boolean;
  busy: boolean;
  disabled: boolean;
  onFile: (file: File) => void;
  onRemove: () => void;
}) {
  const t = useT();
  const input = useRef<HTMLInputElement>(null);
  const label = kind === 'photo' ? 'photo' : t('ID proof');
  return (
    <div className="flex flex-col gap-2">
      <input
        ref={input}
        type="file"
        accept={ACCEPT[kind]}
        className="hidden"
        aria-label={t('Upload {label}', { label: t(label) })}
        onChange={(event) => {
          const file = event.target.files?.[0];
          if (file) onFile(file);
          event.target.value = '';
        }}
      />
      <Button
        variant="secondary"
        className="px-3 py-1 text-xs"
        disabled={disabled}
        onClick={() => input.current?.click()}
      >
        {busy
          ? t('Uploading…')
          : has
            ? t('Replace {label}', { label: t(label) })
            : t('Upload {label}', { label: t(label) })}
      </Button>
      {has && (
        <Button
          variant="danger"
          className="px-3 py-1 text-xs"
          disabled={disabled}
          onClick={() => confirm(`Remove the ${label}?`) && onRemove()}
        >
          {t('Remove')}
        </Button>
      )}
    </div>
  );
}
