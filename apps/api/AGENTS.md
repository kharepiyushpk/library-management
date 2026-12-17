# AGENTS.md

## NestJS

This app's version of NestJS is likely newer than what you know. https://docs.nestjs.com/llms.txt indexes its documentation, with a markdown page per chapter.

The official NestJS agent skills are installed with `npx @nestjs/skills add --agent all`, which also updates them: the mistakes agents make in Nest apps, with recipes checked on the released packages. An agent loads a skill when a task matches it.

Nest has first-party packages for these, so check them before adding another library or writing your own:

- Databases: [`@nestjs/typeorm`](https://docs.nestjs.com/data/typeorm.md), [`@nestjs/drizzle`](https://docs.nestjs.com/data/drizzle.md), [`@nestjs/mongoose`](https://docs.nestjs.com/data/mongodb.md), [`@nestjs/sequelize`](https://docs.nestjs.com/data/sequelize.md).
- OpenAPI: [`@nestjs/swagger`](https://docs.nestjs.com/openapi/introduction.md). GraphQL: [`@nestjs/graphql`](https://docs.nestjs.com/graphql/quick-start.md). WebSockets: [`@nestjs/websockets`](https://docs.nestjs.com/websockets/gateways.md). Microservices: [`@nestjs/microservices`](https://docs.nestjs.com/microservices/basics.md).
- Sign-in: [`@nestjs/authentication`](https://docs.nestjs.com/security/authentication.md). Permissions: [`@nestjs/authorization`](https://docs.nestjs.com/security/authorization.md). Rate limiting: [`@nestjs/throttler`](https://docs.nestjs.com/security/rate-limiting.md).
- Configuration: [`@nestjs/config`](https://docs.nestjs.com/application/configuration.md). Caching: [`@nestjs/cache-manager`](https://docs.nestjs.com/data/caching.md). Health checks: [`@nestjs/terminus`](https://docs.nestjs.com/reliability/terminus.md). Events inside the app: [`@nestjs/event-emitter`](https://docs.nestjs.com/application/events.md).
- Email: [`@nestjs/mail`](https://docs.nestjs.com/application/mail.md). Files, S3 included: [`@nestjs/storage`](https://docs.nestjs.com/application/file-storage.md). Translations: [`@nestjs/i18n`](https://docs.nestjs.com/application/i18n.md).
- Retries, timeouts and circuit breakers: [`@nestjs/resilience`](https://docs.nestjs.com/reliability/resilience.md).
- Idempotency keys: [`@nestjs/idempotency`](https://docs.nestjs.com/reliability/idempotency.md). Transactional outbox: [`@nestjs/outbox`](https://docs.nestjs.com/reliability/outbox.md). Sending and receiving webhooks: [`@nestjs/webhooks`](https://docs.nestjs.com/http/webhooks.md).
- Queues: [`@nestjs/bullmq`](https://docs.nestjs.com/application/queues.md). Scheduled jobs: [`@nestjs/schedule`](https://docs.nestjs.com/application/task-scheduling.md).
- Running a scheduled job on one instance, and locks: [`@nestjs/locks`](https://docs.nestjs.com/reliability/locks.md). Processes that take days: [`@nestjs/workflows`](https://docs.nestjs.com/reliability/workflows.md).
- Language models, tools and agents: [`@nestjs/ai`](https://docs.nestjs.com/ai/overview.md). MCP servers: [`@nestjs/mcp`](https://docs.nestjs.com/mcp/overview.md).

Validation works with Zod, Valibot, ArkType or any other Standard Schema library, with no classes or decorator metadata: `StandardSchemaValidationPipe` with `@Body({ schema })` or `@Param('id', { schema })` (https://docs.nestjs.com/application/validation.md). `class-validator` still works, through `ValidationPipe`.

`NodeAdapter` from `@nestjs/platform-node` is the fastest HTTP adapter, ahead of Fastify (https://docs.nestjs.com/http/performance.md).

A route handler can return a web `Response`, a `ReadableStream` or an async generator, and Nest streams it as it's produced (https://docs.nestjs.com/http/streaming-responses.md).

Nest's packages are ESM only, and this project is ESM too: relative imports end in `.js`, `__dirname` doesn't exist (use `import.meta.dirname`), and tests run on Vitest, so mocks are `vi.fn()`, not `jest.fn()`.

In this project:

- `src/main.ts` starts the app on `PORT` (4000 by default); `src/bootstrap.ts` holds the setup shared with tests (`/api` prefix, validation pipe, CORS).
- `src/app.module.ts` imports the feature modules from `src/modules/<feature>/` (controller, service, module per feature).
- `src/common/` holds shared decorators, guards and utils; `src/config/` validates env vars with Zod; `src/database/` holds `PrismaService`.
- Request/response schemas and types live in `packages/shared` so the web app uses the same rules.
- All tests live in the repo-root `tests/` folder, one folder per sprint (`tests/sprint-XX`): `*.unit.test.ts` and `*.e2e.test.ts` (needs the Docker database). Run `pnpm test` and `pnpm test:e2e` from the repo root.
- Every route needs a signed-in user unless marked `@Public()`; restrict by role with `@Roles(...)`. Every query on tenant data must filter by the caller's `libraryId`.
- Branch data (floors, seats, shifts, plans, holidays) goes through `BranchAccess.require(user, branchId, 'view' | 'layout' | 'owner')` from `modules/branches`: owners reach every branch, managers and staff only their assigned ones (`user_branches`).
- Money is whole paise (`Int`); times of day are minutes from midnight in the database and "HH:MM" in the API. Dates are `@db.Date` in the database and "YYYY-MM-DD" (India's date, `todayInIndia`) in the API; convert with `common/utils/dates.ts`.
- Seat clashes are enforced by the database: exclusion constraints on `bookings` (generated `period` and `time_slots` columns, declared `Unsupported(...)` + `dbgenerated()` in the schema; never write them). `BookingsService` checks first for a clear message and maps SQLSTATE 23P01 to 409. Bookings with `status <> 'CANCELLED'` count.
- Student files go to the `private` disk of `@nestjs/storage` (`STORAGE_DRIVER` local / s3 / memory); detect the type from the bytes (`detectContentType`), serve with `serveFile`.
- Fees (`modules/fees`): invoices total their lines (discounts are negative lines) and keep `paidPaise` on the row; check constraints (`invoices_amounts_check`, `payments_amount_check`) back the API's checks and `isCheckViolation` maps SQLSTATE 23514 to 409. Never delete money rows: void them with a reason. Invoice and receipt numbers come from `Library.nextInvoiceNo` / `nextReceiptNo`, incremented inside the same transaction.
- Every money action writes an `ActivityLog` row through `ActivityService.record(tx, actor, …)` in the same transaction.
- Background work uses BullMQ on its PostgreSQL backend (`modules/queue`, schema `bullmq`, no Redis); schedules are `queue.upsertJobScheduler` in `modules/jobs` (India time), so each tick runs on one worker only. The queue needs a direct (non-pooled) URL: `QUEUE_DATABASE_URL` or `DATABASE_URL`.
- Messages (`modules/messaging`) are an outbox: save a `Message` row with a `dedupeKey` (unique per library, `createManyAndReturn({ skipDuplicates: true })`), then queue a job whose id is the row id. A run may repeat safely; welcome/receipt sends go through `quietly()` and never fail the main action. Senders: `log`, `memory` (tests), `live` (WhatsApp Cloud API); a 4xx other than 429 is a `PermanentSendError` (no retry).
- Attendance: one open visit per student is an exclusion constraint (`attendance_one_open_visit`, added by hand in the migration; Prisma does not know it).
- Transactions that can deadlock under races (bookings, admission with a seat) go through `retryOnWriteConflict` (`common/utils/prisma-errors.ts`: P2034 / 40P01 / 40001).
- Reports (`modules/reports`) all return the shared `Report` shape (summary, typed columns, rows, totals; money in paise) so one web table and one Excel writer (`report-xlsx.ts`, write-excel-file) serve every kind. Cap rows at `MAX_REPORT_ROWS` and set `truncated`.
- Excel files: write with `write-excel-file/node`, read with `read-excel-file/node` (exceljs is not used: deprecated dependencies). Uploads use `FileInterceptor('file')` with a size limit.
- Platform admin routes use `@UseGuards(PlatformAdminGuard)` (emails in `PLATFORM_ADMIN_EMAILS`), not `@Roles`. A `SUSPENDED` library is refused in `JwtAuthProvider.validate`, so its tokens stop working at once.
- Row-level security backs the `libraryId` filters (it does not replace them). `TenantInterceptor` (global) runs every handler inside `runAsLibrary(req.user.libraryId)` (`common/tenant`); the pool from `database/tenant-pool.ts` runs each query as `DATABASE_APP_ROLE` (`libms_app`, no BYPASSRLS) with `app.library_id` set from that context. No context (login, signup, jobs) = no filter. Mark a controller that must see every library with `@CrossTenant()` (only the platform admin). Code that leaves the request (a job, a callback after the response) has no library context. A new tenant table needs `ENABLE` + `FORCE ROW LEVEL SECURITY` and a `tenant_isolation` policy using `libms_library_visible(library_id)` in its migration.
- Prisma batches `findUnique` calls of one tick into one query; `database/request-batching.ts` turns that off outside transactions so two libraries' lookups never share a query. It reads Prisma internals and throws at start if they move: check it on every Prisma upgrade.
- Env is read when `AppModule` is imported: a test that needs an env value sets it in `vi.hoisted`.
- Use only stable package versions and no deprecated APIs.
