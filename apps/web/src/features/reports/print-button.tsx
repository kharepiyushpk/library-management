'use client';

import { buttonClass } from '@/components/ui/button';
import { Icon } from '@/components/ui/icons';

/** Print, or "Save as PDF" in the browser's print dialog. */
export function PrintButton() {
  return (
    <button type="button" className={buttonClass('secondary')} onClick={() => window.print()}>
      <Icon name="print" />
      Print / PDF
    </button>
  );
}
