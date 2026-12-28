#!/bin/sh
# Runs every e2e script against $PCAD_URL (default dev server). Example:
#   PCAD_URL=http://127.0.0.1:49640/apps/penguin-cad/ sh tests/e2e/run-all.sh
for t in final flow flow2 flow3 tools sketches demos; do
  echo "=== $t"
  node tests/e2e/$t.mjs 2>&1 | grep -E "PASS|FAIL|checks passed|Error|\[warn\]|\[error\]|\[pageerror\]" | grep -v "^PASS" 
done
