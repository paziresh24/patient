# DEPRECATED 2026-09-20: Dockerfile no longer FROMs patient:latest.
# Kept only as a historical reference; CI does not call this.
#!/bin/sh
# Resolve a patient FROM image that actually exists on PUSH_HOST.
# Historical SHA pins get deleted by registry GC and then every main/MR
# docker job fails with "not found" even though :latest is live.
#
# Use `docker pull`, not `docker manifest inspect`. GitLab's OCI registry
# answers inspect with "not found" for tags that pull/FROM just fine
# (measured 2026-09-01, job 34569).
set -eu
PUSH_HOST=${1:?push host required}
BEFORE_SHA=${2:-}
REPO=paziresh24/patient

# Prefer :latest (kept fat after 2026-09-19 standalone revert), then the
# previous pipeline SHA, then a known-good fat pin if both fail.
tags="latest"
if [ -n "$BEFORE_SHA" ] && [ "$BEFORE_SHA" != "0000000000000000000000000000000000000000" ]; then
  short=$(printf '%s' "$BEFORE_SHA" | cut -c1-8)
  tags="$tags $short"
fi
tags="$tags 1221bf0a 0d7c0657"

for tag in $tags; do
  img="${PUSH_HOST}/${REPO}:${tag}"
  if docker pull "$img" >/tmp/ci-pick-base.pull.log 2>&1; then
    echo "Using existing base image $img" >&2
    printf '%s\n' "$img"
    exit 0
  fi
  echo "base tag not pullable: $img" >&2
  tail -5 /tmp/ci-pick-base.pull.log >&2 || true
  # If dockerd died mid-pull (preemption), fail fast with 75 so retry can reschedule.
  if grep -qiE 'Cannot connect to the Docker daemon|context canceled|connection is closing' /tmp/ci-pick-base.pull.log 2>/dev/null; then
    echo "FATAL: dockerd unavailable during base pull (likely preemption); exit 75 for infra retry" >&2
    exit 75
  fi
done

echo "FATAL: no reusable patient base image on ${PUSH_HOST}/${REPO} (tried: $tags)" >&2
exit 1
