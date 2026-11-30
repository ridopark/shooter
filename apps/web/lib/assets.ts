import { SpriteAtlas, loadExternalAtlas, tintAtlas } from "./sprite";
import type { Enemy } from "./types";

export interface Assets {
  zombies: Record<Enemy["kind"], SpriteAtlas>;
  zombieFlash: SpriteAtlas;
  soldier: SpriteAtlas;
}

function buildAssets(zombie: SpriteAtlas, soldier: SpriteAtlas): Assets {
  return {
    zombies: {
      grunt: zombie,
      runner: tintAtlas(zombie, "#e8d27a", 0.45),
      tank: tintAtlas(zombie, "#3b2a6b", 0.55),
      spitter: tintAtlas(zombie, "#35e06a", 0.5),
      exploder: tintAtlas(zombie, "#ff5a1a", 0.6),
      splitter: tintAtlas(zombie, "#2ad4d4", 0.5),
      boss: tintAtlas(zombie, "#b01818", 0.4),
    },
    zombieFlash: tintAtlas(zombie, "#ffffff", 0.85),
    soldier,
  };
}

interface AssetState {
  assets: Assets | null;
  loading: Promise<Assets> | null;
}

const KEY = "__shooter_assets__";

function getState(): AssetState {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const g = globalThis as any;
  if (!g[KEY]) g[KEY] = { assets: null, loading: null };
  return g[KEY] as AssetState;
}

export function getAssets(): Assets | null {
  return getState().assets;
}

export function loadAssets(): Promise<Assets> {
  const s = getState();
  if (s.assets) return Promise.resolve(s.assets);
  if (s.loading) return s.loading;

  s.loading = (async () => {
    const manifest = await tryLoadManifest();
    const assets = manifest ?? buildAssets(renderZombieAtlas(), renderSoldierAtlas());
    s.assets = assets;
    return assets;
  })();

  return s.loading;
}

type Manifest = {
  zombie?: { url: string; frameW: number; frameH: number; frameCount: number; fps?: number; anchorY?: number };
  soldier?: { url: string; frameW: number; frameH: number; frameCount: number; fps?: number; anchorY?: number };
};

async function tryLoadManifest(): Promise<Assets | null> {
  try {
    const r = await fetch("/sprites/manifest.json", { cache: "no-cache" });
    if (!r.ok) return null;
    const m = (await r.json()) as Manifest;
    if (!m.zombie || !m.soldier) return null;
    const [zombie, soldier] = await Promise.all([
      loadExternalAtlas(m.zombie.url, m.zombie.frameW, m.zombie.frameH, m.zombie.frameCount, m.zombie.fps ?? 10, m.zombie.anchorY ?? 0.75),
      loadExternalAtlas(m.soldier.url, m.soldier.frameW, m.soldier.frameH, m.soldier.frameCount, m.soldier.fps ?? 10, m.soldier.anchorY ?? 0.75),
    ]);
    return buildAssets(zombie, soldier);
  } catch {
    return null;
  }
}

const FRAMES = 8;
const Z_W = 72;
const Z_H = 108;
const S_W = 80;
const S_H = 120;

function makeAtlasCanvas(w: number, h: number, frames: number) {
  const c = document.createElement("canvas");
  c.width = w * frames;
  c.height = h;
  const ctx = c.getContext("2d")!;
  ctx.imageSmoothingEnabled = true;
  return { canvas: c, ctx };
}

function renderZombieAtlas(): SpriteAtlas {
  const { canvas, ctx } = makeAtlasCanvas(Z_W, Z_H, FRAMES);
  for (let f = 0; f < FRAMES; f++) {
    const cx = f * Z_W + Z_W / 2;
    const cy = Z_H * 0.78;
    drawVolumetricZombie(ctx, cx, cy, (f / FRAMES) * Math.PI * 2);
  }
  return new SpriteAtlas(canvas, Z_W, Z_H, FRAMES, 10, 0.78);
}

function renderSoldierAtlas(): SpriteAtlas {
  const { canvas, ctx } = makeAtlasCanvas(S_W, S_H, FRAMES);
  for (let f = 0; f < FRAMES; f++) {
    const cx = f * S_W + S_W / 2;
    const cy = S_H * 0.82;
    drawVolumetricSoldier(ctx, cx, cy, (f / FRAMES) * Math.PI * 2);
  }
  return new SpriteAtlas(canvas, S_W, S_H, FRAMES, 10, 0.82);
}

