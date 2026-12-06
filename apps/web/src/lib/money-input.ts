import { rupeesToPaise } from '@libms/shared';
import type { ValidationOptions } from './use-form-validation';

/**
 * Client checks for forms that take rupees while the schema wants paise: each form field (as typed,
 * "800" or "799.50") becomes its paise field; a blank required field or text that is not an amount
 * gets a clear message on the form field, and 0 goes to the schema so it checks only the rest.
 */
export function rupeeFields(
  map: Record<string, string>,
  required: Record<string, string> = {},
): Required<Pick<ValidationOptions, 'toInput' | 'fieldOf' | 'extraErrors'>> {
  const fieldOf = Object.fromEntries(Object.entries(map).map(([form, api]) => [api, form]));
  return {
    fieldOf,
    toInput: (values) => {
      const input: Record<string, unknown> = { ...values };
      for (const [form, api] of Object.entries(map)) {
        const text = values[form]?.trim() ?? '';
        input[api] = text ? (rupeesToPaise(text) ?? 0) : form in required ? 0 : undefined;
      }
      return input;
    },
    extraErrors: (values) => {
      const errors: Record<string, string[]> = {};
      for (const form of Object.keys(map)) {
        const text = values[form]?.trim() ?? '';
        if (!text && form in required) errors[form] = [required[form]!];
        else if (text && rupeesToPaise(text) === null)
          errors[form] = ['Enter an amount like 800 or 799.50'];
      }
      return errors;
    },
  };
}

/** The payment, discount and late-fee forms: "amount" in rupees → amountPaise. */
export const amountRupees = rupeeFields({ amount: 'amountPaise' }, { amount: 'Enter the amount' });
