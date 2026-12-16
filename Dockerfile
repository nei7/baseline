# Baseline: one image with the API and the built web app, served from one origin.
# Build context is the repository root:
#   docker build -t baseline .
# Debian base, as in the other projects; nothing here needs a compiler.
FROM node:24-bookworm-slim AS base

ENV CI=true

# The pnpm version that wrote pnpm-lock.yaml.
RUN npm install --global pnpm@11.1.2

WORKDIR /app

# Downloads every package the lockfile names into the store. Only the lockfile decides this
# layer, so it is rebuilt when dependencies change and not when the code does.
COPY pnpm-lock.yaml pnpm-workspace.yaml ./
RUN pnpm fetch

# ---- the web app, built to static files ---------------------------------------------------
FROM base AS web

COPY package.json ./
COPY packages/shared packages/shared
COPY packages/api-client packages/api-client
COPY apps/web apps/web
RUN pnpm install --offline --frozen-lockfile --filter @baseline/web...
RUN pnpm --filter @baseline/web build

# ---- backups: the database tools and the two scripts (the `backup` service in compose.yaml) --
#   docker build --target backup -t baseline-backup .
FROM postgres:18-alpine AS backup

COPY scripts/backup-db.sh scripts/restore-db.sh /usr/local/bin/
# A new volume mounted here takes this owner, so the service can write without being root.
RUN mkdir -p /backups && chown postgres:postgres /backups

USER postgres
ENV BACKUP_DIR=/backups
ENTRYPOINT ["backup-db.sh"]
CMD ["--watch"]

# ---- what runs: the API with production dependencies, and those static files ---------------
# The last stage, so a build without --target gives the app.
FROM base

ENV NODE_ENV=production \
    PORT=8787 \
    DATA_DIR=/data \
    WEB_DIST=apps/web/.output/public

COPY package.json ./
COPY packages/shared packages/shared
COPY apps/api apps/api
# pnpm-workspace.yaml carries `allowBuilds` for esbuild; without it tsx has no binary and cannot start.
RUN pnpm install --offline --frozen-lockfile --prod --filter @baseline/api...

COPY --from=web /app/apps/web/.output/public apps/web/.output/public

# Uploaded files live on a volume mounted here.
RUN mkdir -p /data && chown node:node /data

USER node
WORKDIR /app/apps/api
EXPOSE 8787

# The server applies pending migrations before it starts listening, hence the start period.
HEALTHCHECK --interval=30s --timeout=5s --start-period=30s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:' + (process.env.PORT || 8787) + '/api/health').then((r) => process.exit(r.ok ? 0 : 1), () => process.exit(1))"

CMD ["node_modules/.bin/tsx", "src/server.ts"]
