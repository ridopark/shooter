import type {
  Barrel,
  BloodSplat,
  Bullet,
  DeathFX,
  Drone,
  Enemy,
  Explosion,
  Floater,
  Gate,
  GameState,
  Hole,
  Particle,
  Pickup,
  PickupKind,
  Player,
  Spit,
  Vec2,
} from "./types";
import { BULLET_SPEED, ENEMY_SPEED, PLAYER_RADIUS } from "./constants";
import { playSound, stopMusic } from "./audio";
import { PERKS, PERK_IDS, type PerkId } from "./perks";
import type { Upgrades } from "./api";

type Listener = (s: GameState) => void;

const DEFAULT_UPGRADES: Upgrades = { damage: 0, fireRate: 0, maxHp: 0, startAllies: 0 };

export const KINDS = {
  grunt: { score: 10, coins: 1, kills: 1, dmg: 1, radius: 14, speed: 1, size: 1.1 },
  runner: { score: 15, coins: 1, kills: 1, dmg: 1, radius: 12, speed: 1.7, size: 1.05 },
  tank: { score: 40, coins: 3, kills: 2, dmg: 2, radius: 24, speed: 0.6, size: 1.5 },
  spitter: { score: 25, coins: 2, kills: 1, dmg: 1, radius: 14, speed: 0.7, size: 1.12 },
  exploder: { score: 20, coins: 1, kills: 1, dmg: 2, radius: 15, speed: 1.3, size: 1.15 },
  splitter: { score: 20, coins: 2, kills: 1, dmg: 1, radius: 18, speed: 0.85, size: 1.25 },
  truck: { score: 300, coins: 60, kills: 5, dmg: 3, radius: 40, speed: 0.14, size: 2.6 },
  boss: { score: 200, coins: 50, kills: 5, dmg: 3, radius: 38, speed: 0.18, size: 2.3 },
} as const;

// Screen-space speed of everything that sits on the road (gates, barrels, blood, props).
const GROUND_SPEED = ENEMY_SPEED * 0.45;
export const DEATH_TIME = 1.1;
export const BANNER_TIME = 1.8;
export const MAX_VISIBLE_ALLIES = 20;
const COMBO_WINDOW = 2.5;
const COMBO_STEP = 15;
const SPIT_SPEED = 220;
const SHELL_SPEED = 300;
/** Radians per second. Slow enough that stepping aside after it settles is a dodge. */
const TURRET_TURN = 0.8;

const isBoss = (e: Enemy) => e.kind === "boss" || e.kind === "truck";

// Downward pull in px/s^2 and lifetime in seconds for each particle kind. Smoke rises.
const PARTICLES: Record<Particle["kind"], { gravity: number; life: number }> = {
  spark: { gravity: 260, life: 0.35 },
  smoke: { gravity: -30, life: 1.1 },
  gib: { gravity: 620, life: 0.8 },
  blood: { gravity: 620, life: 0.45 },
  casing: { gravity: 900, life: 0.6 },
  debris: { gravity: 620, life: 0.9 },
};

const BLUE = "80,160,255";
const RED = "255,70,70";
const AMBER = "255,180,60";

export function gateStyle(g: Gate): { label: string; color: string; good: boolean } {
  switch (g.kind) {
    case "allies":
      return g.value >= 0 ? { label: `+${g.value}`, color: BLUE, good: true } : { label: `${g.value}`, color: RED, good: false };
    case "mult":
      return g.value > 1 ? { label: "x2", color: BLUE, good: true } : { label: "/2", color: RED, good: false };
    case "heal":
      return { label: "+1 HP", color: "80,220,120", good: true };
    case "fireRate":
      return { label: "RATE+", color: AMBER, good: true };
    case "damage":
      return { label: "DMG+", color: AMBER, good: true };
    case "pierce":
      return { label: "PIERCE", color: AMBER, good: true };
    case "spread":
      return { label: "SPREAD", color: AMBER, good: true };
  }
}

export const PICKUPS: Record<PickupKind, { label: string; color: string }> = {
  rapid: { label: "RAPID FIRE", color: "255,220,80" },
  shield: { label: "SHIELD", color: "90,220,255" },
  bomb: { label: "BOMB", color: "255,90,70" },
  double: { label: "DOUBLE SCORE", color: "255,160,220" },
};
const PICKUP_KINDS = Object.keys(PICKUPS) as PickupKind[];

/** Where squad member `i` stands relative to the leader: lanes across, and pixels down the screen. */
export function squadSlot(i: number): { dx: number; dy: number } {
  if (i < 6) {
    const side = i % 2 === 0 ? -1 : 1;
    const ring = Math.floor(i / 2) + 1;
    return { dx: side * 0.12 * ring, dy: 6 + ring * 3 };
  }
  const row = 1 + Math.floor((i - 6) / 7);
  return { dx: (((i - 6) % 7) - 3) * 0.12 + (row % 2 ? 0.06 : 0), dy: 12 + row * 16 };
}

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
    mods: { fireRate: 0, damage: 0, pierce: 0, spread: 0 },
    combo: 0,
    comboMult: 1,
    comboLeft: 0,
    bestCombo: 0,
    rapidT: 0,
    doubleT: 0,
    shield: false,
    perks: Object.fromEntries(PERK_IDS.map((id) => [id, 0])) as Record<PerkId, number>,
    perkChoices: null,
  };
}

export class Simulation {
  w = 0;
  h = 0;

  horizonY = 0;
  groundY = 0;
  playerScreenY = 0;

