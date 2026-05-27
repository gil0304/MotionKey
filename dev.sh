#!/usr/bin/env bash
#
# Start the full dev stack in one shell:
#   - Postgres (via docker compose)
#   - Next.js dev server  (http://localhost:3000)
#   - WebSocket bridge    (ws://localhost:4001)
#
# Ctrl+C stops everything in the process group.
# Set WS_DEBUG=1 for verbose WS bridge logs.

set -euo pipefail

cd "$(dirname "$0")"

# Kill any stale Next.js / WS bridge from a previous run so this script is
# safely re-runnable as a restart. Postgres is left alone (idempotent).
stop_port() {
  local port="$1" name="$2"
  local pids
  pids=$(lsof -ti:"$port" 2>/dev/null || true)
  if [ -n "$pids" ]; then
    echo "[dev] stopping previous $name on :$port (pids: $pids)"
    kill $pids 2>/dev/null || true
    # Give them a moment to release the port; SIGKILL if still hanging.
    sleep 1
    pids=$(lsof -ti:"$port" 2>/dev/null || true)
    [ -n "$pids" ] && kill -9 $pids 2>/dev/null || true
  fi
}
stop_port 3000 "Next.js dev"
stop_port 4001 "WebSocket bridge"

# Bail out early if Docker Desktop is wedged — otherwise `docker compose`
# will hang forever with no output and look identical to "still booting".
# Mac sleep/wake commonly leaves the daemon socket present but unresponsive.
if ! docker version --format '{{.Server.Version}}' >/dev/null 2>&1; then
  echo "[dev] ✗ Docker daemon not responding."
  echo "      → Quit and reopen Docker Desktop:"
  echo "         osascript -e 'quit app \"Docker\"' && sleep 3 && open -a Docker"
  echo "      Then re-run ./dev.sh"
  exit 1
fi

echo "[dev] Postgres: docker compose up -d"
docker compose up -d >/dev/null

echo "[dev] waiting for Postgres healthcheck..."
until [ "$(docker inspect -f '{{.State.Health.Status}}' motionkey-postgres 2>/dev/null || true)" = "healthy" ]; do
  sleep 1
done
echo "[dev] Postgres healthy"

if [ ! -d node_modules ]; then
  echo "[dev] pnpm install"
  pnpm install
fi

# If ngrok is running locally, sync its current https tunnel URL into
# apps/demo/.env's APP_BASE_URL. The free-tier URL changes every restart,
# so this keeps the QR / iOS app pointing at the right place. Safe to skip
# when ngrok isn't running (e.g. simulator-only flow).
sync_ngrok_url() {
  local env_file="apps/demo/.env"
  [ -f "$env_file" ] || return 0
  local url
  url=$(curl -s --max-time 2 http://localhost:4040/api/tunnels 2>/dev/null \
    | python3 -c "
import sys, json
try:
  data = json.load(sys.stdin)
  for t in data.get('tunnels', []):
    pu = t.get('public_url', '')
    if pu.startswith('https://'):
      print(pu)
      break
except Exception:
  pass
" 2>/dev/null) || true
  if [ -z "$url" ]; then
    echo "[dev] ngrok web API (:4040) not responding — leaving APP_BASE_URL as-is"
    return 0
  fi
  local current
  current=$(grep -E '^APP_BASE_URL=' "$env_file" | sed 's/^APP_BASE_URL=//;s/^"//;s/"$//')
  if [ "$current" = "$url" ]; then
    echo "[dev] ngrok URL unchanged: $url"
    return 0
  fi
  # In-place rewrite of the APP_BASE_URL= line, or append if missing.
  if grep -qE '^APP_BASE_URL=' "$env_file"; then
    sed -i '' "s|^APP_BASE_URL=.*|APP_BASE_URL=\"$url\"|" "$env_file"
  else
    echo "APP_BASE_URL=\"$url\"" >> "$env_file"
  fi
  echo "[dev] ngrok URL synced into $env_file"
  echo "      was: $current"
  echo "      now: $url"
}
sync_ngrok_url

cd apps/demo

if [ ! -d node_modules/.prisma ]; then
  echo "[dev] prisma generate"
  npx prisma generate >/dev/null
fi

CLEANED=0
cleanup() {
  [ "$CLEANED" = "1" ] && return
  CLEANED=1
  echo ""
  echo "[dev] stopping..."
  [ -n "${NEXT_PID:-}" ] && kill "$NEXT_PID" 2>/dev/null || true
  [ -n "${WS_PID:-}" ]   && kill "$WS_PID"   2>/dev/null || true
}
trap cleanup EXIT INT TERM

echo "[dev] starting Next.js -> http://localhost:3000"
pnpm run dev &
NEXT_PID=$!

echo "[dev] starting WebSocket bridge -> ws://localhost:4001"
pnpm run ws &
WS_PID=$!

# Block until either child dies (or the user Ctrl+Cs, which the trap handles).
# `wait -n` would be ideal but is bash 4.3+ — macOS ships bash 3.2, so poll.
while kill -0 "$NEXT_PID" 2>/dev/null && kill -0 "$WS_PID" 2>/dev/null; do
  sleep 1
done
