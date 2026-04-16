# Architecture

## Overview

Shooter is a web-based vertical-scrolling crowd shooter. The game runs client-authoritatively in the browser on HTML5 Canvas. The backend is slim — it persists runs, serves leaderboards, and pings Discord on milestones. No server tick loop, no SSE.

This is a deliberate departure from ai-tetris, which runs the game on the server. A real-time action shooter doesn't tolerate server round-trip latency, and there's no adversarial AI opponent that needs server-side reasoning.

## Component Map

```
Browser (Next.js 15 + React 19)
  app/                       pages
  components/game-canvas.tsx React shell around the canvas
  lib/engine.ts              60 FPS game loop (update + render)
  lib/types.ts               Player, Bullet, Enemy, Gate
  lib/api.ts                 submitRun, fetchLeaderboard

Backend (Go 1.24, hexagonal)
  cmd/shooter-server/        main: wire store + notifier + router
  internal/domain/           Run, LeaderboardEntry (POJOs)
  internal/ports/            RunStore, Notifier (interfaces)
  internal/app/              Service: SubmitRun, Leaderboard
  internal/adapters/
    http/                    REST handlers (POST /runs, GET /leaderboard, GET /health)
    store/memory.go          in-memory RunStore
    discord/                 Notifier webhook impl
  internal/config/           env loader
  internal/logger/           zerolog init
```

## Data Flow

1. Player loads `/play`. React mounts `<GameCanvas/>`.
2. `GameEngine.start()` attaches pointer listeners, sizes the canvas, begins rAF loop.
3. Each frame: update player position toward pointer, spawn bullets on fire-rate timer, advance enemies, resolve bullet-enemy collisions, cull off-screen entities, emit `GameState` to React for HUD.
4. On game over: client POSTs run summary to `/api/runs` (proxied to `:8083/runs`). Server persists, returns run, fires Discord notification.
5. Leaderboard view fetches `/api/leaderboard?limit=10`.

## Why Client-Authoritative

- **Latency:** 16ms frames can't afford a network round-trip.
- **Cost:** No persistent tick loop means the backend idles between submissions. Single shared server scales to thousands of concurrent players.
- **Simplicity:** The server has a single job: durable storage of run summaries.

Trade-off: scores are trivially forgeable. Fine for MVP, since there's no monetary incentive. If/when we need integrity, we sign + replay runs (client sends input trace, server validates deterministically).

## Frontend Game Loop (engine.ts)

The engine owns:
- Fixed logical canvas size derived from CSS box + devicePixelRatio
- `update(dt)`: player follow-pointer, fire tick, bullet integrate, enemy integrate, collision pass, cleanup
- `render()`: clear, draw bullets, draw enemies, draw player

No ECS yet — flat arrays are fine at MVP scale. Introduce structure only when entity variety grows.

State broadcast to React is throttled implicitly (once per frame). HUD reads score/wave/coins; the canvas itself is the hot path.

## Backend HTTP Surface

| Method | Path | Purpose |
|---|---|---|
| GET | /health | liveness |
| POST | /runs | submit run summary |
| GET | /leaderboard?limit=N | top N by score |

All JSON. CORS wide open in dev (narrow in prod via Caddy).

## Deployment

- Frontend: `npm run build` with `STATIC_EXPORT=1` → Cloudflare Pages via `wrangler pages deploy`.
- Backend: cross-compile to ARM64, scp to OCI free-tier VM, systemd unit manages lifecycle, Caddy proxies :80 → :8083 (or :3003 for the web container).
- CI via GitHub Actions (see `.github/workflows/`).

## What's Intentionally Not Here

- No WebSocket / SSE — polling leaderboard is enough.
- No DB for MVP — in-memory store. Replace with SQLite via a new `RunStore` adapter when we care about persistence across restarts.
- No auth — player name is a free-text string.
- No multiplayer — stays single-player until core loop is tuned.
