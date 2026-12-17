/**
 * Prisma merges findUnique calls made in the same tick into one query, even from different requests,
 * and runs it in the first caller's async context. With row-level security that query carries the
 * first request's library, so another library's request would get "not found" for its own row.
 *
 * This keeps batching only inside a transaction (one request) and sends every other findUnique on
 * its own. Prisma has no option for it, so the request handler's dataloader is adjusted; if a Prisma
 * upgrade moves it, the API refuses to start (and the row-level security tests fail) instead of
 * silently mixing libraries.
 */
interface BatchRequest {
  transaction?: unknown;
}
interface DataLoader {
  options: { batchBy: (request: BatchRequest) => string | undefined };
}

export function batchOnlyWithinTransactions(client: object): void {
  const handler = (client as { _requestHandler?: { dataloader?: DataLoader } })
    ._requestHandler;
  const loader = handler?.dataloader;
  if (typeof loader?.options?.batchBy !== 'function') {
    throw new Error(
      'Prisma internals changed: cannot turn off cross-request batching (see request-batching.ts)',
    );
  }
  const batchBy = loader.options.batchBy.bind(loader.options);
  loader.options.batchBy = (request) =>
    request.transaction ? batchBy(request) : undefined;
}
