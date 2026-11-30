import { SpriteAtlas } from "./sprite";
import type { Enemy } from "./types";

// Characters are drawn once into sprite strips at load, so the per-frame cost is one drawImage each.
// Everything is drawn around the feet at (0, 0) with y going up the body as negative.

const FRAMES = 8;
const W = 96;
const H = 128;
const FOOT_Y = 118;
const INK = "#0a0c0b";

type Ctx = CanvasRenderingContext2D;
type Tone = [light: string, dark: string];

interface Anchors {
  s: number;
  top: number;
  hip: number;
  sw: number;
  lean: number;
  headY: number;
}

interface Look {
  skin: Tone;
  shirt: Tone;
  pants: string;
  /** Torso and limb width multiplier. */
  bulk: number;
  legs: number;
  torso: number;
  head: number;
  /** How far the head sinks toward the chest. */
  hunch: number;
  /** How high a stepping foot lifts. */
  stride: number;
  /** Arms held out toward the viewer instead of hanging. */
  reach: boolean;
  eyes: string;
  heads?: number;
  /** Drawn over the torso, under the arms and head. */
  body?: (c: Ctx, a: Anchors) => void;
  /** Drawn last, over the head. */
  crown?: (c: Ctx, a: Anchors) => void;
}

function bone(c: Ctx, x1: number, y1: number, x2: number, y2: number, w: number, color: string) {
  c.lineCap = "round";
  for (const [width, style] of [[w + 3, INK], [w, color]] as const) {
    c.lineWidth = width;
    c.strokeStyle = style;
    c.beginPath();
    c.moveTo(x1, y1);
    c.lineTo(x2, y2);
    c.stroke();
  }
}

function blob(c: Ctx, x: number, y: number, rx: number, ry: number, [light, dark]: Tone) {
  const g = c.createRadialGradient(x - rx * 0.35, y - ry * 0.45, 0, x, y, Math.max(rx, ry) * 1.15);
  g.addColorStop(0, light);
  g.addColorStop(1, dark);
  c.beginPath();
  c.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
  c.fillStyle = g;
  c.fill();
  c.strokeStyle = INK;
  c.lineWidth = 1.5;
  c.stroke();
}

function glow(c: Ctx, x: number, y: number, r: number, rgb: string, alpha = 1) {
  c.save();
  c.globalCompositeOperation = "lighter";
  const g = c.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, `rgba(${rgb},${alpha})`);
  g.addColorStop(1, `rgba(${rgb},0)`);
  c.fillStyle = g;
  c.fillRect(x - r, y - r, r * 2, r * 2);
  c.restore();
}

function shadow(c: Ctx, rx: number) {
  const g = c.createRadialGradient(0, 2, 0, 0, 2, rx);
  g.addColorStop(0, "rgba(0,0,0,0.6)");
  g.addColorStop(1, "rgba(0,0,0,0)");
  c.save();
  c.scale(1, 0.32);
  c.fillStyle = g;
  c.fillRect(-rx, 6 - rx, rx * 2, rx * 2);
  c.restore();
}

function legs(c: Ctx, s: number, hip: number, hw: number, width: number, stride: number, pants: string) {
  for (const side of [-1, 1]) {
    const lift = Math.max(0, side * s) * stride;
    const footX = side * (hw - 1);
    const kneeX = side * (hw + 2 + lift * 0.3);
    const kneeY = (hip - lift) / 2 - lift * 0.5;
    bone(c, side * hw * 0.7, hip, kneeX, kneeY, width, pants);
    bone(c, kneeX, kneeY, footX, -lift - 2, width - 1, pants);
    c.fillStyle = INK;
    c.beginPath();
    c.ellipse(footX + side, -lift - 1, width * 0.75, 3.5, 0, 0, Math.PI * 2);
    c.fill();
  }
}

function torso(c: Ctx, a: Anchors, hw: number, tone: Tone) {
  const g = c.createLinearGradient(-a.sw, 0, a.sw, 0);
  g.addColorStop(0, tone[0]);
  g.addColorStop(1, tone[1]);
  c.beginPath();
  c.moveTo(-a.sw + a.lean, a.top);
  c.lineTo(a.sw + a.lean, a.top);
  c.lineTo(hw, a.hip + 4);
  c.lineTo(-hw, a.hip + 4);
  c.closePath();
  c.lineJoin = "round";
  c.lineWidth = 7;
  c.strokeStyle = INK;
  c.stroke();
  c.lineWidth = 4;
  c.strokeStyle = tone[1];
  c.stroke();
  c.fillStyle = g;
  c.fill();
}

