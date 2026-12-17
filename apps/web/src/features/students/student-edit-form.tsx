'use client';

import { useActionState } from 'react';
import { ID_PROOF_LABEL, ID_PROOF_TYPES, updateStudentSchema, type Student } from '@libms/shared';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { SelectField, TextAreaField, TextField } from '@/components/ui/field';
import { useFormValidation } from '@/lib/use-form-validation';
import { updateStudentAction } from './actions';
import { useT } from '@/lib/i18n/client';

export function StudentEditForm({ student }: { student: Student }) {
  const t = useT();
  const [state, action, pending] = useActionState(updateStudentAction.bind(null, student.id), {});
  const v = state.values;
  const value = (field: keyof Student) => v?.[field] ?? (student[field] as string | null) ?? '';
  const { formProps, validateSubmit, errorsFor } = useFormValidation(updateStudentSchema);
  const e = errorsFor(state.fieldErrors);
  const messagesOff = v?.messagesOff ? v.messagesOff === 'on' : student.messagesOff;
  return (
    <form
      action={action}
      {...formProps}
      onSubmit={validateSubmit}
      className="grid gap-4 sm:grid-cols-3"
    >
      <div className="sm:col-span-3">
        {state.error && <Alert kind="error">{t(state.error)}</Alert>}
        {state.success && <Alert kind="success">{t(state.success)}</Alert>}
      </div>
      <TextField
        label={t('Full name')}
        name="name"
        defaultValue={value('name')}
        errors={e.name}
        required
      />
      <TextField
        label={t('Mobile number')}
        name="phone"
        inputMode="tel"
        defaultValue={value('phone')}
        errors={e.phone}
        required
      />
      <TextField
        label={t('WhatsApp')}
        name="whatsapp"
        inputMode="tel"
        defaultValue={value('whatsapp')}
        errors={e.whatsapp}
      />
      <TextField
        label={t('Email')}
        name="email"
        type="email"
        defaultValue={value('email')}
        errors={e.email}
      />
      <TextField
        label={t('Date of birth')}
        name="dateOfBirth"
        type="date"
        defaultValue={value('dateOfBirth')}
        errors={e.dateOfBirth}
      />
      <TextField
        label={t('Preparing for')}
        name="examGoal"
        defaultValue={value('examGoal')}
        errors={e.examGoal}
      />
      <TextField
        label={t("Guardian's name")}
        name="guardianName"
        defaultValue={value('guardianName')}
        errors={e.guardianName}
      />
      <TextField
        label={t("Guardian's mobile")}
        name="guardianPhone"
        inputMode="tel"
        defaultValue={value('guardianPhone')}
        errors={e.guardianPhone}
      />
      <div />
      <SelectField
        label={t('ID proof')}
        name="idProofType"
        defaultValue={value('idProofType')}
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
        label={t('Last 4 of the ID')}
        name="idProofLast4"
        inputMode="numeric"
        maxLength={4}
        defaultValue={value('idProofLast4')}
        errors={e.idProofLast4}
      />
      <div />
      <div className="sm:col-span-3">
        <TextAreaField
          label={t('Address')}
          name="address"
          rows={2}
          defaultValue={value('address')}
          errors={e.address}
        />
      </div>
      <div className="sm:col-span-3">
        <TextAreaField
          label={t('Notes')}
          name="notes"
          rows={2}
          defaultValue={value('notes')}
          errors={e.notes}
        />
      </div>
      <div className="sm:col-span-3">
        <input type="hidden" name="messagesOff" value="false" />
        <label className="flex items-start gap-2 text-sm">
          <input
            type="checkbox"
            name="messagesOff"
            defaultChecked={messagesOff}
            className="mt-0.5 size-4 rounded border-zinc-300"
          />
          <span>
            <span className="font-medium">{t("Don't send WhatsApp messages")}</span>
            <span className="block text-xs text-zinc-500">
              {t('No fee reminders, receipts or notices go to this student.')}
            </span>
          </span>
        </label>
      </div>
      <div className="sm:col-span-3">
        <Button type="submit" disabled={pending}>
          {pending ? t('Saving…') : t('Save details')}
        </Button>
      </div>
    </form>
  );
}
