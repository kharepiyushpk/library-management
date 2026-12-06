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
| 2 — Library setup | Branches, floors, seats, shifts, plans | Next |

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
      modules/<feature>/    one folder per feature: auth, staff, health, ...
      generated/            Prisma client (generated, not committed)
    Dockerfile              production image (runs migrations, then the API)
  web/                      Next.js 16 app (port 3000)
    Dockerfile              production image (Next.js standalone server)
    src/
      app/                  routes: /, /login, /signup, /dashboard/...
      components/ui|layout  reusable UI pieces
      features/<feature>/   forms and server actions per feature
      lib/                  API client, session cookies, helpers
      proxy.ts              redirects + silent token refresh
packages/
  shared/                   Zod schemas, types, constants used by api and web
tests/
  helpers/                  test app, fixtures, env loading
  sprint-00/, sprint-01/    tests per sprint (*.unit.test.ts, *.e2e.test.ts)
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

## API (Sprint 1)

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

Login, signup and refresh are limited to `AUTH_RATE_LIMIT` calls per minute per user IP (default 10). Because the web server calls the API for every user, it sends the user's IP in `x-client-ip` with the shared `INTERNAL_API_KEY`; the API trusts that header only when the key matches.

## How login works

- The API issues a 15-minute access token (JWT) and a 30-day refresh token (single use, rotated, stored hashed in `refresh_tokens`). Presenting a spent refresh token again revokes that whole sign-in.
- The web app keeps both tokens in httpOnly cookies. `src/proxy.ts` refreshes the access token when it expires; `lib/refresh-once.ts` makes parallel requests share one refresh so the API never sees a token twice.
- Every API route needs a signed-in user unless marked `@Public()`. Every query filters by the user's `libraryId`, so libraries never see each other's data (covered by e2e tests).
- OTP login is planned for Sprint 9.

## Deployment (Render + Neon)

Step-by-step guide: [docs/deployment/render.md](docs/deployment/render.md). In short:

- `render.yaml` (Blueprint) creates two free Docker web services in Singapore: `libms-api` (`apps/api/Dockerfile`, runs `prisma migrate deploy` on start) and `libms-web` (`apps/web/Dockerfile`).
- Database: Neon free PostgreSQL; its direct (not pooled) connection string goes in `DATABASE_URL`.
- Render generates `JWT_SECRET` and the shared `INTERNAL_API_KEY`; you enter `DATABASE_URL`, `WEB_ORIGIN` and `API_URL`.
- Free services sleep after 15 minutes idle (first request then takes about a minute).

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
