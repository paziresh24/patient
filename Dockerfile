# Install deps in-image — do NOT FROM patient:latest.
# 2026-09-20: pulling the fat :latest into dind EmptyDir hit 33–50Gi+ and
# either evicted the job or (historically, without sizeLimit) DiskPressure'd
# GitLab/Gitaly. npmmirror is what sokan pre_build already rewrites registries to.
FROM node:20-bookworm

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

COPY package.json package-lock.json .npmrc ./
# Full tree (typescript etc.) needed for next build. Ignore lifecycle scripts so
# husky/prepare does not require a .git directory inside the image.
RUN npm ci --ignore-scripts \
 && npm cache clean --force

COPY . .

ENV NODE_ENV=production
RUN NODE_OPTIONS=--max-old-space-size=6144 npm run build \
 && npm cache clean --force \
 && rm -rf /tmp/* /root/.npm

EXPOSE 3000
ENV PORT=3000

CMD ["node", "-r", "./log-bootstrap.cjs", "node_modules/next/dist/bin/next", "start"]
