import { forwardToApi } from '@/lib/api-proxy';

/** The empty Excel sheet to fill in for a bulk import. */
export function GET(request: Request) {
  return forwardToApi(request, '/student-import/template');
}