function face(c: Ctx, x: number, y: number, r: number, eyes: string) {
  for (const side of [-1, 1]) {
    glow(c, x + side * r * 0.42, y - 1, r * 0.6, eyes, 0.9);
    c.fillStyle = "#fff6e0";
    c.beginPath();
    c.arc(x + side * r * 0.42, y - 1, 1.5, 0, Math.PI * 2);
    c.fill();
  }
  c.fillStyle = "#1a0606";
  c.beginPath();
  c.ellipse(x, y + r * 0.5, r * 0.42, r * 0.24, 0, 0, Math.PI * 2);
  c.fill();
  c.fillStyle = "#e8e0c0";
  for (const tx of [-0.25, 0, 0.25]) c.fillRect(x + tx * r - 0.8, y + r * 0.34, 1.6, 2.2);
}

function zombie(c: Ctx, phase: number, L: Look) {
  const s = Math.sin(phase);
  const bob = Math.abs(Math.cos(phase)) * 2;
  const lean = s * 1.5;
  const limb = Math.sqrt(L.bulk);
  const hip = -L.legs - bob;
  const top = hip - L.torso;
  const sw = 15 * L.bulk;
  const hw = 10 * L.bulk;
  const headY = top - L.head + 3 + L.hunch;
  const a: Anchors = { s, top, hip, sw, lean, headY };

  shadow(c, sw + 14);
  legs(c, s, hip, hw, 8 * limb, L.stride, L.pants);
  torso(c, a, hw, L.shirt);
  L.body?.(c, a);

  for (const side of [-1, 1]) {
    const sx = side * sw + lean;
    const sy = top + 4;
    const [ex, ey, hx, hy] = L.reach
      ? [side * (sw + 5), top + L.torso * 0.45 + side * s * 2, side * sw * 0.55 + lean, top + L.torso * 0.28 - side * s * 3]
      : [side * (sw + 4), top + L.torso * 0.5, side * (sw + 3), top + L.torso + 2 + side * s * 4];
    bone(c, sx, sy, ex, ey, 6.5 * limb, L.skin[1]);
    bone(c, ex, ey, hx, hy, 6 * limb, L.skin[0]);
    blob(c, hx, hy, 4.5 * limb, 4.5 * limb, L.skin);
  }

  const heads = L.heads ?? 1;
  for (let i = 0; i < heads; i++) {
    const x = lean * 1.6 + (i - (heads - 1) / 2) * L.head * 1.7;
    const y = headY + (i % 2) * 2;
    blob(c, x, y, L.head, L.head * 1.05, L.skin);
    face(c, x, y, L.head, L.eyes);
  }
  L.crown?.(c, a);
}

