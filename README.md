# Library Management (SaaS)

Multi-tenant software for self-study libraries (reading rooms): seats, shifts, students, fees and reminders.

- Requirements and sprint plan: https://claude.ai/artifact/GpmdgqLsR22djKwWx4Niuv
- Progress log (what is built, sprint by sprint): https://claude.ai/artifact/DN4E57QsnjyYSn59jBMTW9

> This README is local only (listed in `.gitignore`).

## Status

| Sprint | Goal | Status |
| --- | --- | --- |
| 0 — Foundation | Monorepo, database, health check, CI | Done |
| 1 — Auth and tenancy | Signup, login, tokens, staff logins, roles, tenant isolation | Done |
| Deploy prep | Dockerfiles, Render Blueprint + Neon guide, per-user rate limit behind the web server | Done |
| 2 — Library setup | Branches, floors with seat maps, shifts, plans, holidays, setup wizard, staff branches | Done |
| 3 — Students and seat allotment | Admission with photo/ID, student list, live seat map, booking with database clash check, seat change/swap, expiry | Done |
| 4 — Fees and payments | Invoices from plans, part payments (cash/UPI/card/bank), discounts with a manager limit, late fee, printable receipt, dues lists, activity log | Done |
| 5 — Reminders, attendance, dashboard | Queue + scheduler on PostgreSQL, WhatsApp fee/expiry reminders, receipts, welcome, notices, manual check-in/out, owner dashboard, browser form checks | Done |
| 6 — Reports and pilot | Reports, exports, pilot with a real library | Next |

## Folder structure

```
apps/
  api/                      NestJS 12 API (port 4000, routes under /api)
    prisma/                 schema.prisma + migrations
    src/
      main.ts, bootstrap.ts app start-up and shared setup
      config/               env validation (Zod)
      database/             PrismaService
      common/               decorators, guards, utils shared by modules
      modules/<feature>/    one folder per feature: auth, staff, health, branches, floors, shifts, plans,
                            students, bookings, storage (file disk config), fees, activity, queue (BullMQ on
                            PostgreSQL), messaging (WhatsApp outbox), attendance, dashboard, jobs (schedules)
      generated/            Prisma client (generated, not committed)
    Dockerfile              production image (runs migrations, then the API)
  web/                      Next.js 16 app (port 3000)
    Dockerfile              production image (Next.js standalone server)
    src/
      app/                  routes: /, /login, /signup, /dashboard/... (overview, attendance, students, seat-map, fees, messages,
                            activity, branches, setup, staff),
                            /receipts/:paymentId (printable receipt), /files/students/:id/:kind (private photo / ID proof proxy)
      components/ui|layout  reusable UI pieces
      features/<feature>/   forms and server actions per feature
      lib/                  API client, session cookies, data loaders, role checks, use-form-validation (browser checks)
      proxy.ts              redirects + silent token refresh
packages/
  shared/                   Zod schemas, types, constants, time/money/date/seat-grid helpers used by api and web
tests/
  helpers/                  test app, fixtures, env loading
  sprint-00/ … sprint-05/   tests per sprint (*.unit.test.ts, *.e2e.test.ts)
docs/deployment/            deployment guides (render.md, northflank.md)
render.yaml                 Render Blueprint (web + api services)
.github/workflows/ci.yml    CI on every push (checks + Docker image builds)
```

## Requirements

Node.js 26, pnpm 12, Docker.

## Setup

```bash
cp apps/api/.env.example apps/api/.env        # then set JWT_SECRET and INTERNAL_API_KEY (see comments)
cp apps/web/.env.example apps/web/.env.local  # same INTERNAL_API_KEY as the API
pnpm install
pnpm db:up                                    # PostgreSQL on 5433, Redis on 6381
pnpm db:migrate                               # apply migrations
pnpm dev                                      # web on 3000 + api on 4000
```

Open http://localhost:3000 → Create account → you land on the dashboard as the library owner.

**Port clash:** another local project (hostel-management) also uses 3000 and 4000. To run both, start this one on other ports:

```bash
# terminal 1
cd apps/api && PORT=4100 WEB_ORIGIN=http://localhost:3100 pnpm dev
# terminal 2
cd apps/web && API_URL=http://localhost:4100 npx next dev --port 3100
```

## API (Sprints 1–5)

