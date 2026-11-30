import type { Barrel, BloodSplat, Bullet, DeathFX, Enemy, Explosion, Floater, Gate, GameState, Player } from "./types";
import { BULLET_SPEED, ENEMY_SPEED, PLAYER_RADIUS } from "./constants";
import { initAudio, playSound, resumeAudio, startMusic, stopMusic, suspendAudio } from "./audio";
import { getAssets } from "./assets";
import type { Upgrades } from "./api";

type Listener = (s: GameState) => void;

const DEFAULT_UPGRADES: Upgrades = { damage: 0, fireRate: 0, maxHp: 0, startAllies: 0 };

const KINDS = {
  grunt: { score: 10, coins: 1, kills: 1, dmg: 1, radius: 14, speed: 1, size: 1.8, stretch: 1 },
  runner: { score: 15, coins: 1, kills: 1, dmg: 1, radius: 12, speed: 1.7, size: 1.5, stretch: 0.8 },
  tank: { score: 40, coins: 3, kills: 2, dmg: 2, radius: 24, speed: 0.6, size: 2.5, stretch: 1.25 },
  boss: { score: 200, coins: 50, kills: 5, dmg: 3, radius: 38, speed: 0.18, size: 3.0, stretch: 1 },
} as const;

// Screen-space speed of everything that sits on the road (gates, barrels, blood, props).
const GROUND_SPEED = ENEMY_SPEED * 0.45;
const DEATH_TIME = 1.1;
const BANNER_TIME = 1.8;
const MAX_VISIBLE_ALLIES = 20;

function freshState(): GameState {
  return {
    wave: 1,
    score: 0,
    coins: 0,
    hp: 5,
    maxHp: 5,
    allies: 0,
    gameOver: false,
    durationMs: 0,
    started: false,
    paused: false,
    waveKills: 0,
    waveTarget: 15,
  };
}

export class GameEngine {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private dpr = 1;
  private w = 0;
  private h = 0;

  private horizonY = 0;
  private groundY = 0;
  private playerScreenY = 0;

  private upgrades: Upgrades = DEFAULT_UPGRADES;
  private player: Player = {
    pos: { x: 0, y: 0 },
    radius: PLAYER_RADIUS,
    fireRate: 6,
    damage: 1,
    hp: 3,
  };
  private bullets: Bullet[] = [];
  private enemies: Enemy[] = [];
  private deaths: DeathFX[] = [];
  private bloods: BloodSplat[] = [];
  private gates: Gate[] = [];
  private barrels: Barrel[] = [];
  private explosions: Explosion[] = [];
  private t = 0;
  private nextGateId = 1;
  private gateAccum = 0;
  private bossAccum = 0;
  private barrelAccum = 0;
  private shakeT = 0;
  private spawnCount = 0;
  private floaters: Floater[] = [];
  private banner: { text: string; color: string; t: number } | null = null;
  private hurtFlash = 0;
  private gateFlash = { t: 0, color: "80,160,255" };
  private hitStop = 0;
  private dyingT = 0;
  private groundOffset = 0;
  private keys = { left: false, right: false };

  private state: GameState = freshState();
  private listener: Listener;

  private lastFrame = 0;
  private fireAccum = 0;
  private enemyAccum = 0;
  private rafId = 0;
  private running = false;
  private muzzleFlash = 0;

  private pointer = { active: false, x: 0 };
  private detach: (() => void) | null = null;

  constructor(canvas: HTMLCanvasElement, listener: Listener, upgrades: Upgrades = DEFAULT_UPGRADES) {
    this.canvas = canvas;
    this.ctx = canvas.getContext("2d")!;
    this.listener = listener;
    this.upgrades = upgrades;
    this.applyUpgrades();
  }

  private applyUpgrades() {
    this.player.damage = 1 + this.upgrades.damage;
    this.player.fireRate = 6 + this.upgrades.fireRate;
    const maxHp = 5 + this.upgrades.maxHp;
    this.state.maxHp = maxHp;
    this.state.hp = maxHp;
    this.state.allies = this.upgrades.startAllies;
  }

  start() {
    this.running = true;
    this.resize();
    this.player.pos.x = 0;
    this.player.pos.y = this.playerScreenY;
    this.attach();
    this.lastFrame = performance.now();
    this.loop(this.lastFrame);
    this.listener({ ...this.state });
  }

  begin() {
    initAudio();
    startMusic();
    this.state.started = true;
    this.banner = { text: "WAVE 1", color: "#ffe08a", t: 0 };
    this.listener({ ...this.state });
  }

