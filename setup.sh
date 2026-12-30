#!/usr/bin/env bash
# Command. One-time (and repeatable) setup of a fresh clone: apt packages, nvm + the pinned Node, Python deps, `npm ci` in every project, Chrome for the browser checks.
# Usage: ./setup.sh [id ...]      ids: hub, <app>, noskill:<app> (default: all 57 projects plus the browser tools). Example: ./setup.sh hub arcade
# Idempotent: a project whose package-lock.json is unchanged since its last install is skipped. Env: SETUP_JOBS (parallel installs, default 4), SKIP_APT=1, SKIP_BROWSER=1.
# After a container restart (the apt packages are lost, node_modules and ~/.nvm are not; scripts/build.sh needs `time`): SKIP_BROWSER=1 ./setup.sh voxel
# Writes outside the repo: apt packages, ~/.nvm (nvm + Node). Everything else stays in the repo (node_modules/, git-ignored).
set -euo pipefail
. "$(dirname "$0")/scripts/lib.sh"
cd "$ROOT"

# Why each package: build/test tools (rsync pigz time curl git), serving (openssl iproute2 python3-pip), Chrome's shared libraries (the rest, as listed by Puppeteer's troubleshooting guide).
APT_PACKAGES=(rsync pigz time curl git openssl iproute2 python3-pip util-linux ca-certificates fonts-liberation
  libnss3 libnspr4 libatk1.0-0 libatk-bridge2.0-0 libcups2 libdrm2 libxkbcommon0 libxcomposite1 libxdamage1 libxfixes3
  libxrandr2 libgbm1 libpango-1.0-0 libcairo2 libx11-xcb1 libxshmfence1)
if apt-cache show libasound2t64 >/dev/null 2>&1; then APT_PACKAGES+=(libasound2t64); else APT_PACKAGES+=(libasound2); fi  # renamed in Ubuntu 24.04

install_apt() {
  local missing=() sudo=""
  for package in "${APT_PACKAGES[@]}"; do dpkg -s "$package" >/dev/null 2>&1 || missing+=("$package"); done
  [ ${#missing[@]} -eq 0 ] && { echo "apt: all packages present"; return; }
  command -v apt-get >/dev/null || die "apt-get not found; install by hand: ${missing[*]}"
  [ "$(id -u)" = 0 ] || { command -v sudo >/dev/null || die "need root or sudo to install: ${missing[*]}"; sudo=sudo; }
  $sudo apt-get update
  $sudo apt-get install -y "${missing[@]}"
  echo "apt: installed ${missing[*]}"
}

install_node() {
  local nvm_dir="${NVM_DIR:-$HOME/.nvm}"
  if ! node_is_pinned; then  # a Node that already is the pinned version (CI's setup-node, a container image) needs no nvm
    if [ ! -s "$nvm_dir/nvm.sh" ]; then
      echo "installing nvm $NVM_INSTALL_VERSION into $nvm_dir"
      curl -fsSL "https://raw.githubusercontent.com/nvm-sh/nvm/$NVM_INSTALL_VERSION/install.sh" | PROFILE=/dev/null NVM_DIR="$nvm_dir" bash
    fi
    unset -f node npm npx 2>/dev/null || true
    # shellcheck disable=SC1091
    . "$nvm_dir/nvm.sh"
    nvm install "$(cat "$ROOT/.nvmrc")"
  fi
  use_node
  echo "node $(node -v), npm $(npm -v)"
  want_npm="$(node -p "require('$ROOT/package.json').engines.npm")"
  [ "$(npm -v)" = "$want_npm" ] || die "npm $(npm -v) came with Node $(node -v), package.json engines wants npm $want_npm; update both together"
}

[ "${SKIP_APT:-}" = 1 ] || install_apt
install_node
python3 -m pip install -q -r scripts/requirements.txt || die "pip install failed (scripts/requirements.txt: the pinned Python packages)"

ids=("$@"); [ ${#ids[@]} -gt 0 ] || mapfile -t ids < <(all_ids)
case " ${ids[*]} " in *" transcribe "*|*" noskill:transcribe "*) bash scripts/fetch_models.sh ;; esac  # Whisper weights (not in the public repo; checked by hash)
[ "${SKIP_BROWSER:-}" = 1 ] || ids+=(browser)
printf '%s\n' "${ids[@]}" | xargs -P "${SETUP_JOBS:-4}" -I{} bash "$ROOT/scripts/npm_ci.sh" {}
echo "setup done: ${#ids[@]} installs (57 projects and the browser tools)"
