import { REPORT_KINDS } from '@libms/shared';
import { forwardToApi } from '@/lib/api-proxy';

/** A report as an Excel download: /files/reports/dues?branchId=…&from=…&to=… */
export async function GET(request: Request, ctx: RouteContext<'/files/reports/[kind]'>) {
  const { kind } = await ctx.params;
  if (!(REPORT_KINDS as readonly string[]).includes(kind))
    return Response.json({ message: 'Not found' }, { status: 404 });
  const query = new URL(request.url).search;
  return forwardToApi(request, `/reports/${kind}/export${query}`);
}
