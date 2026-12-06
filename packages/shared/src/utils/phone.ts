/**
 * Normalises an Indian mobile number to +91XXXXXXXXXX.
 * Accepts 10 digits starting 6–9, with optional +91 / 91 / 0 prefix, spaces and dashes.
 * Returns null when the input is not a valid Indian mobile number.
 */
export function normalizeIndianPhone(input: string): string | null {
  const digits = input
    .replace(/[\s()-]/g, '')
    .replace(/^\+?91(?=\d{10}$)/, '')
    .replace(/^0(?=\d{10}$)/, '');
  return /^[6-9]\d{9}$/.test(digits) ? `+91${digits}` : null;
}

/** True when the login identifier looks like an email address rather than a phone number. */
export function isEmailIdentifier(identifier: string): boolean {
  return identifier.includes('@');
}
