import type { Locale } from './config';
import { HI, HI_PATTERNS } from './hi';

export type Vars = Record<string, string | number>;

/**
 * `t('Check in')` → the text in the chosen language. The English text is the key, so a string
 * without a Hindi entry still shows (in English) and the page never breaks. `{name}` in the text is
 * filled from `vars`. Messages from the API and the form checks go through the same `t`.
 */
export type T = (text: string, vars?: Vars) => string;

const fill = (text: string, vars?: Vars) =>
  vars
    ? text.replace(/\{(\w+)\}/g, (all, key: string) => (key in vars ? String(vars[key]) : all))
    : text;

function hindi(text: string): string {
  const exact = HI[text];
  if (exact !== undefined) return exact;
  // Messages with numbers or names in them ("Must be at most 80 characters").
  for (const [pattern, replacement] of HI_PATTERNS) {
    const match = pattern.exec(text);
    if (match) {
      // Each part is translated too when it is a known label ("Price must be a number").
      return replacement.replace(/\$(\d)/g, (_, n: string) => {
        const part = match[Number(n)] ?? '';
        return HI[part] ?? part;
      });
    }
  }
  return text;
}

export function translator(locale: Locale): T {
  if (locale === 'hi') return (text, vars) => fill(hindi(text), vars);
  return (text, vars) => fill(text, vars);
}
