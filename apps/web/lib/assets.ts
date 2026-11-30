import { drawSoldier, drawStacks, drawZombies, type Stacks } from "./art";
import { SpriteAtlas, loadExternalAtlas, tintAtlas } from "./sprite";
import type { ZombieKind } from "./types";

type Kind = ZombieKind;

export interface Assets {
  zombies: Record<Kind, SpriteAtlas>;
  /** Whited-out copies, shown for a moment when a zombie is hit. */
  zombieFlash: Record<Kind, SpriteAtlas>;
  soldier: SpriteAtlas;
  stacks: Stacks;
}

function buildAssets(zombies: Record<Kind, SpriteAtlas>, soldier: SpriteAtlas): Assets {
  const kinds = Object.keys(zombies) as Kind[];
  const zombieFlash = Object.fromEntries(kinds.map((k) => [k, tintAtlas(zombies[k], "#ffffff", 0.85)])) as Record<
    Kind,
    SpriteAtlas
  >;
  return { zombies, zombieFlash, soldier, stacks: drawStacks() };
}

// A sprite sheet dropped in via manifest.json has one zombie, so the other kinds are recolors of it.
function tintedKinds(zombie: SpriteAtlas): Record<Kind, SpriteAtlas> {
  return {
    grunt: zombie,
    runner: tintAtlas(zombie, "#e8d27a", 0.45),
    tank: tintAtlas(zombie, "#3b2a6b", 0.55),
    spitter: tintAtlas(zombie, "#35e06a", 0.5),
    exploder: tintAtlas(zombie, "#ff5a1a", 0.6),
    splitter: tintAtlas(zombie, "#2ad4d4", 0.5),
    boss: tintAtlas(zombie, "#b01818", 0.4),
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
    const assets = manifest ?? buildAssets(drawZombies(), drawSoldier());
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
    return buildAssets(tintedKinds(zombie), soldier);
  } catch {
    return null;
  }
}
