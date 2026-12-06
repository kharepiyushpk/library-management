/** Money is stored and sent as whole paise (₹1 = 100 paise) so sums never pick up float errors. */

/** "1,200.50" / "1200" / 1200 → paise, or null when it is not a valid non-negative amount. */
export function rupeesToPaise(value: string | number): number | null {
  const text = String(value).replace(/[,\s₹]/g, '');
  if (!/^\d+(\.\d{1,2})?$/.test(text)) return null;
  const [whole, fraction = ''] = text.split('.');
  const paise = Number(whole) * 100 + Number(fraction.padEnd(2, '0'));
  return Number.isSafeInteger(paise) ? paise : null;
}

/** 120050 → "₹1,200.50"; whole rupees drop the decimals: 120000 → "₹1,200". */
export function formatRupees(paise: number): string {
  const whole = paise % 100 === 0;
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    minimumFractionDigits: whole ? 0 : 2,
    maximumFractionDigits: 2,
  }).format(paise / 100);
}

/** 120050 → "1200.50", 120000 → "1200" (for refilling form inputs). */
export function paiseToRupeesInput(paise: number): string {
  return paise % 100 === 0 ? String(paise / 100) : (paise / 100).toFixed(2);
}