  upgrades: Upgrades = DEFAULT_UPGRADES;
  player: Player = {
    pos: { x: 0, y: 0 },
    radius: PLAYER_RADIUS,
    fireRate: 6,
    damage: 1,
    hp: 3,
  };
  bullets: Bullet[] = [];
  enemies: Enemy[] = [];
  deaths: DeathFX[] = [];
  bloods: BloodSplat[] = [];
  gates: Gate[] = [];
  barrels: Barrel[] = [];
  explosions: Explosion[] = [];
  t = 0;
  nextGateId = 1;
  gateAccum = 0;
  bossAccum = 0;
  bossCount = 0;
  barrelAccum = 0;
  shakeT = 0;
  spawnCount = 0;
  floaters: Floater[] = [];
  pickups: Pickup[] = [];
  spits: Spit[] = [];
  particles: Particle[] = [];
  drones: Drone[] = [];
  holes: Hole[] = [];
  holeAccum = 0;
  /** Soldiers on their way down a hole: screen position and seconds since they went over. */
  fallers: { pos: Vec2; t: number }[] = [];
  /** True once the player has gone down a hole, so the renderer can show the drop. */
  fell = false;
  /** Seconds of safety from holes after Second Wind pulls the player back out. */
  graceT = 0;
  /** Rows of the current horde line still to arrive, and the wait before the next one. */
  lineRows = 0;
  lineT = 0;
  comboT = 0;
  perkOfferT = 0;
  banner: { text: string; color: string; t: number } | null = null;
  hurtFlash = 0;
  gateFlash = { t: 0, color: "80,160,255" };
  hitStop = 0;
  dyingT = 0;
  groundOffset = 0;
  keys = { left: false, right: false };

  state: GameState = freshState();
  listener: Listener;

  fireAccum = 0;
  enemyAccum = 0;
  muzzleFlash = 0;

  pointer = { active: false, x: 0 };
  constructor(listener: Listener, upgrades: Upgrades = DEFAULT_UPGRADES) {
    this.listener = listener;
    this.upgrades = upgrades;
    this.applyUpgrades();
  }

  resize(w: number, h: number) {
    this.w = w;
    this.h = h;
    this.horizonY = h * 0.1;
    this.groundY = h * 1.0;
    this.playerScreenY = h * 0.85;
    this.player.pos.y = this.playerScreenY;
  }

  begin() {
    this.state.started = true;
    this.banner = { text: "WAVE 1", color: "#ffe08a", t: 0 };
    this.listener({ ...this.state });
  }

  // Returns false when the request changed nothing (not started, already over, or already in that state).
  setPaused(paused: boolean): boolean {
    if (!this.state.started || this.state.gameOver || this.state.paused === paused) return false;
    this.state.paused = paused;
    this.pointer.active = false;
    this.keys.left = this.keys.right = false;
    this.listener({ ...this.state });
    return true;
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
    this.bossCount = 0;
    this.barrelAccum = 0;
    this.shakeT = 0;
    this.spawnCount = 0;
    this.muzzleFlash = 0;
    this.floaters = [];
    this.pickups = [];
    this.spits = [];
    this.particles = [];
    this.drones = [];
    this.holes = [];
    this.holeAccum = 0;
    this.fallers = [];
    this.fell = false;
    this.graceT = 0;
    this.lineRows = 0;
    this.lineT = 0;
    this.comboT = 0;
    this.perkOfferT = 0;
    this.hurtFlash = 0;
    this.gateFlash.t = 0;
    this.hitStop = 0;
    this.dyingT = 0;
    this.state = freshState();
    this.applyUpgrades();
    this.player.pos.x = 0;
    this.player.pos.y = this.playerScreenY;
  }

  private applyUpgrades() {
    this.player.damage = 1 + this.upgrades.damage;
    this.player.fireRate = 6 + this.upgrades.fireRate;
    const maxHp = 5 + this.upgrades.maxHp;
    this.state.maxHp = maxHp;
    this.state.hp = maxHp;
    this.state.allies = this.upgrades.startAllies;
  }

  perspT(y: number): number {
    const t = (y - this.horizonY) / (this.groundY - this.horizonY);
    return Math.max(0, Math.min(1, t));
  }

  scaleAt(y: number): number {
    const t = this.perspT(y);
    return 0.18 + t * t * 0.92;
  }

  roadHalfAt(y: number): number {
    const t = this.perspT(y);
    const halfFar = this.w * 0.18;
    const halfNear = this.w * 0.52;
    // Linear in screen height, matching the straight road edges the renderer draws.
    return halfFar + t * (halfNear - halfFar);
  }

  toScreenX(laneX: number, y: number): number {
    return this.w / 2 + laneX * this.roadHalfAt(y);
  }

  screenToLaneX(sx: number, y: number): number {
    const half = this.roadHalfAt(y);
    return half > 0 ? (sx - this.w / 2) / half : 0;
  }

  clampLane(lx: number): number {
    return Math.max(-0.9, Math.min(0.9, lx));
  }

  private spawnGatePair() {
    const id = this.nextGateId++;
    const y = this.horizonY + 5;
    // Three kinds of pair: good vs bad, two different goods (a trade-off), or two bads (pick the lesser evil).
    const roll = this.state.wave >= 2 ? Math.random() : Math.random() * 0.8;
    const a = this.rollGate(roll < 0.8);
    let b = this.rollGate(roll >= 0.4 && roll < 0.8);
    while (roll >= 0.4 && roll < 0.8 && b.kind === a.kind) b = this.rollGate(true);
    const [left, right] = Math.random() < 0.5 ? [a, b] : [b, a];
    this.gates.push({ pairId: id, side: "left", y, ...left, hits: 0, bumps: 0, passed: false });
    this.gates.push({ pairId: id, side: "right", y, ...right, hits: 0, bumps: 0, passed: false });
  }