  setPaused(paused: boolean) {
    if (!this.state.started || this.state.gameOver || this.state.paused === paused) return;
    this.state.paused = paused;
    this.pointer.active = false;
    this.keys.left = this.keys.right = false;
    if (paused) suspendAudio();
    else resumeAudio();
    this.listener({ ...this.state });
  }

  reset() {
    this.bullets = [];
    this.enemies = [];
    this.deaths = [];
    this.bloods = [];
    this.gates = [];
    this.barrels = [];
    this.explosions = [];
    this.fireAccum = 0;
    this.enemyAccum = 0;
    this.gateAccum = 0;
    this.bossAccum = 0;
    this.barrelAccum = 0;
    this.shakeT = 0;
    this.spawnCount = 0;
    this.muzzleFlash = 0;
    this.floaters = [];
    this.hurtFlash = 0;
    this.gateFlash.t = 0;
    this.hitStop = 0;
    this.dyingT = 0;
    this.state = freshState();
    this.applyUpgrades();
    this.player.pos.x = 0;
    this.player.pos.y = this.playerScreenY;
    this.begin();
  }

  stop() {
    this.running = false;
    cancelAnimationFrame(this.rafId);
    this.detach?.();
  }

  private attach() {
    const onResize = () => {
      this.resize();
      this.player.pos.y = this.playerScreenY;
    };
    const onDown = (sx: number) => {
      this.pointer.active = true;
      this.pointer.x = this.clampLane(this.screenToLaneX(sx, this.playerScreenY));
    };
    const onMove = (sx: number) => {
      if (this.pointer.active) this.pointer.x = this.clampLane(this.screenToLaneX(sx, this.playerScreenY));
    };
    const onUp = () => {
      this.pointer.active = false;
    };

    const pd = (e: PointerEvent) => {
      this.canvas.setPointerCapture(e.pointerId);
      onDown(this.canvasX(e.clientX));
    };
    const onKey = (e: KeyboardEvent) => {
      const down = e.type === "keydown";
      if (e.key === "ArrowLeft" || e.key === "a" || e.key === "A") this.keys.left = down;
      if (e.key === "ArrowRight" || e.key === "d" || e.key === "D") this.keys.right = down;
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
    return ((clientX - r.left) / r.width) * this.w;
  }

  private resize() {
    this.dpr = window.devicePixelRatio || 1;
    const r = this.canvas.getBoundingClientRect();
    this.w = Math.floor(r.width);
    this.h = Math.floor(r.height);
    this.canvas.width = this.w * this.dpr;
    this.canvas.height = this.h * this.dpr;
    this.ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    this.horizonY = this.h * 0.1;
    this.groundY = this.h * 1.0;
    this.playerScreenY = this.h * 0.85;
  }

  private perspT(y: number): number {
    const t = (y - this.horizonY) / (this.groundY - this.horizonY);
    return Math.max(0, Math.min(1, t));
  }

  private scaleAt(y: number): number {
    const t = this.perspT(y);
    return 0.18 + t * t * 0.92;
  }

  private roadHalfAt(y: number): number {
    const t = this.perspT(y);
    const halfFar = this.w * 0.18;
    const halfNear = this.w * 0.52;
    return halfFar + t * t * (halfNear - halfFar);
  }

  private toScreenX(laneX: number, y: number): number {
    return this.w / 2 + laneX * this.roadHalfAt(y);
  }

  private screenToLaneX(sx: number, y: number): number {
    const half = this.roadHalfAt(y);
    return half > 0 ? (sx - this.w / 2) / half : 0;
  }

  private clampLane(lx: number): number {
    return Math.max(-0.9, Math.min(0.9, lx));
  }

  private spawnGatePair() {
    const id = this.nextGateId++;
    const y = this.horizonY + 5;
    const pos = 2 + Math.floor(Math.random() * 8);
    const neg = -(2 + Math.floor(Math.random() * 6));
    const posOnLeft = Math.random() < 0.5;
    const leftVal = posOnLeft ? pos : neg;
    const rightVal = posOnLeft ? neg : pos;
    this.gates.push({ pairId: id, side: "left", y, value: leftVal, passed: false });
    this.gates.push({ pairId: id, side: "right", y, value: rightVal, passed: false });
  }

  private explodeBarrel(ba: Barrel) {
    const bx = this.toScreenX(ba.pos.x, ba.pos.y);
    const sc = this.scaleAt(ba.pos.y);
    const aoeScreen = 110 * sc;
    this.explosions.push({ pos: { x: bx, y: ba.pos.y }, t: 0, radius: aoeScreen });
    this.shakeT = Math.max(this.shakeT, 0.25);
    playSound("explosion");

    for (const e of this.enemies) {
      const ex = this.toScreenX(e.pos.x, e.pos.y);
      const dx = ex - bx;
      const dy = e.pos.y - ba.pos.y;
      if (dx * dx + dy * dy <= aoeScreen * aoeScreen) {
        e.hp -= 8;
        e.hitFlash = 0.15;
        this.spawnBlood(ex, e.pos.y, 6, this.scaleAt(e.pos.y));
      }
    }
    for (const other of this.barrels) {
      if (other === ba || other.hp <= 0) continue;
      const ox = this.toScreenX(other.pos.x, other.pos.y);
      const dx = ox - bx;
      const dy = other.pos.y - ba.pos.y;
      if (dx * dx + dy * dy <= aoeScreen * aoeScreen) {
        other.hp = 0;
      }
    }
  }

  private applyGate(value: number) {
    if (value >= 0) {
      this.state.allies = Math.min(40, this.state.allies + value);
    } else {
      const remaining = this.state.allies + value;
      if (remaining >= 0) {
        this.state.allies = remaining;
      } else {
        this.state.allies = 0;
        this.hurt(-remaining);
      }
    }
    const px = this.toScreenX(this.player.pos.x, this.playerScreenY);
    const color = value >= 0 ? "80,160,255" : "255,70,70";
    this.gateFlash = { t: 0.35, color };
    this.addFloater(px, this.playerScreenY - 70, (value >= 0 ? "+" : "") + value, `rgb(${color})`, 30);
    playSound(value >= 0 ? "gate" : "gateBad");
  }

  private hurt(dmg: number) {
    if (this.dyingT > 0) return;
    this.state.hp = Math.max(0, this.state.hp - dmg);
    this.hurtFlash = 0.45;
    this.shakeT = Math.max(this.shakeT, 0.3);
    const px = this.toScreenX(this.player.pos.x, this.playerScreenY);
    this.addFloater(px, this.playerScreenY - 45, `-${dmg} HP`, "#ff6060", 20);
    navigator.vibrate?.(60);
    if (this.state.hp <= 0) {
      this.dyingT = DEATH_TIME;
      this.shakeT = 0.5;
      stopMusic();
      playSound("gameOver");
    } else {
      playSound("damage");
    }
  }

  private addFloater(x: number, y: number, text: string, color: string, size: number) {
    if (this.floaters.length >= 40) this.floaters.shift();
    this.floaters.push({ pos: { x, y }, t: 0, text, color, size });
  }

  private loop = (now: number) => {
    if (!this.running) return;
    const dt = Math.min(0.05, (now - this.lastFrame) / 1000);
    this.lastFrame = now;
    this.update(dt);
    this.render();
    this.rafId = requestAnimationFrame(this.loop);
  };

  private update(rawDt: number) {
    if (!this.state.started || this.state.paused || this.state.gameOver) return;

    for (const f of this.floaters) {
      f.t += rawDt;
      f.pos.y -= 45 * rawDt;
    }
    this.floaters = this.floaters.filter((f) => f.t < 0.9);
    if (this.banner && (this.banner.t += rawDt) > BANNER_TIME) this.banner = null;
    this.hurtFlash = Math.max(0, this.hurtFlash - rawDt);
    this.gateFlash.t = Math.max(0, this.gateFlash.t - rawDt);
    this.shakeT = Math.max(0, this.shakeT - rawDt);

    if (this.hitStop > 0) {
      this.hitStop -= rawDt;
      return;
    }

    let dt = rawDt;
    const dying = this.dyingT > 0;
    if (dying) {
      this.dyingT -= rawDt;
      if (this.dyingT <= 0) {
        this.state.gameOver = true;
        this.listener({ ...this.state });
        return;
      }
      dt = rawDt * 0.25;
    } else {
      this.state.durationMs += rawDt * 1000;
      if (this.pointer.active) {
        const target = this.pointer.x;
        const k = 10;
        this.player.pos.x += (target - this.player.pos.x) * Math.min(1, k * dt);
      }
      const keyDir = (this.keys.right ? 1 : 0) - (this.keys.left ? 1 : 0);
      this.player.pos.x = this.clampLane(this.player.pos.x + keyDir * 1.8 * dt);
    }

    this.t += dt;
    this.groundOffset += GROUND_SPEED * dt;
    this.muzzleFlash = Math.max(0, this.muzzleFlash - dt);

    if (!dying) this.fireAccum += dt;
    const effectiveFireRate = this.player.fireRate + this.state.allies * 0.5;
    const fireInterval = 1 / effectiveFireRate;
    while (this.fireAccum >= fireInterval) {
      this.fireAccum -= fireInterval;
      this.bullets.push({
        pos: { x: this.player.pos.x, y: this.playerScreenY - 30 },
        vel: { x: 0, y: -BULLET_SPEED * 0.6 },
        damage: this.player.damage,
      });
      const visibleAllies = Math.min(this.state.allies, 6);
      for (let i = 0; i < visibleAllies; i++) {
        const side = i % 2 === 0 ? -1 : 1;
        const ring = Math.floor(i / 2) + 1;
        const offset = side * 0.12 * ring;
        const allyLane = Math.max(-0.95, Math.min(0.95, this.player.pos.x + offset));
        this.bullets.push({
          pos: { x: allyLane, y: this.playerScreenY - 20 },
          vel: { x: 0, y: -BULLET_SPEED * 0.6 },
          damage: this.player.damage,
        });
      }
      this.muzzleFlash = 0.05;
      playSound("shoot");
    }

    for (const b of this.bullets) {
      b.pos.y += b.vel.y * dt;
    }
    this.bullets = this.bullets.filter((b) => b.pos.y > this.horizonY - 10);

    this.gateAccum += dt;
    if (this.gateAccum > 14) {
      this.gateAccum = 0;
      this.spawnGatePair();
    }

    for (const g of this.gates) g.y += GROUND_SPEED * dt;

    for (const b of this.bullets) {
      for (const g of this.gates) {
        if (g.passed) continue;
        const gateHalfThickness = 18;
        if (Math.abs(b.pos.y - g.y) > gateHalfThickness) continue;
        const side = b.pos.x < 0 ? "left" : "right";
        if (side !== g.side) continue;
        if (b.hitGates?.has(g.pairId)) continue;
        g.value += 1;
        if (!b.hitGates) b.hitGates = new Set();
        b.hitGates.add(g.pairId);
      }
    }

    for (const g of this.gates) {
      if (g.passed) continue;
      if (g.y < this.playerScreenY) continue;
      const side = this.player.pos.x < 0 ? "left" : "right";
      if (side !== g.side) continue;
      this.applyGate(g.value);
      for (const other of this.gates) {
        if (other.pairId === g.pairId) other.passed = true;
      }
    }
    this.gates = this.gates.filter((g) => g.y < this.groundY + 40);

    const waveSpawnInterval = Math.max(0.25, 0.6 / (1 + (this.state.wave - 1) * 0.12));
    const waveSpeedMul = 0.45 + (this.state.wave - 1) * 0.03;

    this.enemyAccum += dt;
    if (this.enemyAccum > waveSpawnInterval) {
      this.enemyAccum = 0;
      this.spawnCount++;
      if (this.spawnCount % 5 === 0) {
        const centerLane = (Math.random() - 0.5) * 1.2;
        for (let i = -1; i <= 1; i++) {
          const laneX = Math.max(-0.85, Math.min(0.85, centerLane + i * 0.22));
          this.enemies.push({
            pos: { x: laneX, y: this.horizonY + 5 + i * 8 },
            vel: { x: 0, y: ENEMY_SPEED * waveSpeedMul },
            radius: 24,
            hp: 1,
            maxHp: 1,
            kind: "grunt",
            phase: Math.random() * Math.PI * 2,
            hitFlash: 0,
          });
        }
      } else {
        const roll = Math.random();
        const kind = this.state.wave >= 3 && roll < 0.12 ? "tank" : this.state.wave >= 2 && roll < 0.35 ? "runner" : "grunt";
        const hp = kind === "tank" ? 4 + this.state.wave : 1;
        this.enemies.push({
          pos: { x: (Math.random() - 0.5) * 1.6, y: this.horizonY + 5 },
          vel: { x: 0, y: ENEMY_SPEED * waveSpeedMul * KINDS[kind].speed },
          radius: KINDS[kind].radius,
          hp,
          maxHp: hp,
          kind,
          phase: Math.random() * Math.PI * 2,
          hitFlash: 0,
        });
      }
    }

    this.barrelAccum += dt;
    if (this.barrelAccum > 5.5) {
      this.barrelAccum = 0;
      this.barrels.push({
        pos: { x: (Math.random() - 0.5) * 1.5, y: this.horizonY + 5 },
        hp: 2,
        hitFlash: 0,
      });
    }
    for (const ba of this.barrels) {
      ba.pos.y += GROUND_SPEED * dt;
      ba.hitFlash = Math.max(0, ba.hitFlash - dt);
    }

    for (const b of this.bullets) {
      for (const ba of this.barrels) {
        if (ba.hp <= 0) continue;
        const bx = this.toScreenX(b.pos.x, b.pos.y);
        const ax = this.toScreenX(ba.pos.x, ba.pos.y);
        const dx = bx - ax;
        const dy = b.pos.y - ba.pos.y;
        const r = 16 * this.scaleAt(ba.pos.y);
        if (dx * dx + dy * dy < r * r) {
          ba.hp -= 1;
          ba.hitFlash = 0.08;
          b.pos.y = this.horizonY - 999;
          playSound("hit");
        }
      }
    }

    for (const ba of this.barrels) {
      if (ba.hp > 0) continue;
      this.explodeBarrel(ba);
    }
    this.barrels = this.barrels.filter((ba) => ba.hp > 0 && ba.pos.y < this.groundY + 30);

    for (const ex of this.explosions) ex.t += dt;
    this.explosions = this.explosions.filter((ex) => ex.t < 0.45);

    this.bossAccum += dt;
    if (this.bossAccum > 30 && !this.enemies.some((e) => e.kind === "boss")) {
      this.bossAccum = 0;
      const bossHp = 50 + this.state.wave * 10;
      this.enemies.push({
        pos: { x: (Math.random() - 0.5) * 0.4, y: this.horizonY + 5 },
        vel: { x: 0, y: ENEMY_SPEED * KINDS.boss.speed },
        radius: KINDS.boss.radius,
        hp: bossHp,
        maxHp: bossHp,
        kind: "boss",
        phase: Math.random() * Math.PI * 2,
        hitFlash: 0,
      });
      this.banner = { text: "BOSS INCOMING", color: "#ff5050", t: 0 };
      playSound("boss");
    }

    for (const e of this.enemies) {
      e.pos.y += e.vel.y * dt;
      if (e.kind === "runner") {
        const sway = Math.cos(this.t * 3 + e.phase) * 0.6 * dt;
        e.pos.x = Math.max(-0.85, Math.min(0.85, e.pos.x + sway));
      }
      e.hitFlash = Math.max(0, e.hitFlash - dt);
    }

    for (const e of this.enemies) {
      for (const b of this.bullets) {
        if (b.pos.y < this.horizonY) continue;
        const ex = this.toScreenX(e.pos.x, e.pos.y);
        const bx = this.toScreenX(b.pos.x, b.pos.y);
        const dx = ex - bx;
        const dy = e.pos.y - b.pos.y;
        const r = e.radius * this.scaleAt(e.pos.y);
        if (dx * dx + dy * dy < r * r) {
          e.hp -= b.damage;
          e.hitFlash = 0.1;
          b.pos.y = this.horizonY - 999;
          this.spawnBlood(ex, e.pos.y, 5, this.scaleAt(e.pos.y));
          playSound("hit");
        }
      }
    }

    const survived: Enemy[] = [];
    for (const e of this.enemies) {
      if (e.hp <= 0) {
        const ex = this.toScreenX(e.pos.x, e.pos.y);
        const sc = this.scaleAt(e.pos.y);
        const isBoss = e.kind === "boss";
        const kind = KINDS[e.kind];
        this.state.score += kind.score;
        this.state.coins += kind.coins;
        const deathRadius = e.radius * sc * (isBoss ? 1.8 : 1);
        this.deaths.push({ pos: { x: ex, y: e.pos.y }, t: 0, radius: deathRadius });
        this.spawnBlood(ex, e.pos.y, isBoss ? 36 : 14, sc * (isBoss ? 1.6 : 1));
        this.addFloater(ex, e.pos.y - e.radius * sc, `+${kind.score}`, isBoss ? "#ffd24a" : "#fff3c4", isBoss ? 34 : 11 + kind.score * 0.15);
        if (isBoss) {
          this.hitStop = 0.12;
          this.shakeT = 0.5;
          this.explosions.push({ pos: { x: ex, y: e.pos.y }, t: 0, radius: 160 * sc });
          playSound("bossKill");
        } else {
          playSound("kill");
        }
        this.state.waveKills += kind.kills;
        if (this.state.waveKills >= this.state.waveTarget) {
          this.state.waveKills = 0;
          this.state.wave += 1;
          this.state.waveTarget = 15 + (this.state.wave - 1) * 5;
          this.enemyAccum = -1.2;
          this.banner = { text: `WAVE ${this.state.wave}`, color: "#ffe08a", t: 0 };
          playSound("wave");
        }
        continue;
      }
      if (e.pos.y > this.groundY) {
        this.hurt(KINDS[e.kind].dmg);
        continue;
      }
      survived.push(e);
    }
    this.enemies = survived;

    for (const d of this.deaths) d.t += dt;
    this.deaths = this.deaths.filter((d) => d.t < 0.4);
    for (const s of this.bloods) {
      s.t += dt;
      s.pos.y += GROUND_SPEED * dt;
    }
    this.bloods = this.bloods.filter((s) => s.t < 6 && s.pos.y < this.groundY + 20);

    this.listener({ ...this.state });
  }

  private render() {
    const { ctx } = this;
    const shakeActive = this.shakeT > 0;
    if (shakeActive) {
      ctx.save();
      const mag = this.shakeT * 8;
      ctx.translate((Math.random() - 0.5) * mag, (Math.random() - 0.5) * mag);
    }

    this.drawGround();
    for (const s of this.bloods) this.drawBlood(s);
    for (const d of this.deaths) this.drawDeath(d.pos.x, d.pos.y, d.radius, d.t);

    const barrelsSorted = [...this.barrels].sort((a, b) => a.pos.y - b.pos.y);
    for (const ba of barrelsSorted) this.drawBarrel(ba);

    const gatesSorted = [...this.gates].sort((a, b) => a.y - b.y);
    for (const g of gatesSorted) this.drawGate(g);

    const depthSorted = [...this.enemies].sort((a, b) => a.pos.y - b.pos.y);
    const assets = getAssets();
    for (const e of depthSorted) {
      if (assets) this.drawZombieSprite(e, assets);
      else this.drawZombieFallback(e);
    }
    for (const b of this.bullets) this.drawBullet(b);
    this.drawFog();

    if (assets) {
      this.drawCompanions(assets);
      this.drawSoldierSprite(assets);
    } else {
      this.drawSoldierFallback();
    }

    for (const ex of this.explosions) this.drawExplosion(ex);
    for (const f of this.floaters) this.drawFloater(f);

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
    const { ctx, w } = this;
    const depth = (this.groundY - this.horizonY) * 0.3;
    const g = ctx.createLinearGradient(0, this.horizonY, 0, this.horizonY + depth);
    g.addColorStop(0, "rgba(38,30,26,0.85)");
    g.addColorStop(1, "rgba(38,30,26,0)");
    ctx.fillStyle = g;
    ctx.fillRect(0, this.horizonY - 2, w, depth + 2);
  }

  private drawOverlays() {
    const { ctx, w, h } = this;

    if (this.gateFlash.t > 0) {
      ctx.fillStyle = `rgba(${this.gateFlash.color},${(this.gateFlash.t / 0.35) * 0.22})`;
      ctx.fillRect(0, 0, w, h);
    }

    if (this.hurtFlash > 0) {
      const a = (this.hurtFlash / 0.45) * 0.6;
      const g = ctx.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.2, w / 2, h / 2, Math.max(w, h) * 0.7);
      g.addColorStop(0, `rgba(200,0,0,${a * 0.15})`);
      g.addColorStop(1, `rgba(200,0,0,${a})`);
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, w, h);
    }

