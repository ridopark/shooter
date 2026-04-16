# Shooter

A web-based vertical-scrolling crowd shooter. The honest version of what those misleading mobile game ads actually promise: drag to move, auto-fire, descending zombies, paired multiplier gates, shootable barrels, bosses with HP numbers, coin-based meta progression. Instant play, no install, no paywall.

## Features

**Gameplay**
- Perspective road that narrows toward the horizon; bullet tracers follow the lane contour
- Top-down soldier auto-fires at zombies descending from the horizon
- Paired gates spanning the full road: positive (blue) grants companions + higher fire rate, negative (red) costs allies or HP
- Bullets pass through gates and bump their value +1 per hit, so you can shoot a red gate up past zero before steering through it
- Red explosive barrels with area-of-effect damage, chaining to nearby barrels, with screen shake
- Bosses every ~30 seconds with a floating HP number that counts down per shot; bigger sprite, bigger reward, bigger penalty if they reach the bottom
- Wave progression keyed off kill milestones; enemy spawn rate and speed scale per wave; every fifth spawn is a three-wide line formation

**Meta progression**
- Coins earned per run accumulate server-side per player id
- Four upgrade tiers: damage, fire rate, max HP, starting allies; cost doubles each tier
- Stats seed at run start from the player's purchased upgrades

**Presentation**
- Pre-rendered CC0 sprites (Kenney top-down shooter pack) with a drop-in manifest pipeline for swapping in higher-quality 3D renders
- Procedural volumetric fallback renderer if assets are missing
- Web Audio API chiptune loop + SFX (shoot, hit, kill, gate, damage, boss, game over) synthesized at runtime, no audio files
- Mobile-friendly: safe-area insets, fullscreen toggle, touch-action lockdown on the canvas, compact HUD that never wraps

**Infrastructure**
- Client-authoritative 60 FPS canvas loop; the backend only persists runs, serves leaderboards, and pings Discord on submissions (no server tick loop, no SSE)
- Hexagonal Go backend with in-memory run and player stores; swap adapters for durable persistence when needed
- Go tests cover store ordering, service behaviour, and the full upgrade purchase flow

## Tech Stack

| Layer | Technology |
|---|---|
| Frontend | Next.js 15, React 19, TypeScript, Tailwind CSS 4, HTML5 Canvas |
| Backend | Go 1.24, hexagonal architecture, REST only |
| Audio | Web Audio API (oscillators + noise, no files) |
| Art | Kenney Top-down Shooter (CC0), via `public/sprites/manifest.json` |
| Hosting target | Cloudflare Pages (frontend), OCI Free Tier ARM64 (backend) |
| Notifications | Discord webhooks (optional) |

## Quick Start

```bash
# Prerequisites: Go 1.24+, Node 22+, tmux, Python 3 (only if regenerating sprites)

git clone <repo>
cd shooter
cp .env.example .env      # optional: set DISCORD_WEBHOOK_URL

# Start both services in tmux sessions
./scripts/start.sh

# Or run separately
make dev-backend          # Go server on :8083
make dev-frontend         # Next.js on :3003

# Tests
make test                 # Go tests (TypeScript test runner not yet wired up)
```

Open `http://localhost:3003` to play. The landing page has a name field, a Play button, the upgrade shop, and the top-10 leaderboard.

## Controls

| Action | Input |
|---|---|
| Move | Drag anywhere on the canvas (mouse or touch) |
| Fire | Auto |
| Pick gate | Steer into the side you want |
| Mute / Fullscreen | Top-right HUD buttons |

## Project Structure

```
shooter/
├── apps/web/                     Next.js 15 frontend
│   ├── app/                      Pages (landing, /play)
│   ├── components/               HUD, game-over modal, leaderboard, upgrade shop, player-name input
│   ├── lib/
│   │   ├── engine.ts             Canvas game loop, entities, perspective projection
│   │   ├── assets.ts             Sprite atlas loader (manifest or procedural fallback)
│   │   ├── sprite.ts             SpriteAtlas class
│   │   ├── audio.ts              Web Audio engine (music + SFX)
│   │   ├── api.ts                Backend client
│   │   ├── player.ts             Player id generation + localStorage
│   │   └── types.ts              Shared entity types
│   └── public/sprites/           Sprite strips + manifest.json
├── backend/                      Go backend
│   ├── cmd/shooter-server/       Entry point
│   └── internal/
│       ├── domain/               Run, Player, Upgrades, cost math
│       ├── ports/                RunStore, PlayerStore, Notifier interfaces
│       ├── app/                  Service: submit run, leaderboard, buy upgrade
│       └── adapters/
│           ├── http/             REST routes
│           ├── store/            In-memory run + player stores
│           └── discord/          Webhook notifier
├── deployments/                  Dockerfile, Dockerfile.web, compose, Caddyfile, systemd unit
├── scripts/                      start.sh / shutdown.sh (tmux)
├── docs/                         ARCHITECTURE.md, implementation-plan.md
├── .claude/                      Agents + dev-start skill (copied from ai-tetris)
└── Makefile, CLAUDE.md
```

## Backend API

All JSON, CORS wide open (narrow in prod behind a reverse proxy).

| Method | Path | Purpose |
|---|---|---|
| GET | `/health` | liveness |
| POST | `/runs` | submit a run; credits coins to the player id |
| GET | `/leaderboard?limit=N` | top N runs by score |
| GET | `/player/{id}` | player coin balance + upgrade tiers |
| POST | `/player/{id}/buy` | `{ "upgrade": "damage\|fireRate\|maxHp\|startAllies" }` |

## Sprite Pipeline

`apps/web/lib/assets.ts` checks `/sprites/manifest.json` on first game start:

```json
{
  "zombie":  { "url": "/sprites/zombie.png",  "frameW": 64, "frameH": 64, "frameCount": 4, "fps": 6, "anchorY": 0.5 },
  "soldier": { "url": "/sprites/soldier.png", "frameW": 64, "frameH": 64, "frameCount": 2, "fps": 3, "anchorY": 0.5 }
}
```

- If present, the loader fetches the PNG strips listed in the manifest.
- If absent, the engine generates volumetric procedural sprites to an OffscreenCanvas as placeholders.

The current strips were composed from Kenney's Top-down Shooter pack (CC0). See `apps/web/public/sprites/README.md` for recipes covering Kenney, OpenGameArt, Mixamo + Blender, and AI sprite generators.

## Deployment

Deployment wiring is included but not yet automated.

```bash
# Backend: cross-compile to ARM64, scp, run via systemd
cd backend && CGO_ENABLED=0 GOOS=linux GOARCH=arm64 go build -o shooter-server ./cmd/shooter-server
scp shooter-server ubuntu@<oci-vm>:/opt/shooter/
ssh ubuntu@<oci-vm> "sudo systemctl restart shooter-server"

# Frontend: static export to Cloudflare Pages
cd apps/web && STATIC_EXPORT=1 NEXT_PUBLIC_BACKEND_URL=https://shooter-api.example.com npm run build
npx wrangler pages deploy out/ --project-name=shooter
```

## License

MIT. Sprite assets are CC0 via Kenney.
