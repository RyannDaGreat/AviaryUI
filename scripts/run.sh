#!/usr/bin/env bash
# Command. Serve the site and print the address another computer can open.
# Usage: scripts/run.sh            serve docs/ (hub + every built app) over http and https (self-signed cert: mic, camera and file pickers need https on a LAN)
#        scripts/run.sh <id>       dev server of one app (hot reload); its port is the one in apps/<id>/package.json
# Env: PORT (http, default 28880), HTTPS_PORT (default 28890), DOCS_DIR (folder to serve, default docs; e.g. build/). Runs in the foreground; stop it with Ctrl-C.
set -euo pipefail
. "$(dirname "$0")/lib.sh"
HTTP_PORT="${PORT:-28880}"  # below the ephemeral range (32768-60999), so no outgoing connection can hold it
HTTPS_PORT="${HTTPS_PORT:-28890}"
SERVE="$(realpath -m "${DOCS_DIR:-$ROOT/docs}")"
CERT_DIR="$ROOT/agents/.scratchpad/cert"  # regenerated when missing

if [ $# -ge 1 ]; then
  use_node
  dir="$(app_dir "$1")"
  [ -d "$dir/node_modules" ] || die "$1: no node_modules. Run ./setup.sh $1"
  port="$(grep -o -- '--port [0-9]*' "$dir/package.json" | head -1 | cut -d' ' -f2)"
  [ -n "$port" ] || die "$1: no '--port N' in the dev script of $dir/package.json"
  echo "dev server (http): http://$(lan_ip):$port/"
  cd "$dir" && exec npm run dev
fi

[ -f "$SERVE/index.html" ] || die "$SERVE has no build (no index.html). Run ./scripts/build.sh all [outDir] first"
mkdir -p "$CERT_DIR"
[ -f "$CERT_DIR/cert.pem" ] || openssl req -x509 -newkey rsa:2048 -nodes -days 3650 -subj "/CN=penguin-suite" -keyout "$CERT_DIR/key.pem" -out "$CERT_DIR/cert.pem"
for port in "$HTTP_PORT" "$HTTPS_PORT"; do
  ! ss -ltn "sport = :$port" | grep -q LISTEN || die "port $port is in use (set PORT / HTTPS_PORT, or stop the other run)"
done
trap 'kill 0' INT TERM EXIT
python3 -m http.server "$HTTP_PORT" --bind 0.0.0.0 -d "$SERVE" &
python3 "$ROOT/agents/serve_https.py" "$SERVE" "$HTTPS_PORT" "$CERT_DIR" &
echo "Penguin Suite (http):  http://$(lan_ip):$HTTP_PORT/"
echo "Penguin Suite (https): https://$(lan_ip):$HTTPS_PORT/   (mic, camera, location, file pickers; accept the certificate warning once)"
wait