  private rollGate(good: boolean): Pick<Gate, "kind" | "value"> {
    if (!good) {
      return Math.random() < 0.25 ? { kind: "mult", value: 0.5 } : { kind: "allies", value: -(2 + Math.floor(Math.random() * 6) + Math.floor(this.state.wave / 3)) };
    }
    const allies: Pick<Gate, "kind" | "value"> = { kind: "allies", value: 2 + Math.floor(Math.random() * 8) };
    const options: Pick<Gate, "kind" | "value">[] = [
      allies,
      allies,
      { kind: "mult", value: 2 },
      { kind: "fireRate", value: 1 },
      { kind: "damage", value: 1 },
    ];
    if (this.state.mods.pierce < 3) options.push({ kind: "pierce", value: 1 });
    if (this.state.mods.spread < 2) options.push({ kind: "spread", value: 1 });
    if (this.state.hp < this.state.maxHp) options.push({ kind: "heal", value: 1 }, { kind: "heal", value: 1 });
    return options[Math.floor(Math.random() * options.length)];
  }

  private explodeBarrel(ba: Barrel) {
    const radius = 110 * this.scaleAt(ba.pos.y) * (1 + this.state.perks.demolition * 0.5);
    const x = this.toScreenX(ba.pos.x, ba.pos.y);
    this.blast(x, ba.pos.y, radius, 8, 0.25);
    this.burst("debris", x, ba.pos.y - 20 * this.scaleAt(ba.pos.y), 7, 280, 1.3 * this.scaleAt(ba.pos.y));
  }

  /** Nearest living zombie to a screen point within `range` pixels, or null. */
  private nearestEnemy(x: number, y: number, range: number, skip?: (e: Enemy) => boolean): Enemy | null {
    let target: Enemy | null = null;
    let best = range * range;
    for (const e of this.enemies) {
      if (e.hp <= 0 || skip?.(e)) continue;
      const dx = this.toScreenX(e.pos.x, e.pos.y) - x;
      const dy = e.pos.y - y;
      if (dx * dx + dy * dy < best) {
        best = dx * dx + dy * dy;
        target = e;
      }
    }
    return target;
  }

  private aimAt(from: Vec2, target: Enemy): Vec2 {
    const dx = this.toScreenX(target.pos.x, target.pos.y) - this.toScreenX(from.x, from.y);
    const time = Math.max(0.05, Math.hypot(dx, target.pos.y - from.y) / (BULLET_SPEED * 0.6));
    return { x: (target.pos.x - from.x) / time, y: (target.pos.y - from.y) / time };
  }

  private updateDrones(dt: number, firing: boolean) {
    const count = this.state.perks.drone;
    while (this.drones.length < count) this.drones.push({ pos: { x: 0, y: 0 }, aim: -Math.PI / 2, cooldown: 0 });
    this.drones.forEach((d, i) => {
      const orbit = this.t * 1.6 + i * Math.PI;
      d.pos.x = Math.max(-0.95, Math.min(0.95, this.player.pos.x + Math.cos(orbit) * 0.22));
      d.pos.y = this.playerScreenY - 34 + Math.sin(orbit) * 22;
      d.cooldown -= dt;
      const sx = this.toScreenX(d.pos.x, d.pos.y);
      const target = this.nearestEnemy(sx, d.pos.y, 360);
      const want = target
        ? Math.atan2(target.pos.y - d.pos.y, this.toScreenX(target.pos.x, target.pos.y) - sx)
        : -Math.PI / 2;
      // Turn toward the target by the short way round, so the swivel is visible but quick.
      const turn = Math.atan2(Math.sin(want - d.aim), Math.cos(want - d.aim));
      d.aim += turn * Math.min(1, 12 * dt);
      if (target && firing && d.cooldown <= 0 && Math.abs(turn) < 0.4) {
        d.cooldown = 0.4;
        this.bullets.push({
          pos: { ...d.pos },
          vel: this.aimAt(d.pos, target),
          damage: this.player.damage + this.state.mods.damage,
          pierce: 0,
          bounces: 0,
        });
        playSound("shoot");
      }
    });
  }

  // Area damage in screen space. Enemies it kills are picked up by the death pass, so blasts can chain.
  private blast(x: number, y: number, radius: number, dmg: number, shake: number) {
    this.explosions.push({ pos: { x, y }, t: 0, radius });
    this.burst("spark", x, y - radius * 0.2, 16, radius * 4, 2);
    this.burst("smoke", x, y - radius * 0.3, 6, radius * 0.5, radius * 0.4);
    this.shakeT = Math.max(this.shakeT, shake);
    playSound("explosion");

    for (const e of this.enemies) {
      const ex = this.toScreenX(e.pos.x, e.pos.y);
      const dx = ex - x;
      const dy = e.pos.y - y;
      if (e.hp > 0 && dx * dx + dy * dy <= radius * radius) {
        e.hp -= dmg;
        e.hitFlash = 0.15;
        this.spawnBlood(ex, e.pos.y, 6, this.scaleAt(e.pos.y));
      }
    }
    for (const other of this.barrels) {
      if (other.hp <= 0) continue;
      const dx = this.toScreenX(other.pos.x, other.pos.y) - x;
      const dy = other.pos.y - y;
      if (dx * dx + dy * dy <= radius * radius) other.hp = 0;
    }
  }

  private enemyHp(kind: Enemy["kind"]): number {
    const w = this.state.wave;
    switch (kind) {
      case "tank":
        return 4 + Math.floor(w * 1.5);
      case "spitter":
        return 2 + Math.floor(w / 2);
      case "splitter":
        return 3 + Math.floor(w / 3);
      case "exploder":
        return 2 + Math.floor(w / 5);
      case "boss":
        return 50 + w * 16;
      case "truck":
        return 80 + w * 20;
      default:
        return 1 + Math.floor((w - 1) / 3);
    }
  }

  private makeEnemy(kind: Enemy["kind"], x: number, y: number, radius: number = KINDS[kind].radius): Enemy {
    const hp = this.enemyHp(kind);
    const waveSpeed = kind === "boss" || kind === "truck" ? 1 : Math.min(1, 0.45 + (this.state.wave - 1) * 0.035);
    return {
      pos: { x: this.clearOfHoles(x, y), y },
      vel: { x: 0, y: ENEMY_SPEED * waveSpeed * KINDS[kind].speed },
      radius,
      hp,
      maxHp: hp,
      kind,
      phase: Math.random() * Math.PI * 2,
      hitFlash: 0,
      slowT: 0,
      cooldown: 1.2,
      aim: Math.PI / 2,
    };
  }

