import { SpriteAtlas } from "./sprite";
import { Stack, makeStack } from "./stack";
import type { PickupKind, ZombieKind } from "./types";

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

const LOOKS: Record<ZombieKind, Look> = {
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

export function drawZombies(): Record<ZombieKind, SpriteAtlas> {
  const kinds = Object.keys(LOOKS) as ZombieKind[];
  return Object.fromEntries(kinds.map((k) => [k, strip((c, phase) => zombie(c, phase, LOOKS[k]), 10)])) as Record<
    ZombieKind,
    SpriteAtlas
  >;
}

export function drawSoldier(): SpriteAtlas {
  return strip(soldier, 10);
}

// ---- stacked props -------------------------------------------------------------------------------
// Only the rim of each slice shows below the top one, so the stroke colour is the object's side
// and the fill colour is its top.

function disc(c: Ctx, r: number, fill: string, rim: string, rimWidth = 2) {
  c.beginPath();
  c.arc(0, 0, r, 0, Math.PI * 2);
  c.fillStyle = fill;
  c.fill();
  c.lineWidth = rimWidth;
  c.strokeStyle = rim;
  c.stroke();
}

function slab(c: Ctx, w: number, h: number, fill: string, rim: string) {
  c.fillStyle = fill;
  c.strokeStyle = rim;
  c.lineWidth = 2;
  c.beginPath();
  c.roundRect(-w / 2, -h / 2, w, h, 2);
  c.fill();
  c.stroke();
}

export interface Stacks {
  barrel: Stack;
  debris: Stack;
  drone: Stack;
  truckHull: Stack;
  truckTurret: Stack;
  /** Roadside wrecks, barriers and crates. */
  scenery: Stack[];
  pickups: Record<PickupKind, Stack>;
}

export function drawStacks(): Stacks {
  const barrel = makeStack(28, 20, (c, i) => {
    const band = i === 5 || i === 6 || i === 13 || i === 14;
    if (i === 19) {
      disc(c, 11, "#e8604c", "#8a2218");
      disc(c, 6, "rgba(0,0,0,0.35)", "rgba(0,0,0,0)", 0.01);
      c.fillStyle = "#ffd23a";
      c.fillRect(6.5, -1.5, 3, 3);
      return;
    }
    disc(c, 11, "#c23a2a", band ? "#3c0c0a" : "#a52e22");
    // A hazard patch on one side is what makes the drum's rotation visible.
    if (i >= 8 && i <= 11) {
      c.strokeStyle = "#ffd23a";
      c.lineWidth = 3;
      c.beginPath();
      c.arc(0, 0, 10.5, -0.6, 0.6);
      c.stroke();
    }
  });

  const debris = makeStack(12, 4, (c) => slab(c, 10, 6, "#c23a2a", "#5a1512"));

  const HUBS = [[9, 9], [9, -9], [-9, 9], [-9, -9]];
  const drone = makeStack(32, 9, (c, i) => {
    if (i < 2) {
      c.fillStyle = "#20252b";
      c.fillRect(-8, -7.5, 16, 2.5);
      c.fillRect(-8, 5, 16, 2.5);
    } else if (i < 7) {
      slab(c, 16, 14, "#4a5460", "#232a31");
      if (i === 3 || i === 4) {
        c.fillStyle = "#101418";
        c.fillRect(6, -1.5, 9, 3);
      }
      if (i === 6) {
        c.fillStyle = "#3ddcfb";
        c.fillRect(-6, -1.5, 9, 3);
      }
    } else if (i === 7) {
      c.strokeStyle = "#2a3038";
      c.lineWidth = 2.5;
      c.beginPath();
      for (const [x, y] of HUBS) {
        c.moveTo(0, 0);
        c.lineTo(x, y);
      }
      c.stroke();
    } else {
      for (const [x, y] of HUBS) {
        c.save();
        c.translate(x, y);
        disc(c, 6, "rgba(200,230,255,0.3)", "rgba(200,230,255,0.55)", 1);
        c.restore();
      }
    }
  });

  const pickups: Record<PickupKind, Stack> = {
    rapid: makeStack(24, 10, (c, i) => {
      slab(c, 20, 13, i === 9 ? "#8f8c3a" : "#6b6a2c", i === 3 || i === 6 ? "#c9c05a" : "#3c3b16");
      if (i === 9) {
        c.fillStyle = "#f0c860";
        for (const x of [-5.5, 0, 5.5]) {
          c.beginPath();
          c.arc(x, 0, 2.2, 0, Math.PI * 2);
          c.fill();
        }
      }
    }),
    shield: makeStack(24, 14, (c, i) => {
      const r = 3 + 7.5 * Math.sin((Math.PI * (i + 0.5)) / 14);
      c.beginPath();
      for (let k = 0; k < 6; k++) c.lineTo(Math.cos((k * Math.PI) / 3) * r, Math.sin((k * Math.PI) / 3) * r);
      c.closePath();
      c.fillStyle = i > 9 ? "#d8fbff" : "#5adcff";
      c.fill();
      c.lineWidth = 1.5;
      c.strokeStyle = i % 2 ? "#1b7f9c" : "#8cecff";
      c.stroke();
    }),
    bomb: makeStack(24, 14, (c, i) => {
      if (i < 11) disc(c, 9 * Math.sin((Math.PI * (i + 0.5)) / 11), "#3a3f47", i >= 4 && i <= 6 ? "#d8402e" : "#15171a");
      else disc(c, i === 13 ? 2.4 : 1.5, i === 13 ? "#ffd23a" : "#c8a060", i === 13 ? "#ff8a1e" : "#6a5026", 1);
    }),
    double: makeStack(24, 10, (c, i) => {
      disc(c, 9, "#f2c94c", i % 2 ? "#8a6410" : "#e0aa26");
      if (i === 9) disc(c, 5.5, "#f7d86a", "#8a6410", 1.5);
    }),
  };

  // Vehicles face +x. The hull is longer than it is wide; wheels poke out of the bottom slices.
  const truckHull = makeStack(72, 14, (c, i) => {
    if (i < 3) {
      c.fillStyle = "#15181a";
      for (const x of [-22, -4, 16]) {
        c.fillRect(x, -18, 12, 5);
        c.fillRect(x, 13, 12, 5);
      }
      slab(c, 56, 24, "#2a2f2b", "#1a1d1b");
    } else if (i < 11) {
      slab(c, 60, 32, "#5c6652", i === 6 ? "#8a9478" : "#2f3629");
      if (i === 5 || i === 6) {
        c.fillStyle = "#ffe9a0";
        c.fillRect(28, -12, 3, 5);
        c.fillRect(28, 7, 3, 5);
      }
    } else {
      slab(c, 48, 26, i === 13 ? "#6f7a62" : "#5c6652", "#3a4233");
      if (i === 13) {
        c.strokeStyle = "rgba(0,0,0,0.35)";
        c.lineWidth = 1.5;
        c.strokeRect(-20, -9, 14, 18);
      }
    }
  });

  const truckTurret = makeStack(60, 7, (c, i) => {
    if (i >= 2 && i <= 4) {
      c.fillStyle = "#1c211c";
      c.fillRect(8, -3, 21, 6);
      c.fillStyle = "#0c0e0c";
      c.fillRect(25, -4, 4, 8);
    }
    disc(c, 12, i === 6 ? "#7c886e" : "#566049", "#2a3025");
    if (i === 6) disc(c, 5, "#3a4233", "#1c211c", 1.5);
  });

  const car = (body: string, rim: string) =>
    makeStack(64, 10, (c, i) => {
      if (i < 2) {
        c.fillStyle = "#101112";
        for (const x of [-20, 10]) {
          c.fillRect(x, -14, 10, 4);
          c.fillRect(x, 10, 10, 4);
        }
      }
      if (i < 6) slab(c, 50, 24, body, rim);
      else slab(c, 24, 20, i === 9 ? body : "#1b2226", i === 9 ? rim : "#4a5a60");
    });

  const barrier = makeStack(44, 8, (c, i) => slab(c, 36, 11 - i * 0.8, "#9a9a92", i === 6 ? "#e8b923" : "#5a5a54"));

  const crates = makeStack(34, 12, (c, i) => {
    if (i < 8) slab(c, 22, 22, "#96743e", i % 4 === 3 ? "#c8a060" : "#5a4020");
    else {
      c.translate(-3, 2);
      c.rotate(0.5);
      slab(c, 13, 13, "#a8844a", "#5a4020");
    }
  });

  const scenery = [car("#5a3a30", "#2a1a14"), car("#3c4a52", "#1c2428"), barrier, crates];

  return { barrel, debris, drone, truckHull, truckTurret, scenery, pickups };
}
