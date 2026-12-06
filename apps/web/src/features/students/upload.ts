import {
  ID_PROOF_MAX_BYTES,
  ID_PROOF_TYPES_ALLOWED,
  PHOTO_MAX_BYTES,
  PHOTO_TYPES,
} from '@libms/shared';

export type FileKind = 'photo' | 'id-proof';

const RULES = {
  photo: {
    label: 'Photo',
    maxBytes: PHOTO_MAX_BYTES,
    types: PHOTO_TYPES as readonly string[],
    kinds: 'a JPG, PNG or WebP image',
  },
  'id-proof': {
    label: 'ID proof',
    maxBytes: ID_PROOF_MAX_BYTES,
    types: ID_PROOF_TYPES_ALLOWED as readonly string[],
    kinds: 'a JPG, PNG or WebP image, or a PDF',
  },
};

export const ACCEPT: Record<FileKind, string> = {
  photo: PHOTO_TYPES.join(','),
  'id-proof': ID_PROOF_TYPES_ALLOWED.join(','),
};

/** A quick check in the browser; the API checks the bytes again. */
export function checkFile(kind: FileKind, file: File): string | undefined {
  const rule = RULES[kind];
  if (file.type && !rule.types.includes(file.type)) return `${rule.label} must be ${rule.kinds}`;
  if (file.size > rule.maxBytes)
    return `${rule.label} must be at most ${rule.maxBytes / 1024 / 1024} MB`;
  return undefined;
}

/** Uploads through the same-origin /files route (it adds the user's token). Returns an error message. */
export async function uploadStudentFile(
  studentId: string,
  kind: FileKind,
  file: File,
): Promise<string | undefined> {
  const problem = checkFile(kind, file);
  if (problem) return problem;
  const body = new FormData();
  body.set('file', file);
  try {
    const res = await fetch(`/files/students/${studentId}/${kind}`, { method: 'POST', body });
    if (res.ok) return undefined;
    const data = (await res.json().catch(() => null)) as { message?: unknown } | null;
    if (res.status === 413) return `${RULES[kind].label} is too large`;
    return typeof data?.message === 'string'
      ? data.message
      : `${RULES[kind].label} could not be uploaded`;
  } catch {
    return `${RULES[kind].label} could not be uploaded. Check the connection and try again.`;
  }
}