  // A row of zombies shoulder to shoulder across the whole road, a little slower than usual so it can be swept.
  private spawnLine() {
    const count = Math.min(13, 7 + Math.floor(this.state.wave / 2));
    for (let i = 0; i < count; i++) {
      const e = this.makeEnemy("grunt", -0.86 + (1.72 * i) / (count - 1), this.horizonY + 5);
      e.vel.y *= 0.9;
      this.enemies.push(e);
    }
  }

  private inHole(h: Hole, x: number, y: number, margin: number): boolean {
    // The drawn pit has rounded ends, so only the middle 85% of its length counts.
    const reach = (h.len * this.scaleAt(h.pos.y) * 0.85) / 2;
    return Math.abs(y - h.pos.y) < reach && Math.abs(x - h.pos.x) < h.half - margin;
  }

  /** Moves a lane position onto the open half of the road if a hole would swallow it there. */
  private clearOfHoles(x: number, y: number): number {
    for (const h of this.holes) {
      if (this.inHole(h, x, y, -0.08)) return (h.pos.x > 0 ? -1 : 1) * Math.max(0.12, Math.abs(x));
    }
    return x;
  }

  /** The formation positions currently filled, skipping any left empty by a soldier who fell. */
  squadSlots(): number[] {
    const count = Math.min(this.state.allies, MAX_VISIBLE_ALLIES);
    const slots: number[] = [];
    for (let i = 0; slots.length < count; i++) {
      if (!this.holes.some((h) => h.taken.includes(i))) slots.push(i);
    }
    return slots;
  }

  private squadLane(i: number): number {
    return Math.max(-0.95, Math.min(0.95, this.player.pos.x + squadSlot(i).dx));
  }

  private updateHoles(dt: number, dying: boolean) {
    // Wave 1 is hole-free, so a new player learns the basics first. A hole never opens close to a
    // gate pair, which would force a choice between the pit and the worse gate.
    const due = this.state.wave >= 2 && (this.holeAccum += dt) > Math.max(9, 18 - this.state.wave * 0.5);
    if (due && this.gateAccum > 4 && this.gateAccum < 10) {
      this.holeAccum = 0;
      // Half the road, from the centre line to the kerb.
      const side = Math.random() < 0.5 ? -1 : 1;
      this.holes.push({ pos: { x: side * 0.5, y: this.horizonY + 5 }, half: 0.5, len: 120, seed: Math.floor(Math.random() * 1000), taken: [] });
    }
    for (const f of this.fallers) f.t += dt;
    this.fallers = this.fallers.filter((f) => f.t < 0.5);
    for (const h of this.holes) h.pos.y += GROUND_SPEED * dt;
    this.holes = this.holes.filter((h) => h.pos.y < this.groundY + 120);
    this.graceT = Math.max(0, this.graceT - dt);
    if (this.holes.length === 0) return;

    // Zombies crowd onto the open half as a hole nears; one that is still over it goes down.
    this.enemies = this.enemies.filter((e) => {
      for (const h of this.holes) {
        const ahead = h.pos.y - e.pos.y;
        const reach = (h.len * this.scaleAt(h.pos.y)) / 2;
        if (ahead > -reach && ahead < reach + 140 && Math.abs(e.pos.x - h.pos.x) < h.half + 0.08) {
          e.pos.x += (h.pos.x > 0 ? -1 : 1) * 0.9 * dt;
        }
        if (!isBoss(e) && this.inHole(h, e.pos.x, e.pos.y, 0)) {
          this.burst("smoke", this.toScreenX(e.pos.x, e.pos.y), e.pos.y, 3, 40, 16 * this.scaleAt(e.pos.y));
          return false;
        }
      }
      return true;
    });

    if (dying || this.graceT > 0) return;
    // A small margin, so brushing the rim is survivable.
    if (!this.holes.some((h) => this.inHole(h, this.player.pos.x, this.playerScreenY, 0.06))) {
      this.dropSquad();
      return;
    }
    this.state.hp = 0;
    if (this.secondWind()) return;
    this.fell = true;
    this.addFloater(this.toScreenX(this.player.pos.x, this.playerScreenY), this.playerScreenY - 45, "FELL IN", "#ff6060", 22);
    playSound("fall");
    this.die();
  }

  // The leader can be safe while part of the squad is not: anyone standing over the pit goes down.
  private dropSquad() {
    let lost = 0;
    for (const h of this.holes) {
      for (const i of this.squadSlots()) {
        const y = this.playerScreenY + squadSlot(i).dy;
        if (!this.inHole(h, this.squadLane(i), y, 0.03)) continue;
        h.taken.push(i);
        this.state.allies -= 1;
        this.fallers.push({ pos: { x: this.toScreenX(this.squadLane(i), y), y }, t: 0 });
        lost += 1;
      }
    }
    if (lost === 0) return;
    const px = this.toScreenX(this.player.pos.x, this.playerScreenY);
    this.addFloater(px, this.playerScreenY - 70, `-${lost} SQUAD`, "#ff6060", 22);
    playSound("fall");
  }