const LOOKS: Record<Enemy["kind"], Look> = {
  grunt: {
    skin: ["#a9c784", "#4f6b3a"], shirt: ["#96433a", "#4a1c18"], pants: "#3b4654",
    bulk: 1, legs: 34, torso: 34, head: 11.5, hunch: 2, stride: 7, reach: true, eyes: "255,60,40",
    body: (c, a) => {
      c.fillStyle = "rgba(20,4,4,0.55)";
      for (const [x, y, r] of [[-5, 10, 4], [6, 20, 5], [-2, 27, 3]]) {
        c.beginPath();
        c.arc(x + a.lean, a.top + y, r, 0, Math.PI * 2);
        c.fill();
      }
    },
  },
  runner: {
    skin: ["#efe6a4", "#8f8548"], shirt: ["#d6cb8c", "#7d7440"], pants: "#5a4a32",
    bulk: 0.78, legs: 41, torso: 27, head: 10, hunch: 6, stride: 13, reach: false, eyes: "255,230,90",
    body: (c, a) => {
      c.strokeStyle = "rgba(60,50,20,0.6)";
      c.lineWidth = 1.2;
      for (let i = 0; i < 4; i++) {
        c.beginPath();
        c.moveTo(-8 + a.lean, a.top + 9 + i * 4.5);
        c.quadraticCurveTo(a.lean, a.top + 11 + i * 4.5, 8 + a.lean, a.top + 9 + i * 4.5);
        c.stroke();
      }
    },
  },
  tank: {
    skin: ["#a39ad0", "#453d6b"], shirt: ["#564d84", "#231d3d"], pants: "#2a2640",
    bulk: 1.75, legs: 30, torso: 42, head: 10, hunch: 7, stride: 5, reach: true, eyes: "200,130,255",
    body: (c, a) => {
      for (const side of [-1, 1]) blob(c, side * (a.sw - 1) + a.lean, a.top + 2, 10, 8, ["#8b93a6", "#2c3040"]);
      blob(c, a.lean, a.top + 26, 13, 11, ["#6d7488", "#22263a"]);
      c.fillStyle = "#c8cede";
      for (const [x, y] of [[-7, 21], [7, 21], [-7, 31], [7, 31]]) c.fillRect(x + a.lean - 1, a.top + y - 1, 2, 2);
    },
  },
  spitter: {
    skin: ["#8cf09c", "#2f7a45"], shirt: ["#476a36", "#1f3317"], pants: "#34402e",
    bulk: 1.05, legs: 32, torso: 34, head: 12, hunch: 4, stride: 6, reach: false, eyes: "170,255,90",
    body: (c, a) => {
      glow(c, a.lean, a.top + 7, 20, "120,255,90", 0.7);
      blob(c, a.lean, a.top + 7, 10, 8.5, ["#d8ff9a", "#4fbf3a"]);
    },
    crown: (c, a) => {
      const x = a.lean * 1.6;
      c.fillStyle = "#0c1a08";
      c.beginPath();
      c.ellipse(x, a.headY + 6.5, 6, 5, 0, 0, Math.PI * 2);
      c.fill();
      c.fillStyle = "#9dff6a";
      c.fillRect(x - 2.5, a.headY + 9, 1.6, 7 + a.s * 2);
      c.fillRect(x + 1.5, a.headY + 9, 1.6, 4 - a.s * 2);
    },
  },
  exploder: {
    skin: ["#ffa468", "#a8351a"], shirt: ["#e87a40", "#7a2410"], pants: "#40241c",
    bulk: 1.5, legs: 28, torso: 36, head: 10.5, hunch: 5, stride: 6, reach: false, eyes: "255,240,150",
    body: (c, a) => {
      const y = a.top + 22;
      glow(c, a.lean, y, 34, "255,140,40", 0.6);
      blob(c, a.lean, y, 21, 18, ["#ffc070", "#c2401a"]);
      c.save();
      c.globalCompositeOperation = "lighter";
      c.strokeStyle = "#ffe9a0";
      c.lineWidth = 1.6;
      c.lineCap = "round";
      c.beginPath();
      for (const [x1, y1, x2, y2, x3, y3] of [[-12, -8, -4, -1, -9, 8], [2, -13, 6, -3, 14, 2], [-1, 3, 4, 10, -3, 14]]) {
        c.moveTo(a.lean + x1, y + y1);
        c.lineTo(a.lean + x2, y + y2);
        c.lineTo(a.lean + x3, y + y3);
      }
      c.stroke();
      c.restore();
    },
  },
  splitter: {
    skin: ["#8cf0ec", "#2c7f85"], shirt: ["#37808a", "#143a40"], pants: "#27383c",
    bulk: 1.3, legs: 34, torso: 36, head: 9.5, hunch: 3, stride: 7, reach: true, eyes: "150,255,250", heads: 2,
    body: (c, a) => {
      glow(c, a.lean, a.top + 18, 16, "120,255,250", 0.5);
      c.strokeStyle = "#c8fffb";
      c.lineWidth = 1.8;
      c.lineJoin = "round";
      c.beginPath();
      c.moveTo(a.lean, a.top + 1);
      for (let i = 1; i <= 7; i++) c.lineTo(a.lean + (i % 2 ? 3 : -3), a.top + 1 + i * 5);
      c.stroke();
    },
  },
  boss: {
    skin: ["#ee7a68", "#7a1f1a"], shirt: ["#6a1c1c", "#260808"], pants: "#241010",
    bulk: 1.9, legs: 32, torso: 46, head: 12, hunch: 8, stride: 5, reach: true, eyes: "255,210,70",
    body: (c, a) => {
      c.fillStyle = "#d8d2c0";
      c.strokeStyle = INK;
      c.lineWidth = 1.5;
      for (const side of [-1, 1]) {
        for (const k of [0, 1]) {
          const x = side * (a.sw - 3 - k * 9) + a.lean;
          c.beginPath();
          c.moveTo(x - 4, a.top + 2);
          c.lineTo(x + side * 2, a.top - 13 + k * 4);
          c.lineTo(x + 4, a.top + 2);
          c.closePath();
          c.fill();
          c.stroke();
        }
      }
      glow(c, a.lean, a.top + 24, 26, "255,190,60", 0.85);
      blob(c, a.lean, a.top + 24, 8, 8, ["#fff6c0", "#ffa51e"]);
    },
    crown: (c, a) => {
      const x = a.lean * 1.6;
      c.fillStyle = "#e8e0c8";
      c.strokeStyle = INK;
      c.lineWidth = 1.5;
      for (const side of [-1, 1]) {
        c.beginPath();
        c.moveTo(x + side * 6, a.headY - 9);
        c.quadraticCurveTo(x + side * 17, a.headY - 12, x + side * 15, a.headY - 24);
        c.quadraticCurveTo(x + side * 10, a.headY - 14, x + side * 10, a.headY - 6);
        c.closePath();
        c.fill();
        c.stroke();
      }
    },
  },
};