    if (this.banner) {
      const b = this.banner;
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

    if (this.dyingT > 0 || this.state.gameOver) {
      const a = this.state.gameOver ? 1 : 1 - this.dyingT / DEATH_TIME;
      ctx.fillStyle = `rgba(20,0,0,${a * 0.6})`;
      ctx.fillRect(0, 0, w, h);
    }
  }

  private drawBarrel(ba: Barrel) {
    const { ctx } = this;
    const sx = this.toScreenX(ba.pos.x, ba.pos.y);
    const sc = this.scaleAt(ba.pos.y);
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
    const visible = Math.min(this.state.allies, MAX_VISIBLE_ALLIES);
    const frame = this.t * 0.5 * atlas.fps;
    for (let i = 0; i < visible; i++) {
      let offset: number;
      let sy: number;
      if (i < 6) {
        const side = i % 2 === 0 ? -1 : 1;
        const ring = Math.floor(i / 2) + 1;
        offset = side * 0.12 * ring;
        sy = this.playerScreenY + 6 + ring * 3;
      } else {
        const row = 1 + Math.floor((i - 6) / 7);
        offset = (((i - 6) % 7) - 3) * 0.12 + (row % 2 ? 0.06 : 0);
        sy = this.playerScreenY + 12 + row * 16;
      }
      const lane = Math.max(-0.95, Math.min(0.95, this.player.pos.x + offset));
      const sx = this.toScreenX(lane, sy);
      const sc = this.scaleAt(sy) * 0.78;
      atlas.draw(this.ctx, frame + i, sx, sy, sc);
    }
  }

