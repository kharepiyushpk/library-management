'use client';

import Link from 'next/link';
import { useState, useTransition } from 'react';
import {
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
import {
  adjustInvoiceAction,
  invoiceBookingAction,
  recordPaymentAction,
  voidAction,
} from './actions';
import { PaymentStateBadge } from './fee-badges';

const input =
  'rounded-md border border-zinc-300 bg-white px-3 py-1.5 text-sm dark:border-zinc-700 dark:bg-zinc-900';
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
  const [open, setOpen] = useState<Open>(null);
  const [error, setError] = useState<string>();
  const [done, setDone] = useState<{ text: string; paymentId?: string }>();
  const [pending, startTransition] = useTransition();

  const act = (work: () => Promise<{ error?: string; paymentId?: string }>, text: string) =>
    startTransition(async () => {
      const result = await work();
      setError(result.error);
      if (!result.error) {
        setOpen(null);
        setDone({ text, paymentId: result.paymentId });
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
          <p className="text-xs text-zinc-500">Due now</p>
          <p
            className={`text-xl font-semibold ${fees.duePaise > 0 ? 'text-red-700 dark:text-red-400' : ''}`}
          >
            {formatRupees(fees.duePaise)}
          </p>
        </div>
        <div>
          <p className="text-xs text-zinc-500">Next due date</p>
          <p className="text-xl font-semibold">
            {fees.nextDueDate ? formatDate(fees.nextDueDate) : '—'}
          </p>
        </div>
      </div>

      {error && <Alert kind="error">{error}</Alert>}
      {done && (
        <Alert kind="success">
          {done.text}{' '}
          {done.paymentId && (
            <Link
              href={`/receipts/${done.paymentId}`}
              className="font-medium underline"
              target="_blank"
            >
              Open the receipt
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
            onClick={() => act(() => invoiceBookingAction(booking.id), 'Invoice raised.')}
          >
            Raise invoice
          </Button>
        </div>
      ))}

      {fees.invoices.length === 0 && uninvoiced.length === 0 && (
        <p className="text-sm text-zinc-500">
          No invoices yet. Booking a seat raises one from the plan.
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
              kind === 'discount' ? 'Discount added.' : 'Late fee added.',
            )
          }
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
  onVoidInvoice: () => void;
  onVoidPayment: (id: string, receiptNo: number) => void;
}) {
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
          <span className="text-zinc-500">Total</span> {formatRupees(invoice.totalPaise)}
          <span className="ml-3 text-zinc-500">Paid</span> {formatRupees(invoice.paidPaise)}
          <span className="ml-3 text-zinc-500">Due</span>{' '}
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
                  {PAYMENT_MODE_LABEL[p.mode]}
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
                        Receipt
                      </Link>
                      {canVoid && (
                        <button
                          type="button"
                          className="text-xs text-red-700 underline"
                          onClick={() => onVoidPayment(p.id, p.receiptNo)}
                        >
                          Void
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
                Record payment
              </Button>
            )}
            {canAdjust && invoice.duePaise > 0 && (
              <Button variant="secondary" className={small} onClick={() => onOpen('discount')}>
                Discount / waive
              </Button>
            )}
            {canAdjust && (
              <Button variant="secondary" className={small} onClick={() => onOpen('late-fee')}>
                Late fee
              </Button>
            )}
            {canVoid && invoice.paidPaise === 0 && (
              <Button variant="danger" className={small} disabled={pending} onClick={onVoidInvoice}>
                Void invoice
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
  const [values, setValues] = useState({
    amount: paiseToRupeesInput(due),
    mode: 'CASH',
    reference: '',
    paidOn: today,
    note: '',
  });
  const set =
    (key: keyof typeof values) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) =>
      setValues((v) => ({ ...v, [key]: e.target.value }));
  return (
    <form
      className="flex flex-wrap items-end gap-3 rounded-md bg-zinc-50 p-3 dark:bg-zinc-900"
      onSubmit={(e) => {
        e.preventDefault();
        onSubmit(values);
      }}
    >
      <label className="flex flex-col gap-1 text-sm">
        <span className="font-medium">Amount (₹)</span>
        <input
          className={`${input} w-28`}
          inputMode="decimal"
          value={values.amount}
          onChange={set('amount')}
          required
        />
      </label>
      <label className="flex flex-col gap-1 text-sm">
        <span className="font-medium">Mode</span>
        <select className={input} value={values.mode} onChange={set('mode')}>
          {PAYMENT_MODES.map((mode) => (
            <option key={mode} value={mode}>
              {PAYMENT_MODE_LABEL[mode]}
            </option>
          ))}
        </select>
      </label>
      {values.mode !== 'CASH' && (
        <label className="flex flex-col gap-1 text-sm">
          <span className="font-medium">Transaction / ref no.</span>
          <input className={`${input} w-44`} value={values.reference} onChange={set('reference')} />
        </label>
      )}
      <label className="flex flex-col gap-1 text-sm">
        <span className="font-medium">Paid on</span>
        <input
          type="date"
          className={input}
          max={today}
          value={values.paidOn}
          onChange={set('paidOn')}
          required
        />
      </label>
      <label className="flex flex-col gap-1 text-sm">
        <span className="font-medium">Note</span>
        <input className={`${input} w-48`} value={values.note} onChange={set('note')} />
      </label>
      <Button type="submit" disabled={pending}>
        {pending ? 'Saving…' : 'Save payment'}
      </Button>
      <Button type="button" variant="secondary" onClick={onCancel}>
        Close
      </Button>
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
  const [amount, setAmount] = useState('');
  const [reason, setReason] = useState('');
  return (
    <form
      className="flex flex-wrap items-end gap-3 rounded-md bg-zinc-50 p-3 dark:bg-zinc-900"
      onSubmit={(e) => {
        e.preventDefault();
        onSubmit({ amount, reason });
      }}
    >
      <label className="flex flex-col gap-1 text-sm">
        <span className="font-medium">{kind === 'discount' ? 'Discount' : 'Late fee'} (₹)</span>
        <input
          className={`${input} w-28`}
          inputMode="decimal"
          value={amount}
          onChange={(e) => setAmount(e.target.value)}
          required
        />
      </label>
      <label className="flex flex-col gap-1 text-sm">
        <span className="font-medium">Reason</span>
        <input
          className={`${input} w-64`}
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          placeholder={
            kind === 'discount' ? 'Sibling, topper, festival offer…' : 'Paid after the due date'
          }
          required
        />
      </label>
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
        {kind === 'discount' ? 'Give discount' : 'Add late fee'}
      </Button>
      <Button type="button" variant="secondary" onClick={onCancel}>
        Close
      </Button>
    </form>
  );
}
