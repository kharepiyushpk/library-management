# Deploying to Northflank

Two services and one database on Northflank's free Developer Sandbox (2 services, 2 jobs, 1 database):

| Piece | Northflank resource | Built from | Port |
| --- | --- | --- | --- |
| API (NestJS) | Combined service `libms-api` | `apps/api/Dockerfile` | 4000, **private** |
| Web (Next.js) | Combined service `libms-web` | `apps/web/Dockerfile` | 3000, **public (HTTPS)** |
| Database | PostgreSQL addon `libms-db` (or Neon, see below) | — | — |

Only the web app is public. The browser never calls the API directly: the web server calls it over
Northflank's private network, so the API needs no public port.

The Sandbox is meant for development and demos, not production. Move to a paid plan before real
libraries depend on it. Northflank's screens change; where a name below differs, look for the
closest match.

## 0. Before you start

- The repo is on GitHub and CI is green (`.github/workflows/ci.yml` also builds both Docker images).
- Generate two secrets locally and keep them in a password manager:

```bash
node -e "console.log(require('crypto').randomBytes(48).toString('base64url'))"   # JWT_SECRET
node -e "console.log(require('crypto').randomBytes(36).toString('base64url'))"   # INTERNAL_API_KEY
```

## 1. Project and database

1. Sign up at northflank.com and connect your GitHub account (give it access to this repository).
2. Create a project, e.g. `library-management`. Pick the region closest to India that is offered.
3. Add a **PostgreSQL** addon named `libms-db` (latest stable version, smallest free plan).
4. Open the addon's connection details and note the connection URI. You will use it as `DATABASE_URL`.
   If connections fail with an SSL error, add `?sslmode=require` to the end of the URI.

**Alternative — Neon:** create a free project at neon.tech, copy its connection string
(it already ends with `sslmode=require`) and use that as `DATABASE_URL` instead of an addon.

## 2. API service (`libms-api`)

1. Create a **combined service** (build and deploy from a repository).
2. Repository: this repo, branch `main`.
3. Build type **Dockerfile**: build context `/`, Dockerfile path `/apps/api/Dockerfile`.
4. Port: `4000`, protocol HTTP, **not public**.
5. Health check: HTTP `GET /api/health` on port 4000.
6. Environment variables (runtime):

| Variable | Value |
| --- | --- |
| `DATABASE_URL` | connection URI from step 1 (link the addon's secret, or paste it) |
| `JWT_SECRET` | the generated JWT secret |
| `INTERNAL_API_KEY` | the generated internal key |
| `WEB_ORIGIN` | the web service's public URL from step 3, e.g. `https://libms-web--xxxx.code.run` |
| `TRUST_PROXY` | `0` (the API is private; set `1` only if you make its port public) |
| `AUTH_RATE_LIMIT` | `10` |
| `NODE_ENV` | `production` (already set in the image) |

7. Deploy. On start the container runs `prisma migrate deploy` (applies new database migrations),
   then starts the API. The logs should show `No pending migrations to apply` or the migrations it applied.
8. Note the service's **private address** (shown under its ports/networking), e.g. `http://libms-api:4000`.

## 3. Web service (`libms-web`)

1. Create another **combined service** from the same repo and branch.
2. Build type **Dockerfile**: build context `/`, Dockerfile path `/apps/web/Dockerfile`.
3. Port: `3000`, protocol HTTP, **public**. Northflank gives it an HTTPS URL.
4. Health check: HTTP `GET /` on port 3000.
5. Environment variables (runtime):

| Variable | Value |
| --- | --- |
| `API_URL` | the API's private address from step 2.8, e.g. `http://libms-api:4000` (no trailing `/api`) |
| `INTERNAL_API_KEY` | the same internal key as the API |

6. Deploy, then copy the public URL back into the API's `WEB_ORIGIN` and redeploy the API.

## 4. Check the deployment

1. Open the web URL: the System status card shows **API: Running** and **Database: Running**.
2. Create an account → you land on the dashboard as owner.
3. Staff → add a staff login → log out → log in as that staff member.
4. My account → change password.

## Updating

Every push to `main` rebuilds and redeploys both services (if auto-deploy is on). Database migrations
in `apps/api/prisma/migrations` are applied automatically when the API starts.

## Troubleshooting

| Symptom | Likely cause |
| --- | --- |
| API logs `Invalid environment variables` | A variable from step 2.6 is missing or too short (secrets need 32+ characters). |
| API logs `Can't reach database server` or an SSL error | Wrong `DATABASE_URL`, or add `?sslmode=require`. |
| Web shows **API: Not reachable** | `API_URL` is wrong (use the private address, port 4000, no `/api`). |
| Every login says "Too many attempts" | `INTERNAL_API_KEY` differs between web and API, so all users share one rate limit. |
| Login succeeds but you land back on the login page | Open the web app over HTTPS: in production the login cookies are `Secure` and browsers drop them on plain HTTP. |

## Later (before real libraries)

- Paid plan, a custom domain, and daily database backups.
- Sprint 5 adds the reminder jobs (Northflank jobs or a worker).
- Row-level security in PostgreSQL as a second tenant-isolation layer (Sprint 6).
