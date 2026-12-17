'use client';

import { useT } from '@/lib/i18n/client';

/** A field's mistakes, in the chosen language (they come from the shared schemas and the API). */
export function FieldError({ id, errors }: { id: string; errors: string[] }) {
  const t = useT();
  return (
    <p id={id} className="text-xs text-red-600 dark:text-red-400" role="alert">
      {errors.map((error) => t(error)).join(' · ')}
    </p>
  );
}
