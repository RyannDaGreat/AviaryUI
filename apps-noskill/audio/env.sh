# Sourced by test/runall.sh (from this folder): puts the Node version of the repo's .nvmrc on PATH through nvm.
unset -f node npm npx 2>/dev/null
. "${NVM_DIR:-$HOME/.nvm}/nvm.sh" && nvm use "$(cat ../../.nvmrc)" >/dev/null || { echo "env.sh: nvm or Node $(cat ../../.nvmrc) missing; run ./setup.sh at the repo root" >&2; return 1; }
