#!/usr/bin/env bash
# Command (sourced, never run). Shared helpers of scripts/*.sh and setup.sh: repo root, the pinned Node, errors.
# Everything is relative to the repo root, so the repo works from any folder on any computer.
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
NVM_INSTALL_VERSION=v0.40.3  # nvm itself, pinned so setup.sh is repeatable

die() { echo "ERROR: $*" >&2; exit 1; }

# Query. Succeeds when the node on PATH is exactly the version in .nvmrc.
node_is_pinned() { command -v node >/dev/null && [ "$(node -v | tr -d 'v')" = "$(tr -d 'v \n' < "$ROOT/.nvmrc")" ]; }

# Command. Put the Node version of .nvmrc on PATH, or stop with the exact fix. Never falls back to another version.
use_node() {
  unset -f node npm npx 2>/dev/null || true  # an interactive shell may export lazy-loading wrappers
  local want have nvm_sh="${NVM_DIR:-$HOME/.nvm}/nvm.sh"
  want="$(tr -d 'v \n' < "$ROOT/.nvmrc")"
  have="$(command -v node >/dev/null && node -v | tr -d 'v' || true)"
  if [ "$have" != "$want" ] && [ -s "$nvm_sh" ]; then
    # shellcheck disable=SC1090
    . "$nvm_sh"
    nvm use "$want" >/dev/null || die "Node $want is not installed in nvm. Run ./setup.sh (or: nvm install $want)"
    have="$(node -v | tr -d 'v')"
  fi
  [ "$have" = "$want" ] || die "Node $want is required (.nvmrc), found '${have:-none}'. Run ./setup.sh (installs nvm and Node $want)"
}

# Query. App directory for an id: "hub" -> hub, "noskill:audio" -> apps-noskill/audio, "voxel" -> apps/voxel.
app_dir() {
  case "$1" in
    hub) echo "$ROOT/hub" ;;
    noskill:*) echo "$ROOT/apps-noskill/${1#noskill:}" ;;
    *) echo "$ROOT/apps/$1" ;;
  esac
}

# Query. Every buildable project id: hub, every apps/<id>, every noskill:<id>.
all_ids() {
  echo hub
  for dir in "$ROOT"/apps/*/; do basename "$dir"; done
  for dir in "$ROOT"/apps-noskill/*/; do echo "noskill:$(basename "$dir")"; done
}
# Query. A random unused TCP port in the high range (checked with ss; racy only if another process grabs it in the next second).
free_port() {
  local port
  for _ in $(seq 1 50); do
    port=$(shuf -i 40000-48000 -n 1)
    ss -ltn "sport = :$port" | grep -q LISTEN || { echo "$port"; return; }
  done
  die "no free port found in 40000-48000"
}

# Query. First LAN address of this machine (what another computer must use), as printed by hostname -I.
lan_ip() { hostname -I | awk '{print $1}'; }

# Query. Peak and time are reported by build.sh through this: runs a command under GNU time and prints "elapsed, peak RSS".
timed() { /usr/bin/time -f "[time] %E elapsed, peak memory %M KB" "$@"; }
