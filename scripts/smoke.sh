#!/usr/bin/env bash
# Command. Browser smoke test of a built docs/ folder: serve it on a free port, open Voxel's title page and each demo in headless Chrome,
# save screenshots, and fail on any page error. Software WebGL is slow (~1 fps): this finds crashes and blank pages, not performance.
# Usage: scripts/smoke.sh [docsDir] [demo,demo,...]    (defaults: docs/, "crossing"). Screenshots: agents/.scratchpad/smoke/ (or SMOKE_OUT).
# Env: RUN_TIMEOUT seconds for the whole browser run (default 1800), SLOT_POOL (see scripts/browser/slot.sh).
set -euo pipefail
. "$(dirname "$0")/lib.sh"
use_node
docs="$(realpath "${1:-$ROOT/docs}")"; demos="${2:-crossing}"
out="${SMOKE_OUT:-$ROOT/agents/.scratchpad/smoke}"; mkdir -p "$out" "$ROOT/agents/.scratchpad/logs"
[ -f "$docs/voxel/index.html" ] || die "$docs/voxel/index.html missing: build voxel first"
[ -d "$ROOT/scripts/browser/node_modules/puppeteer" ] || die "no puppeteer. Run ./setup.sh"
port="$(free_port)"
python3 -m http.server "$port" --bind 127.0.0.1 -d "$docs" >"$ROOT/agents/.scratchpad/logs/smoke_server.log" 2>&1 &
server=$!
trap 'kill $server' EXIT
sleep 1
echo "smoke: http://127.0.0.1:$port/voxel/ demos=$demos"
cd "$ROOT/scripts/browser"
result="$(RUN_TIMEOUT="${RUN_TIMEOUT:-1800}" bash slot.sh node snap_check.cjs "http://127.0.0.1:$port/voxel/" "$out/shot" "$demos" | tee /dev/stderr)"
! grep -q '^PAGEERROR' <<<"$result" || die "page errors in the smoke run (above)"
echo "smoke ok: screenshots in $out"
