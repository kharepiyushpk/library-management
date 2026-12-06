import type { z } from 'zod';

/** What a form's server action returns to useActionState. */
export interface FormState {
  /** Error shown above the form. */
  error?: string;
  /** Success message shown above the form. */
  success?: string;
  fieldErrors?: Record<string, string[] | undefined>;
  /** Submitted values, to refill the form after an error (passwords are never sent back). */
  values?: Record<string, string>;
}

/** The form's values by name; when a name repeats (hidden "false" + checkbox) the last value wins. */
export function formValues(formData: FormData, omit: string[] = []): Record<string, string> {
  const values: Record<string, string> = {};
  for (const [key, value] of formData.entries()) {
    if (typeof value === 'string' && !omit.includes(key) && !key.startsWith('$'))
      values[key] = value;
  }
  return values;
}

export function fieldErrorsOf(error: z.ZodError): Record<string, string[] | undefined> {
  const fieldErrors: Record<string, string[]> = {};
  for (const issue of error.issues) {
    const key = String(issue.path[0] ?? 'form');
    (fieldErrors[key] ??= []).push(issue.message);
  }
  return fieldErrors;
}