function drawShadow(ctx: CanvasRenderingContext2D, cx: number, cy: number, rx: number, ry: number) {
  const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, rx);
  g.addColorStop(0, "rgba(0,0,0,0.55)");
  g.addColorStop(1, "rgba(0,0,0,0)");
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
  ctx.fill();
}

function volumeFill(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, lit: string, mid: string, shade: string) {
  const g = ctx.createLinearGradient(x, y, x + w, y);
  g.addColorStop(0, shade);
  g.addColorStop(0.35, mid);
  g.addColorStop(0.6, lit);
  g.addColorStop(1, shade);
  ctx.fillStyle = g;
  ctx.fillRect(x, y, w, h);
}

function roundedVolume(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  r: number,
  lit: string,
  mid: string,
  shade: string
) {
  const g = ctx.createRadialGradient(cx - r * 0.35, cy - r * 0.4, 0, cx, cy, r * 1.1);
  g.addColorStop(0, lit);
  g.addColorStop(0.45, mid);
  g.addColorStop(1, shade);
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.fill();
}

function drawVolumetricZombie(ctx: CanvasRenderingContext2D, cx: number, cy: number, phase: number) {
  const swing = Math.sin(phase);
  const bob = Math.abs(swing) * 2;
  const tilt = Math.sin(phase * 0.5) * 0.04;

  drawShadow(ctx, cx, cy + 8, 22, 7);

  ctx.save();
  ctx.translate(cx, cy - bob);
  ctx.rotate(tilt);

  const legL = swing * 6;
  const legR = -swing * 6;

  drawLimb(ctx, -5, 18, 5, 38 - legL, "#2e2a24", "#1a1814", "#0e0b08");
  drawLimb(ctx, 5, 18, 5, 38 + legR, "#2e2a24", "#1a1814", "#0e0b08");

  drawLimb(ctx, -5, 54 - legL, 7, 10, "#111", "#0a0a0a", "#050505");
  drawLimb(ctx, 5, 54 + legR, 7, 10, "#111", "#0a0a0a", "#050505");

  const torsoX = -18;
  const torsoY = -22;
  volumeFill(ctx, torsoX, torsoY, 36, 44, "#a22020", "#6a1414", "#3a0a0a");
  ctx.fillStyle = "rgba(0,0,0,0.35)";
  for (let i = 0; i < 4; i++) {
    const ty = torsoY + 34 + i * 2;
    const tx = torsoX + (i % 2 === 0 ? 4 : 16);
    ctx.beginPath();
    ctx.moveTo(tx, ty);
    ctx.lineTo(tx + 3, ty + 4);
    ctx.lineTo(tx + 6, ty + 1);
    ctx.lineTo(tx + 10, ty + 5);
    ctx.lineTo(tx + 14, ty + 2);
    ctx.stroke();
  }
  ctx.fillStyle = "rgba(255,255,255,0.08)";
  ctx.fillRect(torsoX + 2, torsoY + 2, 32, 3);

  const armSwingL = -Math.sin(phase) * 0.3 - 0.6;
  const armSwingR = Math.sin(phase) * 0.3 + 0.6;
  drawArm(ctx, -18, torsoY + 6, 22, armSwingL, "#7fa057", "#4e6b2f", "#2b3d18");
  drawArm(ctx, 18, torsoY + 6, 22, armSwingR, "#7fa057", "#4e6b2f", "#2b3d18");

  roundedVolume(ctx, 0, -30, 14, "#b8d096", "#6f9549", "#2a3f1a");

  ctx.fillStyle = "#0c1608";
  ctx.beginPath();
  ctx.arc(-5, -30, 2.5, 0, Math.PI * 2);
  ctx.arc(5, -30, 2.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#ff2a2a";
  ctx.fillRect(-6, -31, 2, 2);
  ctx.fillRect(4, -31, 2, 2);
  ctx.fillStyle = "rgba(255,80,80,0.4)";
  ctx.beginPath();
  ctx.arc(-5, -30, 4.5, 0, Math.PI * 2);
  ctx.arc(5, -30, 4.5, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = "#3a0606";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(-7, -24);
  ctx.lineTo(0, -22);
  ctx.lineTo(7, -25);
  ctx.stroke();
  ctx.fillStyle = "#6a0a0a";
  ctx.beginPath();
  ctx.moveTo(-2, -22);
  ctx.lineTo(2, -20);
  ctx.lineTo(0, -16);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = "rgba(255,255,255,0.18)";
  ctx.beginPath();
  ctx.arc(-5, -37, 4, 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();
}

function drawVolumetricSoldier(ctx: CanvasRenderingContext2D, cx: number, cy: number, phase: number) {
  const idle = Math.sin(phase * 0.5) * 1.2;
  drawShadow(ctx, cx, cy + 10, 26, 8);

  ctx.save();
  ctx.translate(cx, cy - idle);

  drawLimb(ctx, -6, 22, 6, 40, "#2a2f1e", "#1a1f10", "#0e1208");
  drawLimb(ctx, 6, 22, 6, 40, "#2a2f1e", "#1a1f10", "#0e1208");

  drawLimb(ctx, -6, 60, 8, 10, "#101010", "#060606", "#030303");
  drawLimb(ctx, 6, 60, 8, 10, "#101010", "#060606", "#030303");

  volumeFill(ctx, -22, -18, 44, 44, "#6b7d46", "#42572a", "#242d14");

  ctx.fillStyle = "#2f3a1a";
  ctx.fillRect(-22, 18, 44, 4);
  ctx.fillStyle = "#8a6a2a";
  ctx.fillRect(-2, 19, 4, 6);
  ctx.fillStyle = "rgba(0,0,0,0.4)";
  ctx.fillRect(-20, -6, 44, 2);
  ctx.fillRect(-20, 6, 44, 2);
  ctx.fillStyle = "#4a5020";
  ctx.fillRect(-18, -8, 14, 10);
  ctx.fillRect(4, -8, 14, 10);
  ctx.fillStyle = "rgba(255,255,255,0.08)";
  ctx.fillRect(-20, -16, 40, 3);

  drawArm(ctx, -22, -12, 22, -0.4, "#6b7d46", "#42572a", "#242d14");
  drawArm(ctx, 22, -12, 22, 0.4, "#6b7d46", "#42572a", "#242d14");

  roundedVolume(ctx, -2, -34, 14, "#d0a886", "#8b6a48", "#3a2418");
  ctx.fillStyle = "#2a2a1a";
  ctx.fillRect(-14, -34, 24, 4);

  ctx.fillStyle = "#4a5020";
  ctx.beginPath();
  ctx.arc(0, -38, 16, Math.PI, 0);
  ctx.fill();
  ctx.fillStyle = "rgba(0,0,0,0.45)";
  ctx.fillRect(-16, -38, 32, 3);
  ctx.fillStyle = "#252a10";
  ctx.fillRect(-3, -28, 6, 3);
  ctx.fillStyle = "rgba(255,255,255,0.22)";
  ctx.beginPath();
  ctx.ellipse(-6, -44, 5, 3, 0.4, 0, Math.PI * 2);
  ctx.fill();

  ctx.save();
  ctx.translate(0, -10);
  ctx.rotate(-0.02);
  volumeFill(ctx, -4, -46, 8, 46, "#3a3a36", "#1f1f1b", "#0d0d0a");
  ctx.fillStyle = "#151512";
  ctx.fillRect(-5, -10, 10, 18);
  ctx.fillStyle = "#2a2a26";
  ctx.fillRect(-6, -42, 12, 4);
  ctx.fillStyle = "#111";
  ctx.fillRect(-1, -52, 2, 6);
  ctx.fillStyle = "rgba(255,255,255,0.25)";
  ctx.fillRect(-3, -46, 1, 40);
  ctx.restore();

  ctx.restore();
}

function drawLimb(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, lit: string, mid: string, shade: string) {
  const g = ctx.createLinearGradient(x - w / 2, y, x + w / 2, y);
  g.addColorStop(0, shade);
  g.addColorStop(0.5, mid);
  g.addColorStop(1, lit);
  ctx.fillStyle = g;
  ctx.fillRect(x - w / 2, y, w, h);
  ctx.fillStyle = "rgba(0,0,0,0.3)";
  ctx.fillRect(x - w / 2, y, w, 2);
}

function drawArm(ctx: CanvasRenderingContext2D, sx: number, sy: number, len: number, angle: number, lit: string, mid: string, shade: string) {
  ctx.save();
  ctx.translate(sx, sy);
  ctx.rotate(angle);
  drawLimb(ctx, 0, 0, 8, len, lit, mid, shade);
  const g = ctx.createRadialGradient(-2, 0, 0, 0, 0, 6);
  g.addColorStop(0, lit);
  g.addColorStop(1, shade);
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(0, 0, 5, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}