| Method | Path | Who | What |
| --- | --- | --- | --- |
| GET | /api/health | anyone | API + database status |
| POST | /api/auth/signup | anyone | new library + owner login, returns tokens |
| POST | /api/auth/login | anyone | email or mobile + password, returns tokens |
| POST | /api/auth/refresh | anyone | new token pair (old refresh token is spent) |
| POST | /api/auth/logout | anyone | revoke this device's refresh token |
| GET | /api/auth/me | signed in | current user and library |
| POST | /api/auth/change-password | signed in | signs out other devices, returns new tokens |
| GET | /api/staff | owner, manager | staff logins of own library |
| POST | /api/staff | owner, manager | add MANAGER (owner only) or STAFF login |
| PATCH | /api/staff/:id | owner, manager | rename, change role, enable/disable |
| POST | /api/staff/:id/reset-password | owner, manager | set a new password, signs them out |
| PATCH | /api/staff/:id/branches | owner | set the branches a manager/staff works at |
| GET | /api/branches | staff roles | branches you can see (owner: all; others: assigned) |
| POST | /api/branches | owner | add a branch (the first one is given to existing staff) |
| GET, PATCH | /api/branches/:id | view: assigned · edit: owner | details, timings, GSTIN, rules, archive |
| GET, POST | /api/branches/:id/holidays | view: assigned · add: owner, manager | holiday calendar |
| DELETE | /api/holidays/:id | owner, manager | remove a holiday |
| GET, POST | /api/branches/:id/floors | view: assigned · add: owner, manager | floors with seats; POST fills the grid with numbered seats |
| PATCH, DELETE | /api/floors/:id | owner, manager | rename / resize (not past seats) / delete |
| POST | /api/floors/:id/fill | owner, manager | seat in every empty cell, numbered after the highest |
| POST | /api/floors/:id/seats | owner, manager | add one seat at a cell |
| PATCH | /api/floors/:id/seats | owner, manager | change many seats: AC, cabin, locker, under repair, number |
| POST | /api/floors/:id/seats/remove | owner, manager | remove seats (aisles) |
| GET, POST | /api/branches/:id/shifts (+ /bulk) | view: assigned · add: owner, manager | shifts as "HH:MM"; past midnight and 24 hours allowed |
| PATCH, DELETE | /api/shifts/:id | owner, manager | edit, switch off; delete refused while plans use it |
| GET, POST | /api/branches/:id/plans | view: assigned · add: owner | price, admission, deposit, locker fee (all in paise) |
| PATCH, DELETE | /api/plans/:id | owner | reprice, switch off, delete (refused once booked; switch off instead) |
| GET, POST | /api/students | staff roles (own branches) | list (filter, search, shift, pages) · admit, optionally with a seat booking |
| GET, PATCH | /api/students/:id | staff roles | profile with all bookings · edit details |
| DELETE | /api/students/:id | owner | delete with bookings and files |
| POST | /api/students/:id/status | staff roles | ACTIVE / LEFT (ends seats today, cancels later ones) / BLOCKED |
| PUT, GET, DELETE | /api/students/:id/photo, /id-proof | staff roles | upload (multipart "file"; type checked from the bytes), stream, remove |
| POST | /api/students/:id/bookings | staff roles | book a seat: plan + seat + start date (end date from the plan) |
| POST | /api/bookings/:id/change-seat, /swap, /end | staff roles | move from a date, swap with another booking, end early |
| POST | /api/bookings/:id/cancel | owner, manager | void a booking (frees its dates) |
| GET | /api/branches/:id/occupancy | staff roles | seat states for a shift on a day, or free over a plan's whole period |
| GET | /api/students/:id/fees | staff roles | invoices with lines and payments, amount due, next due date, bookings without an invoice |
| POST | /api/bookings/:id/invoice | staff roles | raise the invoice for a booking that has none (e.g. after a void) |
| POST | /api/invoices/:id/payments | staff roles | record a payment (part payments allowed; never more than is due; date not in the future) |
| POST | /api/invoices/:id/discount, /late-fee | owner, manager | add a discount / waiver (managers up to the owner's limit per invoice) or a late fee, with a reason |
| POST | /api/invoices/:id/void, /api/payments/:id/void | owner | void an unpaid invoice / a payment (kept, marked void, with a reason) |
| GET | /api/payments/:id/receipt | staff roles | receipt data (library, branch, student, invoice, payment) |
| GET | /api/payments, /api/dues | staff roles | collection with totals by mode (staff: today only) · dues by bucket (overdue, today, 7 days, all) |
| GET, PATCH | /api/fees/settings | owner, manager · owner | manager discount limit |
| GET | /api/activity | owner, manager | money activity log (managers: their branches) |
| POST | /api/attendance/check-in, /check-out | staff roles | body `{studentId}`; check-in needs a seat today and returns the fee due |
| GET | /api/attendance?branchId&date | staff roles | the day's visits (late minutes), absent students, inside and booked counts |
| GET | /api/students/:id/attendance?month=YYYY-MM | staff roles | visits of a month, days present, open visit |
| GET | /api/dashboard?branchId | staff roles | collection (staff: today only), dues, occupancy per shift, plans ending in 7 days, inside now, admissions |
| GET | /api/messages | owner, manager | message log (filters: status, kind, studentId, branchId) with today's counts |
| GET, PATCH | /api/messages/settings | owner, manager · owner | reminders on/off, language, send hour, days before/after due, expiry days, welcome/receipt on |
| POST | /api/messages/notice | owner, manager | WhatsApp notice to active students, students with dues, or one shift |
| POST | /api/messages/reminders/run | owner | run today's reminders now (same rules and dedupe as the schedule) |
| POST | /api/invoices/:id/remind | staff roles | one fee reminder by hand, at most once a day per invoice |

"Manager" above means a manager assigned to that branch. Money is stored in paise (₹1 = 100) as whole numbers.

Login, signup and refresh are limited to `AUTH_RATE_LIMIT` calls per minute per user IP (default 10). Because the web server calls the API for every user, it sends the user's IP in `x-client-ip` with the shared `INTERNAL_API_KEY`; the API trusts that header only when the key matches.

## How login works

- The API issues a 15-minute access token (JWT) and a 30-day refresh token (single use, rotated, stored hashed in `refresh_tokens`). Presenting a spent refresh token again revokes that whole sign-in.
- The web app keeps both tokens in httpOnly cookies. `src/proxy.ts` refreshes the access token when it expires; `lib/refresh-once.ts` makes parallel requests share one refresh so the API never sees a token twice.
- Every API route needs a signed-in user unless marked `@Public()`. Every query filters by the user's `libraryId`, so libraries never see each other's data (covered by e2e tests).
- OTP login is planned for Sprint 9.

## Library setup (Sprint 2)

- **Setup wizard** (`/dashboard/setup`): branch → floor with a seat grid (e.g. 5 rows × 10 = A1…A50) → common shifts in one click → plans. The URL keeps the step, so it can be left and resumed.
- **Seat map** (`/dashboard/branches/:id/floors`): click seats to select, then mark AC / cabin / locker / under repair, renumber, or remove for aisles; click an empty cell to add a seat. Staff see it read-only.
- **Shifts** show which other shifts they clash with (`shiftsOverlap` in `packages/shared`); Sprint 3 uses the same rule so a seat is never sold twice for overlapping times.
- **Branch access**: owners reach every branch; managers and staff only the branches ticked for them on the Staff page. A library's first branch is given to existing staff automatically, and new logins get the only branch when there is just one.

## Students and seats (Sprint 3)

- **Admission** (`/dashboard/students/new`): details, ID proof type with only the last 4 digits, photo and ID scan, plan + start date, and a seat picked on the room map (only seats free for that shift over the whole plan period can be picked). Files are uploaded after the student is saved, through `/files/students/:id/:kind` (server actions cap bodies at 1 MB).
- **No double booking**: PostgreSQL exclusion constraints (`btree_gist`) on `bookings` refuse a seat, or a student, booked twice for overlapping dates and shift times (shifts past midnight included); cancelled bookings don't count. The API also checks first to give a clear message; a race between two counters ends in a 409.
- **Status**: membership is worked out from bookings (active, expiring within 7 days, starts later, expired, no seat); the student's own status is active / left / blocked.
- **Seat change and swap** split a booking: the old one ends the day before, a continuation runs on the new seat (a move on the first day just changes the seat).
- **Seat map** (`/dashboard/seat-map`): per shift and day, green free, red booked, orange ending soon; a taken seat opens its student.
- **Files**: `STORAGE_DRIVER=local` (folder `apps/api/uploads`, development), `s3` (Cloudflare R2 or any S3-compatible bucket, production) or `memory` (tests). Files are private and served only through the API.

## Fees and payments (Sprint 4)

- **Invoices** are raised by booking a seat: plan price, plus admission fee and security deposit the first time, plus locker fee for a seat with a locker. Due on the booking's start date. Numbers run per library (`INV-0001`, receipts `R-0001`) from counters on the library row, taken inside the same transaction.
- **Payments**: cash, UPI, card, bank, other; part payments; the API refuses paying more than is due, and PostgreSQL check constraints (`paid ≤ total`) stop races. Nothing is deleted: invoices and payments are voided with a reason (owner only). Cancelling a booking or marking a student as left voids their unpaid invoices.
- **Discounts** are negative invoice lines with a reason; the owner sets the most a manager may discount per invoice (`/dashboard/fees`, 0 = owner only); staff can't. Late fees are positive lines.
- **State** is worked out, not stored: paid, part paid, unpaid, overdue (`paymentState` in `packages/shared`).
- **Pages**: Fees card on the student profile; `/dashboard/fees` (dues tabs: overdue, today, next 7 days, all; collection with totals by mode — staff see today only); `/receipts/:id` (print / save as PDF from the browser, send on WhatsApp); `/dashboard/activity` (who did which money action). The student list has a "Fees due" column and filter.
- Not yet: GST split on receipts, refunds of a security deposit (void the payment for now), online payment links.

## Reminders, attendance and dashboard (Sprint 5)

- **Queue without Redis**: BullMQ 6 with its PostgreSQL backend (tables in schema `bullmq`, created on start). It holds a LISTEN connection, so it needs Neon's direct URL (`QUEUE_DATABASE_URL`, defaults to `DATABASE_URL`). `jobs/daily.processor.ts` registers two schedules (India time): reminders every hour, closing open visits at 00:15.
- **Messages are an outbox**: each message is a `messages` row first (QUEUED → SENT / FAILED / SKIPPED), then a queue job with the row id; 3 tries with backoff; a stale QUEUED row is re-queued by the hourly run. A `dedupeKey` unique per library (`fee:<invoice>:<due>:<offset>`, `expiry:<booking>:<end>:<days>`, `welcome:<student>`, `manual:<invoice>:<day>`) means a reminder never goes twice, so the hourly run may repeat: from the library's send hour until 9 pm it catches up a run missed while the server slept.
- **Kinds**: fee due soon / today / overdue, plan ending (skipped when renewed), welcome on admission, receipt after a payment, notices. Students with "Don't send WhatsApp messages" are skipped. Texts are in English and Hindi (`MESSAGE_TEMPLATES` in `packages/shared`).
- **Drivers** (`MESSAGING_DRIVER`): `log` (default: recorded, not delivered), `memory` (tests), `live` (WhatsApp Cloud API, `WHATSAPP_TOKEN` + `WHATSAPP_PHONE_NUMBER_ID`; templates must be approved in WhatsApp Manager with the names on Messages → Reminder settings). SMS is not built: Indian SMS needs DLT registration first.
- **Attendance** (`/dashboard/attendance`): search a student, check in / out; one open visit per student (exclusion constraint); late = more than 15 minutes after the shift start; absent = has a seat today, no visit. Visits left open are closed at 23:59 of their day ("auto").
- **Overview** (`/dashboard`): collected today and this month by mode (staff: today only), fees pending and overdue, inside now, seats taken per shift, plans ending in 7 days without a renewal.
- **Browser form checks**: `lib/use-form-validation.ts` runs the same shared Zod schema as the server action — a field is checked when left, every field on submit (the first wrong one gets the focus, nothing is sent). Rupee inputs go through `lib/money-input.ts`. Names allow letters of any script; passwords need a letter and a number; date of birth 5–100 years ago; a guardian's mobile can't be the student's.

## Deployment (Render + Neon)

Step-by-step guide: [docs/deployment/render.md](docs/deployment/render.md). In short:

- `render.yaml` (Blueprint) creates two free Docker web services in Singapore: `libms-api` (`apps/api/Dockerfile`, runs `prisma migrate deploy` on start) and `libms-web` (`apps/web/Dockerfile`).
- Database: Neon free PostgreSQL; its direct (not pooled) connection string goes in `DATABASE_URL`.
- Render generates `JWT_SECRET` and the shared `INTERNAL_API_KEY`; you enter `DATABASE_URL`, `WEB_ORIGIN` and `API_URL`.
- Student photos/ID proofs need a bucket (Render's disk is wiped on deploy): set `STORAGE_DRIVER=s3` and the R2 variables (guide section 2b).
- Free services sleep after 15 minutes idle (first request then takes about a minute). Reminders catch up when it wakes; an uptime check on `/api/health` keeps them on time (guide section 1 notes).
- WhatsApp: `MESSAGING_DRIVER=live`, `WHATSAPP_TOKEN`, `WHATSAPP_PHONE_NUMBER_ID` (guide section 2c).

Northflank was tried first but its signup was refused; its guide stays in [docs/deployment/northflank.md](docs/deployment/northflank.md).

Build and run the images locally:

```bash
docker build -f apps/api/Dockerfile -t libms-api .
docker build -f apps/web/Dockerfile -t libms-web .
```

## Checks

```bash
pnpm typecheck
pnpm lint
pnpm test          # unit tests (tests/sprint-*/**/*.unit.test.ts)
pnpm test:e2e      # e2e tests against the Docker database
pnpm build
```

CI (`.github/workflows/ci.yml`) runs all of these on every push, with a PostgreSQL service.
