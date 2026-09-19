# Rebuild without npm/apk egress: reuse node_modules from last :builder (or
# legacy fat :latest). Runtime image is squashed standalone so deploy/CI pulls
# stop growing toward multi‑Gi layer stacks (postmortem 2026-09-18 pattern).
ARG BASE_IMAGE=gitlab-app-registry.gitlab.svc:5000/paziresh24/patient:builder
FROM ${BASE_IMAGE} AS builder

WORKDIR /app

ENV DOCKER_BUILDKIT=1
ENV NEXT_TELEMETRY_DISABLED=1
ENV NEW_RELIC_NO_CONFIG_FILE=true
ENV NEW_RELIC_DISTRIBUTED_TRACING_ENABLED=true
ENV NEW_RELIC_LOG=stdout
ENV NODE_ENV=production
# Keep next build under dind service memory; default Next scales with nproc (~96) and OOMs.
ENV NODE_OPTIONS=--max-old-space-size=6144
ENV UV_THREADPOOL_SIZE=2

# node_modules stays from BASE_IMAGE (.dockerignore excludes it from context).
COPY . .

RUN NODE_OPTIONS=--max-old-space-size=6144 npm run build \
  && test -f .next/standalone/server.js \
  && test -f .next/build-manifest.json

# --- slim runtime (new layer root — drops centuries of fat parent history) ---
FROM node:18-bookworm-slim AS runner

WORKDIR /app

ENV NODE_ENV=production
ENV NEXT_TELEMETRY_DISABLED=1
ENV NEW_RELIC_NO_CONFIG_FILE=true
ENV NEW_RELIC_DISTRIBUTED_TRACING_ENABLED=true
ENV NEW_RELIC_LOG=stdout
ENV PORT=3000
ENV NODE_OPTIONS=--max-old-space-size=2048

# next-translate locales + log bootstrap are outside the standalone trace.
COPY --chown=node:node --from=builder /app/.next/standalone ./
COPY --chown=node:node --from=builder /app/.next/static ./.next/static
COPY --chown=node:node --from=builder /app/public ./public
COPY --chown=node:node --from=builder /app/locales ./locales
COPY --chown=node:node --from=builder /app/i18n.json ./i18n.json
COPY --chown=node:node --from=builder /app/log-bootstrap.cjs ./log-bootstrap.cjs

RUN mkdir -p /app/.next/cache && chown node:node /app/.next/cache

USER node
EXPOSE 3000

CMD ["node", "-r", "./log-bootstrap.cjs", "server.js"]
