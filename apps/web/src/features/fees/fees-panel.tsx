'use client';

import Link from 'next/link';
import { useState, useTransition } from 'react';
import {
  invoiceAdjustmentSchema,
  recordPaymentSchema,
  PAYMENT_MODES,
  PAYMENT_MODE_LABEL,
  formatDate,
  formatInvoiceNo,
  formatReceiptNo,
  formatRupees,
  paiseToRupeesInput,
  type Booking,
  type Invoice,
  type StudentFees,
} from '@libms/shared';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { remindInvoiceAction } from '@/features/messages/actions';
import { amountRupees } from '@/lib/money-input';
import { useFormValidation } from '@/lib/use-form-validation';
import {
  adjustInvoiceAction,
  invoiceBookingAction,
  recordPaymentAction,
  voidAction,
} from './actions';
import { PaymentStateBadge } from './fee-badges';
import { useT } from '@/lib/i18n/client';

const input =
  'rounded-md border border-zinc-300 bg-white px-3 py-1.5 text-sm aria-invalid:border-red-500 dark:border-zinc-700 dark:bg-zinc-900';
const small = 'px-3 py-1 text-xs';

type Open = { invoiceId: string; form: 'pay' | 'discount' | 'late-fee' } | null;

/** A student's invoices with their payments, and the money actions the user's role allows. */
export function FeesPanel({
  fees,
  bookings,
  today,
  canAdjust,
  canVoid,
}: {
  fees: StudentFees;
  bookings: Booking[];
  today: string;
  canAdjust: boolean;
  canVoid: boolean;
}) {
  const t = useT();
  const [open, setOpen] = useState<Open>(null);
  const [error, setError] = useState<string>();
  const [done, setDone] = useState<{ text: string; paymentId?: string }>();
  const [pending, startTransition] = useTransition();

  const act = (
    work: () => Promise<{ error?: string; success?: string; paymentId?: string }>,
    text: string,
  ) =>
    startTransition(async () => {
      setDone(undefined);
      const result = await work();
      setError(result.error);
      if (!result.error) {
        setOpen(null);
        setDone({ text: result.success ?? text, paymentId: result.paymentId });
      }
    });

  const voidIt = (what: 'invoices' | 'payments', id: string, label: string) => {
    const reason = prompt(`Why void ${label}? (kept in the activity log)`);
    if (reason) act(() => voidAction(what, id, reason), `${label} voided.`);
  };

  const uninvoiced = bookings.filter((b) => fees.uninvoicedBookingIds.includes(b.id));

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap gap-8 text-sm">
        <div>
          <p className="text-xs text-zinc-500">{t('Due now')}</p>
          <p
            className={`text-xl font-semibold ${fees.duePaise > 0 ? 'text-red-700 dark:text-red-400' : ''}`}
          >
            {formatRupees(fees.duePaise)}
          </p>
        </div>
        <div>
          <p className="text-xs text-zinc-500">{t('Next due date')}</p>
          <p className="text-xl font-semibold">
            {fees.nextDueDate ? formatDate(fees.nextDueDate) : '—'}
          </p>
        </div>
      </div>

      {error && <Alert kind="error">{t(error)}</Alert>}
      {done && (
        <Alert kind="success">
          {done.text}{' '}
          {done.paymentId && (
            <Link
              href={`/receipts/${done.paymentId}`}
              className="font-medium underline"
              target="_blank"
            >
              {t('Open the receipt')}
            </Link>
          )}
        </Alert>
      )}

      {uninvoiced.map((booking) => (
        <div
          key={booking.id}
          className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-dashed border-zinc-300 p-3 text-sm dark:border-zinc-700"
        >
          <span>
            Seat {booking.seatLabel}, {booking.planName} ({formatDate(booking.startDate)} to{' '}
            {formatDate(booking.endDate)}) has no invoice.
          </span>
          <Button
            variant="secondary"
            className={small}
            disabled={pending}
            onClick={() => act(() => invoiceBookingAction(booking.id), t('Invoice raised.'))}
          >
            {t('Raise invoice')}
          </Button>
        </div>
      ))}

      {fees.invoices.length === 0 && uninvoiced.length === 0 && (
        <p className="text-sm text-zinc-500">
          {t('No invoices yet. Booking a seat raises one from the plan.')}
        </p>
      )}

      {fees.invoices.map((invoice) => (
        <InvoiceCard
          key={invoice.id}
          invoice={invoice}
          today={today}
          open={open?.invoiceId === invoice.id ? open.form : null}
          pending={pending}
          canAdjust={canAdjust}
          canVoid={canVoid}
          onOpen={(form) => {
            setError(undefined);
            setDone(undefined);
            setOpen(form ? { invoiceId: invoice.id, form } : null);
          }}
          onPay={(values) =>
            act(
              () => recordPaymentAction(invoice.id, values),
              `Payment of ₹${values.amount} recorded on ${formatInvoiceNo(invoice.invoiceNo)}.`,
            )
          }
          onAdjust={(kind, values) =>
            act(
              () => adjustInvoiceAction(invoice.id, kind, values),
              kind === 'discount' ? t('Discount added.') : t('Late fee added.'),
            )
          }
          onRemind={() => act(() => remindInvoiceAction(invoice.id), t('Reminder sent.'))}
          onVoidInvoice={() => voidIt('invoices', invoice.id, formatInvoiceNo(invoice.invoiceNo))}
          onVoidPayment={(id, receiptNo) => voidIt('payments', id, formatReceiptNo(receiptNo))}
        />
      ))}
    </div>
  );
}

