const BASE =
  typeof window !== "undefined" && process.env.NEXT_PUBLIC_BACKEND_URL
    ? process.env.NEXT_PUBLIC_BACKEND_URL
    : "";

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
  const r = await fetch(`${BASE}/api/runs`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  if (!r.ok) throw new Error("submit failed");
  return r.json();
}

export async function fetchLeaderboard(limit = 10): Promise<LeaderboardEntry[]> {
  const r = await fetch(`${BASE}/api/leaderboard?limit=${limit}`);
  if (!r.ok) throw new Error("leaderboard failed");
  return r.json();
}

export async function fetchPlayer(id: string): Promise<Player> {
  const r = await fetch(`${BASE}/api/player/${encodeURIComponent(id)}`);
  if (!r.ok) throw new Error("player fetch failed");
  return r.json();
}

export async function buyUpgrade(id: string, upgrade: UpgradeKind): Promise<Player> {
  const r = await fetch(`${BASE}/api/player/${encodeURIComponent(id)}/buy`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ upgrade }),
  });
  if (r.status === 409) throw new Error("not enough coins");
  if (!r.ok) throw new Error("buy failed");
  return r.json();
}