  private drawGate(g: Gate) {
    const { ctx } = this;
    const y = g.y;
    const thicknessScreen = 22 * this.scaleAt(y);
    const topY = y - thicknessScreen;
    const bottomY = y + 4;

    const leftLaneAtTop = g.side === "left" ? -1 : 0;
    const rightLaneAtTop = g.side === "left" ? 0 : 1;

    const tlX = this.toScreenX(leftLaneAtTop, topY);
    const trX = this.toScreenX(rightLaneAtTop, topY);
    const blX = this.toScreenX(leftLaneAtTop, bottomY);
    const brX = this.toScreenX(rightLaneAtTop, bottomY);

    const positive = g.value >= 0;
    const baseColor = positive ? "80,160,255" : "255,70,70";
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
    ctx.lineWidth = Math.max(2, 3 * this.scaleAt(y));
    ctx.beginPath();
    const postThickness = Math.max(3, 4 * this.scaleAt(y));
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
    const sc = this.scaleAt(y);
    const label = (positive ? "+" : "") + g.value;
    const fontPx = Math.max(18, Math.round(36 * sc));
    ctx.save();
    ctx.font = `bold ${fontPx}px monospace`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillStyle = "rgba(0,0,0,0.6)";
    ctx.fillText(label, cx + 2, cy + 2);
    ctx.fillStyle = "#ffffff";
    ctx.fillText(label, cx, cy);
    ctx.restore();
  }

