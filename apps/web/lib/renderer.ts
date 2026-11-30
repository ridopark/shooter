import { getAssets, type Assets } from "./assets";
import { BANNER_TIME, DEATH_TIME, KINDS, MAX_VISIBLE_ALLIES, PICKUPS, gateStyle, type Simulation } from "./sim";
import { SQUASH } from "./stack";
import type { Barrel, BloodSplat, Bullet, Drone, Enemy, Hole, Explosion, Floater, Gate, Particle, Pickup, Spit } from "./types";

// Sprite scales are tuned for strips this tall; a strip of another height is scaled to match.
const SPRITE_HEIGHT = 128;
const SOLDIER_SIZE = 0.78;

export class Renderer {
  constructor(
    private ctx: CanvasRenderingContext2D,
    private sim: Simulation
  ) {}

  render() {
    const { ctx, sim } = this;
    const assets = getAssets();
    if (!assets) return;
    const shakeActive = sim.shakeT > 0;
    if (shakeActive) {
      ctx.save();
      const mag = sim.shakeT * 8;
      ctx.translate((Math.random() - 0.5) * mag, (Math.random() - 0.5) * mag);
    }

    this.drawGround();
    for (const h of sim.holes) this.drawHole(h);
    for (const s of sim.bloods) this.drawBlood(s);
    for (const d of sim.deaths) this.drawDeath(d.pos.x, d.pos.y, d.radius, d.t);
    this.drawGunLight();

    // Everything standing on the road is drawn far to near, so nearer things overlap farther ones.
    const standing: { y: number; draw: () => void }[] = [
      ...sim.barrels.map((ba) => ({ y: ba.pos.y, draw: () => this.drawBarrel(ba, assets) })),
      ...sim.pickups.map((p) => ({ y: p.pos.y, draw: () => this.drawPickup(p, assets) })),
      ...sim.gates.map((g) => ({ y: g.y, draw: () => this.drawGate(g) })),
      ...sim.enemies.map((e) => ({ y: e.pos.y, draw: () => this.drawZombieSprite(e, assets) })),
    ];
    standing.sort((a, b) => a.y - b.y);
    for (const item of standing) item.draw();

    for (const b of sim.bullets) this.drawBullet(b);
    for (const sp of sim.spits) this.drawSpit(sp);
    this.drawFog();

    // The squad and its drones share the bottom of the road, so they are sorted the same way.
    const squad = [
      { y: sim.playerScreenY, draw: () => this.drawSquad(assets) },
      ...sim.drones.map((d) => ({ y: d.pos.y, draw: () => this.drawDrone(d, assets) })),
    ];
    squad.sort((a, b) => a.y - b.y);
    for (const item of squad) item.draw();

    for (const ex of sim.explosions) this.drawExplosion(ex);
    for (const p of sim.particles) this.drawParticle(p, assets);
    this.drawEmbers();
    for (const f of sim.floaters) this.drawFloater(f);

    this.drawVignette();
    if (shakeActive) ctx.restore();
    this.drawOverlays();
  }

  private glow(x: number, y: number, r: number, rgb: string, alpha: number, squash = 1) {
    const { ctx } = this;
    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    ctx.translate(x, y);
    ctx.scale(1, squash);
    const g = ctx.createRadialGradient(0, 0, 0, 0, 0, r);
    g.addColorStop(0, `rgba(${rgb},${alpha})`);
    g.addColorStop(1, `rgba(${rgb},0)`);
    ctx.fillStyle = g;
    ctx.fillRect(-r, -r, r * 2, r * 2);
    ctx.restore();
  }

  // Gunfire lights the road around the squad.
  private drawGunLight() {
    const { sim } = this;
    if (sim.muzzleFlash <= 0 || sim.dyingT > 0) return;
    const x = sim.toScreenX(sim.player.pos.x, sim.playerScreenY);
    const spread = 90 + Math.min(sim.state.allies, MAX_VISIBLE_ALLIES) * 6;
    this.glow(x, sim.playerScreenY - 30, spread, "255,190,110", 0.16, 0.6);
  }

