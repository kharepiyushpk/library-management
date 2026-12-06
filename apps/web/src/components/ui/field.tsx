import type {
  InputHTMLAttributes,
  ReactNode,
  SelectHTMLAttributes,
  TextareaHTMLAttributes,
} from 'react';

/** Shared look of text inputs, selects and text areas; red when aria-invalid. */
export const controlClass =
  'w-full rounded-md border border-zinc-300 bg-white px-3 py-2 text-sm shadow-xs outline-none transition-colors placeholder:text-zinc-400 focus:border-zinc-900 focus:ring-2 focus:ring-zinc-900/10 disabled:cursor-not-allowed disabled:bg-zinc-100 aria-invalid:border-red-500 aria-invalid:focus:ring-red-500/15 dark:border-zinc-700 dark:bg-zinc-900 dark:focus:border-zinc-300 dark:focus:ring-zinc-300/20 dark:disabled:bg-zinc-800';

interface FieldProps {
  label: string;
  name: string;
  errors?: string[];
  hint?: string;
  required?: boolean;
  /** Text after the label, e.g. "(₹)". */
  suffix?: string;
}

function Wrapper({
  label,
  name,
  errors,
  hint,
  required,
  suffix,
  children,
}: FieldProps & { children: ReactNode }) {
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={name} className="text-sm font-medium text-zinc-800 dark:text-zinc-200">
        {label}
        {suffix && <span className="font-normal text-zinc-500"> {suffix}</span>}
        {required && (
          <span className="text-red-600" aria-hidden="true">
            {' '}
            *
          </span>
        )}
      </label>
      {children}
      {hint && !errors?.length && (
        <p id={`${name}-hint`} className="text-xs text-zinc-500">
          {hint}
        </p>
      )}
      {errors?.length ? (
        <p id={`${name}-error`} className="text-xs text-red-600 dark:text-red-400" role="alert">
          {errors.join(' · ')}
        </p>
      ) : null}
    </div>
  );
}

/** The aria wiring every control shares: invalid state and which text describes it. */
function describe(name: string, errors?: string[], hint?: string) {
  const invalid = Boolean(errors?.length);
  return {
    'aria-invalid': invalid || undefined,
    'aria-describedby': invalid ? `${name}-error` : hint ? `${name}-hint` : undefined,
  };
}

export function TextField({
  label,
  name,
  errors,
  hint,
  suffix,
  ...props
}: FieldProps & InputHTMLAttributes<HTMLInputElement>) {
  return (
    <Wrapper
      label={label}
      name={name}
      errors={errors}
      hint={hint}
      required={props.required}
      suffix={suffix}
    >
      <input
        id={name}
        name={name}
        className={controlClass}
        {...describe(name, errors, hint)}
        {...props}
      />
    </Wrapper>
  );
}

export function SelectField({
  label,
  name,
  errors,
  hint,
  suffix,
  children,
  ...props
}: FieldProps & SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <Wrapper
      label={label}
      name={name}
      errors={errors}
      hint={hint}
      required={props.required}
      suffix={suffix}
    >
      <select
        id={name}
        name={name}
        className={controlClass}
        {...describe(name, errors, hint)}
        {...props}
      >
        {children}
      </select>
    </Wrapper>
  );
}

export function TextAreaField({
  label,
  name,
  errors,
  hint,
  suffix,
  maxLength,
  ...props
}: FieldProps & TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return (
    <Wrapper
      label={label}
      name={name}
      errors={errors}
      hint={hint ?? (maxLength ? `Up to ${maxLength} characters.` : undefined)}
      required={props.required}
      suffix={suffix}
    >
      <textarea
        id={name}
        name={name}
        className={controlClass}
        rows={4}
        maxLength={maxLength}
        {...describe(name, errors, hint ?? (maxLength ? 'x' : undefined))}
        {...props}
      />
    </Wrapper>
  );
}
