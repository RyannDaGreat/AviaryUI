#!/usr/bin/env bash
# Command. Run one command while holding one of a fixed number of browser slots, so parallel jobs never start more Chromiums than the machine holds.
# Usage: [BROWSER_SLOTS=n] [SLOT_POOL=name] [RUN_TIMEOUT=seconds] bash scripts/browser/slot.sh node my_check.cjs args...
# A headless Chromium with software WebGL takes about 1-4 GB and several cores, so the default is one slot per 5 cores.
# SLOT_POOL names a separate set of slots (the release smoke test uses one so it never queues behind other jobs); RUN_TIMEOUT limits only the run, not the wait.
set -uo pipefail
SLOTS="${BROWSER_SLOTS:-$(( $(nproc) / 5 > 0 ? $(nproc) / 5 : 1 ))}"
POOL="${SLOT_POOL:-slot}"
DIR="$(cd "$(dirname "$0")" && pwd)/.slots"
mkdir -p "$DIR"
while true; do
  for i in $(seq 1 "$SLOTS"); do
    exec 9>"$DIR/$POOL$i"
    if flock -n 9; then
      echo "[browser_slot] $POOL $i/$SLOTS: $*" >&2
      if [ -n "${RUN_TIMEOUT:-}" ]; then timeout "$RUN_TIMEOUT" "$@"; else "$@"; fi
      status=$?
      flock -u 9
      exit $status
    fi
  done
  echo "[browser_slot] all $SLOTS $POOL slots busy; waiting" >&2
  sleep 5
done
