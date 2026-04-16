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

export async function submitRun(body: {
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
