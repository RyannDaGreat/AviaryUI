#!/usr/bin/env bash
# Command. `npm ci` in one project unless its package-lock.json is unchanged since the last install (stamp = sha256 of the lock inside node_modules).
# Usage: scripts/npm_ci.sh <id>     id: hub, <app>, noskill:<app>, or browser (scripts/browser, which installs the pinned Chrome too)
set -euo pipefail
. "$(dirname "$0")/lib.sh"
use_node
id="$1"
if [ "$id" = browser ]; then dir="$ROOT/scripts/browser"; else dir="$(app_dir "$id")"; fi
[ -f "$dir/package-lock.json" ] || die "$id: no package-lock.json in $dir (npm ci needs one)"
want="$(sha256sum "$dir/package-lock.json" | cut -d' ' -f1)"
stamp="$dir/node_modules/.lock-sha256"
if [ -f "$stamp" ] && [ "$(cat "$stamp")" = "$want" ]; then echo "[$id] up to date"; exit 0; fi
echo "[$id] npm ci"
(cd "$dir" && npm ci --no-audit --no-fund --loglevel=error)
echo "$want" > "$stamp"
echo "[$id] done"
