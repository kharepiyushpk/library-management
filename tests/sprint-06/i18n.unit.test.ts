import { isLocale } from '../../apps/web/src/lib/i18n/config.js';
import { HI } from '../../apps/web/src/lib/i18n/hi.js';
import { translator } from '../../apps/web/src/lib/i18n/translate.js';

describe('Sprint 6 · Hindi + English UI', () => {
  const en = translator('en');
  const hi = translator('hi');

  it('English shows the text as written, with {slots} filled', () => {
    expect(en('Check in')).toBe('Check in');
    expect(en('{name} checked in', { name: 'Riya' })).toBe('Riya checked in');
  });

  it('Hindi translates known texts and fills slots', () => {
    expect(hi('Check in')).toBe('चेक-इन');
    expect(hi('{name} checked in', { name: 'Riya' })).toBe('Riya का चेक-इन हो गया');
    expect(hi('Replace {label}', { label: hi('photo') })).toBe('फ़ोटो बदलें');
  });

  it('an unknown text stays English instead of breaking the page', () => {
    expect(hi('Something nobody translated')).toBe('Something nobody translated');
  });

  it('form-check and API messages with numbers or labels are translated', () => {
    expect(hi('Enter a valid 10-digit mobile number')).toBe('सही 10 अंकों का मोबाइल नंबर लिखें');
    expect(hi('Price must be at least ₹1')).toBe('कीमत कम से कम ₹1 होना चाहिए');
    expect(hi('At most 80 characters')).toBe('ज़्यादा से ज़्यादा 80 अक्षर');
    expect(hi('Seat A12 is under repair')).toBe('सीट A12 की मरम्मत चल रही है');
    expect(hi('Riya Sharma is already checked in')).toContain('Riya Sharma');
  });

  it('every Hindi entry keeps the {slots} of its English key', () => {
    const slots = (text: string) => (text.match(/\{\w+\}/g) ?? []).sort().join();
    for (const [key, value] of Object.entries(HI)) expect(slots(value), key).toBe(slots(key));
  });

  it('only en and hi are languages', () => {
    expect(isLocale('hi')).toBe(true);
    expect(isLocale('fr')).toBe(false);
    expect(isLocale(undefined)).toBe(false);
  });
});
