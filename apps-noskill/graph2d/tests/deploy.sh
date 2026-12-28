#!/bin/zsh
# build and copy into the test site (sub-folder deployment)
unset -f node npm npx 2>/dev/null
ROOT="$(cd "$(dirname "$0")/../../.." && pwd)"
. "${NVM_DIR:-$HOME/.nvm}/nvm.sh" && nvm use "$(cat "$ROOT/.nvmrc")" >/dev/null || exit 1  # the Node version of the repo's .nvmrc
cd "$(dirname "$0")/.." || exit 1
npx vite build 2>&1 | grep -E "warn|error|Error|built in"
rm -rf /tmp/pg-site/apps/graph && mkdir -p /tmp/pg-site/apps/graph && cp -r dist/. /tmp/pg-site/apps/graph/
echo deployed