  private drawParticle(p: Particle, assets: Assets) {
    const { ctx } = this;
    const fade = 1 - p.t / p.life;
    ctx.save();
    if (p.kind === "spark") {
      ctx.globalCompositeOperation = "lighter";
      ctx.strokeStyle = `rgba(${p.color ?? "255,210,120"},${fade})`;
      ctx.lineWidth = p.size;
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(p.pos.x, p.pos.y);
      ctx.lineTo(p.pos.x - p.vel.x * 0.035, p.pos.y - p.vel.y * 0.035);
      ctx.stroke();
    } else if (p.kind === "smoke") {
      const r = p.size * (0.5 + (1 - fade) * 1.3);
      const g = ctx.createRadialGradient(p.pos.x, p.pos.y, 0, p.pos.x, p.pos.y, r);
      g.addColorStop(0, `rgba(70,62,56,${fade * 0.5})`);
      g.addColorStop(1, "rgba(70,62,56,0)");
      ctx.fillStyle = g;
      ctx.fillRect(p.pos.x - r, p.pos.y - r, r * 2, r * 2);
    } else if (p.kind === "debris") {
      ctx.globalAlpha = Math.min(1, fade * 3);
      assets.stacks.debris.draw(ctx, p.pos.x, p.pos.y, p.size, p.t * 14);
    } else if (p.kind === "casing") {
      ctx.translate(p.pos.x, p.pos.y);
      ctx.rotate(p.t * 22);
      ctx.fillStyle = `rgba(230,190,90,${Math.min(1, fade * 3)})`;
      ctx.fillRect(-2.5, -1, 5, 2);
    } else {
      ctx.globalAlpha = Math.min(1, fade * 2.5);
      ctx.fillStyle = p.kind === "gib" ? "#5c0d0d" : "#b01212";
      ctx.beginPath();
      ctx.arc(p.pos.x, p.pos.y, p.size, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  // Embers drifting up off the burning city. Positions are a pure function of time, so there is nothing to simulate.
  private drawEmbers() {
    const { ctx, sim } = this;
    const { w, h, t } = sim;
    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    for (let i = 0; i < 28; i++) {
      const speed = 14 + ((i * 37) % 30);
      const y = h - ((t * speed + i * 97) % (h * 0.95));
      const x = (((i * 173) % 1000) / 1000) * w + Math.sin(t * 0.6 + i) * 18;
      const flicker = 0.35 + 0.35 * Math.sin(t * 3 + i * 1.7);
      ctx.fillStyle = `rgba(255,${130 + ((i * 29) % 80)},60,${flicker * (y / h)})`;
      const r = 0.8 + ((i * 13) % 10) / 9;
      ctx.fillRect(x, y, r, r);
    }
    ctx.restore();
  }

  private drawFloater(f: Floater) {
    const { ctx } = this;
    const life = f.t / 0.9;
    const pop = 1 + Math.max(0, 1 - f.t / 0.12) * 0.5;
    ctx.save();
    ctx.globalAlpha = 1 - life * life;
    ctx.font = `bold ${Math.round(f.size * pop)}px monospace`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillStyle = "rgba(0,0,0,0.7)";
    ctx.fillText(f.text, f.pos.x + 1.5, f.pos.y + 1.5);
    ctx.fillStyle = f.color;
    ctx.fillText(f.text, f.pos.x, f.pos.y);
    ctx.restore();
  }

  private drawFog() {
    const { ctx } = this;
    const { w } = this.sim;
    const depth = (this.sim.groundY - this.sim.horizonY) * 0.3;
    const g = ctx.createLinearGradient(0, this.sim.horizonY, 0, this.sim.horizonY + depth);
    g.addColorStop(0, "rgba(38,30,26,0.85)");
    g.addColorStop(1, "rgba(38,30,26,0)");
    ctx.fillStyle = g;
    ctx.fillRect(0, this.sim.horizonY - 2, w, depth + 2);
  }

  private drawOverlays() {
    const { ctx } = this;
    const { w, h } = this.sim;

    if (this.sim.gateFlash.t > 0) {
      ctx.fillStyle = `rgba(${this.sim.gateFlash.color},${(this.sim.gateFlash.t / 0.35) * 0.22})`;
      ctx.fillRect(0, 0, w, h);
    }

    if (this.sim.hurtFlash > 0) {
      const a = (this.sim.hurtFlash / 0.45) * 0.6;
      const g = ctx.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.2, w / 2, h / 2, Math.max(w, h) * 0.7);
      g.addColorStop(0, `rgba(200,0,0,${a * 0.15})`);
      g.addColorStop(1, `rgba(200,0,0,${a})`);
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, w, h);
    }

    if (this.sim.banner) {
      const b = this.sim.banner;
      const a = Math.min(1, b.t / 0.15) * Math.min(1, (BANNER_TIME - b.t) / 0.4);
      const scale = 1 + (1 - Math.min(1, b.t / 0.15)) * 0.5;
      const y = h * 0.3;
      ctx.save();
      ctx.globalAlpha = a;
      const band = ctx.createLinearGradient(0, 0, w, 0);
      band.addColorStop(0, "rgba(0,0,0,0)");
      band.addColorStop(0.5, "rgba(0,0,0,0.65)");
      band.addColorStop(1, "rgba(0,0,0,0)");
      ctx.fillStyle = band;
      ctx.fillRect(0, y - 30, w, 60);
      ctx.font = `bold ${Math.round(Math.min(34, w * 0.085) * scale)}px monospace`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillStyle = "rgba(0,0,0,0.8)";
      ctx.fillText(b.text, w / 2 + 2, y + 2);
      ctx.fillStyle = b.color;
      ctx.fillText(b.text, w / 2, y);
      ctx.restore();
    }

    if (this.sim.dyingT > 0 || this.sim.state.gameOver) {
      const a = this.sim.state.gameOver ? 1 : 1 - this.sim.dyingT / DEATH_TIME;
      ctx.fillStyle = `rgba(20,0,0,${a * 0.6})`;
      ctx.fillRect(0, 0, w, h);
    }
  }

  private drawSpit(sp: Spit) {
    const { ctx } = this;
    const landLane = sp.pos.x + (sp.vel.x * (this.sim.playerScreenY - sp.pos.y)) / sp.vel.y;
    const lx = this.sim.toScreenX(landLane, this.sim.playerScreenY);
    const pulse = 0.5 + Math.sin(this.sim.t * 14) * 0.25;
    ctx.save();
    const rgb = sp.shell ? "255,90,50" : "120,255,90";
    ctx.strokeStyle = `rgba(${rgb},${pulse})`;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(lx, this.sim.playerScreenY + 14, 22, 8, 0, 0, Math.PI * 2);
    ctx.stroke();

    const sx = this.sim.toScreenX(sp.pos.x, sp.pos.y);
    const r = 7 * this.sim.scaleAt(sp.pos.y) + 2;
    ctx.globalCompositeOperation = "lighter";
    const g = ctx.createRadialGradient(sx, sp.pos.y, 0, sx, sp.pos.y, r * 2.5);
    g.addColorStop(0, "rgba(255,255,220,1)");
    g.addColorStop(0.4, `rgba(${rgb},0.8)`);
    g.addColorStop(1, `rgba(${rgb},0)`);
    ctx.fillStyle = g;
    ctx.fillRect(sx - r * 2.5, sp.pos.y - r * 2.5, r * 5, r * 5);
    ctx.restore();
  }

  private drawPickup(p: Pickup, assets: Assets) {
    const { ctx, sim } = this;
    const sx = sim.toScreenX(p.pos.x, p.pos.y);
    const sc = sim.scaleAt(p.pos.y);
    const color = PICKUPS[p.kind].color;
    const stack = assets.stacks.pickups[p.kind];
    const size = sc * 1.5;
    const base = p.pos.y - (7 + Math.sin(sim.t * 4 + p.pos.x * 9) * 3) * sc;

    ctx.fillStyle = "rgba(0,0,0,0.45)";
    ctx.beginPath();
    ctx.ellipse(sx, p.pos.y, 13 * sc, 4.5 * sc, 0, 0, Math.PI * 2);
    ctx.fill();
    this.glow(sx, base - stack.height(size) / 2, 36 * sc, color, 0.5);
    stack.draw(ctx, sx, base, size, sim.t * 2.4);

    // The crate turns, so a flat badge above it keeps the pickup readable at a glance.
    const r = 7 * sc + 2;
    ctx.save();
    ctx.translate(sx, base - stack.height(size) - r - 5 * sc);
    ctx.fillStyle = "rgba(10,10,14,0.9)";
    ctx.strokeStyle = `rgb(${color})`;
    ctx.lineWidth = Math.max(1.2, r * 0.16);
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.scale(r, r);
    ctx.fillStyle = `rgb(${color})`;
    ctx.beginPath();
    if (p.kind === "rapid") {
      ctx.moveTo(0.15, -0.7);
      ctx.lineTo(-0.38, 0.1);
      ctx.lineTo(-0.04, 0.1);
      ctx.lineTo(-0.15, 0.7);
      ctx.lineTo(0.38, -0.1);
      ctx.lineTo(0.04, -0.1);
    } else if (p.kind === "shield") {
      ctx.moveTo(0, -0.65);
      ctx.lineTo(0.5, -0.42);
      ctx.lineTo(0.5, 0.05);
      ctx.quadraticCurveTo(0.42, 0.5, 0, 0.7);
      ctx.quadraticCurveTo(-0.42, 0.5, -0.5, 0.05);
      ctx.lineTo(-0.5, -0.42);
    } else if (p.kind === "bomb") {
      ctx.arc(0, 0.12, 0.42, 0, Math.PI * 2);
      ctx.rect(-0.08, -0.62, 0.16, 0.3);
    } else {
      ctx.font = "bold 0.95px monospace";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText("x2", 0, 0.05);
    }
    ctx.fill();
    ctx.restore();
  }

  private drawBarrel(ba: Barrel, assets: Assets) {
    const { ctx, sim } = this;
    const sx = sim.toScreenX(ba.pos.x, ba.pos.y);
    const sc = sim.scaleAt(ba.pos.y);

    ctx.fillStyle = "rgba(0,0,0,0.5)";
    ctx.beginPath();
    ctx.ellipse(sx, ba.pos.y, 21 * sc, 7 * sc, 0, 0, Math.PI * 2);
    ctx.fill();
    const lean = Math.sin(sim.t * 30) * ba.wobble * sc;
    assets.stacks.barrel.draw(ctx, sx, ba.pos.y - 3 * sc, sc * 1.35, ba.spin, lean);
    if (ba.hitFlash > 0) this.glow(sx, ba.pos.y - 20 * sc, 34 * sc, "255,240,220", 0.7);
  }

  private drawDrone(d: Drone, assets: Assets) {
    const { ctx, sim } = this;
    const sx = sim.toScreenX(d.pos.x, d.pos.y);
    const sc = sim.scaleAt(d.pos.y);
    const y = d.pos.y - (44 + Math.sin(sim.t * 5 + d.pos.x * 7) * 3) * sc;

    ctx.fillStyle = "rgba(0,0,0,0.35)";
    ctx.beginPath();
    ctx.ellipse(sx, d.pos.y, 14 * sc, 5 * sc, 0, 0, Math.PI * 2);
    ctx.fill();
    // Slices are flattened vertically, so the on-screen aim is stretched back before turning them.
    const angle = Math.atan2(Math.sin(d.aim) / SQUASH, Math.cos(d.aim));
    assets.stacks.drone.draw(ctx, sx, y, sc * 1.25, angle);
    if (d.cooldown > 0.33) {
      this.glow(sx + Math.cos(d.aim) * 20 * sc, y - 5 * sc + Math.sin(d.aim) * 10 * sc, 14 * sc, "255,220,140", 0.9);
    }
  }

  private drawExplosion(ex: Explosion) {
    const { ctx } = this;
    const life = ex.t / 0.45;
    const fade = 1 - life;
    const r = ex.radius * (0.3 + life * 0.9);
    const { x, y } = ex.pos;

    this.glow(x, y, r * 2, "255,150,60", fade * 0.35, 0.45);

    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    const cy = y - r * 0.25;
    const g = ctx.createRadialGradient(x, cy, 0, x, cy, r);
    g.addColorStop(0, `rgba(255,255,235,${fade})`);
    g.addColorStop(0.25, `rgba(255,220,120,${fade * 0.9})`);
    g.addColorStop(0.6, `rgba(255,110,30,${fade * 0.6})`);
    g.addColorStop(1, "rgba(120,30,10,0)");
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, cy, r, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = `rgba(255,210,140,${fade * 0.8})`;
    ctx.lineWidth = 1 + fade * 3;
    ctx.beginPath();
    ctx.ellipse(x, y, r * 1.3, r * 0.5, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  private drawSquad(assets: Assets) {
    this.drawCompanions(assets);
    this.drawSoldierSprite(assets);
  }

  private drawCompanions(assets: Assets) {
    const { sim } = this;
    const atlas = assets.soldier;
    const visible = Math.min(sim.state.allies, MAX_VISIBLE_ALLIES);
    const fit = SPRITE_HEIGHT / atlas.frameH;
    for (let i = 0; i < visible; i++) {
      let offset: number;
      let sy: number;
      if (i < 6) {
        const side = i % 2 === 0 ? -1 : 1;
        const ring = Math.floor(i / 2) + 1;
        offset = side * 0.12 * ring;
        sy = sim.playerScreenY + 6 + ring * 3;
      } else {
        const row = 1 + Math.floor((i - 6) / 7);
        offset = (((i - 6) % 7) - 3) * 0.12 + (row % 2 ? 0.06 : 0);
        sy = sim.playerScreenY + 12 + row * 16;
      }
      const lane = Math.max(-0.95, Math.min(0.95, sim.player.pos.x + offset));
      const sx = sim.toScreenX(lane, sy);
      atlas.draw(this.ctx, sim.t * atlas.fps + i * 3, sx, sy, sim.scaleAt(sy) * SOLDIER_SIZE * 0.85 * fit);
    }
  }

  private drawGate(g: Gate) {
    const { ctx, sim } = this;
    const y = g.y;
    const sc = sim.scaleAt(y);
    const height = 88 * sc;
    const xl = sim.toScreenX(g.side === "left" ? -1 : 0, y);
    const xr = sim.toScreenX(g.side === "left" ? 0 : 1, y);
    const width = xr - xl;
    const cx = (xl + xr) / 2;
    const { label, color } = gateStyle(g);

    ctx.save();
    if (g.passed) ctx.globalAlpha = 0.25;
    this.glow(cx, y, width * 0.6, color, 0.3, 0.18);

    const curtain = ctx.createLinearGradient(0, y - height, 0, y);
    curtain.addColorStop(0, `rgba(${color},0.1)`);
    curtain.addColorStop(1, `rgba(${color},0.45)`);
    ctx.fillStyle = curtain;
    ctx.fillRect(xl, y - height, width, height);

    ctx.globalCompositeOperation = "lighter";
    ctx.fillStyle = `rgba(${color},0.22)`;
    for (let k = 0; k < 4; k++) {
      const rise = (sim.t * 26 * sc + (k * height) / 4) % height;
      ctx.fillRect(xl, y - rise, width, Math.max(1, 2 * sc));
    }
    ctx.globalCompositeOperation = "source-over";

    ctx.shadowColor = `rgb(${color})`;
    ctx.shadowBlur = 14 * sc;
    ctx.strokeStyle = `rgba(${color},0.95)`;
    ctx.lineWidth = Math.max(2, 4 * sc);
    ctx.lineJoin = "round";
    ctx.beginPath();
    ctx.moveTo(xl, y);
    ctx.lineTo(xl, y - height);
    ctx.lineTo(xr, y - height);
    ctx.lineTo(xr, y);
    ctx.stroke();
    ctx.shadowBlur = 0;

    const cy = y - height * 0.5;
    const fontPx = Math.round(Math.max(16, 44 * sc) * (label.length > 3 ? 0.6 : 1));
    ctx.font = `bold ${fontPx}px monospace`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.lineWidth = Math.max(2, fontPx * 0.16);
    ctx.strokeStyle = "rgba(0,0,0,0.75)";
    ctx.strokeText(label, cx, cy);
    ctx.fillStyle = "#ffffff";
    ctx.fillText(label, cx, cy);
    if (g.hits > 0) {
      const bw = 50 * sc;
      const by = cy + fontPx * 0.62;
      ctx.fillStyle = "rgba(0,0,0,0.6)";
      ctx.fillRect(cx - bw / 2, by, bw, Math.max(2, 4 * sc));
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(cx - bw / 2, by, bw * (g.hits / (3 + g.bumps * 3)), Math.max(2, 4 * sc));
    }
    ctx.restore();
  }

  // A sinkhole: the road has caved in across one half, leaving a ragged pit with a crumbling lip,
  // bands of soil down its far wall, and a broken pipe still dripping.
  private drawHole(h: Hole) {
    const { ctx, sim } = this;
    const sc = sim.scaleAt(h.pos.y);
    const reach = (h.len * sc) / 2;
    const kerb = h.pos.x > 0 ? 1 : -1;
    // The opening runs from the centre line to just past the kerb.
    const cx = h.pos.x + kerb * 0.07;
    const hw = h.half + 0.07;
    // The same seed always gives the same ragged shape, so the outline does not shimmer as it moves.
    const jag = (k: number) => (((h.seed + 1) * (k + 3) * 7919) % 100) / 100 - 0.5;
    const points = 18;
    const at = (k: number, size: number, drop = 0): [number, number] => {
      const a = (k / points) * Math.PI * 2;
      const wobble = 1 + jag(k % points) * 0.14;
      const lane = cx + Math.sign(Math.cos(a)) * Math.abs(Math.cos(a)) ** 0.55 * hw * size * wobble;
      const y = h.pos.y + Math.sign(Math.sin(a)) * Math.abs(Math.sin(a)) ** 0.7 * reach * size * wobble + drop;
      return [sim.toScreenX(lane, y), y];
    };
    // A closed curve through the midpoints, which rounds every corner off.
    const blob = (size: number, drop = 0) => {
      ctx.beginPath();
      for (let k = 0; k <= points; k++) {
        const [x, y] = at(k, size, drop);
        const [nx, ny] = at(k + 1, size, drop);
        if (k === 0) ctx.moveTo((x + nx) / 2, (y + ny) / 2);
        else ctx.quadraticCurveTo(x, y, (x + nx) / 2, (y + ny) / 2);
      }
      ctx.closePath();
    };

    ctx.save();
    ctx.lineJoin = "round";
    ctx.lineCap = "round";

    // Cracks running out into the road still standing.
    ctx.strokeStyle = "rgba(0,0,0,0.6)";
    ctx.lineWidth = Math.max(1, 2 * sc);
    ctx.beginPath();
    for (let k = 1; k < points; k += 2) {
      const [x1, y1] = at(k, 1);
      const [x2, y2] = at(k, 1.22 + jag(k + 5) * 0.1);
      const [x3, y3] = at(k + jag(k) * 1.4, 1.42 + jag(k + 9) * 0.16);
      ctx.moveTo(x1, y1);
      ctx.lineTo(x2, y2);
      ctx.lineTo(x3, y3);
    }
    ctx.stroke();

    // Undercut asphalt around the lip, then the opening itself.
    blob(1.07);
    ctx.fillStyle = "#161616";
    ctx.fill();
    blob(1);
    ctx.fillStyle = "#7a5636";
    ctx.fill();

    // Soil in bands, each a little smaller and lower, so the far wall reads as depth.
    ctx.save();
    ctx.clip();
    const bands: [number, number, string][] = [
      [0.9, 7, "#62422a"],
      [0.79, 15, "#49301d"],
      [0.67, 24, "#2e1c10"],
      [0.54, 33, "#120a05"],
      [0.42, 40, "#000000"],
    ];
    for (const [size, drop, color] of bands) {
      blob(size, drop * sc);
      ctx.fillStyle = color;
      ctx.fill();
    }
    // The pipe that used to run under the road, snapped off at the far wall.
    const [px, py] = at(Math.round(points * 0.78), 0.72, 6 * sc);
    ctx.fillStyle = "#8a5a34";
    ctx.fillRect(px - 9 * sc, py - 3 * sc, 18 * sc, 6 * sc);
    ctx.fillStyle = "#3a2414";
    ctx.beginPath();
    ctx.ellipse(px - kerb * 9 * sc, py, 2.5 * sc, 3 * sc, 0, 0, Math.PI * 2);
    ctx.fill();
    const drip = (sim.t * 1.3 + h.seed) % 1;
    ctx.fillStyle = `rgba(140,200,255,${1 - drip})`;
    ctx.beginPath();
    ctx.arc(px - kerb * 9 * sc, py + 4 * sc + drip * 22 * sc, Math.max(1, 1.8 * sc), 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    blob(1);
    ctx.lineWidth = Math.max(1.5, 3 * sc);
    ctx.strokeStyle = "#a3a39c";
    ctx.stroke();

    // Slabs of road tipping in over the edge.
    for (let n = 0; n < 6; n++) {
      const k = Math.round((n + 0.5) * (points / 6));
      const [x, y] = at(k, 0.95);
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(jag(k + 2) * 1.6);
      const w = (13 + jag(k + 4) * 8) * sc;
      ctx.fillStyle = "#1f1f1f";
      ctx.fillRect(-w / 2, 0, w, 7 * sc);
      ctx.fillStyle = "#4a4a48";
      ctx.fillRect(-w / 2, -3 * sc, w, 5 * sc);
      ctx.restore();
    }

    const distance = sim.playerScreenY - h.pos.y;
    if (distance < 360 && distance > -reach) {
      blob(1.03);
      ctx.globalCompositeOperation = "lighter";
      ctx.lineWidth = Math.max(2, 4 * sc);
      ctx.strokeStyle = `rgba(255,70,40,${0.45 + Math.sin(sim.t * 10) * 0.3})`;
      ctx.stroke();
    }
    ctx.restore();
  }

  private drawTruck(e: Enemy, assets: Assets) {
    const { ctx, sim } = this;
    const { truckHull, truckTurret } = assets.stacks;
    const sx = sim.toScreenX(e.pos.x, e.pos.y);
    const baseSc = sim.scaleAt(e.pos.y);
    const sc = baseSc * KINDS.truck.size;
    const deck = e.pos.y - truckHull.height(sc);
    const turn = (angle: number) => Math.atan2(Math.sin(angle) / SQUASH, Math.cos(angle));

    ctx.fillStyle = "rgba(0,0,0,0.5)";
    ctx.beginPath();
    ctx.ellipse(sx, e.pos.y + 2 * sc, 24 * sc, 18 * sc, 0, 0, Math.PI * 2);
    ctx.fill();

    // A thin beam along the barrel shows where the next shell will land, brightening as it loads.
    const rise = sim.playerScreenY - e.pos.y;
    if (rise > 160) {
      const landX = sx + (Math.cos(e.aim) / Math.max(0.2, Math.sin(e.aim))) * rise;
      const charge = Math.max(0, 1 - e.cooldown / 1.2);
      ctx.save();
      ctx.globalCompositeOperation = "lighter";
      ctx.strokeStyle = `rgba(255,60,40,${0.3 + charge * 0.5})`;
      ctx.lineWidth = 1.5 + charge * 2;
      ctx.setLineDash([6, 6]);
      ctx.beginPath();
      ctx.moveTo(sx, deck);
      ctx.lineTo(landX, sim.playerScreenY);
      ctx.stroke();
      ctx.restore();
    }

    truckHull.draw(ctx, sx, e.pos.y, sc, turn(Math.PI / 2 + Math.sin(sim.t * 2 + e.phase) * 0.04));
    truckTurret.draw(ctx, sx, deck, sc, turn(e.aim));
    if (e.cooldown > 2.48) {
      this.glow(sx + Math.cos(e.aim) * 34 * sc, deck - 4 * sc + Math.sin(e.aim) * 17 * sc, 30 * sc, "255,210,130", 1);
    }
    if (e.hitFlash > 0) this.glow(sx, deck, 44 * sc, "255,255,255", 0.35);
    this.drawBossHp(sx, e.pos.y, baseSc, e.hp, truckHull.height(sc) + truckTurret.height(sc) + 6 * sc);
  }

  private drawZombieSprite(e: Enemy, assets: Assets) {
    if (e.kind === "truck") return this.drawTruck(e, assets);
    const { ctx, sim } = this;
    const atlas = e.hitFlash > 0 ? assets.zombieFlash[e.kind] : assets.zombies[e.kind];
    const sx = sim.toScreenX(e.pos.x, e.pos.y);
    const baseSc = sim.scaleAt(e.pos.y);
    const pulse = e.kind === "exploder" ? 1 + Math.sin(sim.t * 12 + e.phase) * 0.06 : 1;
    const sc = baseSc * KINDS[e.kind].size * pulse * (SPRITE_HEIGHT / atlas.frameH);
    const pace = e.kind === "runner" ? 2 : e.kind === "tank" || e.kind === "boss" ? 0.7 : 1;
    const frame = sim.t * atlas.fps * pace + (e.phase / (Math.PI * 2)) * atlas.frameCount;

    atlas.draw(ctx, frame, sx, e.pos.y, sc);

    const bodyHeight = atlas.frameH * atlas.anchorY * sc;
    if (e.kind === "boss") {
      this.drawBossHp(sx, e.pos.y, baseSc, e.hp, bodyHeight);
    } else if (e.hp < e.maxHp) {
      const bw = 34 * baseSc;
      const bh = Math.max(2, 4 * baseSc);
      const by = e.pos.y - bodyHeight - bh * 2;
      ctx.fillStyle = "rgba(0,0,0,0.7)";
      ctx.fillRect(sx - bw / 2 - 1, by - 1, bw + 2, bh + 2);
      ctx.fillStyle = "#c084fc";
      ctx.fillRect(sx - bw / 2, by, bw * (e.hp / e.maxHp), bh);
    }
  }

  private drawBossHp(sx: number, sy: number, baseSc: number, hp: number, bodyHeight: number) {
    const { ctx } = this;
    const labelY = Math.max(this.sim.horizonY + 24, sy - bodyHeight - 18);
    const fontPx = Math.max(22, Math.round(44 * baseSc));
    const label = String(Math.max(0, hp));

    ctx.save();
    ctx.font = `bold ${fontPx}px monospace`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";

    const metrics = ctx.measureText(label);
    const padX = fontPx * 0.4;
    const padY = fontPx * 0.25;
    const bw = metrics.width + padX * 2;
    const bh = fontPx + padY * 2;
    ctx.fillStyle = "rgba(0,0,0,0.7)";
    this.roundedRect(sx - bw / 2, labelY - bh / 2, bw, bh, bh * 0.3);
    ctx.fill();
    ctx.strokeStyle = "rgba(255,80,80,0.9)";
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.fillStyle = "#ff4040";
    ctx.fillText(label, sx + 1, labelY + 1);
    ctx.fillStyle = "#ffffff";
    ctx.fillText(label, sx, labelY);
    ctx.restore();
  }

  private roundedRect(x: number, y: number, w: number, h: number, r: number) {
    const { ctx } = this;
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.lineTo(x + w - r, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + r);
    ctx.lineTo(x + w, y + h - r);
    ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    ctx.lineTo(x + r, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - r);
    ctx.lineTo(x, y + r);
    ctx.quadraticCurveTo(x, y, x + r, y);
    ctx.closePath();
  }

  private drawSoldierSprite(assets: Assets) {
    const { ctx, sim } = this;
    const atlas = assets.soldier;
    const recoil = sim.muzzleFlash > 0 ? 2.5 : 0;
    const sy = sim.playerScreenY + recoil;
    const sx = sim.toScreenX(sim.player.pos.x, sy);
    const sc = sim.scaleAt(sy) * SOLDIER_SIZE * (SPRITE_HEIGHT / atlas.frameH);
    const tall = atlas.frameH * atlas.anchorY * sc;
    const flicker = sim.hurtFlash > 0 && Math.floor(sim.hurtFlash * 16) % 2 === 0;
    // Having fallen, the soldier shrinks away into the hole over the death sequence.
    const sink = sim.fell ? Math.max(0, sim.dyingT / DEATH_TIME) : 1;
    ctx.globalAlpha = flicker ? 0.3 : sink;
    atlas.draw(ctx, sim.t * atlas.fps, sx, sy, sc * sink);
    ctx.globalAlpha = 1;

    if (sim.state.shield) {
      ctx.save();
      ctx.strokeStyle = `rgba(${PICKUPS.shield.color},${0.6 + Math.sin(sim.t * 6) * 0.25})`;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.ellipse(sx, sy - tall * 0.45, tall * 0.42, tall * 0.6, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    if (sim.muzzleFlash > 0) {
      const fy = sy - tall * 0.95;
      this.glow(sx + 1, fy, tall * 0.28, "255,170,60", 0.9);
      this.glow(sx + 1, fy, tall * 0.11, "255,250,220", 1);
    }
  }

  private drawGround() {
    const { ctx } = this;
    const { w, h } = this.sim;

    const sky = ctx.createLinearGradient(0, 0, 0, this.sim.horizonY * 2);
    sky.addColorStop(0, "#0a0808");
    sky.addColorStop(1, "#1a1410");
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, w, this.sim.horizonY + 20);

    const moonX = w * 0.76 - this.sim.player.pos.x * 3;
    const moonY = this.sim.horizonY * 0.5;
    const glow = ctx.createRadialGradient(moonX, moonY, 0, moonX, moonY, w * 0.45);
    glow.addColorStop(0, "rgba(255,170,110,0.22)");
    glow.addColorStop(1, "rgba(255,170,110,0)");
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, w, this.sim.horizonY + 20);
    ctx.fillStyle = "#e8c9a0";
    ctx.beginPath();
    ctx.arc(moonX, moonY, Math.max(5, this.sim.horizonY * 0.14), 0, Math.PI * 2);
    ctx.fill();

    this.drawSkyline(0.55, "#0d0a08", 6, 7);
    this.drawSkyline(1, "#15110d", 16, 11);

    const groundGrad = ctx.createLinearGradient(0, this.sim.horizonY, 0, h);
    groundGrad.addColorStop(0, "#1a1510");
    groundGrad.addColorStop(1, "#2a2218");
    ctx.fillStyle = groundGrad;
    ctx.fillRect(0, this.sim.horizonY, w, h - this.sim.horizonY);

    const nearL = w / 2 - this.sim.roadHalfAt(this.sim.groundY);
    const nearR = w / 2 + this.sim.roadHalfAt(this.sim.groundY);
    const farL = w / 2 - this.sim.roadHalfAt(this.sim.horizonY);
    const farR = w / 2 + this.sim.roadHalfAt(this.sim.horizonY);

    const roadGrad = ctx.createLinearGradient(0, this.sim.horizonY, 0, this.sim.groundY);
    roadGrad.addColorStop(0, "#1f1f1f");
    roadGrad.addColorStop(1, "#363636");
    ctx.fillStyle = roadGrad;
    ctx.beginPath();
    ctx.moveTo(farL, this.sim.horizonY);
    ctx.lineTo(farR, this.sim.horizonY);
    ctx.lineTo(nearR, this.sim.groundY);
    ctx.lineTo(nearL, this.sim.groundY);
    ctx.closePath();
    ctx.fill();

    ctx.save();
    ctx.clip();
    const overlay = ctx.createRadialGradient(w / 2, this.sim.groundY * 1.1, 0, w / 2, this.sim.groundY * 1.1, this.sim.groundY);
    overlay.addColorStop(0, "rgba(255,200,150,0.05)");
    overlay.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = overlay;
    ctx.fillRect(0, 0, w, h);
    ctx.restore();

    ctx.strokeStyle = "#6a5a3a";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(farL, this.sim.horizonY);
    ctx.lineTo(nearL, this.sim.groundY);
    ctx.moveTo(farR, this.sim.horizonY);
    ctx.lineTo(nearR, this.sim.groundY);
    ctx.stroke();

    const span = this.sim.groundY - this.sim.horizonY;
    const dashCount = 18;
    const dashLen = span / dashCount;
    for (let i = 0; i < dashCount; i++) {
      const k = (i + (this.sim.groundOffset % dashLen) / dashLen) / dashCount;
      if (k < 0 || k > 1) continue;
      const y1 = this.sim.horizonY + k * (this.sim.groundY - this.sim.horizonY);
      const y2 = this.sim.horizonY + Math.min(1, k + 0.035) * (this.sim.groundY - this.sim.horizonY);
      const sc1 = this.sim.scaleAt(y1);
      const sc2 = this.sim.scaleAt(y2);
      ctx.fillStyle = "rgba(212,194,106,0.9)";
      ctx.beginPath();
      ctx.moveTo(w / 2 - 2 * sc1, y1);
      ctx.lineTo(w / 2 + 2 * sc1, y1);
      ctx.lineTo(w / 2 + 2.5 * sc2, y2);
      ctx.lineTo(w / 2 - 2.5 * sc2, y2);
      ctx.closePath();
      ctx.fill();
    }

    ctx.fillStyle = "rgba(0,0,0,0.35)";
    for (let i = 0; i < 20; i++) {
      const ry = this.sim.horizonY + ((i * 137 + this.sim.groundOffset) % span);
      const rLane = ((i * 53) % 100) / 50 - 1;
      const rx = this.sim.toScreenX(rLane * 0.85, ry);
      const sc = this.sim.scaleAt(ry);
      ctx.beginPath();
      ctx.ellipse(rx, ry, 16 * sc, 5 * sc, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    this.drawScenery(span);

    const postCount = 5;
    for (let i = 0; i < postCount; i++) {
      const y = this.sim.horizonY + (((i * span) / postCount + this.sim.groundOffset) % span);
      const sc = this.sim.scaleAt(y);
      const top = y - 90 * sc;
      for (const side of [-1, 1]) {
        const x = this.sim.toScreenX(side * 1.14, y);
        const lampX = x - side * 12 * sc;
        ctx.fillStyle = "#26211c";
        ctx.fillRect(x - 1.5 * sc, top, 3 * sc, 90 * sc);
        ctx.fillRect(Math.min(x, lampX), top, 12 * sc, 2 * sc);
        // Every third lamp is dead, so the row does not read as a repeating pattern.
        if ((i + (side > 0 ? 1 : 0)) % 3 === 0) continue;
        const lamp = ctx.createRadialGradient(lampX, top, 0, lampX, top, 34 * sc);
        lamp.addColorStop(0, "rgba(255,200,120,0.55)");
        lamp.addColorStop(1, "rgba(255,200,120,0)");
        ctx.fillStyle = lamp;
        ctx.fillRect(lampX - 34 * sc, top - 34 * sc, 68 * sc, 68 * sc);
        const pool = ctx.createRadialGradient(lampX, y, 0, lampX, y, 40 * sc);
        pool.addColorStop(0, "rgba(255,200,120,0.12)");
        pool.addColorStop(1, "rgba(255,200,120,0)");
        ctx.fillStyle = pool;
        ctx.fillRect(lampX - 40 * sc, y - 14 * sc, 80 * sc, 28 * sc);
      }
    }
  }

  // Wrecks and barriers beside the road. Each slot's shape, angle and distance from the kerb come from
  // its index and how many times it has wrapped, so the roadside varies without any stored state.
  private drawScenery(span: number) {
    const { sim } = this;
    const assets = getAssets();
    if (!assets) return;
    const slots = 4;
    const props: { y: number; side: number; seed: number }[] = [];
    for (let i = 0; i < slots; i++) {
      const travelled = (i * span) / slots + span * 0.13 + sim.groundOffset;
      for (const side of [-1, 1]) {
        props.push({
          y: sim.horizonY + (travelled % span),
          side,
          seed: i * 7 + Math.floor(travelled / span) * 13 + (side > 0 ? 5 : 0),
        });
      }
    }
    props.sort((a, b) => a.y - b.y);
    for (const { y, side, seed } of props) {
      const stack = assets.stacks.scenery[seed % assets.stacks.scenery.length];
      const sc = sim.scaleAt(y);
      const x = sim.toScreenX(side * (1.24 + (seed % 4) * 0.06), y);
      this.ctx.fillStyle = "rgba(0,0,0,0.45)";
      this.ctx.beginPath();
      this.ctx.ellipse(x, y + 2 * sc, 48 * sc, 17 * sc, 0, 0, Math.PI * 2);
      this.ctx.fill();
      stack.draw(this.ctx, x, y, sc * 1.9, seed * 2.39);
      // Every third wreck is still burning.
      if (seed % 3 === 0) {
        const flicker = 0.35 + Math.sin(sim.t * 9 + seed) * 0.12;
        this.glow(x, y - stack.height(sc * 1.9), 42 * sc, "255,140,50", flicker);
      }
    }
  }

  private drawSkyline(heightMul: number, color: string, parallax: number, seed: number) {
    const { ctx } = this;
    const { w } = this.sim;
    const unit = this.sim.horizonY / 80;
    let x = -40 - this.sim.player.pos.x * parallax;
    for (let i = 0; x < w + 40; i++) {
      const bw = 16 + ((i * seed * 7) % 30);
      const bh = (14 + ((i * seed * 13) % 40)) * heightMul * unit;
      ctx.fillStyle = color;
      ctx.fillRect(x, this.sim.horizonY - bh, bw, bh + 1);
      ctx.fillStyle = "rgba(255,190,110,0.5)";
      for (let wy = 4; wy < bh - 4; wy += 7) {
        for (let wx = 3; wx < bw - 4; wx += 6) {
          if ((i * 31 + wx * 17 + wy * 13 + seed) % 11 === 0) ctx.fillRect(x + wx, this.sim.horizonY - bh + wy, 2, 2);
        }
      }
      x += bw + ((i * seed) % 9);
    }
  }

  private drawVignette() {
    const { ctx } = this;
    const { w, h } = this.sim;
    const g = ctx.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.25, w / 2, h / 2, Math.max(w, h) * 0.75);
    g.addColorStop(0, "rgba(0,0,0,0)");
    g.addColorStop(1, "rgba(0,0,0,0.6)");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
  }

  private drawBullet(b: Bullet) {
    const { ctx } = this;
    const yNow = b.pos.y;
    const back = 30 / Math.max(1, Math.abs(b.vel.y));
    const yTail = Math.max(this.sim.horizonY, Math.min(this.sim.groundY, yNow - b.vel.y * back));
    const xNow = this.sim.toScreenX(b.pos.x, yNow);
    const xTail = this.sim.toScreenX(b.pos.x - b.vel.x * back, yTail);
    const scNow = this.sim.scaleAt(yNow);
    const scTail = this.sim.scaleAt(yTail);

    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    const g = ctx.createLinearGradient(xTail, yTail, xNow, yNow);
    g.addColorStop(0, "rgba(255,200,80,0)");
    g.addColorStop(0.6, "rgba(255,200,80,0.5)");
    g.addColorStop(1, "rgba(255,240,180,1)");
    ctx.strokeStyle = g;
    ctx.lineCap = "round";
    ctx.lineWidth = Math.max(1.5, 3 * ((scNow + scTail) * 0.5));
    ctx.beginPath();
    ctx.moveTo(xTail, yTail);
    ctx.lineTo(xNow, yNow);
    ctx.stroke();

    ctx.fillStyle = "#ffffff";
    ctx.beginPath();
    ctx.arc(xNow, yNow, Math.max(1, 2 * scNow), 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  private drawBlood(s: BloodSplat) {
    const { ctx } = this;
    const fade = Math.max(0, 1 - s.t / 6);
    ctx.save();
    ctx.translate(this.sim.toScreenX(s.pos.x, s.pos.y), s.pos.y);
    ctx.globalAlpha = 0.4 + fade * 0.3;
    ctx.fillStyle = "#3a0606";
    for (const p of s.particles) {
      ctx.beginPath();
      ctx.arc(p.dx, p.dy, p.r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 0.5 + fade * 0.3;
    ctx.fillStyle = "#5a0a0a";
    ctx.beginPath();
    ctx.ellipse(0, 0, 5, 3, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  private drawDeath(x: number, y: number, r: number, t: number) {
    const life = t / 0.4;
    this.ctx.save();
    const { ctx } = this;
    const radius = r * (1 + life * 1.6);
    const cy = y - r * 1.5;
    const g = ctx.createRadialGradient(x, cy, 0, x, cy, radius);
    g.addColorStop(0, `rgba(170,20,20,${(1 - life) * 0.55})`);
    g.addColorStop(1, "rgba(120,10,10,0)");
    ctx.fillStyle = g;
    ctx.fillRect(x - radius, cy - radius, radius * 2, radius * 2);
    ctx.restore();
  }
}
