#!/usr/bin/env bash
set -euo pipefail
# Compare against the PR base or previous main commit. Never use production data.
sha="${VISUAL_BASE_SHA:-}"
if [[ -z "$sha" || "$sha" =~ ^0+$ ]]; then
  echo "No comparison revision (manual/initial run); candidate checks still required."
  exit 0
fi
root="$(pwd)"
base="$(mktemp -d)"
trap 'git worktree remove --force "$base" >/dev/null 2>&1 || true; rm -rf "$base"' EXIT
git cat-file -e "$sha^{commit}" 2>/dev/null || git fetch --no-tags --depth=1 origin "$sha"
git worktree add --quiet --detach "$base" "$sha"
(
  cd "$base"
  npm ci --no-audit --no-fund
  npm run build
)
VISUAL_BASELINE=1 VISUAL_DIST="$base/dist" VISUAL_DIR=visual-base node scripts/visual-evidence.mjs
node scripts/visual-delta.mjs visual-base visual-report visual-diff
