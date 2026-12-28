#!/usr/bin/env bash
# Command. Capture the hub's landing-page thumbnails (docs/previews/) for built apps with headless Chrome.
# Usage: scripts/previews.sh [app ...]    (default: every app; see hub/scripts/previews.mjs for the per-app steps in hub/scripts/preview-steps.json)
set -euo pipefail
. "$(dirname "$0")/lib.sh"
use_node
[ -d "$ROOT/scripts/browser/node_modules/puppeteer" ] || die "no puppeteer. Run ./setup.sh"
cd "$ROOT/scripts/browser"
RUN_TIMEOUT="${RUN_TIMEOUT:-900}" bash slot.sh node "$ROOT/hub/scripts/previews.mjs" "$@"
