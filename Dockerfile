# Multi-stage BuildKit Dockerfile for patient:
# - `deps`: full node_modules (incl. devDependencies) + patched radix, shared by builder & Jest unit jobs (:deps-v3-<hash>).
# - `prod-deps`: production node_modules only (--omit=dev) + patched radix.
# - `builder-prod` / `builder-ci`: `next build` with separate locked BuildKit cache mounts for `.next/cache`
#   so MR CI builds (DISABLE_SOURCEMAPS=1) never evict or block main's warm webpack cache, and `.next/cache`
#   never enters the final image.
# - `runner` (default): slim Debian bookworm runtime with only prod node_modules, `.next` (no `.map` files in
#   `.next/static`), `public`, `locales` and the runtime config files required by `next start`.
ARG BUILD_MODE=prod

FROM node:22-bookworm-slim AS base
WORKDIR /app
ENV NEXT_TELEMETRY_DISABLED=1

FROM base AS deps
ENV NPM_CONFIG_REGISTRY=https://registry.npmmirror.com
ENV NPM_CONFIG_FETCH_RETRIES=5
ENV NPM_CONFIG_FETCH_RETRY_MINTIMEOUT=20000
ENV NPM_CONFIG_FETCH_RETRY_MAXTIMEOUT=120000

COPY package.json package-lock.json .npmrc ./
# Rewrite legacy npm.devneeds.ir / npmjs URLs in lockfile to npmmirror and reuse BuildKit's npm cache mount.
RUN --mount=type=cache,id=patient-npm-cache,target=/root/.npm \
    sed -i \
      -e 's|https://npm.devneeds.ir/repository/npm|https://registry.npmmirror.com|g' \
      -e 's|http://npm.devneeds.ir/repository/npm|https://registry.npmmirror.com|g' \
      -e 's|https://npm.devneeds.ir|https://registry.npmmirror.com|g' \
      -e 's|http://npm.devneeds.ir|https://registry.npmmirror.com|g' \
      -e 's|https://mirror-npm.runflare.com|https://registry.npmmirror.com|g' \
      -e 's|https://registry.npmjs.org|https://registry.npmmirror.com|g' \
      -e 's|http://registry.npmjs.org|https://registry.npmmirror.com|g' \
      package-lock.json \
 && npm ci --ignore-scripts --registry=https://registry.npmmirror.com

COPY scripts/patch-radix-basestyles.js ./scripts/patch-radix-basestyles.js
COPY scripts/lib/extractRadixBaseStyles.js ./scripts/lib/extractRadixBaseStyles.js
COPY src/styles/plasmicRadixBaseCss.ts ./src/styles/plasmicRadixBaseCss.ts
RUN node scripts/patch-radix-basestyles.js

FROM base AS prod-deps
ENV NPM_CONFIG_REGISTRY=https://registry.npmmirror.com
ENV NPM_CONFIG_FETCH_RETRIES=5
ENV NPM_CONFIG_FETCH_RETRY_MINTIMEOUT=20000
ENV NPM_CONFIG_FETCH_RETRY_MAXTIMEOUT=120000

COPY package.json package-lock.json .npmrc ./
RUN --mount=type=cache,id=patient-npm-cache,target=/root/.npm \
    sed -i \
      -e 's|https://npm.devneeds.ir/repository/npm|https://registry.npmmirror.com|g' \
      -e 's|http://npm.devneeds.ir/repository/npm|https://registry.npmmirror.com|g' \
      -e 's|https://npm.devneeds.ir|https://registry.npmmirror.com|g' \
      -e 's|http://npm.devneeds.ir|https://registry.npmmirror.com|g' \
      -e 's|https://mirror-npm.runflare.com|https://registry.npmmirror.com|g' \
      -e 's|https://registry.npmjs.org|https://registry.npmmirror.com|g' \
      -e 's|http://registry.npmjs.org|https://registry.npmmirror.com|g' \
      package-lock.json \
 && npm ci --omit=dev --ignore-scripts --registry=https://registry.npmmirror.com

COPY scripts/patch-radix-basestyles.js ./scripts/patch-radix-basestyles.js
COPY scripts/lib/extractRadixBaseStyles.js ./scripts/lib/extractRadixBaseStyles.js
COPY src/styles/plasmicRadixBaseCss.ts ./src/styles/plasmicRadixBaseCss.ts
RUN node scripts/patch-radix-basestyles.js

