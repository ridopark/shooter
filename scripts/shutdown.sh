#!/usr/bin/env bash
set -euo pipefail

echo "=== Shooter: Shutting down services ==="

if tmux has-session -t shooter-server 2>/dev/null; then
  tmux kill-session -t shooter-server
  echo "  shooter-server: stopped"
else
  echo "  shooter-server: not running"
fi

if tmux has-session -t shooter-web 2>/dev/null; then
  tmux kill-session -t shooter-web
  echo "  shooter-web:    stopped"
else
  echo "  shooter-web:    not running"
fi

for port in 8083 3003; do
  pid=$(lsof -ti ":$port" 2>/dev/null || true)
  if [ -n "$pid" ]; then
    echo "  Killing straggler on port $port (PID $pid)"
    kill "$pid" 2>/dev/null || true
  fi
done

echo "Done."
