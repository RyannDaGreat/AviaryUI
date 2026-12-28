#!/bin/sh
# Usage: tools/models/sheet.sh --kinds tent,bag --views 3q,side --out tools/models/out/x.png
unset -f node npm npx 2>/dev/null
ROOT="$(cd "$(dirname "$0")/../../../.." && pwd)"
. "${NVM_DIR:-$HOME/.nvm}/nvm.sh" && nvm use "$(cat "$ROOT/.nvmrc")" >/dev/null || exit 1  # the Node version of the repo's .nvmrc
cd "$(dirname "$0")/../.." || exit 1
node node_modules/vite/bin/vite.js build -c tools/models/vite.config.mjs || exit 1
cp tools/models/index.html tools/models/out/index.html
node tools/models/shoot.mjs "$@"