  private drawZombieSprite(e: Enemy, assets: NonNullable<ReturnType<typeof getAssets>>) {
    const kind = KINDS[e.kind];
    const atlas = e.hitFlash > 0 ? assets.zombieFlash : assets.zombies[e.kind];
    const sx = this.toScreenX(e.pos.x, e.pos.y);
    const baseSc = this.scaleAt(e.pos.y);
    const sc = baseSc * kind.size;
    const speed = e.kind === "runner" ? 2 : 1;
    const frame = this.t * atlas.fps * speed + (e.phase / (Math.PI * 2)) * atlas.frameCount;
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
    const labelY = Math.max(this.horizonY + 24, sy - bodyHeight - 18);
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
    const sx = this.toScreenX(e.pos.x, e.pos.y);
    const sc = this.scaleAt(e.pos.y);
    const r = e.radius * sc;
    this.drawZombieProc(sx, e.pos.y, r, e.phase, e.hitFlash);
  }

  private drawSoldierSprite(assets: NonNullable<ReturnType<typeof getAssets>>) {
    const atlas = assets.soldier;
    const bob = Math.sin(this.t * 3) * 0.5;
    const recoil = this.muzzleFlash > 0 ? 2.5 : 0;
    const frame = this.t * 0.5 * atlas.fps;
    const sy = this.playerScreenY + bob + recoil;
    const sx = this.toScreenX(this.player.pos.x, sy);
    const sc = this.scaleAt(sy);
    const flicker = this.hurtFlash > 0 && Math.floor(this.hurtFlash * 16) % 2 === 0;
    this.ctx.globalAlpha = flicker ? 0.3 : 1;
    atlas.draw(this.ctx, frame, sx, sy, sc);
    this.ctx.globalAlpha = 1;

    if (this.muzzleFlash > 0) {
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
    const sx = this.toScreenX(this.player.pos.x, this.playerScreenY);
    this.drawSoldierProc(sx, this.playerScreenY);
  }

  private drawGround() {
    const { ctx, w, h } = this;

    const sky = ctx.createLinearGradient(0, 0, 0, this.horizonY * 2);
    sky.addColorStop(0, "#0a0808");
    sky.addColorStop(1, "#1a1410");
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, w, this.horizonY + 20);

    const moonX = w * 0.76 - this.player.pos.x * 3;
    const moonY = this.horizonY * 0.5;
    const glow = ctx.createRadialGradient(moonX, moonY, 0, moonX, moonY, w * 0.45);
    glow.addColorStop(0, "rgba(255,170,110,0.22)");
    glow.addColorStop(1, "rgba(255,170,110,0)");
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, w, this.horizonY + 20);
    ctx.fillStyle = "#e8c9a0";
    ctx.beginPath();
    ctx.arc(moonX, moonY, Math.max(5, this.horizonY * 0.14), 0, Math.PI * 2);
    ctx.fill();

