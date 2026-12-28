#!/usr/bin/env bash
# Command. Load Voxel demos in headless Chrome one by one (two at a time), log console errors, worker events and heap, and fail when a log shows a crash or error.
# Usage: scripts/probe.sh <docsDir> <demo> [demo ...]     Logs: agents/.scratchpad/logs/probe/<demo>.log. Env: PROBE_SECONDS per demo (default 80), SLOT_POOL.
# Failure patterns (from the release procedure): ERROR:, crashed, pageerror, TypeError, Cannot find.
set -euo pipefail
. "$(dirname "$0")/lib.sh"
use_node
docs="$(realpath "${1:?usage: probe.sh <docsDir> <demo>...}")"; shift
[ $# -ge 1 ] || die "usage: probe.sh <docsDir> <demo>..."
[ -f "$docs/voxel/index.html" ] || die "$docs/voxel/index.html missing"
logs="$ROOT/agents/.scratchpad/logs/probe"; mkdir -p "$logs"
port="$(free_port)"
python3 -m http.server "$port" --bind 127.0.0.1 -d "$docs" >"$logs/server.log" 2>&1 &
server=$!; trap 'kill $server' EXIT; sleep 1
run() { (cd "$ROOT/scripts/browser" && RUN_TIMEOUT=600 bash slot.sh node probe_demo.cjs "http://127.0.0.1:$port/voxel/" "$1" "${PROBE_SECONDS:-80}") 2>&1 | tee "$logs/$1.log" >/dev/null; }
while [ $# -gt 0 ]; do
  run "$1" & shift
  if [ $# -gt 0 ]; then run "$1" & shift; fi
  wait
done
if grep -lE 'ERROR:|crashed|pageerror|TypeError|Cannot find' "$logs"/*.log; then die "probe found errors in the logs above"; fi
echo "probe ok"
