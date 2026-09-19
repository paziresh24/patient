#!/bin/sh
# Resolve a patient FROM image that actually exists on PUSH_HOST and still
# carries node_modules for `npm run build` (no npm egress from runners).
#
# Prefer :builder (squashed modules+tooling). Fall back to :latest for the
# one-time migration while :latest is still the legacy fat image. Historical
# SHA pins get deleted by registry GC (2026-09-01, job 34340).
#
# Use `docker pull`, not `docker manifest inspect`. GitLab's OCI registry
# answers inspect with "not found" for tags that pull/FROM just fine.
set -eu
PUSH_HOST=${1:?push host required}
BEFORE_SHA=${2:-}
REPO=paziresh24/patient

tags="builder latest"
if [ -n "$BEFORE_SHA" ] && [ "$BEFORE_SHA" != "0000000000000000000000000000000000000000" ]; then
  short=$(printf '%s' "$BEFORE_SHA" | cut -c1-8)
  # before-SHA may already be slim runtime — only useful pre-migration.
  tags="$tags $short"
fi

for tag in $tags; do
  img="${PUSH_HOST}/${REPO}:${tag}"
  if docker pull "$img" >/tmp/ci-pick-base.pull.log 2>&1; then
    echo "Using existing base image $img" >&2
    printf '%s\n' "$img"
    exit 0
  fi
  echo "base tag not pullable: $img" >&2
  tail -5 /tmp/ci-pick-base.pull.log >&2 || true
done

echo "FATAL: no reusable patient base image on ${PUSH_HOST}/${REPO} (tried: $tags)" >&2
exit 1
