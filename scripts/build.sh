#!/usr/bin/env bash
# Command. Build one project (or all) with the pinned Node, reproducibly.
# Usage: scripts/build.sh <id|all> [outDir]
#   id: hub | <app> | noskill:<app>. outDir: where the build goes (default docs/<id>; hub: docs; noskill:<app>: docs/noskill/<app>).
#   `all`: outDir is the docs root (default docs); builds every project except those named in BUILD_SKIP (space separated, e.g. BUILD_SKIP=voxel).
# Env: NODE_HEAP_MB (node --max-old-space-size; default 8192 for voxel only, measured: see VOXEL_HEAP_MB below; unset = node's default for the others),
#      SOURCE_DATE_EPOCH (build date stamped into builds; default = commit time of HEAD, so one commit gives one build), BUILD_JOBS (parallel builds for `all`, default 4).
set -euo pipefail
. "$(dirname "$0")/lib.sh"
# Voxel's heap. Measured 2026-12-27 on master (1.6k modules, two 710 kB world workers): 4096 MB aborts (heap out of memory), 6144 MB builds (peak RSS 6.1 GB),
# 8192 MB builds (5.6 GB); the output is byte-identical at 6, 8 and 24 GB. The release script used 24576 before. 8192 leaves ~30% over the measured floor
# and fits a 16 GB machine. If the build aborts with "heap out of memory", raise NODE_HEAP_MB first. Details: agents/reports/repro295.md.
VOXEL_HEAP_MB=8192

# Query. Default output directory of a project id under the docs root (DOCS_ROOT, default docs/).
default_out() {
  local docs="${DOCS_ROOT:-$ROOT/docs}"
  case "$1" in
    hub) echo "$docs" ;;
    noskill:*) echo "$docs/noskill/${1#noskill:}" ;;
    *) echo "$docs/$1" ;;
  esac
}

build_one() {
  local id="$1" out="$2" dir heap flags=(--outDir "$out") log script
  dir="$(app_dir "$id")"
  [ -f "$dir/package.json" ] || die "unknown project '$id' (no $dir/package.json). Known: $(all_ids | tr '\n' ' ')"
  [ -d "$dir/node_modules" ] || die "$id: no node_modules. Run ./setup.sh $id"
  [ "$id" = hub ] || flags+=(--emptyOutDir)  # the hub builds into docs/ next to the apps, so it must never empty it
  # npm appends our flags to the LAST command of the build script. That must be `vite build`; a script that ends in something else (beats) takes OUT_DIR itself.
  script="$(grep -o '"build": *"[^"]*"' "$dir/package.json" | head -1)"
  case "$script" in
    *"vite build\"") ;;
    *OUT_DIR*) flags=() ;;
    *) die "$id: its build script ($script) neither ends in 'vite build' nor reads OUT_DIR, so scripts/build.sh cannot choose the output folder" ;;
  esac
  heap="${NODE_HEAP_MB:-}"; [ "$id" = voxel ] && heap="${NODE_HEAP_MB:-$VOXEL_HEAP_MB}"
  [ -z "$heap" ] || export NODE_OPTIONS="--max-old-space-size=$heap"
  export OUT_DIR="$out"  # apps whose build script post-processes the output (beats) read it
  export SOURCE_DATE_EPOCH="${SOURCE_DATE_EPOCH:-$(git -C "$ROOT" log -1 --format=%ct)}"
  mkdir -p "$ROOT/agents/.scratchpad/logs"; log="$ROOT/agents/.scratchpad/logs/build_${id//:/_}.log"
  echo "[$id] building into $out (heap ${heap:-default} MB, SOURCE_DATE_EPOCH=$SOURCE_DATE_EPOCH, log $log)"
  command -v /usr/bin/time >/dev/null || die "/usr/bin/time missing (apt package 'time'; ./setup.sh installs it)"
  (cd "$dir" && /usr/bin/time -f "[$id] %E elapsed, peak memory %M KB" npm run build -- "${flags[@]}") 2>&1 | tee "$log"
  [ "${PIPESTATUS[0]}" = 0 ] || die "$id: build failed (see $log)"
}

main() {
  use_node
  [ $# -ge 1 ] || die "usage: build.sh <id|all> [outDir]"
  local id="$1" out
  if [ "$id" = all ]; then
    export DOCS_ROOT="$(realpath -m "${2:-$ROOT/docs}")"
    local ids=()
    for one in $(all_ids); do case " ${BUILD_SKIP:-} " in *" $one "*) echo "[$one] skipped (BUILD_SKIP)";; *) ids+=("$one");; esac; done
    printf '%s\n' "${ids[@]}" | xargs -P "${BUILD_JOBS:-4}" -I{} bash "$ROOT/scripts/build.sh" {} || die "one or more builds failed (logs: agents/.scratchpad/logs/build_*.log)"
    python3 "$ROOT/scripts/noskill_index.py" "$DOCS_ROOT"  # the hub links every no-style build it finds in noskill/apps.json
    return
  fi
  out="${2:-$(default_out "$id")}"
  out="$(realpath -m "$out")"
  build_one "$id" "$out"
}
main "$@"
