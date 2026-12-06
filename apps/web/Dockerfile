# Next.js web app. Build from the repo root:  docker build -f apps/web/Dockerfile .
FROM node:26-slim AS build
WORKDIR /app
RUN npm install -g pnpm@12.23.0

# 1) Dependencies
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY apps/web/package.json apps/web/
COPY apps/api/package.json apps/api/
COPY packages/shared/package.json packages/shared/
COPY tests/package.json tests/
RUN pnpm install --frozen-lockfile --filter "@libms/web..."

# 2) Source and build (shared package first, then Next.js as a standalone server)
COPY packages/shared packages/shared
COPY apps/web apps/web
# git does not keep empty folders, so public/ may be missing in a fresh checkout
RUN mkdir -p apps/web/public
ENV NEXT_OUTPUT=standalone NEXT_TELEMETRY_DISABLED=1
RUN pnpm --filter "@libms/web..." run build

FROM node:26-slim
WORKDIR /app
ENV NODE_ENV=production HOSTNAME=0.0.0.0 PORT=3000 NEXT_TELEMETRY_DISABLED=1
COPY --from=build /app/apps/web/.next/standalone ./
COPY --from=build /app/apps/web/.next/static ./apps/web/.next/static
COPY --from=build /app/apps/web/public ./apps/web/public
USER node
EXPOSE 3000
CMD ["node", "apps/web/server.js"]
