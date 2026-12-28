#!/usr/bin/env bash
# Open every project repo in its own VS Code window. The repos sit next to each other.
# A failure in one repo does not stop the others.
# Usage: bash scripts/open-all-repos.sh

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

if ! command -v code >/dev/null; then
  echo "FAILED: the 'code' command is not in PATH. Install VS Code and add it to PATH."
  exit 1
fi

for name in "${repos[@]}"; do
  dir="$root/$name"
  printf '\n=== %s\n' "$name"

  if [ ! -e "$dir/.git" ]; then
    failed+=("$name")
    echo "FAILED: $name is not cloned at $dir"
    continue
  fi

  # -n: a new window, so one repo does not replace another
  if code -n "$dir"; then
    echo "OK: $name is open"
  else
    failed+=("$name")
    echo "FAILED: $name did not open"
  fi
done

printf '\n'
if [ "${#failed[@]}" -gt 0 ]; then
  echo "Failed repos: ${failed[*]}"
  exit 1
fi
echo "All repos are open."
