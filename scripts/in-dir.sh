#!/usr/bin/env bash
# Run a command inside a sub-folder with repo-relative file paths made relative to it.
# Used by pre-commit hooks: scripts/in-dir.sh frontend npx prettier --write <files...>
set -euo pipefail
dir="$1"; shift
cmd=()
while [[ $# -gt 0 && "$1" != "$dir/"* ]]; do cmd+=("$1"); shift; done
files=()
for f in "$@"; do files+=("${f#"$dir"/}"); done
cd "$dir"
exec "${cmd[@]}" "${files[@]}"
