import { initAudio, resumeAudio, startMusic, suspendAudio } from "./audio";
import type { Upgrades } from "./api";
import type { PerkId } from "./perks";
import { Renderer } from "./renderer";
import { Simulation } from "./sim";
import type { GameState } from "./types";

// Owns the canvas, input and frame loop. Game rules live in Simulation, drawing in Renderer.
export class GameEngine {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private sim: Simulation;
  private renderer: Renderer;
  private lastFrame = 0;
  private rafId = 0;
  private running = false;
  private detach: (() => void) | null = null;

  constructor(canvas: HTMLCanvasElement, listener: (s: GameState) => void, upgrades?: Upgrades) {
    this.canvas = canvas;
    this.ctx = canvas.getContext("2d")!;
    this.sim = new Simulation(listener, upgrades);
    this.renderer = new Renderer(this.ctx, this.sim);
  }

  start() {
    this.running = true;
    this.resize();
    this.attach();
    this.lastFrame = performance.now();
    this.loop(this.lastFrame);
    this.sim.listener({ ...this.sim.state });
  }

  begin() {
    initAudio();
    startMusic();
    this.sim.begin();
  }

  setPaused(paused: boolean) {
    if (!this.sim.setPaused(paused)) return;
    if (paused) suspendAudio();
    else resumeAudio();
  }

  reset() {
    this.sim.reset();
    this.begin();
  }

  choosePerk(id: PerkId) {
    this.sim.choosePerk(id);
  }

  stop() {
    this.running = false;
    cancelAnimationFrame(this.rafId);
    this.detach?.();
  }

  private attach() {
    const onResize = () => this.resize();
    const onDown = (sx: number) => {
      this.sim.pointer.active = true;
      this.sim.pointer.x = this.sim.clampLane(this.sim.screenToLaneX(sx, this.sim.playerScreenY));
    };
    const onMove = (sx: number) => {
      if (this.sim.pointer.active) this.sim.pointer.x = this.sim.clampLane(this.sim.screenToLaneX(sx, this.sim.playerScreenY));
    };
    const onUp = () => {
      this.sim.pointer.active = false;
    };

    const pd = (e: PointerEvent) => {
      this.canvas.setPointerCapture(e.pointerId);
      onDown(this.canvasX(e.clientX));
    };
    const onKey = (e: KeyboardEvent) => {
      const down = e.type === "keydown";
      if (e.key === "ArrowLeft" || e.key === "a" || e.key === "A") this.sim.keys.left = down;
      if (e.key === "ArrowRight" || e.key === "d" || e.key === "D") this.sim.keys.right = down;
    };
    const pm = (e: PointerEvent) => onMove(this.canvasX(e.clientX));
    const pu = () => onUp();

    window.addEventListener("resize", onResize);
    window.addEventListener("keydown", onKey);
    window.addEventListener("keyup", onKey);
    this.canvas.addEventListener("pointerdown", pd);
    this.canvas.addEventListener("pointermove", pm);
    this.canvas.addEventListener("pointerup", pu);
    this.canvas.addEventListener("pointercancel", pu);

    this.detach = () => {
      window.removeEventListener("resize", onResize);
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("keyup", onKey);
      this.canvas.removeEventListener("pointerdown", pd);
      this.canvas.removeEventListener("pointermove", pm);
      this.canvas.removeEventListener("pointerup", pu);
      this.canvas.removeEventListener("pointercancel", pu);
    };
  }

  private canvasX(clientX: number) {
    const r = this.canvas.getBoundingClientRect();
    return ((clientX - r.left) / r.width) * this.sim.w;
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

  private loop = (now: number) => {
    if (!this.running) return;
    const dt = Math.min(0.05, (now - this.lastFrame) / 1000);
    this.lastFrame = now;
    this.sim.update(dt);
    this.renderer.render();
    this.rafId = requestAnimationFrame(this.loop);
  };
}
