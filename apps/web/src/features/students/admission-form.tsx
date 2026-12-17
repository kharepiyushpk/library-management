'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useActionState, useEffect, useRef, useState } from 'react';
import { ID_PROOF_LABEL, ID_PROOF_TYPES, createStudentSchema, type Plan } from '@libms/shared';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { SelectField, TextAreaField, TextField } from '@/components/ui/field';
import { useFormValidation } from '@/lib/use-form-validation';
import { createStudentAction } from './actions';
import { SeatPicker } from './seat-picker';
import { ACCEPT, checkFile, uploadStudentFile, type FileKind } from './upload';
import { useT } from '@/lib/i18n/client';

/** The same body the server action builds: the seat picker's hidden inputs become `booking`. */
const admissionChecks = {
  toInput: (values: Record<string, string>) => ({
    ...values,
    booking: values.seatId
      ? { planId: values.planId, seatId: values.seatId, startDate: values.startDate }
      : undefined,
  }),
  fieldOf: { booking: 'seatId' },
  extraErrors: (values: Record<string, string>) =>
    values.planId && !values.seatId
      ? { seatId: ['Pick a free seat on the map, or choose "No seat yet"'] }
      : {},
};

export function AdmissionForm({
  branchId,
  plans,
  today,
}: {
  branchId: string;
  plans: Plan[];
  today: string;
}) {
  const t = useT();
  const [state, action, pending] = useActionState(createStudentAction, {});
  const router = useRouter();
  const photo = useRef<HTMLInputElement>(null);
  const idProof = useRef<HTMLInputElement>(null);
  // React clears the form once the action finishes, so the chosen files are kept here on submit.
  const chosen = useRef<Partial<Record<FileKind, File>>>({});
  const [fileErrors, setFileErrors] = useState<Partial<Record<FileKind, string>>>({});
  const [uploading, setUploading] = useState(false);
  const [uploadProblems, setUploadProblems] = useState<string[]>([]);
  const v = state.values ?? {};
  const { formProps, validateSubmit, errorsFor } = useFormValidation(
    createStudentSchema,
    admissionChecks,
  );
  const e = errorsFor(state.fieldErrors);

  // Saved: upload the files (kept out of the action, which caps bodies at 1 MB), then open the profile.
  const studentId = state.studentId;
  useEffect(() => {
    if (!studentId) return;
    let cancelled = false;
    (async () => {
      setUploading(true);
      const problems: string[] = [];
      for (const [kind, file] of Object.entries(chosen.current) as [FileKind, File | undefined][]) {
        if (!file) continue;
        const problem = await uploadStudentFile(studentId, kind, file);
        if (problem) problems.push(problem);
      }
      if (cancelled) return;
      setUploading(false);
      if (problems.length) setUploadProblems(problems);
      else router.push(`/dashboard/students/${studentId}`);
    })();
    return () => {
      cancelled = true;
    };
  }, [studentId, router]);

  const onFile = (kind: FileKind) => (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    const problem = file ? checkFile(kind, file) : undefined;
    setFileErrors((current) => ({ ...current, [kind]: problem }));
    if (problem) event.target.value = '';
  };

  if (studentId && uploadProblems.length) {
    return (
      <div className="flex flex-col gap-3">
        {state.success && <Alert kind="success">{t(state.success)}</Alert>}
        {uploadProblems.map((problem) => (
          <Alert key={problem} kind="error">
            {problem}
          </Alert>
        ))}
        <p className="text-sm">{t("You can upload the files again from the student's profile.")}</p>
        <Link href={`/dashboard/students/${studentId}`} className="text-sm font-medium underline">
          {t('Open the profile')}
        </Link>
      </div>
    );
  }

  const busy = pending || uploading || Boolean(studentId);

  return (
    <form
      action={action}
      {...formProps}
      onSubmit={(event) => {
        if (!validateSubmit(event)) return;
        chosen.current = {
          photo: photo.current?.files?.[0],
          'id-proof': idProof.current?.files?.[0],
        };
      }}
      className="flex flex-col gap-6"
    >
      <input type="hidden" name="branchId" value={branchId} />
      {state.error && <Alert kind="error">{t(state.error)}</Alert>}
      {studentId && (
        <Alert kind="success">
          {t(state.success ?? '')} {uploading ? t('Uploading files…') : t('Opening the profile…')}
        </Alert>
      )}

      <fieldset className="grid gap-4 sm:grid-cols-3">
        <legend className="mb-2 text-sm font-semibold">{t('Student')}</legend>
        <TextField
          label={t('Full name')}
          name="name"
          defaultValue={v.name}
          errors={e.name}
          required
          autoComplete="off"
        />
        <TextField
          label={t('Mobile number')}
          name="phone"
          inputMode="tel"
          defaultValue={v.phone}
          errors={e.phone}
          required
        />
        <TextField
          label={t('WhatsApp (if different)')}
          name="whatsapp"
          inputMode="tel"
          defaultValue={v.whatsapp}
          errors={e.whatsapp}
        />
        <TextField
          label={t('Email')}
          name="email"
          type="email"
          defaultValue={v.email}
          errors={e.email}
        />
        <TextField
          label={t('Date of birth')}
          name="dateOfBirth"
          type="date"
          defaultValue={v.dateOfBirth}
          errors={e.dateOfBirth}
        />
        <TextField
          label={t('Preparing for')}
          name="examGoal"
          defaultValue={v.examGoal}
          errors={e.examGoal}
          placeholder={t('UPSC, NEET, CA…')}
        />
        <TextField
          label={t("Guardian's name")}
          name="guardianName"
          defaultValue={v.guardianName}
          errors={e.guardianName}
        />
        <TextField
          label={t("Guardian's mobile")}
          name="guardianPhone"
          inputMode="tel"
          defaultValue={v.guardianPhone}
          errors={e.guardianPhone}
        />
        <TextField
          label={t('Joined on')}
          name="joinedOn"
          type="date"
          defaultValue={v.joinedOn ?? today}
          errors={e.joinedOn}
        />
        <div className="sm:col-span-3">
          <TextAreaField
            label={t('Address')}
            name="address"
            rows={2}
            defaultValue={v.address}
            errors={e.address}
          />
        </div>
      </fieldset>

      <fieldset className="grid gap-4 sm:grid-cols-3">
        <legend className="mb-2 text-sm font-semibold">{t('Photo and ID proof')}</legend>
        <SelectField
          label={t('ID proof')}
          name="idProofType"
          defaultValue={v.idProofType ?? ''}
          errors={e.idProofType}
        >
          <option value="">{t('None')}</option>
          {ID_PROOF_TYPES.map((type) => (
            <option key={type} value={type}>
              {t(ID_PROOF_LABEL[type])}
            </option>
          ))}
        </SelectField>
        <TextField
          label={t('Last 4 digits of the ID')}
          name="idProofLast4"
          maxLength={4}
          defaultValue={v.idProofLast4}
          errors={e.idProofLast4}
          hint={t('Only the last 4 are kept, never the full number.')}
        />
        <div />
        <FileInput
          label={t('Photo')}
          hint={t('JPG, PNG or WebP, up to 2 MB.')}
          kind="photo"
          inputRef={photo}
          error={fileErrors.photo}
          onChange={onFile('photo')}
        />
        <FileInput
          label={t('ID proof scan')}
          hint={t('Image or PDF, up to 5 MB.')}
          kind="id-proof"
          inputRef={idProof}
          error={fileErrors['id-proof']}
          onChange={onFile('id-proof')}
        />
      </fieldset>

      <fieldset className="flex flex-col gap-2">
        <legend className="mb-2 text-sm font-semibold">{t('Seat')}</legend>
        <SeatPicker
          branchId={branchId}
          plans={plans}
          today={today}
          allowNone
          initial={{ planId: v.planId ?? '', seatId: v.seatId, startDate: v.startDate }}
          errors={e.seatId}
        />
      </fieldset>

      <TextAreaField
        label={t('Notes')}
        name="notes"
        rows={2}
        defaultValue={v.notes}
        errors={e.notes}
      />

      <div>
        <Button type="submit" disabled={busy}>
          {pending ? t('Saving…') : uploading ? t('Uploading…') : t('Admit student')}
        </Button>
      </div>
    </form>
  );
}

function FileInput({
  label,
  hint,
  kind,
  inputRef,
  error,
  onChange,
}: {
  label: string;
  hint: string;
  kind: FileKind;
  inputRef: React.RefObject<HTMLInputElement | null>;
  error?: string;
  onChange: (event: React.ChangeEvent<HTMLInputElement>) => void;
}) {
  const t = useT();
  // No name: the file is not sent with the form (uploaded after the student is saved).
  return (
    <div className="flex flex-col gap-1">
      <label htmlFor={`file-${kind}`} className="text-sm font-medium">
        {label}
      </label>
      <input
        id={`file-${kind}`}
        ref={inputRef}
        type="file"
        accept={ACCEPT[kind]}
        onChange={onChange}
        className="text-sm file:mr-3 file:rounded-md file:border file:border-zinc-300 file:bg-white file:px-3 file:py-1.5 file:text-sm dark:file:border-zinc-700 dark:file:bg-zinc-900"
      />
      {error ? (
        <p className="text-xs text-red-600">{t(error)}</p>
      ) : (
        <p className="text-xs text-zinc-500">{hint}</p>
      )}
    </div>
  );
}
