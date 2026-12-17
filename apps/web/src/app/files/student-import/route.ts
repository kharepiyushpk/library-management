import { forwardToApi, fromOwnSite } from '@/lib/api-proxy';

/**
 * Bulk import upload (multipart: file, branchId, dryRun). A route handler, not a server action:
 * server actions cap bodies at 1 MB.
 */
export async function POST(request: Request) {
  if (!fromOwnSite(request))
    return Response.json({ message: 'Upload from the app' }, { status: 403 });
  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return Response.json({ message: 'Attach the Excel file' }, { status: 400 });
  }
  return forwardToApi(request, '/student-import', { method: 'POST', body: form });
}
