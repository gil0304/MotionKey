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

cleanup() {
  echo ""
  echo "[dev] stopping..."
  kill 0 2>/dev/null || true
}
trap cleanup EXIT INT TERM

echo "[dev] starting Next.js -> http://localhost:3000"
npm run dev &

echo "[dev] starting WebSocket bridge -> ws://localhost:4001"
npm run ws &

# Exit when either child exits; trap will clean the rest up.
wait -n
