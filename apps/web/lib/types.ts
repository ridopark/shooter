import type { PerkId } from "./perks";

export type Vec2 = { x: number; y: number };

export type Player = {
  pos: Vec2;
  radius: number;
  fireRate: number;
  damage: number;
  hp: number;
};

export type Bullet = {
  pos: Vec2;
  vel: Vec2;
  damage: number;
  pierce: number;
  bounces: number;
  hitGates?: Set<number>;
  hitEnemies?: Set<Enemy>;
};

export type ZombieKind = "grunt" | "runner" | "tank" | "spitter" | "exploder" | "splitter" | "boss";

export type Enemy = {
  pos: Vec2;
  vel: Vec2;
  radius: number;
  hp: number;
  maxHp: number;
  kind: ZombieKind | "truck";
  /** Screen-space angle a truck's turret points; unused by zombies. */
  aim: number;
  phase: number;
  hitFlash: number;
  slowT: number;
  cooldown: number;
};

export type Spit = {
  pos: Vec2;
  vel: Vec2;
  /** A truck's cannon shell: bursts where it lands and hits harder. */
  shell?: boolean;
};

export type DeathFX = {
  pos: Vec2;
  t: number;
  radius: number;
};

export type BloodSplat = {
  pos: Vec2;
  t: number;
  particles: { dx: number; dy: number; r: number }[];
};

export type Barrel = {
  pos: Vec2;
  hp: number;
  hitFlash: number;
  /** Facing angle and how fast it is turning, in radians. */
  spin: number;
  spinV: number;
  /** Side-to-side rock after a hit; decays to 0. */
  wobble: number;
};

/** A collapsed stretch of road. Stepping into it is fatal. */
export type Hole = {
  /** Centre: lane x and screen y. */
  pos: Vec2;
  /** Half its width, in lanes. */
  half: number;
  /** Length along the road in pixels at scale 1. */
  len: number;
  /** Fixes the shape of its ragged edge. */
  seed: number;
  /** Squad positions that have already lost a soldier to this hole; they stay empty until it has passed. */
  taken: number[];
};

export type Drone = {
  /** Ground position: lane x and screen y, like everything else on the road. */
  pos: Vec2;
  /** Screen-space angle it faces. */
  aim: number;
  cooldown: number;
};

export type Explosion = {
  pos: Vec2;
  t: number;
  radius: number;
};

export type Floater = {
  pos: Vec2;
  t: number;
  text: string;
  color: string;
  size: number;
};

export type Mods = { fireRate: number; damage: number; pierce: number; spread: number };

export type GateKind = "allies" | "mult" | "heal" | keyof Mods;

export type Particle = {
  kind: "spark" | "smoke" | "gib" | "blood" | "casing" | "debris";
  pos: Vec2;
  vel: Vec2;
  t: number;
  life: number;
  size: number;
  /** "r,g,b"; sparks only. */
  color?: string;
};

export type Gate = {
  pairId: number;
  side: "left" | "right";
  y: number;
  kind: GateKind;
  value: number;
  hits: number;
  bumps: number;
  passed: boolean;
};

export type PickupKind = "rapid" | "shield" | "bomb" | "double";

export type Pickup = {
  pos: Vec2;
  kind: PickupKind;
};

export type GameState = {
  wave: number;
  score: number;
  coins: number;
  hp: number;
  maxHp: number;
  allies: number;
  gameOver: boolean;
  durationMs: number;
  started: boolean;
  paused: boolean;
  waveKills: number;
  waveTarget: number;
  mods: Mods;
  combo: number;
  comboMult: number;
  comboLeft: number;
  bestCombo: number;
  rapidT: number;
  doubleT: number;
  shield: boolean;
  perks: Record<PerkId, number>;
  perkChoices: PerkId[] | null;
};