FROM deps AS builder-base
COPY . .
ENV NODE_ENV=production

FROM builder-base AS builder-prod
ARG PUBLIC_BUILD_CONFIG_URL=https://www.paziresh24.com/apphome/
ARG PUBLIC_BUILD_ENV_FILE
ARG PUBLIC_BUILD_CONFIG_FILE
ARG SENTRY_RELEASE
ARG PUBLIC_BUILD_CONFIG_REVISION=0
ARG NODE_MAX_OLD_SPACE_SIZE=6144
ENV SENTRY_RELEASE=${SENTRY_RELEASE}
ENV DISABLE_SOURCEMAPS=0
RUN --mount=type=cache,id=patient-next-cache-prod,sharing=locked,target=/app/.next/cache \
    NODE_OPTIONS="--max-old-space-size=${NODE_MAX_OLD_SPACE_SIZE}" npm run build \
 && ./node_modules/.bin/sentry sourcemap inject .next/static --allow-empty \
 && ./node_modules/.bin/sentry sourcemap inject .next/server --allow-empty \
 && mkdir -p /app/.sourcemaps/static /app/.sourcemaps/server \
 && (cd /app/.next/static && find . -name '*.map' -exec sh -c 'for f; do d=$(dirname "$f"); mkdir -p "/app/.sourcemaps/static/$d" && mv "$f" "/app/.sourcemaps/static/$f"; done' _ {} +) \
 && (cd /app/.next/server && find . -name '*.map' -exec sh -c 'for f; do d=$(dirname "$f"); mkdir -p "/app/.sourcemaps/server/$d" && mv "$f" "/app/.sourcemaps/server/$f"; done' _ {} +) \
 && rm -rf /tmp/*

FROM builder-base AS builder-ci
ARG PUBLIC_BUILD_CONFIG_URL=https://www.paziresh24.com/apphome/
ARG PUBLIC_BUILD_ENV_FILE
ARG PUBLIC_BUILD_CONFIG_FILE
ARG SENTRY_RELEASE
ARG PUBLIC_BUILD_CONFIG_REVISION=0
ARG NODE_MAX_OLD_SPACE_SIZE=6144
ENV SENTRY_RELEASE=${SENTRY_RELEASE}
ENV DISABLE_SOURCEMAPS=1
RUN --mount=type=cache,id=patient-next-cache-ci,sharing=locked,target=/app/.next/cache \
    NODE_OPTIONS="--max-old-space-size=${NODE_MAX_OLD_SPACE_SIZE}" npm run build \
 && mkdir -p /app/.sourcemaps/static /app/.sourcemaps/server \
 && rm -rf /tmp/*

FROM builder-${BUILD_MODE} AS built

FROM base AS runner
ARG SENTRY_RELEASE
ENV NODE_ENV=production
ENV SENTRY_RELEASE=${SENTRY_RELEASE}
ENV NEW_RELIC_NO_CONFIG_FILE=true
ENV NEW_RELIC_DISTRIBUTED_TRACING_ENABLED=true
ENV NEW_RELIC_LOG=stdout
ENV NODE_OPTIONS=--max-old-space-size=6144
ENV UV_THREADPOOL_SIZE=2

COPY --from=prod-deps /app/node_modules ./node_modules
COPY --from=built /app/.next ./.next
COPY --from=built /app/.sourcemaps ./.sourcemaps
COPY --from=built /app/public ./public
COPY --from=built /app/locales ./locales
COPY --from=built /app/package.json ./package.json
COPY --from=built /app/next.config.js ./next.config.js
COPY --from=built /app/i18n.json ./i18n.json
COPY --from=built /app/log-bootstrap.cjs ./log-bootstrap.cjs
COPY --from=built /app/src/common/constants/consultLegacyRedirects.js ./src/common/constants/consultLegacyRedirects.js
COPY --from=built /app/src/pages ./src/pages

# Production runs as non-root UID 1000 and mounts emptyDir at /app/.next/cache;
# keep it writable so local docker run / search-e2e works without an emptyDir too.
RUN mkdir -p /app/.next/cache && chown -R 1000:1000 /app/.next/cache

EXPOSE 3000
CMD ["npm", "start"]
