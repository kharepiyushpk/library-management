'use server';

import { refresh } from 'next/cache';
import type { AdminLibrary } from '@libms/shared';
import { apiErrorMessage, apiFetch } from '@/lib/api';
import { getAccessToken } from '@/lib/session';

export type StatusResult = { error?: string; success?: string };

/** Platform admin: suspend a library (its staff are signed out at once) or let it back in. */
export async function setLibraryStatusAction(
  libraryId: string,
  name: string,
  status: AdminLibrary['status'],
): Promise<StatusResult> {
  try {
    await apiFetch(`/admin/libraries/${encodeURIComponent(libraryId)}`, {
      method: 'PATCH',
      token: await getAccessToken(),
      body: { status },
    });
    refresh();
    return { success: status === 'SUSPENDED' ? `${name} suspended.` : `${name} is active.` };
  } catch (error) {
    return { error: apiErrorMessage(error) };
  }
}
