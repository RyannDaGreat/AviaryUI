#!/bin/sh
cd "$(dirname "$0")/.." || exit 1
cat tests/art-parts/*.js > src/lib/art.js
