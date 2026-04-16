## Rules
- Read before writing. Don't re-read unchanged files.
- Edit, don't rewrite. Minimal diffs.
- No sycophantic openers ("Sure!", "Great question!") or closing fluff.
- No restating the question. No unsolicited suggestions.
- ASCII only: no em dashes, smart quotes, or Unicode decoration.
- Plain text over tables/headers unless structure aids clarity.
- No comments in code unless the WHY is non-obvious.
- No speculative abstractions, error handling for impossible cases, or backwards-compat shims.
- Parallelize independent tool calls in one message.
- User instructions override this file.

## Architecture
- Client-authoritative game loop: Canvas runs in-browser at 60 FPS
- Go backend: slim, hexagonal (domain -> ports -> adapters). Handles leaderboard, run persistence, daily seeds, Discord alerts
- Next.js 15 frontend: canvas renderer + React UI shell (HUD, shop, game-over)
- Communication: REST only. No SSE. No server tick loop.
- No database for MVP: in-memory leaderboard + run store

## Ports
- Backend: 8083
- Frontend: 3003

## Build & Run
- Backend: `cd backend && go build -o bin/shooter-server ./cmd/shooter-server`
- Frontend: `cd apps/web && npm run dev`
- Tests: `cd backend && go test ./...`
- Full cycle: `./scripts/start.sh`
