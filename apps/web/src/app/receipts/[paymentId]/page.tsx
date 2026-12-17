import type { Metadata } from 'next';
import {
  PAYMENT_MODE_LABEL,
  formatDate,
  formatInvoiceNo,
  formatReceiptNo,
  formatRupees,
} from '@libms/shared';
import { ReceiptActions } from '@/features/fees/receipt-actions';
import { getReceipt } from '@/lib/fee-data';
import { getT } from '@/lib/i18n/server';

export const metadata: Metadata = { title: 'Receipt · Library Management' };

/** A printable fee receipt (A5-ish on screen, plain on paper). */
export default async function ReceiptPage({ params }: PageProps<'/receipts/[paymentId]'>) {
  const t = await getT();
  const { paymentId } = await params;
  const { payment, invoice, student, branch, libraryName } = await getReceipt(paymentId);
  const receiptNo = formatReceiptNo(payment.receiptNo);
  const address = [branch.address, branch.city].filter(Boolean).join(', ');
  const whatsappText = [
    `${libraryName} – ${branch.name}`,
    `Receipt ${receiptNo} for ${student.name} (#${student.admissionNo})`,
    `Received ${formatRupees(payment.amountPaise)} by ${PAYMENT_MODE_LABEL[payment.mode]} on ${formatDate(payment.paidOn)}`,
    `Invoice ${formatInvoiceNo(invoice.invoiceNo)}: total ${formatRupees(invoice.totalPaise)}, paid ${formatRupees(invoice.paidPaise)}, due ${formatRupees(invoice.duePaise)}`,
    'Thank you!',
  ].join('\n');

  return (
    <main className="mx-auto flex w-full max-w-xl flex-col gap-4 p-6 print:max-w-none print:p-0">
      <ReceiptActions whatsappText={whatsappText} phone={student.phone} />
      <article className="rounded-lg border border-zinc-300 bg-white p-8 text-sm text-zinc-900 print:border-0 print:p-0">
        <header className="mb-6 flex flex-wrap items-start justify-between gap-4 border-b border-zinc-200 pb-4">
          <div>
            <h1 className="text-lg font-semibold">{libraryName}</h1>
            <p>{branch.name}</p>
            {address && <p className="text-zinc-600">{address}</p>}
            {branch.phone && <p className="text-zinc-600">Phone: {branch.phone}</p>}
            {branch.gstin && <p className="text-zinc-600">GSTIN: {branch.gstin}</p>}
          </div>
          <div className="text-right">
            <p className="text-base font-semibold">{t('Fee receipt')}</p>
            <p>{receiptNo}</p>
            <p className="text-zinc-600">{formatDate(payment.paidOn)}</p>
            {payment.voided && (
              <p className="mt-1 font-semibold text-red-700">VOID: {payment.voidReason}</p>
            )}
          </div>
        </header>

        <p className="mb-4">
          Received from <strong>{student.name}</strong> (admission no. {student.admissionNo},{' '}
          {student.phone}) the sum of <strong>{formatRupees(payment.amountPaise)}</strong> by{' '}
          {t(PAYMENT_MODE_LABEL[payment.mode])}
          {payment.reference && ` (ref. ${payment.reference})`} against invoice{' '}
          {formatInvoiceNo(invoice.invoiceNo)}.
        </p>

        <table className="mb-4 w-full">
          <tbody>
            {invoice.lines.map((line) => (
              <tr key={line.id} className="border-b border-zinc-100">
                <td className="py-1 pr-4">{line.description}</td>
                <td className="py-1 text-right whitespace-nowrap">
                  {line.amountPaise < 0
                    ? `− ${formatRupees(-line.amountPaise)}`
                    : formatRupees(line.amountPaise)}
                </td>
              </tr>
            ))}
            <tr className="font-medium">
              <td className="pt-2 pr-4">{t('Invoice total')}</td>
              <td className="pt-2 text-right">{formatRupees(invoice.totalPaise)}</td>
            </tr>
            <tr>
              <td className="pr-4">{t('Paid so far (incl. this receipt)')}</td>
              <td className="text-right">{formatRupees(invoice.paidPaise)}</td>
            </tr>
            <tr className="font-semibold">
              <td className="pr-4">{t('Balance due')}</td>
              <td className="text-right">{formatRupees(invoice.duePaise)}</td>
            </tr>
          </tbody>
        </table>

        <footer className="mt-8 flex justify-between text-xs text-zinc-500">
          <span>Received by {payment.receivedByName ?? '—'}</span>
          <span>{t('Computer-generated receipt; no signature needed.')}</span>
        </footer>
      </article>
    </main>
  );
}
