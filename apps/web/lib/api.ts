export const API_URL = process.env.NEXT_PUBLIC_API_URL || "";

/* Reads on the start-up path get a deadline. A dead origin behind a proxy
   does not refuse the connection — it holds it, and Cloudflare only gives
   up with a 522 after ~20s. A rejected fetch is handled everywhere it
   matters; a fetch that merely stays pending is not, so the loader sat on
   "Loading assets..." for twenty seconds before falling back to defaults.

   Writes are deliberately left without one: a slow run submission costs
   nobody anything, and giving up on it early would lose the score. */
const READ_TIMEOUT_MS = 2500;

function readSignal(): AbortSignal | undefined {
  return typeof AbortSignal?.timeout === "function"
    ? AbortSignal.timeout(READ_TIMEOUT_MS)
    : undefined;
}

export type LeaderboardEntry = {
  rank: number;
  playerName: string;
  score: number;
  endedAt: string;
};

export type Upgrades = {
  damage: number;
  fireRate: number;
  maxHp: number;
  startAllies: number;
};

export type Player = {
  id: string;
  coins: number;
  upgrades: Upgrades;
};

export type UpgradeKind = "damage" | "fireRate" | "maxHp" | "startAllies";

export async function submitRun(body: {
  playerId: string;
  playerName: string;
  score: number;
  wavesBeaten: number;
  coinsEarned: number;
  durationMs: number;
}) {
  const r = await fetch(`${API_URL}/api/runs`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  if (!r.ok) throw new Error("submit failed");
  return r.json();
}

export async function fetchLeaderboard(limit = 10): Promise<LeaderboardEntry[]> {
  const r = await fetch(`${API_URL}/api/leaderboard?limit=${limit}`, { signal: readSignal() });
  if (!r.ok) throw new Error("leaderboard failed");
  return r.json();
}

export async function fetchPlayer(id: string): Promise<Player> {
  const r = await fetch(`${API_URL}/api/player/${encodeURIComponent(id)}`, {
    signal: readSignal(),
  });
  if (!r.ok) throw new Error("player fetch failed");
  return r.json();
}

export async function buyUpgrade(id: string, upgrade: UpgradeKind): Promise<Player> {
  const r = await fetch(`${API_URL}/api/player/${encodeURIComponent(id)}/buy`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ upgrade }),
  });
  if (r.status === 409) throw new Error("not enough coins");
  if (!r.ok) throw new Error("buy failed");
  return r.json();
}