  private driveTruck(e: Enemy, dt: number) {
    const sx = this.toScreenX(e.pos.x, e.pos.y);
    const rise = this.playerScreenY - e.pos.y;
    const want = Math.atan2(rise, this.toScreenX(this.player.pos.x, this.playerScreenY) - sx);
    const turn = Math.atan2(Math.sin(want - e.aim), Math.cos(want - e.aim));
    e.aim += Math.sign(turn) * Math.min(Math.abs(turn), TURRET_TURN * dt);
    e.cooldown -= dt;
    if (e.cooldown > 0 || rise < 160 || this.dyingT > 0) return;
    e.cooldown = 2.6;
    // The shell flies where the barrel points, not at the player, so it lands wherever the turret had got to.
    const landX = sx + (Math.cos(e.aim) / Math.max(0.2, Math.sin(e.aim))) * rise;
    const landLane = Math.max(-1, Math.min(1, this.screenToLaneX(landX, this.playerScreenY)));
    const time = rise / SHELL_SPEED;
    this.spits.push({ pos: { ...e.pos }, vel: { x: (landLane - e.pos.x) / time, y: SHELL_SPEED }, shell: true });
    playSound("cannon");
  }

  private rollPerks(): PerkId[] {
    const pool = PERK_IDS.filter((id) => this.state.perks[id] < PERKS[id].max);
    const picks: PerkId[] = [];
    while (picks.length < 3 && pool.length > 0) {
      picks.push(pool.splice(Math.floor(Math.random() * pool.length), 1)[0]);
    }
    return picks;
  }

  choosePerk(id: PerkId) {
    const s = this.state;
    if (!s.perkChoices?.includes(id)) return;
    s.perks[id] += 1;
    if (id === "armor") {
      s.maxHp += 2;
      s.hp = Math.min(s.maxHp, s.hp + 2);
    }
    s.perkChoices = null;
    playSound("pickup");
    this.listener({ ...s });
  }

  private clearScreen() {
    for (const e of this.enemies) {
      e.hp -= 12;
      e.hitFlash = 0.15;
    }
    this.spits = [];
    this.explosions.push({ pos: { x: this.w / 2, y: this.h * 0.45 }, t: 0, radius: this.w });
    this.shakeT = Math.max(this.shakeT, 0.4);
    this.gateFlash = { t: 0.35, color: "255,255,255" };
    playSound("explosion");
  }

  // Sends a spent bullet toward the nearest zombie it has not hit yet.
  private ricochet(b: Bullet, from: Enemy): boolean {
    const bx = this.toScreenX(b.pos.x, b.pos.y);
    const target = this.nearestEnemy(bx, b.pos.y, 220, (e) => e === from || !!b.hitEnemies?.has(e));
    if (!target) return false;
    b.vel = this.aimAt(b.pos, target);
    return true;
  }

  private applyGate(g: Gate) {
    const s = this.state;
    const { label, color, good } = gateStyle(g);
    switch (g.kind) {
      case "allies": {
        const remaining = s.allies + g.value;
        s.allies = Math.max(0, Math.min(40, remaining));
        if (remaining < 0) this.hurt(-remaining);
        break;
      }
      case "mult": {
        const squad = good ? (1 + s.allies) * 2 : Math.ceil((1 + s.allies) / 2);
        s.allies = Math.min(40, squad - 1);
        break;
      }
      case "heal":
        s.hp = Math.min(s.maxHp, s.hp + 1);
        break;
      default:
        s.mods[g.kind] += 1;
    }
    const px = this.toScreenX(this.player.pos.x, this.playerScreenY);
    this.gateFlash = { t: 0.35, color };
    this.addFloater(px, this.playerScreenY - 70, label, `rgb(${color})`, 30);
    playSound(good ? "gate" : "gateBad");
  }

  private collect(kind: PickupKind) {
    const s = this.state;
    const { label, color } = PICKUPS[kind];
    if (kind === "rapid") s.rapidT = 8;
    if (kind === "double") s.doubleT = 10;
    if (kind === "shield") s.shield = true;
    if (kind === "bomb") this.clearScreen();
    const px = this.toScreenX(this.player.pos.x, this.playerScreenY);
    this.addFloater(px, this.playerScreenY - 70, label, `rgb(${color})`, 22);
    playSound("pickup");
  }

  private hurt(dmg: number) {
    if (this.dyingT > 0) return;
    const px = this.toScreenX(this.player.pos.x, this.playerScreenY);
    if (this.state.shield) {
      this.state.shield = false;
      this.addFloater(px, this.playerScreenY - 45, "BLOCKED", `rgb(${PICKUPS.shield.color})`, 20);
      this.burst("spark", px, this.playerScreenY - 30, 18, 260, 2, PICKUPS.shield.color);
      playSound("shield");
      return;
    }
    this.comboT = 0;
    this.state.combo = 0;
    this.state.comboMult = 1;
    this.hurtFlash = 0.45;
    this.shakeT = Math.max(this.shakeT, 0.3);
    navigator.vibrate?.(60);
    if (this.state.perks.guard > 0 && this.state.allies >= 3) {
      this.state.allies -= 3;
      this.addFloater(px, this.playerScreenY - 45, "-3 SQUAD", "#ff6060", 20);
      playSound("damage");
      return;
    }
    this.state.hp = Math.max(0, this.state.hp - dmg);
    this.addFloater(px, this.playerScreenY - 45, `-${dmg} HP`, "#ff6060", 20);
    if (this.state.hp > 0) playSound("damage");
    else if (!this.secondWind()) this.die();
  }

  /** Spends Second Wind on a fatal blow, if the player has it unspent. */
  private secondWind(): boolean {
    if (this.state.perks.secondWind !== 1) return false;
    // 2 marks it as spent: it stays owned so it is never offered again.
    this.state.perks.secondWind = 2;
    this.state.hp = 2;
    this.graceT = 1.5;
    this.clearScreen();
    this.banner = { text: "SECOND WIND", color: "#7dffb0", t: 0 };
    return true;
  }

  private die() {
    this.dyingT = DEATH_TIME;
    this.shakeT = 0.5;
    stopMusic();
    playSound("gameOver");
  }

