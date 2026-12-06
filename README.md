# Library Management (SaaS)

Multi-tenant software for self-study libraries (reading rooms): seats, shifts, students, fees and reminders.
Requirements and sprint plan: https://claude.ai/artifact/GpmdgqLsR22djKwWx4Niuv

## Structure

| Path | What |
| --- | --- |
| `apps/web` | Next.js 16 frontend (port 3000) |
| `apps/api` | NestJS 12 API (port 4000, routes under `/api`), Prisma 7 + PostgreSQL |
| `packages/shared` | Types shared by web and API |

## Requirements

Node.js 26, pnpm 12, Docker.

## Setup

```bash
pnpm install
pnpm db:up                                   # PostgreSQL on 5433, Redis on 6381
cp apps/api/.env.example apps/api/.env
cp apps/web/.env.example apps/web/.env.local
pnpm --filter @libms/api db:migrate          # apply migrations
pnpm dev                                     # web + api
```

Open http://localhost:3000 — the System status card shows whether the API and database are reachable.
API health: http://localhost:4000/api/health

## Checks

```bash
pnpm typecheck
pnpm lint
pnpm test                                    # unit tests
pnpm --filter @libms/api test:e2e            # needs the Docker database
pnpm build
```
