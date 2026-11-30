import { getAssets } from "./assets";
import { BANNER_TIME, DEATH_TIME, KINDS, MAX_VISIBLE_ALLIES, PICKUPS, gateStyle, type Simulation } from "./sim";
import type { Barrel, BloodSplat, Bullet, Enemy, Explosion, Floater, Gate, Pickup, Spit } from "./types";

export class Renderer {
  constructor(
    private ctx: CanvasRenderingContext2D,
    private sim: Simulation
  ) {}

  render() {
    const { ctx } = this;
    const shakeActive = this.sim.shakeT > 0;
    if (shakeActive) {
      ctx.save();
      const mag = this.sim.shakeT * 8;
      ctx.translate((Math.random() - 0.5) * mag, (Math.random() - 0.5) * mag);
    }

    this.drawGround();
    for (const s of this.sim.bloods) this.drawBlood(s);
    for (const d of this.sim.deaths) this.drawDeath(d.pos.x, d.pos.y, d.radius, d.t);

    const barrelsSorted = [...this.sim.barrels].sort((a, b) => a.pos.y - b.pos.y);
    for (const ba of barrelsSorted) this.drawBarrel(ba);
    for (const p of this.sim.pickups) this.drawPickup(p);

    const gatesSorted = [...this.sim.gates].sort((a, b) => a.y - b.y);
    for (const g of gatesSorted) this.drawGate(g);

    const depthSorted = [...this.sim.enemies].sort((a, b) => a.pos.y - b.pos.y);
    const assets = getAssets();
    for (const e of depthSorted) {
      if (assets) this.drawZombieSprite(e, assets);
      else this.drawZombieFallback(e);
    }
    for (const b of this.sim.bullets) this.drawBullet(b);
    for (const sp of this.sim.spits) this.drawSpit(sp);
    this.drawFog();

    if (assets) {
      this.drawCompanions(assets);
      this.drawSoldierSprite(assets);
    } else {
      this.drawSoldierFallback();
    }

    for (const ex of this.sim.explosions) this.drawExplosion(ex);
    for (const f of this.sim.floaters) this.drawFloater(f);

    this.drawVignette();
    if (shakeActive) this.ctx.restore();
    this.drawOverlays();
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
    ctx.strokeStyle = `rgba(120,255,90,${pulse})`;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(lx, this.sim.playerScreenY + 14, 22, 8, 0, 0, Math.PI * 2);
    ctx.stroke();

    const sx = this.sim.toScreenX(sp.pos.x, sp.pos.y);
    const r = 7 * this.sim.scaleAt(sp.pos.y) + 2;
    ctx.globalCompositeOperation = "lighter";
    const g = ctx.createRadialGradient(sx, sp.pos.y, 0, sx, sp.pos.y, r * 2.5);
    g.addColorStop(0, "rgba(200,255,150,1)");
    g.addColorStop(0.4, "rgba(90,230,60,0.8)");
    g.addColorStop(1, "rgba(90,230,60,0)");
    ctx.fillStyle = g;
    ctx.fillRect(sx - r * 2.5, sp.pos.y - r * 2.5, r * 5, r * 5);
    ctx.restore();
  }

