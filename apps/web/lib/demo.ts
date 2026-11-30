import { suspendAudio } from "./audio";
import { Renderer } from "./renderer";
import { Simulation } from "./sim";
import type { Gate, GameState } from "./types";

/** How much the autopilot wants a gate; higher is better. */
function gateWorth(g: Gate, state: GameState): number {
  switch (g.kind) {
    case "allies":
      return g.value;
    case "mult":
      return g.value > 1 ? 6 : -6;
    case "heal":
      return state.hp < state.maxHp ? 5 : 1;
    default:
      return 4;
  }
}

/**
 * Attract mode for the home page: the real simulation and renderer, steered by a simple autopilot
 * instead of a player. It restarts itself when the run ends and only animates while on screen.
 */
export class GameDemo {
  private ctx: CanvasRenderingContext2D;
  private sim: Simulation;
  private renderer: Renderer;
  private rafId = 0;
  private last = 0;
  private visible = false;
  private resizer = new ResizeObserver(() => this.resize());
  private watcher = new IntersectionObserver(([entry]) => {
    this.visible = entry.isIntersecting;
    cancelAnimationFrame(this.rafId);
    if (this.visible) {
      this.last = performance.now();
      this.rafId = requestAnimationFrame(this.loop);
    }
  });

  constructor(
    private canvas: HTMLCanvasElement,
    listener: (s: GameState) => void
  ) {
    this.ctx = canvas.getContext("2d")!;
    this.sim = new Simulation(listener);
    this.renderer = new Renderer(this.ctx, this.sim);
  }

  start() {
    // The demo shares the game's sound code; a suspended context keeps it silent. Starting a real run resumes it.
    suspendAudio();
    this.resize();
    this.restart();
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      // One still frame from ten seconds into a run, instead of an animation.
      for (let i = 0; i < 600; i++) this.step(1 / 60);
      this.renderer.render();
      return;
    }
    this.resizer.observe(this.canvas);
    this.watcher.observe(this.canvas);
  }

  stop() {
    cancelAnimationFrame(this.rafId);
    this.resizer.disconnect();
    this.watcher.disconnect();
  }

  // Skips the quiet opening: a small squad, a drone, and a truck boss due within seconds.
  private restart() {
    const { sim } = this;
    sim.reset();
    sim.begin();
    sim.banner = null;
    sim.state.wave = 3;
    sim.state.waveTarget = 25;
    sim.state.allies = 5;
    sim.state.mods.spread = 1;
    sim.state.perks.drone = 1;
    sim.bossCount = 1;
    sim.bossAccum = 16;
    sim.gateAccum = 9;
  }

  private resize() {
    const dpr = window.devicePixelRatio || 1;
    const r = this.canvas.getBoundingClientRect();
    const w = Math.floor(r.width);
    const h = Math.floor(r.height);
    this.canvas.width = w * dpr;
    this.canvas.height = h * dpr;
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    this.sim.resize(w, h);
  }

  private step(dt: number) {
    const { sim } = this;
    if (sim.state.gameOver) this.restart();
    if (sim.state.perkChoices) sim.choosePerk(sim.state.perkChoices[0]);
    this.steer();
    sim.update(dt);
  }

  private steer() {
    const { sim } = this;
    const row = sim.playerScreenY;
    let target = 0;

    // Face whichever zombie is closest to getting through, unless a pickup is within reach.
    let nearest = -Infinity;
    for (const e of sim.enemies) {
      if (e.pos.y < row && e.pos.y > nearest) {
        nearest = e.pos.y;
        target = e.pos.x;
      }
    }
    const pickup = sim.pickups.find((p) => p.pos.y < row && row - p.pos.y < 170);
    if (pickup) target = pickup.pos.x;

    // Commit to the better gate of an approaching pair.
    const pair = sim.gates.filter((g) => !g.passed && g.y < row && row - g.y < 180);
    if (pair.length === 2) {
      const best = gateWorth(pair[0], sim.state) >= gateWorth(pair[1], sim.state) ? pair[0] : pair[1];
      target = best.side === "left" ? Math.min(target, -0.15) : Math.max(target, 0.15);
    }

    // Step out from under anything about to land on that spot.
    for (const sp of sim.spits) {
      const lands = sp.pos.x + (sp.vel.x * (row - sp.pos.y)) / sp.vel.y;
      if (row - sp.pos.y < 280 && Math.abs(lands - target) < 0.24) target = lands + (lands > 0 ? -0.36 : 0.36);
    }

    // Never stand where the road is about to give way.
    for (const h of sim.holes) {
      if (h.pos.y < row + 120 && row - h.pos.y < 260 && Math.abs(target - h.pos.x) < h.half + 0.14) {
        target = (h.pos.x > 0 ? -1 : 1) * Math.max(0.16, Math.abs(target));
      }
    }

    sim.pointer.active = true;
    sim.pointer.x = sim.clampLane(target);
  }

  private loop = (now: number) => {
    const dt = Math.min(0.05, (now - this.last) / 1000);
    this.last = now;
    this.step(dt);
    this.renderer.render();
    this.rafId = requestAnimationFrame(this.loop);
  };
}
