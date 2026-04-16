# Implementation Plan

MVP target: a 60-second run feels good. Drag to move, shoot zombies, pick gates, beat a boss, submit to leaderboard.

## Phase 0: Scaffold (done)
- [x] Repo structure mirrors ai-tetris
- [x] Go backend builds and tests pass
- [x] Next.js frontend typechecks
- [x] Canvas game loop renders player + grunts + bullets
- [x] Dev scripts (start.sh/shutdown.sh)
- [x] Copied agents + dev-start skill

## Phase 1: Core loop
Goal: a 60-second run with variety.

- [ ] **Player model** — HP bar, damage flash, iframes on hit
- [ ] **Enemy variety** — grunt (fast, 1 HP), runner (faster, chases player), tank (slow, 5 HP)
- [ ] **Wave pacing** — formations (line, V, column), wave timer, between-wave lull
- [ ] **Collisions** — enemy touches player → damage; enemy exits bottom → damage
- [ ] **Bullets** — fire rate, damage numbers, visual polish (tracers)
- [ ] **Game over flow** — modal, score display, restart button

## Phase 2: Gates
The signature mechanic.

- [ ] **Gate entities** — two side-by-side rectangles spanning the lane, labeled with effect
- [ ] **Effect types** — `+N damage`, `xN fire rate`, `+N allies`, `-N HP` (debuff, red)
- [ ] **Selection** — colliding with a gate applies its effect; no consumable pickup
- [ ] **Spawn pattern** — one paired gate every ~8 seconds, effects scale with wave

## Phase 3: Obstacles
- [ ] **Barrels** — static, explode in AoE when shot, chain-damage enemies
- [ ] **Walls** — block bullets, have HP, can be shot through after enough damage

## Phase 4: Boss
- [ ] **Boss entity** — big, lots of HP, visible HP bar at top, simple attack pattern (aimed shots)
- [ ] **Boss spawn** — every 5th wave
- [ ] **Reward** — coin drop scaled to boss level

## Phase 5: Meta progression
- [ ] **Coins** — accrue across runs, persisted server-side (keyed by localStorage player ID)
- [ ] **Upgrade shop** — between runs: damage, fire rate, max HP, starting allies, crit chance
- [ ] **Persistence endpoints** — GET/POST /player/:id/upgrades on the backend

## Phase 6: Polish
- [ ] **Sound** — Web Audio API synthesis (no files): fire, hit, gate pickup, boss appear, coins
- [ ] **Particles** — enemy death, bullet impact, barrel explosion
- [ ] **Screen shake** — on hit, on barrel, on boss damage
- [ ] **Damage numbers** — floating text
- [ ] **Mobile tuning** — test on narrow viewport, add fullscreen API

## Phase 7: Leaderboard UI
- [ ] Leaderboard modal on landing + game-over
- [ ] Local best vs global top 10
- [ ] Player name prompt on first run

## Phase 8: Deploy
- [ ] Cloudflare Pages (static export)
- [ ] OCI VM + systemd + Caddy for backend
- [ ] GitHub Actions CI: build + test + deploy on master

## Deferred / Maybe
- SQLite persistence adapter
- Daily seed mode (deterministic run for shared score comparison)
- `balance-tuner` agent + `playtest-sim` skill (add once tuning pain is real)
- Cosmetic gun skins
- Ad-style "just one more run" replay button animation
