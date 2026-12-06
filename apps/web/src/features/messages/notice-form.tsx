'use client';

import { useActionState, useState } from 'react';
import {
  NOTICE_AUDIENCES,
  NOTICE_AUDIENCE_LABEL,
  NOTICE_MAX_LENGTH,
  noticeSchema,
  type NoticeAudience,
  type Shift,
} from '@libms/shared';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { SelectField, TextAreaField } from '@/components/ui/field';
import { useFormValidation } from '@/lib/use-form-validation';
import { sendNoticeAction } from './actions';

export function NoticeForm({
  branches,
  shifts,
}: {
  branches: { id: string; name: string }[];
  /** Active shifts of every branch. */
  shifts: Shift[];
}) {
  const [state, action, pending] = useActionState(sendNoticeAction, {});
  const { formProps, validateSubmit, errorsFor } = useFormValidation(noticeSchema);
  const e = errorsFor(state.fieldErrors);
  const v = state.values ?? {};
  const [branchId, setBranchId] = useState(v.branchId ?? branches[0]?.id ?? '');
  const [audience, setAudience] = useState<NoticeAudience>(
    (v.audience as NoticeAudience) ?? 'active',
  );
  const [length, setLength] = useState((v.text ?? '').length);
  const branchShifts = shifts.filter((s) => s.branchId === branchId);

  return (
    <form
      action={action}
      {...formProps}
      onSubmit={(event) => {
        if (!validateSubmit(event)) return;
        if (!window.confirm('Send this notice on WhatsApp now?')) event.preventDefault();
      }}
      className="flex flex-col gap-4"
    >
      {state.error && <Alert kind="error">{state.error}</Alert>}
      {state.success && <Alert kind="success">{state.success}</Alert>}
      <div className="grid gap-4 sm:grid-cols-3">
        <SelectField
          label="Branch"
          name="branchId"
          value={branchId}
          onChange={(event) => setBranchId(event.target.value)}
          errors={e.branchId}
          required
        >
          {branches.map((b) => (
            <option key={b.id} value={b.id}>
              {b.name}
            </option>
          ))}
        </SelectField>
        <SelectField
          label="Send to"
          name="audience"
          value={audience}
          onChange={(event) => setAudience(event.target.value as NoticeAudience)}
          errors={e.audience}
          required
        >
          {NOTICE_AUDIENCES.map((a) => (
            <option key={a} value={a}>
              {NOTICE_AUDIENCE_LABEL[a]}
            </option>
          ))}
        </SelectField>
        {audience === 'shift' && (
          <SelectField
            label="Shift"
            name="shiftId"
            defaultValue={v.shiftId ?? ''}
            errors={e.shiftId}
            required
          >
            <option value="">Pick a shift</option>
            {branchShifts.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name} ({s.startTime}–{s.endTime})
              </option>
            ))}
          </SelectField>
        )}
      </div>
      <div>
        <TextAreaField
          label="Notice"
          name="text"
          rows={3}
          defaultValue={v.text}
          errors={e.text}
          maxLength={NOTICE_MAX_LENGTH}
          hint={`${length}/${NOTICE_MAX_LENGTH} · Sent as one paragraph: “Notice from <library>: …”`}
          placeholder="The library will be closed on Sunday for cleaning."
          onInput={(event) => setLength(event.currentTarget.value.length)}
          required
        />
      </div>
      <div>
        <Button type="submit" disabled={pending}>
          {pending ? 'Sending…' : 'Send notice'}
        </Button>
      </div>
    </form>
  );
}
