#!/usr/bin/env bash
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
cd "$ROOT"

echo "=== Shooter: Starting services ==="

if [ -f "$ROOT/.env" ]; then
  set -a
  source "$ROOT/.env"
  set +a
  echo "Loaded .env"
fi

for port in 8083 3003; do
  pid=$(lsof -ti ":$port" 2>/dev/null || true)
  if [ -n "$pid" ]; then
    echo "Killing process on port $port (PID $pid)"
    kill "$pid" 2>/dev/null || true
    sleep 1
  fi
done

echo "Building backend..."
cd backend && go build -o bin/shooter-server ./cmd/shooter-server
cd "$ROOT"

if tmux has-session -t shooter-server 2>/dev/null; then
  tmux kill-session -t shooter-server
fi
tmux new-session -d -s shooter-server \
  "cd $ROOT/backend && PORT=8083 DISCORD_WEBHOOK_URL=${DISCORD_WEBHOOK_URL:-} ./bin/shooter-server 2>&1 | tee $ROOT/logs/shooter-server.log"
echo "shooter-server started in tmux"

if tmux has-session -t shooter-web 2>/dev/null; then
  tmux kill-session -t shooter-web
fi
tmux new-session -d -s shooter-web \
  "cd $ROOT/apps/web && PORT=3003 BACKEND_URL=http://localhost:8083 NEXT_PUBLIC_BACKEND_URL=http://localhost:8083 npm run dev 2>&1 | tee $ROOT/logs/shooter-web.log"
echo "shooter-web started in tmux"

sleep 2
echo ""
echo "=== Services ==="
tmux has-session -t shooter-server 2>/dev/null && echo "  shooter-server: running" || echo "  shooter-server: NOT running"
tmux has-session -t shooter-web 2>/dev/null && echo "  shooter-web:    running" || echo "  shooter-web:    NOT running"
echo ""
echo "Backend:  http://localhost:8083"
echo "Frontend: http://localhost:3003"
echo ""
echo "Logs: tail -f logs/shooter-server.log"
echo "      tail -f logs/shooter-web.log"