/** The player's squad, seen from behind, advancing with rifles up. */
function soldier(c: Ctx, phase: number) {
  const s = Math.sin(phase);
  const bob = Math.abs(Math.cos(phase)) * 1.5;
  const hip = -32 - bob;
  const top = hip - 32;
  const sw = 15;
  const a: Anchors = { s, top, hip, sw, lean: 0, headY: top - 9 };
  const cloth: Tone = ["#7d9458", "#34421f"];

  shadow(c, 30);
  bone(c, 4, top + 10, 3, -109, 4.5, "#23272b");
  c.fillStyle = "#3a4046";
  c.fillRect(0.5, -86, 5, 16);
  for (const side of [-1, 1]) {
    bone(c, side * sw, top + 5, side * (sw + 6), top + 17, 7, cloth[1]);
    bone(c, side * (sw + 6), top + 17, side * 5 + 3, top + 1, 6, cloth[0]);
  }
  legs(c, s, hip, 11, 8.5, 6, "#3d4a2c");
  torso(c, a, 11, cloth);

  const pack = c.createLinearGradient(-10, 0, 10, 0);
  pack.addColorStop(0, "#66773f");
  pack.addColorStop(1, "#28321a");
  c.fillStyle = pack;
  c.strokeStyle = INK;
  c.lineWidth = 1.5;
  c.beginPath();
  c.roundRect(-10, top + 8, 20, 21, 4);
  c.fill();
  c.stroke();
  c.fillStyle = "rgba(0,0,0,0.35)";
  c.fillRect(-10, top + 17, 20, 2);
  bone(c, -9, top + 6, 9, top + 6, 6, "#9a8a54");

  blob(c, 0, top - 9, 11.5, 11, ["#8ba463", "#3a4a22"]);
  c.strokeStyle = "rgba(0,0,0,0.5)";
  c.lineWidth = 2;
  c.beginPath();
  c.arc(0, top - 9, 11, 0.15 * Math.PI, 0.85 * Math.PI);
  c.stroke();
}

function strip(draw: (c: Ctx, phase: number) => void, fps: number): SpriteAtlas {
  const canvas = document.createElement("canvas");
  canvas.width = W * FRAMES;
  canvas.height = H;
  const c = canvas.getContext("2d")!;
  for (let f = 0; f < FRAMES; f++) {
    c.save();
    c.translate(f * W + W / 2, FOOT_Y);
    draw(c, (f / FRAMES) * Math.PI * 2);
    c.restore();
  }
  return new SpriteAtlas(canvas, W, H, FRAMES, fps, FOOT_Y / H);
}

export function drawZombies(): Record<Enemy["kind"], SpriteAtlas> {
  const kinds = Object.keys(LOOKS) as Enemy["kind"][];
  return Object.fromEntries(kinds.map((k) => [k, strip((c, phase) => zombie(c, phase, LOOKS[k]), 10)])) as Record<
    Enemy["kind"],
    SpriteAtlas
  >;
}

export function drawSoldier(): SpriteAtlas {
  return strip(soldier, 10);
}