    this.drawSkyline(0.55, "#0d0a08", 6, 7);
    this.drawSkyline(1, "#15110d", 16, 11);

    const groundGrad = ctx.createLinearGradient(0, this.horizonY, 0, h);
    groundGrad.addColorStop(0, "#1a1510");
    groundGrad.addColorStop(1, "#2a2218");
    ctx.fillStyle = groundGrad;
    ctx.fillRect(0, this.horizonY, w, h - this.horizonY);

    const nearL = w / 2 - this.roadHalfAt(this.groundY);
    const nearR = w / 2 + this.roadHalfAt(this.groundY);
    const farL = w / 2 - this.roadHalfAt(this.horizonY);
    const farR = w / 2 + this.roadHalfAt(this.horizonY);

    const roadGrad = ctx.createLinearGradient(0, this.horizonY, 0, this.groundY);
    roadGrad.addColorStop(0, "#1f1f1f");
    roadGrad.addColorStop(1, "#363636");
    ctx.fillStyle = roadGrad;
    ctx.beginPath();
    ctx.moveTo(farL, this.horizonY);
    ctx.lineTo(farR, this.horizonY);
    ctx.lineTo(nearR, this.groundY);
    ctx.lineTo(nearL, this.groundY);
    ctx.closePath();
    ctx.fill();

