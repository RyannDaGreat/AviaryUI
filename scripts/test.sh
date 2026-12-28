#!/usr/bin/env bash
# Command. Run the tests of one app with the pinned Node. Exit code 1 when any test file fails; every failing file is named.
# Usage: scripts/test.sh <app>                  the app's `npm test` if it has one, else (voxel) the core list scripts/voxel_core_tests.txt, else every tests/*.mjs
#        scripts/test.sh <app> --all            every apps/<app>/tests/*.mjs (voxel has ~380; some are known to fail, see HANDOFF)
#        scripts/test.sh <app> tests/a.mjs ...  just these files (paths relative to apps/<app>)
# Browser tests (*.cjs) need a served build and a Chrome: they are not run here; see scripts/smoke.sh. Env: TEST_TIMEOUT seconds per file (default 900).
set -euo pipefail
. "$(dirname "$0")/lib.sh"
use_node
[ $# -ge 1 ] || die "usage: test.sh <app> [--all | files...]"
app="$1"; shift
dir="$(app_dir "$app")"
[ -d "$dir/node_modules" ] || die "$app: no node_modules. Run ./setup.sh $app"
cd "$dir"
if [ $# -eq 0 ] && grep -q '"test"' package.json; then exec npm test; fi

files=("$@")
if [ ${#files[@]} -eq 0 ]; then
  if [ "$app" = voxel ]; then mapfile -t files < <(grep -v '^#' "$ROOT/scripts/voxel_core_tests.txt" | grep .)
  else files=(tests/*.mjs); fi
elif [ "${files[0]}" = --all ]; then files=(tests/*.mjs); fi
[ -e "${files[0]}" ] || die "$app: no tests found (${files[0]})"

failed=()
for file in "${files[@]}"; do
  start=$SECONDS
  if timeout "${TEST_TIMEOUT:-900}" node "$file"; then echo "PASS $file ($((SECONDS - start)) s)"; else echo "FAIL $file (exit $?, $((SECONDS - start)) s)"; failed+=("$file"); fi
done
echo "$((${#files[@]} - ${#failed[@]}))/${#files[@]} passed"
[ ${#failed[@]} -eq 0 ] || { printf 'FAILED: %s\n' "${failed[@]}" >&2; exit 1; }