  private drawPickup(p: Pickup) {
    const { ctx } = this;
    const sx = this.sim.toScreenX(p.pos.x, p.pos.y);
    const r = 15 * this.sim.scaleAt(p.pos.y) * (1 + Math.sin(this.sim.t * 7) * 0.08);
    const color = PICKUPS[p.kind].color;

    ctx.save();
    ctx.translate(sx, p.pos.y);
    const glow = ctx.createRadialGradient(0, 0, 0, 0, 0, r * 2.4);
    glow.addColorStop(0, `rgba(${color},0.45)`);
    glow.addColorStop(1, `rgba(${color},0)`);
    ctx.fillStyle = glow;
    ctx.fillRect(-r * 2.4, -r * 2.4, r * 4.8, r * 4.8);
    ctx.fillStyle = "rgba(10,10,14,0.9)";
    ctx.strokeStyle = `rgb(${color})`;
    ctx.lineWidth = Math.max(1.5, r * 0.16);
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

  private drawBarrel(ba: Barrel) {
    const { ctx } = this;
    const sx = this.sim.toScreenX(ba.pos.x, ba.pos.y);
    const sc = this.sim.scaleAt(ba.pos.y);
    const w = 28 * sc;
    const h = 36 * sc;
    const y = ba.pos.y;

    ctx.save();
    ctx.fillStyle = "rgba(0,0,0,0.5)";
    ctx.beginPath();
    ctx.ellipse(sx, y + h * 0.45, w * 0.55, w * 0.18, 0, 0, Math.PI * 2);
    ctx.fill();

    const flash = ba.hitFlash > 0;
    const body = ctx.createLinearGradient(sx - w / 2, 0, sx + w / 2, 0);
    body.addColorStop(0, flash ? "#ffffff" : "#4a1414");
    body.addColorStop(0.4, flash ? "#ffeaea" : "#a83030");
    body.addColorStop(0.65, flash ? "#ffeaea" : "#c04040");
    body.addColorStop(1, flash ? "#ffffff" : "#4a1414");
    ctx.fillStyle = body;
    ctx.fillRect(sx - w / 2, y - h * 0.55, w, h);

    ctx.fillStyle = "rgba(0,0,0,0.45)";
    ctx.fillRect(sx - w / 2, y - h * 0.45, w, 2);
    ctx.fillRect(sx - w / 2, y + h * 0.20, w, 2);

    ctx.fillStyle = "#2e0a0a";
    ctx.fillRect(sx - w * 0.28, y - h * 0.10, w * 0.56, 2);
    ctx.fillStyle = "#fff2a0";
    ctx.font = `bold ${Math.max(10, 14 * sc)}px monospace`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("!", sx, y - h * 0.05);
    ctx.restore();
  }

  private drawExplosion(ex: Explosion) {
    const { ctx } = this;
    const life = ex.t / 0.45;
    const r = ex.radius * (0.25 + life * 1.0);
    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    const g = ctx.createRadialGradient(ex.pos.x, ex.pos.y, 0, ex.pos.x, ex.pos.y, r);
    g.addColorStop(0, `rgba(255,240,180,${(1 - life) * 0.9})`);
    g.addColorStop(0.4, `rgba(255,140,40,${(1 - life) * 0.7})`);
    g.addColorStop(1, `rgba(120,30,10,0)`);
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(ex.pos.x, ex.pos.y, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = `rgba(255,200,100,${(1 - life) * 0.8})`;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(ex.pos.x, ex.pos.y, r * 0.9, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  private drawCompanions(assets: NonNullable<ReturnType<typeof getAssets>>) {
    const atlas = assets.soldier;
    const visible = Math.min(this.sim.state.allies, MAX_VISIBLE_ALLIES);
    const frame = this.sim.t * 0.5 * atlas.fps;
    for (let i = 0; i < visible; i++) {
      let offset: number;
      let sy: number;
      if (i < 6) {
        const side = i % 2 === 0 ? -1 : 1;
        const ring = Math.floor(i / 2) + 1;
        offset = side * 0.12 * ring;
        sy = this.sim.playerScreenY + 6 + ring * 3;
      } else {
        const row = 1 + Math.floor((i - 6) / 7);
        offset = (((i - 6) % 7) - 3) * 0.12 + (row % 2 ? 0.06 : 0);
        sy = this.sim.playerScreenY + 12 + row * 16;
      }
      const lane = Math.max(-0.95, Math.min(0.95, this.sim.player.pos.x + offset));
      const sx = this.sim.toScreenX(lane, sy);
      const sc = this.sim.scaleAt(sy) * 0.78;
      atlas.draw(this.ctx, frame + i, sx, sy, sc);
    }
  }

  private drawGate(g: Gate) {
    const { ctx } = this;
    const y = g.y;
    const thicknessScreen = 22 * this.sim.scaleAt(y);
    const topY = y - thicknessScreen;
    const bottomY = y + 4;

    const leftLaneAtTop = g.side === "left" ? -1 : 0;
    const rightLaneAtTop = g.side === "left" ? 0 : 1;

    const tlX = this.sim.toScreenX(leftLaneAtTop, topY);
    const trX = this.sim.toScreenX(rightLaneAtTop, topY);
    const blX = this.sim.toScreenX(leftLaneAtTop, bottomY);
    const brX = this.sim.toScreenX(rightLaneAtTop, bottomY);

    const style = gateStyle(g);
    const baseColor = style.color;
    const fillA = 0.32;
    const edgeA = 0.9;

    ctx.save();
    ctx.fillStyle = `rgba(${baseColor},${fillA})`;
    ctx.beginPath();
    ctx.moveTo(tlX, topY);
    ctx.lineTo(trX, topY);
    ctx.lineTo(brX, bottomY);
    ctx.lineTo(blX, bottomY);
    ctx.closePath();
    ctx.fill();

    ctx.strokeStyle = `rgba(${baseColor},${edgeA})`;
    ctx.lineWidth = Math.max(2, 3 * this.sim.scaleAt(y));
    ctx.beginPath();
    const postThickness = Math.max(3, 4 * this.sim.scaleAt(y));
    ctx.moveTo(tlX, topY);
    ctx.lineTo(blX, bottomY);
    ctx.moveTo(trX, topY);
    ctx.lineTo(brX, bottomY);
    ctx.stroke();
    void postThickness;

    ctx.globalCompositeOperation = "lighter";
    ctx.fillStyle = `rgba(${baseColor},0.15)`;
    ctx.beginPath();
    ctx.moveTo(tlX, topY);
    ctx.lineTo(trX, topY);
    ctx.lineTo(trX, topY + thicknessScreen * 0.35);
    ctx.lineTo(tlX, topY + thicknessScreen * 0.35);
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    const cx = (tlX + trX + blX + brX) / 4;
    const cy = (topY + bottomY) / 2;
    const sc = this.sim.scaleAt(y);
    const label = style.label;
    const fontPx = Math.round(Math.max(18, 36 * sc) * (label.length > 3 ? 0.62 : 1));
    ctx.save();
    ctx.font = `bold ${fontPx}px monospace`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillStyle = "rgba(0,0,0,0.6)";
    ctx.fillText(label, cx + 2, cy + 2);
    ctx.fillStyle = "#ffffff";
    ctx.fillText(label, cx, cy);
    if (g.hits > 0) {
      const bw = 44 * sc;
      const by = cy + fontPx * 0.6;
      ctx.fillStyle = "rgba(0,0,0,0.6)";
      ctx.fillRect(cx - bw / 2, by, bw, Math.max(2, 3 * sc));
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(cx - bw / 2, by, bw * (g.hits / (3 + g.bumps * 3)), Math.max(2, 3 * sc));
    }
    ctx.restore();
  }

  private drawZombieSprite(e: Enemy, assets: NonNullable<ReturnType<typeof getAssets>>) {
    const kind = KINDS[e.kind];
    const atlas = e.hitFlash > 0 ? assets.zombieFlash : assets.zombies[e.kind];
    const sx = this.sim.toScreenX(e.pos.x, e.pos.y);
    const baseSc = this.sim.scaleAt(e.pos.y);
    const pulse = e.kind === "exploder" ? 1 + Math.sin(this.sim.t * 12 + e.phase) * 0.08 : 1;
    const sc = baseSc * kind.size * pulse;
    const speed = e.kind === "runner" ? 2 : 1;
    const frame = this.sim.t * atlas.fps * speed + (e.phase / (Math.PI * 2)) * atlas.frameCount;
    const { ctx } = this;

    ctx.save();
    ctx.translate(sx, e.pos.y);
    ctx.scale(kind.stretch, 1);
    atlas.draw(ctx, frame, 0, 0, sc);
    ctx.restore();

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

  private drawZombieFallback(e: Enemy) {
    const sx = this.sim.toScreenX(e.pos.x, e.pos.y);
    const sc = this.sim.scaleAt(e.pos.y);
    const r = e.radius * sc;
    this.drawZombieProc(sx, e.pos.y, r, e.phase, e.hitFlash);
  }

  private drawSoldierSprite(assets: NonNullable<ReturnType<typeof getAssets>>) {
    const atlas = assets.soldier;
    const bob = Math.sin(this.sim.t * 3) * 0.5;
    const recoil = this.sim.muzzleFlash > 0 ? 2.5 : 0;
    const frame = this.sim.t * 0.5 * atlas.fps;
    const sy = this.sim.playerScreenY + bob + recoil;
    const sx = this.sim.toScreenX(this.sim.player.pos.x, sy);
    const sc = this.sim.scaleAt(sy);
    const flicker = this.sim.hurtFlash > 0 && Math.floor(this.sim.hurtFlash * 16) % 2 === 0;
    this.ctx.globalAlpha = flicker ? 0.3 : 1;
    atlas.draw(this.ctx, frame, sx, sy, sc);
    this.ctx.globalAlpha = 1;

    if (this.sim.state.shield) {
      const { ctx } = this;
      ctx.save();
      ctx.strokeStyle = `rgba(${PICKUPS.shield.color},${0.6 + Math.sin(this.sim.t * 6) * 0.25})`;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(sx, sy, 34 * sc, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    if (this.sim.muzzleFlash > 0) {
      const { ctx } = this;
      const fy = sy - atlas.frameH * atlas.anchorY * 0.9 * sc;
      ctx.save();
      ctx.globalCompositeOperation = "lighter";
      ctx.fillStyle = "#fff4a0";
      ctx.beginPath();
      ctx.arc(sx, fy, 6 * sc, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "rgba(255,160,40,0.5)";
      ctx.beginPath();
      ctx.arc(sx, fy, 12 * sc, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  private drawSoldierFallback() {
    const sx = this.sim.toScreenX(this.sim.player.pos.x, this.sim.playerScreenY);
    this.drawSoldierProc(sx, this.sim.playerScreenY);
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

  private drawSoldierProc(x: number, y: number) {
    const { ctx } = this;
    const bob = Math.sin(this.sim.t * 3) * 0.6;
    const recoil = this.sim.muzzleFlash > 0 ? 2.5 : 0;
    const r = 18;
    ctx.save();
    ctx.translate(x, y + bob + recoil);
    ctx.fillStyle = "rgba(0,0,0,0.55)";
    ctx.beginPath();
    ctx.ellipse(0, 14, 18, 6, 0, 0, Math.PI * 2);
    ctx.fill();
    const torsoGrad = ctx.createLinearGradient(-r, 0, r, 0);
    torsoGrad.addColorStop(0, "#2c3a1e");
    torsoGrad.addColorStop(0.5, "#45582b");
    torsoGrad.addColorStop(1, "#2c3a1e");
    ctx.fillStyle = torsoGrad;
    ctx.beginPath();
    ctx.moveTo(-r * 0.75, -6);
    ctx.lineTo(r * 0.75, -6);
    ctx.lineTo(r * 0.65, 12);
    ctx.lineTo(-r * 0.65, 12);
    ctx.closePath();
    ctx.fill();
    const headGrad = ctx.createRadialGradient(-2, -r * 0.9, 1, 0, -r * 0.8, r * 0.6);
    headGrad.addColorStop(0, "#c9a07a");
    headGrad.addColorStop(1, "#7a5a3a");
    ctx.fillStyle = headGrad;
    ctx.beginPath();
    ctx.arc(0, -r * 0.7, r * 0.45, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#4a5028";
    ctx.beginPath();
    ctx.arc(0, -r * 0.8, r * 0.5, Math.PI, 0);
    ctx.fill();
    ctx.fillStyle = "#22221e";
    ctx.fillRect(-3, -r * 1.8, 6, r * 1.5);
    ctx.restore();
  }

  private drawZombieProc(x: number, y: number, r: number, phase: number, hitFlash: number) {
    const { ctx } = this;
    const swing = Math.sin(this.sim.t * 5 + phase);
    const bodyBob = Math.abs(swing) * 1.2;
    ctx.save();
    ctx.translate(x, y - bodyBob);
    ctx.fillStyle = "rgba(0,0,0,0.45)";
    ctx.beginPath();
    ctx.ellipse(0, r * 0.95 + bodyBob, r * 0.65, r * 0.22, 0, 0, Math.PI * 2);
    ctx.fill();
    const shirtGrad = ctx.createLinearGradient(0, -r * 0.1, 0, r * 0.6);
    shirtGrad.addColorStop(0, hitFlash > 0 ? "#ffe0e0" : "#7a1a1a");
    shirtGrad.addColorStop(1, hitFlash > 0 ? "#ffb0b0" : "#3a0a0a");
    ctx.fillStyle = shirtGrad;
    ctx.fillRect(-r * 0.6, -r * 0.1, r * 1.2, r * 0.7);
    const headFill = hitFlash > 0 ? "#ffffff" : "#7da058";
    ctx.fillStyle = headFill;
    ctx.beginPath();
    ctx.arc(0, -r * 0.45, r * 0.46, 0, Math.PI * 2);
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
    const { ctx } = this;
    const life = t / 0.4;
    const alpha = 1 - life;
    const radius = r + life * r * 1.2;
    ctx.save();
    ctx.globalAlpha = alpha * 0.7;
    ctx.strokeStyle = "#fca5a5";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(x, y, radius, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = "#fef3c7";
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      const d = life * r * 2.2;
      ctx.beginPath();
      ctx.arc(x + Math.cos(a) * d, y + Math.sin(a) * d, 2 + (1 - life) * 2, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }
}
