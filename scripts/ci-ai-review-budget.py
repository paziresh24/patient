#!/usr/bin/env python3
"""Fit an MR into the review model's context window.

ai-review (FULL_FILE_DIFF) sends every changed file *in full* plus its diff. A big MR overflows the
model ("context_window_exceeded") and, because ai-review is the merge gate, blocks the MR for a reason
that has nothing to do with the code (job 71345, 2026-09-29).

This prints a JSON list of glob patterns for REVIEW__IGNORE_CHANGES: the static ignores plus whatever
must be dropped so the rest fits in --budget bytes. Files are kept by priority — application code first,
then tests/scripts, then everything else (docs, lockfiles, snapshots) — and, inside a tier, smallest
first so the most files get reviewed. Application code is never dropped: if it alone exceeds the budget
the script exits 3 with a message. What was skipped is listed on stderr (visible in the job log).

usage: ci-ai-review-budget.py --base <sha> [--budget 300000]
"""
import argparse
import json
import re
import subprocess
import sys

STATIC_IGNORES = [".plasmic/plasmic/**", "plasmic.json", "package-lock.json", "yarn.lock"]
LOW_VALUE = ("docs/", "e2e/", "public/", "locales/")
LOW_VALUE_PARTS = ("__snapshots__/", ".snap")


def git(*args):
    """git output as bytes (binary files exist in diffs; never decode)."""
    return subprocess.run(["git", *args], capture_output=True, check=True).stdout


def glob_escape(path):
    # fnmatch treats [ ] * ? as pattern characters; Next.js paths like src/pages/dr/[slug].tsx have them.
    return re.sub(r"([\[\]*?])", r"[\1]", path)


def tier(path):
    if path.startswith(LOW_VALUE) or any(p in path for p in LOW_VALUE_PARTS) or path.endswith((".md", ".json", ".lock", ".svg")):
        return 2
    if re.search(r"(\.spec\.|\.test\.|^scripts/|^\.gitlab)", path):
        return 1
    return 0


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--base", required=True)
    ap.add_argument("--budget", type=int, default=300_000)
    args = ap.parse_args()

    files = [f for f in git("diff", "--name-only", "--diff-filter=AMR", args.base, "HEAD").decode("utf-8", "replace").splitlines() if f]
    static = [re.compile(r"^" + re.escape(p).replace(r"\*\*", ".*").replace(r"\*", "[^/]*") + r"$") for p in STATIC_IGNORES]
    costs = []
    for f in files:
        if any(r.match(f) for r in static):
            continue
        try:
            size = len(git("show", f"HEAD:{f}"))
        except subprocess.CalledProcessError:
            continue
        diff = len(git("diff", args.base, "HEAD", "--", f))
        costs.append((tier(f), size + diff, f))

    costs.sort()
    code = [c for c in costs if c[0] == 0]
    code_bytes = sum(c[1] for c in code)
    if code_bytes > args.budget:
        # Application code alone does not fit. Dropping some of it would let the review say READY
        # without having read the main changes, so refuse loudly instead.
        print(
            f"ERROR: this MR is too large for the automatic review: application code alone is "
            f"{code_bytes // 1000}KB ({len(code)} files), the model fits {args.budget // 1000}KB. "
            f"Split the MR into smaller ones, or raise CI variable AI_REVIEW_BUDGET_BYTES if you use a "
            f"larger-context model (LLM_MODEL).",
            file=sys.stderr,
        )
        sys.exit(3)

    used, dropped, kept = 0, [], 0
    for tier_no, cost, f in costs:
        # tier 0 (application code) is always kept; tests/scripts/docs/snapshots fill what is left.
        if tier_no == 0 or used + cost <= args.budget:
            used += cost
            kept += 1
        else:
            dropped.append((cost, f))

    print(
        f"ai-review budget {args.budget}B: reviewing {kept}/{len(costs)} files ({used}B); "
        f"skipped {len(dropped)} test/doc/snapshot files",
        file=sys.stderr,
    )
    for cost, f in sorted(dropped, reverse=True):
        print(f"  skipped {cost:>8}B  {f}", file=sys.stderr)

    print(json.dumps(STATIC_IGNORES + [glob_escape(f) for _, f in dropped], ensure_ascii=False))


if __name__ == "__main__":
    main()
