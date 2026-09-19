# Rebuild without npm/apk egress: copy node_modules from BASE_IMAGE (:builder).
# Builder stage FROM node:18 (not FROM fat history) so the pushed :builder tag
# stays ~2Gi content, not a multi‑Gi layer stack. Runtime is standalone slim.
ARG BASE_IMAGE=gitlab-app-registry.gitlab.svc:5000/paziresh24/patient:builder
FROM ${BASE_IMAGE} AS modules

FROM node:18-bookworm AS builder
WORKDIR /app
ENV DOCKER_BUILDKIT=1
ENV NEXT_TELEMETRY_DISABLED=1
ENV NEW_RELIC_NO_CONFIG_FILE=true
ENV NEW_RELIC_DISTRIBUTED_TRACING_ENABLED=true
ENV NEW_RELIC_LOG=stdout
ENV NODE_ENV=production
ENV NODE_OPTIONS=--max-old-space-size=6144
ENV UV_THREADPOOL_SIZE=2

# Reuse deps from previous builder/latest (no npm registry from runners).
COPY --from=modules /app/node_modules ./node_modules
COPY --from=modules /app/package.json /app/package-lock.json ./
COPY . .
RUN NODE_OPTIONS=--max-old-space-size=6144 npm run build \
  && test -f .next/standalone/server.js \
  && test -f .next/build-manifest.json

FROM node:18-bookworm-slim AS runner
WORKDIR /app
ENV NODE_ENV=production
ENV NEXT_TELEMETRY_DISABLED=1
ENV NEW_RELIC_NO_CONFIG_FILE=true
ENV NEW_RELIC_DISTRIBUTED_TRACING_ENABLED=true
ENV NEW_RELIC_LOG=stdout
ENV PORT=3000
ENV NODE_OPTIONS=--max-old-space-size=2048

COPY --chown=node:node --from=builder /app/.next/standalone ./
COPY --chown=node:node --from=builder /app/.next/static ./.next/static
COPY --chown=node:node --from=builder /app/public ./public
COPY --chown=node:node --from=builder /app/locales ./locales
COPY --chown=node:node --from=builder /app/i18n.json ./i18n.json
COPY --chown=node:node --from=builder /app/log-bootstrap.cjs ./log-bootstrap.cjs
# Keep node_modules+tooling for the next CI :builder tag (squashed, no fat parents).
# Pushed separately via --target builder.

RUN mkdir -p /app/.next/cache && chown node:node /app/.next/cache
USER node
EXPOSE 3000
CMD ["node", "-r", "./log-bootstrap.cjs", "server.js"]
