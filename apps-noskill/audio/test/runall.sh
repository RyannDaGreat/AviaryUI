#!/bin/sh
# Runs every e2e script against APP_URL (default http://localhost:49600/)
. ./env.sh
for t in e2e1 e2e2 e2e3 e2e4 e2e5 e2e6 e2e7; do
  echo "=== $t"
  node test/$t.mjs 2>&1 | grep -E "FAIL|ALL OK|FAILED|TEST ERROR" 
done
