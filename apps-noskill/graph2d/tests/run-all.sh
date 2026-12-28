#!/bin/zsh
# Runs every browser test against the deployed build (one browser at a time).
unset -f node npm npx 2>/dev/null
ROOT="$(cd "$(dirname "$0")/../../.." && pwd)"
. "${NVM_DIR:-$HOME/.nvm}/nvm.sh" && nvm use "$(cat "$ROOT/.nvmrc")" >/dev/null || exit 1  # the Node version of the repo's .nvmrc
cd "$(dirname "$0")/.." || exit 1
fail=0
for t in t0-smoke t1-demos t2-interact t3-canvas t4-files t5-ui t6-perf t7-typed t8-layouts; do
  echo "=== $t"
  timeout 280 node tests/$t.mjs 2>&1 | grep -E "FAIL|passed|Error|error:" | head -12
  [ ${pipestatus[1]} -ne 0 ] && fail=1
done
echo "all done, fail=$fail"
