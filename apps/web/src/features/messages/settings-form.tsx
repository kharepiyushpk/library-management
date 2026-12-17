'use client';

import { useActionState, useState, useTransition } from 'react';
import {
  MESSAGE_LANGUAGES,
  MESSAGE_LANGUAGE_LABEL,
  messagingSettingsSchema,
  type MessagingSettings,
} from '@libms/shared';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { SelectField, TextField } from '@/components/ui/field';
import { useFormValidation } from '@/lib/use-form-validation';
import { runRemindersAction, saveMessagingSettingsAction } from './actions';
import { settingsInput } from './form-input';
import { useT } from '@/lib/i18n/client';

const HOURS = Array.from({ length: 16 }, (_, i) => i + 6); // 6 AM … 9 PM
const hourLabel = (hour: number) =>
  `${hour % 12 === 0 ? 12 : hour % 12}:00 ${hour < 12 ? 'AM' : 'PM'}`;

export function MessagingSettingsForm({
  settings,
  editable,
}: {
  settings: MessagingSettings;
  editable: boolean;
}) {
  const t = useT();
  const [state, action, pending] = useActionState(saveMessagingSettingsAction, {});
  const { formProps, validateSubmit, errorsFor } = useFormValidation(messagingSettingsSchema, {
    toInput: settingsInput,
  });
  const e = errorsFor(state.fieldErrors);
  const v = state.values;
  const days = (list: number[]) => list.join(', ');

  return (
    <form action={action} {...formProps} onSubmit={validateSubmit} className="flex flex-col gap-5">
      {state.error && <Alert kind="error">{t(state.error)}</Alert>}
      {state.success && <Alert kind="success">{t(state.success)}</Alert>}
      <fieldset disabled={!editable} className="flex flex-col gap-5">
        <Checkbox
          name="remindersOn"
          label={t('Send fee and plan-ending reminders every day')}
          defaultChecked={v ? v.remindersOn === 'true' : settings.remindersOn}
        />
        <div className="grid gap-4 sm:grid-cols-2">
          <SelectField
            label={t('Language')}
            name="language"
            defaultValue={v?.language ?? settings.language}
            errors={e.language}
            required
          >
            {MESSAGE_LANGUAGES.map((language) => (
              <option key={language} value={language}>
                {t(MESSAGE_LANGUAGE_LABEL[language])}
              </option>
            ))}
          </SelectField>
          <SelectField
            label={t('Send at')}
            name="sendHour"
            defaultValue={v?.sendHour ?? String(settings.sendHour)}
            errors={e.sendHour}
            hint={t('India time, every day.')}
            required
          >
            {HOURS.map((hour) => (
              <option key={hour} value={hour}>
                {hourLabel(hour)}
              </option>
            ))}
          </SelectField>
          <TextField
            label={t('Fee reminder: days before the due date')}
            name="feeDaysBefore"
            defaultValue={v?.feeDaysBefore ?? days(settings.feeDaysBefore)}
            errors={e.feeDaysBefore}
            hint={t('Comma-separated, e.g. 3, 1, 0 (0 = on the due date). Up to 5.')}
            inputMode="numeric"
          />
          <TextField
            label={t('Fee reminder: days after the due date (while unpaid)')}
            name="feeDaysAfter"
            defaultValue={v?.feeDaysAfter ?? days(settings.feeDaysAfter)}
            errors={e.feeDaysAfter}
            hint={t('e.g. 1, 3, 7. Leave empty for none.')}
            inputMode="numeric"
          />
          <TextField
            label={t('Plan ending: days before the last day')}
            name="expiryDaysBefore"
            defaultValue={v?.expiryDaysBefore ?? days(settings.expiryDaysBefore)}
            errors={e.expiryDaysBefore}
            hint={t('Only for plans not renewed yet. e.g. 3, 1.')}
            inputMode="numeric"
          />
        </div>
        <div className="flex flex-col gap-2">
          <Checkbox
            name="welcomeOn"
            label={t('Welcome message after admission')}
            defaultChecked={v ? v.welcomeOn === 'true' : settings.welcomeOn}
          />
          <Checkbox
            name="receiptOn"
            label={t('Receipt message after each payment')}
            defaultChecked={v ? v.receiptOn === 'true' : settings.receiptOn}
          />
        </div>
      </fieldset>
      {editable ? (
        <div className="flex flex-wrap items-center gap-3">
          <Button type="submit" disabled={pending}>
            {pending ? t('Saving…') : t('Save settings')}
          </Button>
          <RunNow />
        </div>
      ) : (
        <p className="text-sm text-zinc-500">{t('Only the owner can change these settings.')}</p>
      )}
    </form>
  );
}

/** Today's reminders now, instead of at the set hour (none goes twice). */
function RunNow() {
  const t = useT();
  const [pending, start] = useTransition();
  const [result, setResult] = useState<{ error?: string; success?: string }>({});
  return (
    <>
      <Button
        variant="secondary"
        disabled={pending}
        onClick={() => start(async () => setResult(await runRemindersAction()))}
      >
        {pending ? t('Sending…') : t("Send today's reminders now")}
      </Button>
      {result.error && <span className="text-sm text-red-600">{t(result.error)}</span>}
      {result.success && <span className="text-sm text-emerald-700">{t(result.success)}</span>}
    </>
  );
}
