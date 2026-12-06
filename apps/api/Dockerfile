# NestJS API. Build from the repo root:  docker build -f apps/api/Dockerfile .
FROM node:26-slim AS build
WORKDIR /app
RUN npm install -g pnpm@12.23.0

# 1) Dependencies (cached until a manifest, the lockfile or the Prisma schema changes)
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY apps/api/package.json apps/api/prisma.config.ts apps/api/
COPY apps/api/prisma apps/api/prisma
COPY apps/web/package.json apps/web/
COPY packages/shared/package.json packages/shared/
COPY tests/package.json tests/
# prisma generate (postinstall) reads DATABASE_URL from prisma.config.ts but does not connect.
ARG DATABASE_URL=postgresql://build:build@localhost:5432/build
RUN pnpm install --frozen-lockfile --filter "@libms/api..."

# 2) Source and build (shared package first, then the API)
COPY packages/shared packages/shared
COPY apps/api apps/api
RUN pnpm --filter "@libms/api..." run build

FROM node:26-slim
WORKDIR /app
ENV NODE_ENV=production
COPY --from=build /app /app
# STORAGE_DRIVER=local writes here; the app runs as "node", which cannot create folders under /app.
# (On Render use STORAGE_DRIVER=s3: this folder is wiped on every deploy.)
RUN mkdir -p /app/apps/api/uploads && chown node:node /app/apps/api/uploads
USER node
WORKDIR /app/apps/api
EXPOSE 4000
# Apply pending database migrations, then start the API.
CMD ["sh", "-c", "./node_modules/.bin/prisma migrate deploy && exec node dist/main.js"]
