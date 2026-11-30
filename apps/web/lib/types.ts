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
  hitGates?: Set<number>;
};

export type Enemy = {
  pos: Vec2;
  vel: Vec2;
  radius: number;
  hp: number;
  maxHp: number;
  kind: "grunt" | "runner" | "tank" | "boss";
  phase: number;
  hitFlash: number;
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

export type Gate = {
  pairId: number;
  side: "left" | "right";
  y: number;
  value: number;
  passed: boolean;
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
};
