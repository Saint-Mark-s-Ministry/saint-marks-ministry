# Self-hosted image. Vercel ignores this file.
FROM node:22-bookworm-slim AS deps
RUN apt-get update && apt-get install -y --no-install-recommends openssl ca-certificates && rm -rf /var/lib/apt/lists/*
COPY --from=oven/bun:1.3 /usr/local/bin/bun /usr/local/bin/bun
WORKDIR /app
ENV NEXT_TELEMETRY_DISABLED=1
COPY package.json bun.lock prisma.config.ts ./
COPY prisma ./prisma
RUN bun install --frozen-lockfile

# One-off database jobs (migrate, seed). Never runs as part of the app.
FROM deps AS migrate
CMD ["node_modules/.bin/prisma", "migrate", "deploy"]

FROM deps AS build
COPY . .
# Baked into the browser bundle, so these public values are needed at build time.
ARG NEXT_PUBLIC_VAPID_PUBLIC_KEY=
ARG NEXT_PUBLIC_PUSHER_KEY=
ARG NEXT_PUBLIC_PUSHER_CLUSTER=
ENV NEXT_PUBLIC_VAPID_PUBLIC_KEY=$NEXT_PUBLIC_VAPID_PUBLIC_KEY \
    NEXT_PUBLIC_PUSHER_KEY=$NEXT_PUBLIC_PUSHER_KEY \
    NEXT_PUBLIC_PUSHER_CLUSTER=$NEXT_PUBLIC_PUSHER_CLUSTER \
    BUILD_STANDALONE=1
RUN bun run build

# Runs the scheduled jobs in vercel.json (UTC, as on Vercel). Needs APP_URL and CRON_SECRET.
FROM alpine:3 AS jobs
RUN apk add --no-cache curl jq
COPY vercel.json /tmp/vercel.json
COPY deploy/run-job.sh /usr/local/bin/run-job
RUN jq -er '.crons[] | "\(.schedule) run-job \(.path)"' /tmp/vercel.json > /etc/crontabs/root && rm /tmp/vercel.json
CMD ["crond", "-f", "-l", "8"]

# Nightly backup at 07:30 UTC, before the morning jobs. Needs PGHOST, PGUSER, PGPASSWORD, PGDATABASE.
FROM postgres:17-alpine AS backup
RUN apk add --no-cache rclone
COPY deploy/backup.sh /usr/local/bin/backup
RUN echo '30 7 * * * backup nightly' > /etc/crontabs/root
ENTRYPOINT []
CMD ["crond", "-f", "-l", "8"]

FROM node:22-bookworm-slim AS app
RUN apt-get update && apt-get install -y --no-install-recommends openssl ca-certificates && rm -rf /var/lib/apt/lists/*
WORKDIR /app
ENV NODE_ENV=production NEXT_TELEMETRY_DISABLED=1 HOSTNAME=0.0.0.0 PORT=3000
COPY --from=build --chown=node:node /app/.next/standalone ./
COPY --from=build --chown=node:node /app/.next/static ./.next/static
COPY --from=build --chown=node:node /app/public ./public
# Uploads, when FILE_STORAGE_DIR=/data/files. Mount a volume here.
RUN install -d -o node -g node /data/files
USER node
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=5s --start-period=30s \
  CMD ["node", "-e", "fetch('http://127.0.0.1:3000/api/health').then(r=>process.exit(r.ok?0:1),()=>process.exit(1))"]
CMD ["node", "server.js"]
