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

echo "[dev] Postgres: docker compose up -d"
docker compose up -d >/dev/null

echo "[dev] waiting for Postgres healthcheck..."
until [ "$(docker inspect -f '{{.State.Health.Status}}' motionkey-postgres 2>/dev/null || true)" = "healthy" ]; do
  sleep 1
done
echo "[dev] Postgres healthy"

cd motion-key-web

if [ ! -d node_modules ]; then
  echo "[dev] npm install"
  npm install
fi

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
npm run dev &
NEXT_PID=$!

echo "[dev] starting WebSocket bridge -> ws://localhost:4001"
npm run ws &
WS_PID=$!

# Block until either child dies (or the user Ctrl+Cs, which the trap handles).
# `wait -n` would be ideal but is bash 4.3+ — macOS ships bash 3.2, so poll.
while kill -0 "$NEXT_PID" 2>/dev/null && kill -0 "$WS_PID" 2>/dev/null; do
  sleep 1
done
