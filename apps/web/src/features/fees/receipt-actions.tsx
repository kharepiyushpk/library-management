'use client';

import { Button } from '@/components/ui/button';
import { useT } from '@/lib/i18n/client';

/** Print (or "Save as PDF" in the print dialog) and send the receipt on WhatsApp. */
export function ReceiptActions({ whatsappText, phone }: { whatsappText: string; phone: string }) {
  const t = useT();
  const digits = phone.replace(/\D/g, '');
  const to = digits.length === 10 ? `91${digits}` : digits;
  return (
    <div className="flex flex-wrap gap-2 print:hidden">
      <Button onClick={() => window.print()}>{t('Print / Save as PDF')}</Button>
      <a
        href={`https://wa.me/${to}?text=${encodeURIComponent(whatsappText)}`}
        target="_blank"
        rel="noreferrer"
        className="inline-flex items-center rounded-md border border-zinc-300 bg-white px-4 py-2 text-sm font-medium hover:bg-zinc-50 dark:border-zinc-700 dark:bg-zinc-900"
      >
        {t('Send on WhatsApp')}
      </a>
    </div>
  );
}