    ctx.save();
    ctx.clip();
    const overlay = ctx.createRadialGradient(w / 2, this.groundY * 1.1, 0, w / 2, this.groundY * 1.1, this.groundY);
    overlay.addColorStop(0, "rgba(255,200,150,0.05)");
    overlay.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = overlay;
    ctx.fillRect(0, 0, w, h);
    ctx.restore();

    ctx.strokeStyle = "#6a5a3a";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(farL, this.horizonY);
    ctx.lineTo(nearL, this.groundY);
    ctx.moveTo(farR, this.horizonY);
    ctx.lineTo(nearR, this.groundY);
    ctx.stroke();

    const span = this.groundY - this.horizonY;
    const dashCount = 18;
    const dashLen = span / dashCount;
    for (let i = 0; i < dashCount; i++) {
      const k = (i + (this.groundOffset % dashLen) / dashLen) / dashCount;
      if (k < 0 || k > 1) continue;
      const y1 = this.horizonY + k * (this.groundY - this.horizonY);
      const y2 = this.horizonY + Math.min(1, k + 0.035) * (this.groundY - this.horizonY);
      const sc1 = this.scaleAt(y1);
      const sc2 = this.scaleAt(y2);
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
      const ry = this.horizonY + ((i * 137 + this.groundOffset) % span);
      const rLane = ((i * 53) % 100) / 50 - 1;
      const rx = this.toScreenX(rLane * 0.85, ry);
      const sc = this.scaleAt(ry);
      ctx.beginPath();
      ctx.ellipse(rx, ry, 16 * sc, 5 * sc, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    const postCount = 5;
    for (let i = 0; i < postCount; i++) {
      const y = this.horizonY + (((i * span) / postCount + this.groundOffset) % span);
      const sc = this.scaleAt(y);
      const top = y - 90 * sc;
      for (const side of [-1, 1]) {
        const x = this.toScreenX(side * 1.14, y);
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
    const { ctx, w } = this;
    const unit = this.horizonY / 80;
    let x = -40 - this.player.pos.x * parallax;
    for (let i = 0; x < w + 40; i++) {
      const bw = 16 + ((i * seed * 7) % 30);
      const bh = (14 + ((i * seed * 13) % 40)) * heightMul * unit;
      ctx.fillStyle = color;
      ctx.fillRect(x, this.horizonY - bh, bw, bh + 1);
      ctx.fillStyle = "rgba(255,190,110,0.5)";
      for (let wy = 4; wy < bh - 4; wy += 7) {
        for (let wx = 3; wx < bw - 4; wx += 6) {
          if ((i * 31 + wx * 17 + wy * 13 + seed) % 11 === 0) ctx.fillRect(x + wx, this.horizonY - bh + wy, 2, 2);
        }
      }
      x += bw + ((i * seed) % 9);
    }
  }

  private drawVignette() {
    const { ctx, w, h } = this;
    const g = ctx.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.25, w / 2, h / 2, Math.max(w, h) * 0.75);
    g.addColorStop(0, "rgba(0,0,0,0)");
    g.addColorStop(1, "rgba(0,0,0,0.6)");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
  }

  private drawBullet(b: Bullet) {
    const { ctx } = this;
    const yNow = b.pos.y;
    const yTail = Math.min(this.groundY, yNow + 30);
    const xNow = this.toScreenX(b.pos.x, yNow);
    const xTail = this.toScreenX(b.pos.x, yTail);
    const scNow = this.scaleAt(yNow);
    const scTail = this.scaleAt(yTail);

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
    const bob = Math.sin(this.t * 3) * 0.6;
    const recoil = this.muzzleFlash > 0 ? 2.5 : 0;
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
    const swing = Math.sin(this.t * 5 + phase);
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

  private spawnBlood(x: number, y: number, count: number, scale: number) {
    const particles: { dx: number; dy: number; r: number }[] = [];
    const s = Math.max(0.4, scale);
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const d = (4 + Math.random() * 14) * s;
      particles.push({
        dx: Math.cos(a) * d,
        dy: Math.sin(a) * d,
        r: (1.5 + Math.random() * 2.5) * s,
      });
    }
    this.bloods.push({ pos: { x: this.screenToLaneX(x, y), y }, t: 0, particles });
  }

  private drawBlood(s: BloodSplat) {
    const { ctx } = this;
    const fade = Math.max(0, 1 - s.t / 6);
    ctx.save();
    ctx.translate(this.toScreenX(s.pos.x, s.pos.y), s.pos.y);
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
