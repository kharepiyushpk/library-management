import type { InputHTMLAttributes } from 'react';

/**
 * A checkbox that always sends a value: a hidden "false" comes first, and when ticked the box's
 * "true" comes after it and wins (the server reads the last value of a name).
 */
export function Checkbox({
  label,
  name,
  ...props
}: { label: string; name: string } & Omit<InputHTMLAttributes<HTMLInputElement>, 'type' | 'name'>) {
  return (
    <label className="flex items-center gap-2 text-sm">
      <input type="hidden" name={name} value="false" />
      <input
        type="checkbox"
        name={name}
        value="true"
        className="size-4 accent-zinc-900"
        {...props}
      />
      {label}
    </label>
  );
}
