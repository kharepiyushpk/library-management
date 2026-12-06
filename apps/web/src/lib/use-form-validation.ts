'use client';

import { useRef, useState, type FocusEvent, type FormEvent } from 'react';
import type { z } from 'zod';
import { fieldErrorsOf, formValues } from './form-state';

type Errors = Record<string, string[] | undefined>;

export interface ValidationOptions {
  /** Builds what the schema checks from the form's values (same as the server action does). */
  toInput?: (values: Record<string, string>, form?: HTMLFormElement) => unknown;
  /** Schema field → form field, when they differ (e.g. amountPaise → amount). */
  fieldOf?: Record<string, string>;
  /** Checks the schema cannot make on the raw text (e.g. "800.5.0" is not an amount), by form field. */
  extraErrors?: (values: Record<string, string>) => Errors;
}

/**
 * Checks a form in the browser with the same shared Zod schema the server action uses, so mistakes
 * show next to the field as soon as it is left, and a form with mistakes is not sent:
 * - a field is checked when it loses focus, then on every change while it has an error;
 * - on submit every field is checked, the first wrong one gets the focus, and nothing is sent.
 * The server still checks everything; its errors show until the field is changed.
 *
 * Spread `formProps` on the <form> and read errors with `errorsFor(state.fieldErrors)`.
 */
export function useFormValidation(schema: z.ZodType, options: ValidationOptions = {}) {
  const [shown, setShown] = useState<Errors>({});
  const touched = useRef(new Set<string>());
  /** Fields changed since the last submit: their server errors are out of date. */
  const [edited, setEdited] = useState<ReadonlySet<string>>(() => new Set());
  const submitted = useRef(false);

  const check = (form: HTMLFormElement): Errors => {
    const values = formValues(new FormData(form));
    const input = options.toInput ? options.toInput(values, form) : values;
    const result = schema.safeParse(input);
    const errors: Errors = { ...options.extraErrors?.(values) };
    if (result.success) return errors;
    const raw = new Set(Object.keys(errors));
    for (const [key, messages] of Object.entries(fieldErrorsOf(result.error))) {
      const field = options.fieldOf?.[key] ?? key;
      if (raw.has(field)) continue; // the raw-text message says it better
      errors[field] = [...(errors[field] ?? []), ...(messages ?? [])];
    }
    return errors;
  };

  const show = (errors: Errors) => {
    const visible: Errors = {};
    for (const [field, messages] of Object.entries(errors)) {
      if (submitted.current || touched.current.has(field)) visible[field] = messages;
    }
    setShown(visible);
  };

  const nameOf = (target: EventTarget) => (target as { name?: unknown }).name as string | undefined;

  const formProps = {
    // The checks below replace the browser's own pop-ups, which differ between browsers.
    noValidate: true,
    onBlur(event: FocusEvent<HTMLFormElement>) {
      const name = nameOf(event.target);
      if (!name) return;
      touched.current.add(name);
      show(check(event.currentTarget));
    },
    onChange(event: FormEvent<HTMLFormElement>) {
      const name = nameOf(event.target);
      if (!name) return;
      setEdited((current) => (current.has(name) ? current : new Set(current).add(name)));
      if (touched.current.has(name) || submitted.current) show(check(event.currentTarget));
    },
  };

  /** Call first in the form's onSubmit; false = there are mistakes and the submit was stopped. */
  const validateSubmit = (event: FormEvent<HTMLFormElement>): boolean => {
    submitted.current = true;
    setEdited(new Set());
    const form = event.currentTarget;
    const errors = check(form);
    show(errors);
    const fields = Object.keys(errors);
    if (fields.length === 0) return true;
    event.preventDefault();
    const first = Array.from(form.elements).find(
      (element): element is HTMLElement =>
        fields.includes(nameOf(element) ?? '') && element instanceof HTMLElement,
    );
    first?.focus();
    return false;
  };

  /** What to show for each field: the browser's check, else the server's (until the field changes). */
  const errorsFor = (server?: Errors): Errors => {
    const merged: Errors = {};
    for (const [field, messages] of Object.entries(server ?? {})) {
      if (!edited.has(field)) merged[field] = messages;
    }
    for (const [field, messages] of Object.entries(shown)) merged[field] = messages;
    return merged;
  };

  return { formProps, validateSubmit, errorsFor };
}