function InvoiceCard({
  invoice,
  today,
  open,
  pending,
  canAdjust,
  canVoid,
  onOpen,
  onPay,
  onAdjust,
  onRemind,
  onVoidInvoice,
  onVoidPayment,
}: {
  invoice: Invoice;
  today: string;
  open: 'pay' | 'discount' | 'late-fee' | null;
  pending: boolean;
  canAdjust: boolean;
  canVoid: boolean;
  onOpen: (form: 'pay' | 'discount' | 'late-fee' | null) => void;
  onPay: (values: {
    amount: string;
    mode: string;
    reference: string;
    paidOn: string;
    note: string;
  }) => void;
  onAdjust: (kind: 'discount' | 'late-fee', values: { amount: string; reason: string }) => void;
  onRemind: () => void;
  onVoidInvoice: () => void;
  onVoidPayment: (id: string, receiptNo: number) => void;
}) {
  const t = useT();
  const isOpen = invoice.status === 'OPEN';
  return (
    <section className="rounded-md border border-zinc-200 dark:border-zinc-800">
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-zinc-100 px-4 py-3 dark:border-zinc-900">
        <div className="flex flex-wrap items-center gap-3 text-sm">
          <span className="font-semibold">{formatInvoiceNo(invoice.invoiceNo)}</span>
          <PaymentStateBadge state={invoice.state} />
          <span className="text-zinc-500">
            Due {formatDate(invoice.dueDate)} · issued {formatDate(invoice.issueDate)}
          </span>
        </div>
        <div className="text-right text-sm">
          <span className="text-zinc-500">{t('Total')}</span> {formatRupees(invoice.totalPaise)}
          <span className="ml-3 text-zinc-500">{t('Paid')}</span> {formatRupees(invoice.paidPaise)}
          <span className="ml-3 text-zinc-500">{t('Due')}</span>{' '}
          <strong className={invoice.duePaise > 0 ? 'text-red-700 dark:text-red-400' : ''}>
            {formatRupees(invoice.duePaise)}
          </strong>
        </div>
      </header>

      <div className="flex flex-col gap-3 px-4 py-3">
        <table className="w-full text-sm">
          <tbody>
            {invoice.lines.map((line) => (
              <tr key={line.id}>
                <td className="py-0.5 pr-4">{line.description}</td>
                <td
                  className={`py-0.5 text-right whitespace-nowrap ${line.amountPaise < 0 ? 'text-emerald-700 dark:text-emerald-400' : ''}`}
                >
                  {line.amountPaise < 0
                    ? `− ${formatRupees(-line.amountPaise)}`
                    : formatRupees(line.amountPaise)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>

        {invoice.payments.length > 0 && (
          <ul className="flex flex-col gap-1 border-t border-zinc-100 pt-2 text-sm dark:border-zinc-900">
            {invoice.payments.map((p) => (
              <li key={p.id} className="flex flex-wrap items-center justify-between gap-2">
                <span className={p.voided ? 'text-zinc-400 line-through' : ''}>
                  {formatReceiptNo(p.receiptNo)} · {formatDate(p.paidOn)} ·{' '}
                  {t(PAYMENT_MODE_LABEL[p.mode])}
                  {p.reference && ` (${p.reference})`} ·{' '}
                  <strong>{formatRupees(p.amountPaise)}</strong>
                  {p.receivedByName && (
                    <span className="text-zinc-500"> · by {p.receivedByName}</span>
                  )}
                </span>
                <span className="flex gap-2">
                  {p.voided ? (
                    <span className="text-xs text-zinc-500">Voided: {p.voidReason}</span>
                  ) : (
                    <>
                      <Link
                        href={`/receipts/${p.id}`}
                        target="_blank"
                        className="text-xs underline"
                      >
                        {t('Receipt')}
                      </Link>
                      {canVoid && (
                        <button
                          type="button"
                          className="text-xs text-red-700 underline"
                          onClick={() => onVoidPayment(p.id, p.receiptNo)}
                        >
                          {t('Void')}
                        </button>
                      )}
                    </>
                  )}
                </span>
              </li>
            ))}
          </ul>
        )}

        {invoice.status === 'VOID' && (
          <p className="text-xs text-zinc-500">Voided: {invoice.voidReason}</p>
        )}

        {isOpen && !open && (
          <div className="flex flex-wrap gap-2">
            {invoice.duePaise > 0 && (
              <Button className={small} onClick={() => onOpen('pay')}>
                {t('Record payment')}
              </Button>
            )}
            {invoice.duePaise > 0 && (
              <Button
                variant="secondary"
                className={small}
                disabled={pending}
                onClick={onRemind}
                title={t('Send the fee reminder on WhatsApp now')}
              >
                {t('Send reminder')}
              </Button>
            )}
            {canAdjust && invoice.duePaise > 0 && (
              <Button variant="secondary" className={small} onClick={() => onOpen('discount')}>
                {t('Discount / waive')}
              </Button>
            )}
            {canAdjust && (
              <Button variant="secondary" className={small} onClick={() => onOpen('late-fee')}>
                {t('Late fee')}
              </Button>
            )}
            {canVoid && invoice.paidPaise === 0 && (
              <Button variant="danger" className={small} disabled={pending} onClick={onVoidInvoice}>
                {t('Void invoice')}
              </Button>
            )}
          </div>
        )}

        {open === 'pay' && (
          <PaymentForm
            due={invoice.duePaise}
            today={today}
            pending={pending}
            onCancel={() => onOpen(null)}
            onSubmit={onPay}
          />
        )}
        {(open === 'discount' || open === 'late-fee') && (
          <AdjustForm
            kind={open}
            due={invoice.duePaise}
            pending={pending}
            onCancel={() => onOpen(null)}
            onSubmit={(values) => onAdjust(open, values)}
          />
        )}
      </div>
    </section>
  );
}

/** A compact labelled control with its error under it. */
function Inline({
  label,
  name,
  errors,
  children,
}: {
  label: string;
  name: string;
  errors?: string[];
  children: React.ReactNode;
}) {
  return (
    <div className="flex flex-col gap-1 text-sm">
      <label htmlFor={name} className="font-medium">
        {label}
      </label>
      {children}
      {errors?.length ? (
        <p id={`${name}-error`} role="alert" className="max-w-56 text-xs text-red-600">
          {errors.join(' · ')}
        </p>
      ) : null}
    </div>
  );
}

/** aria wiring for a control in Inline. */
const invalid = (name: string, errors?: string[]) =>
  errors?.length
    ? { 'aria-invalid': true as const, 'aria-describedby': `${name}-error` }
    : { 'aria-invalid': undefined };

function PaymentForm({
  due,
  today,
  pending,
  onCancel,
  onSubmit,
}: {
  due: number;
  today: string;
  pending: boolean;
  onCancel: () => void;
  onSubmit: (values: {
    amount: string;
    mode: string;
    reference: string;
    paidOn: string;
    note: string;
  }) => void;
}) {
  const t = useT();
  const [mode, setMode] = useState('CASH');
  const { formProps, validateSubmit, errorsFor } = useFormValidation(
    recordPaymentSchema,
    amountRupees,
  );
  const e = errorsFor();
  return (
    <form
      className="flex flex-wrap items-start gap-3 rounded-md bg-zinc-50 p-3 dark:bg-zinc-900"
      {...formProps}
      onSubmit={(event) => {
        if (!validateSubmit(event)) return;
        event.preventDefault();
        const data = new FormData(event.currentTarget);
        const text = (key: string) => String(data.get(key) ?? '');
        onSubmit({
          amount: text('amount'),
          mode: text('mode'),
          reference: text('reference'),
          paidOn: text('paidOn'),
          note: text('note'),
        });
      }}
    >
      <Inline label={t('Amount (₹)')} name="amount" errors={e.amount}>
        <input
          id="amount"
          name="amount"
          className={`${input} w-28`}
          inputMode="decimal"
          defaultValue={paiseToRupeesInput(due)}
          autoFocus
          {...invalid('amount', e.amount)}
        />
      </Inline>
      <Inline label={t('Mode')} name="mode" errors={e.mode}>
        <select
          id="mode"
          name="mode"
          className={input}
          value={mode}
          onChange={(event) => setMode(event.target.value)}
        >
          {PAYMENT_MODES.map((m) => (
            <option key={m} value={m}>
              {t(PAYMENT_MODE_LABEL[m])}
            </option>
          ))}
        </select>
      </Inline>
      {mode !== 'CASH' && (
        <Inline label={t('Transaction / ref no.')} name="reference" errors={e.reference}>
          <input
            id="reference"
            name="reference"
            className={`${input} w-44`}
            maxLength={100}
            {...invalid('reference', e.reference)}
          />
        </Inline>
      )}
      <Inline label={t('Paid on')} name="paidOn" errors={e.paidOn}>
        <input
          id="paidOn"
          name="paidOn"
          type="date"
          className={input}
          max={today}
          defaultValue={today}
          {...invalid('paidOn', e.paidOn)}
        />
      </Inline>
      <Inline label={t('Note')} name="note" errors={e.note}>
        <input
          id="note"
          name="note"
          className={`${input} w-48`}
          maxLength={300}
          {...invalid('note', e.note)}
        />
      </Inline>
      <div className="flex gap-2 self-end">
        <Button type="submit" disabled={pending}>
          {pending ? t('Saving…') : t('Save payment')}
        </Button>
        <Button type="button" variant="secondary" onClick={onCancel}>
          {t('Close')}
        </Button>
      </div>
      <p className="w-full text-xs text-zinc-500">
        Due: {formatRupees(due)}. A smaller amount is saved as a part payment.
      </p>
    </form>
  );
}

function AdjustForm({
  kind,
  due,
  pending,
  onCancel,
  onSubmit,
}: {
  kind: 'discount' | 'late-fee';
  due: number;
  pending: boolean;
  onCancel: () => void;
  onSubmit: (values: { amount: string; reason: string }) => void;
}) {
  const t = useT();
  const [amount, setAmount] = useState('');
  const { formProps, validateSubmit, errorsFor } = useFormValidation(
    invoiceAdjustmentSchema,
    amountRupees,
  );
  const e = errorsFor();
  return (
    <form
      className="flex flex-wrap items-start gap-3 rounded-md bg-zinc-50 p-3 dark:bg-zinc-900"
      {...formProps}
      onSubmit={(event) => {
        if (!validateSubmit(event)) return;
        event.preventDefault();
        const data = new FormData(event.currentTarget);
        onSubmit({ amount, reason: String(data.get('reason') ?? '') });
      }}
    >
      <Inline
        label={`${kind === 'discount' ? t('Discount') : t('Late fee')} (₹)`}
        name="amount"
        errors={e.amount}
      >
        <input
          id="amount"
          name="amount"
          className={`${input} w-28`}
          inputMode="decimal"
          value={amount}
          onChange={(event) => setAmount(event.target.value)}
          autoFocus
          {...invalid('amount', e.amount)}
        />
      </Inline>
      <Inline label={t('Reason')} name="reason" errors={e.reason}>
        <input
          id="reason"
          name="reason"
          className={`${input} w-64`}
          maxLength={200}
          placeholder={
            kind === 'discount'
              ? t('Sibling, topper, festival offer…')
              : t('Paid after the due date')
          }
          {...invalid('reason', e.reason)}
        />
      </Inline>
      <div className="flex flex-wrap gap-2 self-end">
        {kind === 'discount' && (
          <Button
            type="button"
            variant="secondary"
            className={small}
            onClick={() => setAmount(paiseToRupeesInput(due))}
          >
            Waive all {formatRupees(due)}
          </Button>
        )}
        <Button type="submit" disabled={pending}>
          {kind === 'discount' ? t('Give discount') : t('Add late fee')}
        </Button>
        <Button type="button" variant="secondary" onClick={onCancel}>
          {t('Close')}
        </Button>
      </div>
    </form>
  );
}
