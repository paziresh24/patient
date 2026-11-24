# Install deps in-image — do NOT FROM patient:latest.
# 2026-09-20: pulling the fat :latest into dind EmptyDir hit 33–50Gi+ and
# either evicted the job or (historically, without sizeLimit) DiskPressure'd
# GitLab/Gitaly. Force npmmirror in-image (lockfile often still points at
# npm.devneeds.ir which 429s; sokan pre_build rewrite is not enough alone).
FROM node:22-bookworm

WORKDIR /app

ENV DOCKER_BUILDKIT=1
ENV NEXT_TELEMETRY_DISABLED=1
ENV NEW_RELIC_NO_CONFIG_FILE=true
ENV NEW_RELIC_DISTRIBUTED_TRACING_ENABLED=true
ENV NEW_RELIC_LOG=stdout
# Keep next build under dind service memory; default Next scales with nproc (~96) and OOMs.
ENV NODE_OPTIONS=--max-old-space-size=6144
ENV UV_THREADPOOL_SIZE=2
ENV NPM_CONFIG_REGISTRY=https://registry.npmmirror.com
ENV NPM_CONFIG_FETCH_RETRIES=5
ENV NPM_CONFIG_FETCH_RETRY_MINTIMEOUT=20000
ENV NPM_CONFIG_FETCH_RETRY_MAXTIMEOUT=120000

COPY package.json package-lock.json .npmrc ./
# Full tree (typescript etc.) needed for next build. Ignore lifecycle scripts so
# husky/prepare does not require a .git directory inside the image.
RUN sed -i \
      -e 's|https://npm.devneeds.ir/repository/npm|https://registry.npmmirror.com|g' \
      -e 's|http://npm.devneeds.ir/repository/npm|https://registry.npmmirror.com|g' \
      -e 's|https://npm.devneeds.ir|https://registry.npmmirror.com|g' \
      -e 's|http://npm.devneeds.ir|https://registry.npmmirror.com|g' \
      -e 's|https://mirror-npm.runflare.com|https://registry.npmmirror.com|g' \
      -e 's|https://registry.npmjs.org|https://registry.npmmirror.com|g' \
      -e 's|http://registry.npmjs.org|https://registry.npmmirror.com|g' \
      package-lock.json \
 && npm ci --ignore-scripts --registry=https://registry.npmmirror.com \
 && npm cache clean --force

COPY . .

ARG PUBLIC_BUILD_CONFIG_URL=https://www.paziresh24.com/apphome/
ARG PUBLIC_BUILD_ENV_FILE
ARG PUBLIC_BUILD_CONFIG_FILE
ENV NODE_ENV=production
# Refresh external configuration on every production job; keep dependency caches.
ARG PUBLIC_BUILD_CONFIG_REVISION
# Sentry release = commit; source maps are uploaded only when CI mounts the sentry_auth_token secret
# (BuildKit secret: never stored in a layer or the image history).
ARG SENTRY_RELEASE
ENV SENTRY_RELEASE=$SENTRY_RELEASE
RUN --mount=type=secret,id=sentry_auth_token,required=false \
    if [ -s /run/secrets/sentry_auth_token ]; then export SENTRY_AUTH_TOKEN="$(cat /run/secrets/sentry_auth_token)"; fi \
 && NODE_OPTIONS=--max-old-space-size=6144 npm run build \
 && npm cache clean --force \
 && rm -rf /tmp/* /root/.npm

EXPOSE 3000
ENV PORT=3000

CMD ["node", "-r", "./log-bootstrap.cjs", "node_modules/next/dist/bin/next", "start"]
