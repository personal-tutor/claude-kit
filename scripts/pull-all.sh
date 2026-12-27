#!/usr/bin/env bash
# Switch every project repo to main and pull. The repos sit next to each other.
# A failure in one repo does not stop the others.
# Usage: bash scripts/pull-all.sh

root="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
failed=()

# Keep in sync with the repo table in CLAUDE.md
repos=(
  claude-kit
  personal-ai-tutor-backend
  personal-ai-tutor-frontend
  personal-ai-tutor-infrastructure
  .github
)

for name in "${repos[@]}"; do
  dir="$root/$name"
  printf '\n=== %s\n' "$name"

  if [ ! -e "$dir/.git" ]; then
    failed+=("$name")
    echo "FAILED: $name is not cloned at $dir"
    continue
  fi

  changes="$(git -C "$dir" status --porcelain)"
  if [ -n "$changes" ]; then
    printf 'Uncommitted changes:\n%s\n' "$changes"
  fi

  if git -C "$dir" switch main && git -C "$dir" pull --ff-only; then
    echo "OK: $name"
  else
    failed+=("$name")
    echo "FAILED: $name"
  fi
done

printf '\n'
if [ "${#failed[@]}" -gt 0 ]; then
  echo "Failed repos: ${failed[*]}"
  exit 1
fi
echo "All repos are up to date."
