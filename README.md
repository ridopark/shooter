# Shooter

A web-based vertical-scrolling crowd shooter — the game those misleading mobile ads *promised*. Instant play, no install, no paywall.

Inspired by the advertised minigames of Mob Control, Last Z, Evony, etc.: drag to move, auto-fire, scroll-down enemy waves, paired multiplier gates, breakable barrels, boss fights, coin-based meta-upgrades.

## Tech Stack

| Layer | Technology |
|---|---|
| Frontend | Next.js 15, React 19, TypeScript, Tailwind CSS 4, HTML5 Canvas |
| Backend | Go 1.24, hexagonal architecture (slim: REST only, no tick loop) |
| Hosting | Cloudflare Pages (frontend), OCI Free Tier ARM64 (backend) |
| CI/CD | GitHub Actions |
| Notifications | Discord webhooks |

## How It Works

- Canvas runs a 60-FPS client-authoritative game loop
- Drag anywhere on screen to move the shooter left/right; auto-fire upward
- Enemy waves descend; pass through multiplier gates; break barrels; kill the boss every 5 waves
- Coins accumulate across runs; spend on permanent upgrades (damage, fire rate, crit, allies, HP)
- Backend persists runs, serves leaderboards, pings Discord on milestones

## Local Development

```bash
# Prerequisites: Go 1.24+, Node.js 22+, tmux

git clone <repo>
cd shooter
cp .env.example .env

# Start both services in tmux
./scripts/start.sh

# Or run separately
make dev-backend    # Go server on :8083
make dev-frontend   # Next.js on :3003

# Tests
make test
```

Open [http://localhost:3003](http://localhost:3003) to play.

## Project Structure

```
shooter/
├── backend/                 Go backend (hexagonal, slim)
│   ├── cmd/shooter-server/  Entry point
│   └── internal/
│       ├── domain/          Run, score, upgrade domain types
│       ├── ports/           Interfaces (RunStore, Notifier)
│       ├── app/             Services (leaderboard, run persistence)
│       └── adapters/        HTTP, Discord, in-memory store
├── apps/web/                Next.js 15 frontend
│   ├── app/                 Pages (landing, /play)
│   ├── components/          React UI (HUD, shop, modals)
│   ├── hooks/               useGameLoop, useDrag, useAudio
│   └── lib/                 Canvas engine, entities, types, API client
├── deployments/             Docker, systemd, Caddyfile
├── scripts/                 Dev server start/stop (tmux)
├── docs/                    Architecture, implementation plan
└── .github/workflows/       CI/CD
```

## Controls

| Action | Input |
|---|---|
| Move | Drag anywhere (mouse or touch) |
| Fire | Auto |
| Pick gate | Steer into the gate you want |

## License

MIT