  // Purely visual: throws `count` particles outward from a screen point.
  private burst(kind: Particle["kind"], x: number, y: number, count: number, speed: number, size: number, color?: string) {
    for (let i = 0; i < count; i++) {
      const angle = Math.random() * Math.PI * 2;
      const v = speed * (0.3 + Math.random() * 0.7);
      this.particles.push({
        kind,
        pos: { x, y },
        vel: { x: Math.cos(angle) * v, y: Math.sin(angle) * v - (kind === "spark" || kind === "smoke" ? 0 : speed * 0.6) },
        t: 0,
        life: PARTICLES[kind].life * (0.6 + Math.random() * 0.8),
        size: size * (0.6 + Math.random() * 0.8),
        color,
      });
    }
    if (this.particles.length > 500) this.particles.splice(0, this.particles.length - 500);
  }

  private addFloater(x: number, y: number, text: string, color: string, size: number) {
    if (this.floaters.length >= 40) this.floaters.shift();
    this.floaters.push({ pos: { x, y }, t: 0, text, color, size });
  }

  update(rawDt: number) {
    if (!this.state.started || this.state.paused || this.state.gameOver || this.state.perkChoices) return;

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
    if (this.perkOfferT > 0 && !dying && (this.perkOfferT -= rawDt) <= 0) {
      const choices = this.rollPerks();
      if (choices.length > 0) {
        this.state.perkChoices = choices;
        this.pointer.active = false;
        this.keys.left = this.keys.right = false;
        this.listener({ ...this.state });
        return;
      }
    }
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

    const mods = this.state.mods;
    this.state.rapidT = Math.max(0, this.state.rapidT - dt);
    this.state.doubleT = Math.max(0, this.state.doubleT - dt);
    this.comboT = Math.max(0, this.comboT - dt);
    this.state.comboLeft = this.comboT / COMBO_WINDOW;
    if (this.comboT <= 0) {
      this.state.combo = 0;
      this.state.comboMult = 1;
    }

    if (!dying) this.fireAccum += dt;
    const effectiveFireRate =
      (this.player.fireRate +
        mods.fireRate +
        this.state.allies * 0.5 +
        this.state.perks.frenzy * (this.state.comboMult - 1) * 2) *
      (this.state.rapidT > 0 ? 2 : 1);
    const fireInterval = 1 / effectiveFireRate;
    const shoot = (x: number, y: number, vx = 0) =>
      this.bullets.push({
        pos: { x, y },
        vel: { x: vx, y: -BULLET_SPEED * 0.6 },
        damage: this.player.damage + mods.damage,
        pierce: mods.pierce,
        bounces: this.state.perks.ricochet,
      });
    while (this.fireAccum >= fireInterval) {
      this.fireAccum -= fireInterval;
      shoot(this.player.pos.x, this.playerScreenY - 30);
      for (let k = 1; k <= mods.spread; k++) {
        shoot(this.player.pos.x, this.playerScreenY - 30, 0.22 * k);
        shoot(this.player.pos.x, this.playerScreenY - 30, -0.22 * k);
      }
      // Only the six soldiers nearest the leader have their own stream of fire.
      for (const i of this.squadSlots()) {
        if (i < 6) shoot(this.squadLane(i), this.playerScreenY - 20);
      }
      this.muzzleFlash = 0.05;
      const gunX = this.toScreenX(this.player.pos.x, this.playerScreenY);
      this.particles.push({
        kind: "casing",
        pos: { x: gunX + 6, y: this.playerScreenY - 50 },
        vel: { x: 70 + Math.random() * 60, y: -160 - Math.random() * 60 },
        t: 0,
        life: PARTICLES.casing.life,
        size: 2,
      });
      playSound("shoot");
    }

    for (const b of this.bullets) {
      b.pos.x += b.vel.x * dt;
      b.pos.y += b.vel.y * dt;
    }
    this.bullets = this.bullets.filter((b) => b.pos.y > this.horizonY - 10 && b.pos.y < this.groundY + 20 && Math.abs(b.pos.x) < 1.1);

    this.gateAccum += dt;
    if (this.gateAccum > 14) {
      this.gateAccum = 0;
      this.spawnGatePair();
    }

    for (const g of this.gates) g.y += GROUND_SPEED * dt;

    for (const b of this.bullets) {
      for (const g of this.gates) {
        if (g.passed || g.kind !== "allies") continue;
        const gateHalfThickness = 18;
        if (Math.abs(b.pos.y - g.y) > gateHalfThickness) continue;
        const side = b.pos.x < 0 ? "left" : "right";
        if (side !== g.side) continue;
        if (b.hitGates?.has(g.pairId)) continue;
        // Each +1 costs more hits than the last, so a big squad cannot inflate a gate without limit.
        g.hits += 1;
        if (g.hits >= 3 + g.bumps * 3) {
          g.hits = 0;
          g.bumps += 1;
          g.value += 1;
        }
        if (!b.hitGates) b.hitGates = new Set();
        b.hitGates.add(g.pairId);
      }
    }

    for (const g of this.gates) {
      if (g.passed) continue;
      if (g.y < this.playerScreenY) continue;
      const side = this.player.pos.x < 0 ? "left" : "right";
      if (side !== g.side) continue;
      this.applyGate(g);
      for (const other of this.gates) {
        if (other.pairId === g.pairId) other.passed = true;
      }
    }
    this.gates = this.gates.filter((g) => g.y < this.groundY + 40);

    const waveSpawnInterval = Math.max(0.16, 0.6 / (1 + (this.state.wave - 1) * 0.16));

    if (this.lineRows > 0 && (this.lineT -= dt) <= 0) {
      this.spawnLine();
      this.lineRows -= 1;
      this.lineT = 1.8;
      // The line is the wave for a few seconds: ordinary spawns hold off.
      this.enemyAccum = -4;
      this.banner = { text: "HORDE LINE", color: "#ff8a3a", t: 0 };
      playSound("boss");
    }
    this.updateHoles(dt, dying);

    this.enemyAccum += dt;
    if (this.enemyAccum > waveSpawnInterval) {
      this.enemyAccum = 0;
      this.spawnCount++;
      if (this.spawnCount % 5 === 0) {
        const centerLane = (Math.random() - 0.5) * 1.2;
        // Packs start at three and grow to six by wave 12.
        const pack = 3 + Math.min(3, Math.floor(this.state.wave / 4));
        for (let n = 0; n < pack; n++) {
          const i = n - (pack - 1) / 2;
          const laneX = Math.max(-0.85, Math.min(0.85, centerLane + i * 0.22));
          this.enemies.push(this.makeEnemy("grunt", laneX, this.horizonY + 5 + i * 8, 24));
        }
      } else {
        const roll = Math.random();
        const w = this.state.wave;
        const kind =
          w >= 3 && roll < 0.1 ? "tank"
          : w >= 3 && roll < 0.18 ? "exploder"
          : w >= 4 && roll < 0.25 ? "spitter"
          : w >= 5 && roll < 0.31 ? "splitter"
          : w >= 2 && roll < 0.5 ? "runner"
          : "grunt";
        this.enemies.push(this.makeEnemy(kind, (Math.random() - 0.5) * 1.6, this.horizonY + 5));
      }
    }

    this.barrelAccum += dt;
    if (this.barrelAccum > 5.5 / (1 + this.state.perks.demolition)) {
      this.barrelAccum = 0;
      this.barrels.push({
        pos: { x: this.clearOfHoles((Math.random() - 0.5) * 1.5, this.horizonY + 5), y: this.horizonY + 5 },
        hp: 2,
        hitFlash: 0,
        spin: Math.random() * Math.PI * 2,
        spinV: 0,
        wobble: 0,
      });
    }
    for (const ba of this.barrels) {
      ba.pos.y += GROUND_SPEED * dt;
      ba.hitFlash = Math.max(0, ba.hitFlash - dt);
      ba.spin += ba.spinV * dt;
      ba.spinV *= Math.exp(-2.5 * dt);
      ba.wobble *= Math.exp(-6 * dt);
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
          ba.spinV += (Math.random() < 0.5 ? -1 : 1) * 9;
          ba.wobble = 0.6;
          this.burst("spark", ax, ba.pos.y - 20 * this.scaleAt(ba.pos.y), 4, 160, 1.6);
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

    const scavenger = this.state.perks.scavenger;
    for (const p of this.pickups) {
      p.pos.y += GROUND_SPEED * 2.2 * dt;
      p.pos.x += Math.sign(this.player.pos.x - p.pos.x) * Math.min(Math.abs(this.player.pos.x - p.pos.x), 0.35 * scavenger * dt);
    }
    this.pickups = this.pickups.filter((p) => {
      const reachable = Math.abs(p.pos.y - this.playerScreenY) < 26 && Math.abs(p.pos.x - this.player.pos.x) < 0.2;
      if (reachable && !dying) {
        this.collect(p.kind);
        return false;
      }
      return p.pos.y < this.groundY + 20;
    });

    this.updateDrones(dt, !dying);

    this.bossAccum += dt;
    if (this.bossAccum > 30 && !this.enemies.some(isBoss)) {
      this.bossAccum = 0;
      this.bossCount += 1;
      // Every second boss is an armored truck.
      const kind = this.bossCount % 2 === 0 ? "truck" : "boss";
      this.enemies.push(this.makeEnemy(kind, (Math.random() - 0.5) * 0.4, this.horizonY + 5));
      this.banner = { text: kind === "truck" ? "ARMOR INCOMING" : "BOSS INCOMING", color: "#ff5050", t: 0 };
      playSound("boss");
    }

    for (const e of this.enemies) {
      e.slowT = Math.max(0, e.slowT - dt);
      e.pos.y += e.vel.y * dt * (e.slowT > 0 ? 0.75 - this.state.perks.tar * 0.15 : 1);
      if (e.kind === "spitter" && (e.cooldown -= dt) <= 0 && e.pos.y < this.playerScreenY - 140) {
        e.cooldown = 2.8;
        const time = (this.playerScreenY - e.pos.y) / SPIT_SPEED;
        this.spits.push({ pos: { ...e.pos }, vel: { x: (this.player.pos.x - e.pos.x) / time, y: SPIT_SPEED } });
        playSound("spit");
      }
      if (e.kind === "truck") this.driveTruck(e, dt);
      if (e.kind === "runner") {
        const sway = Math.cos(this.t * 3 + e.phase) * 0.6 * dt;
        e.pos.x = Math.max(-0.85, Math.min(0.85, e.pos.x + sway));
      }
      e.hitFlash = Math.max(0, e.hitFlash - dt);
    }

    for (const sp of this.spits) {
      sp.pos.x += sp.vel.x * dt;
      sp.pos.y += sp.vel.y * dt;
    }
    this.spits = this.spits.filter((sp) => {
      const inLine = Math.abs(sp.pos.x - this.player.pos.x) < (sp.shell ? 0.16 : 0.13);
      if (sp.shell) {
        if (sp.pos.y < this.playerScreenY) return true;
        const x = this.toScreenX(sp.pos.x, this.playerScreenY);
        this.explosions.push({ pos: { x, y: this.playerScreenY }, t: 0, radius: 55 });
        this.burst("spark", x, this.playerScreenY, 12, 240, 2);
        this.shakeT = Math.max(this.shakeT, 0.2);
        playSound("explosion");
        if (inLine) this.hurt(2);
        return false;
      }
      if (Math.abs(sp.pos.y - this.playerScreenY) < 14 && inLine) {
        this.hurt(1);
        return false;
      }
      return sp.pos.y < this.groundY;
    });

    for (const e of this.enemies) {
      for (const b of this.bullets) {
        if (b.pos.y < this.horizonY || b.hitEnemies?.has(e)) continue;
        const ex = this.toScreenX(e.pos.x, e.pos.y);
        const bx = this.toScreenX(b.pos.x, b.pos.y);
        const dx = ex - bx;
        const dy = e.pos.y - b.pos.y;
        const r = e.radius * this.scaleAt(e.pos.y);
        if (dx * dx + dy * dy < r * r) {
          e.hp -= b.damage;
          e.hitFlash = 0.1;
          if (this.state.perks.tar > 0) e.slowT = 1.5;
          if (b.pierce > 0) {
            b.pierce -= 1;
            (b.hitEnemies ??= new Set()).add(e);
          } else if (b.bounces > 0 && this.ricochet(b, e)) {
            b.bounces -= 1;
            (b.hitEnemies ??= new Set()).add(e);
          } else {
            b.pos.y = this.horizonY - 999;
          }
          if (e.kind === "truck") {
            this.burst("spark", ex, e.pos.y - 30 * this.scaleAt(e.pos.y), 3, 180, 1.6);
          } else {
            this.spawnBlood(ex, e.pos.y, 5, this.scaleAt(e.pos.y));
            this.burst("blood", ex, e.pos.y - (45 * r) / e.radius, 3, 130, 2.2);
          }
          playSound("hit");
        }
      }
    }

    const survived: Enemy[] = [];
    for (const e of this.enemies) {
      if (e.hp <= 0) {
        const ex = this.toScreenX(e.pos.x, e.pos.y);
        const sc = this.scaleAt(e.pos.y);
        const big = isBoss(e);
        const kind = KINDS[e.kind];
        const s = this.state;
        s.combo += 1;
        s.bestCombo = Math.max(s.bestCombo, s.combo);
        this.comboT = COMBO_WINDOW;
        const mult = Math.min(5, 1 + Math.floor(s.combo / COMBO_STEP) * 0.5);
        if (mult > s.comboMult) {
          const px = this.toScreenX(this.player.pos.x, this.playerScreenY);
          this.addFloater(px, this.playerScreenY - 95, `COMBO x${mult}`, "#ffd24a", 20);
        }
        s.comboMult = mult;
        const bonus = s.doubleT > 0 ? 2 : 1;
        const gained = Math.round(kind.score * mult * bonus);
        s.score += gained;
        s.coins += kind.coins * bonus;
        if (big || Math.random() < (e.kind === "tank" ? 0.4 : 0.03) * (1 + this.state.perks.scavenger)) {
          const drop = PICKUP_KINDS[Math.floor(Math.random() * PICKUP_KINDS.length)];
          this.pickups.push({ pos: { x: e.pos.x, y: e.pos.y }, kind: drop });
        }
        const deathRadius = e.radius * sc * (big ? 1.8 : 1);
        this.deaths.push({ pos: { x: ex, y: e.pos.y }, t: 0, radius: deathRadius });
        if (e.kind === "truck") {
          this.blast(ex, e.pos.y, 150 * sc, 6, 0.5);
          this.burst("debris", ex, e.pos.y - 30 * sc, 24, 360, 1.8 * sc);
        } else {
          this.spawnBlood(ex, e.pos.y, big ? 36 : 14, sc * (big ? 1.6 : 1));
          this.burst("gib", ex, e.pos.y - 45 * sc * kind.size, big ? 40 : 9, 240 * sc * (big ? 1.6 : 1), 5 * sc * kind.size);
          this.burst("blood", ex, e.pos.y - 45 * sc * kind.size, big ? 30 : 8, 200 * sc, 2.6);
        }
        this.addFloater(ex, e.pos.y - e.radius * sc, `+${gained}`, big ? "#ffd24a" : "#fff3c4", big ? 34 : 11 + kind.score * 0.15);
        if (big) {
          this.hitStop = 0.12;
          this.shakeT = 0.5;
          this.explosions.push({ pos: { x: ex, y: e.pos.y }, t: 0, radius: 160 * sc });
          playSound("bossKill");
        } else {
          playSound("kill");
        }
        if (e.kind === "exploder") {
          const radius = 120 * sc;
          this.blast(ex, e.pos.y, radius, 3, 0.2);
          const dx = this.toScreenX(this.player.pos.x, this.playerScreenY) - ex;
          const dy = this.playerScreenY - e.pos.y;
          if (dx * dx + dy * dy <= radius * radius) this.hurt(1);
        } else if (Math.random() < this.state.perks.volatile * 0.25) {
          this.blast(ex, e.pos.y, 70 * sc, 3, 0.1);
        }
        if (e.kind === "splitter") {
          survived.push(this.makeEnemy("runner", e.pos.x - 0.08, e.pos.y), this.makeEnemy("runner", e.pos.x + 0.08, e.pos.y));
        }
        this.state.waveKills += kind.kills;
        if (this.state.waveKills >= this.state.waveTarget) {
          this.state.waveKills = 0;
          this.state.wave += 1;
          this.state.waveTarget = 15 + (this.state.wave - 1) * 5;
          this.enemyAccum = -1.2;
          this.banner = { text: `WAVE ${this.state.wave}`, color: "#ffe08a", t: 0 };
          if (this.state.wave % 2 === 0) this.perkOfferT = 0.8;
          if (this.state.wave % 3 === 0) {
            this.lineRows = 1 + Math.floor(this.state.wave / 6);
            this.lineT = 1.5;
          }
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

    for (const p of this.particles) {
      p.t += dt;
      p.vel.y += PARTICLES[p.kind].gravity * dt;
      p.pos.x += p.vel.x * dt;
      p.pos.y += p.vel.y * dt;
    }
    this.particles = this.particles.filter((p) => p.t < p.life);

    for (const d of this.deaths) d.t += dt;
    this.deaths = this.deaths.filter((d) => d.t < 0.4);
    for (const s of this.bloods) {
      s.t += dt;
      s.pos.y += GROUND_SPEED * dt;
    }
    this.bloods = this.bloods.filter((s) => s.t < 6 && s.pos.y < this.groundY + 20);

    this.listener({ ...this.state });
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
}
