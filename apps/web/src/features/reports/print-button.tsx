'use client';

import { buttonClass } from '@/components/ui/button';
import { Icon } from '@/components/ui/icons';
import { useT } from '@/lib/i18n/client';

/** Print, or "Save as PDF" in the browser's print dialog. */
export function PrintButton() {
  const t = useT();
  return (
    <button type="button" className={buttonClass('secondary')} onClick={() => window.print()}>
      <Icon name="print" />
      {t('Print / PDF')}
    </button>
  );
}
