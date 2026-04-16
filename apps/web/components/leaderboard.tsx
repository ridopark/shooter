"use client";

import { useEffect, useState } from "react";
import { fetchLeaderboard, type LeaderboardEntry } from "@/lib/api";

export function Leaderboard({ limit = 10, title = "Leaderboard" }: { limit?: number; title?: string }) {
  const [entries, setEntries] = useState<LeaderboardEntry[] | null>(null);
  const [error, setError] = useState(false);

  useEffect(() => {
    let cancelled = false;
    fetchLeaderboard(limit)
      .then((e) => {
        if (!cancelled) setEntries(e);
      })
      .catch(() => {
        if (!cancelled) setError(true);
      });
    return () => {
      cancelled = true;
    };
  }, [limit]);

  if (error) return <div className="text-xs text-gray-500">Leaderboard unavailable.</div>;
  if (!entries) return <div className="text-xs text-gray-500">Loading leaderboard...</div>;
  if (entries.length === 0) return <div className="text-xs text-gray-500">No runs yet. Be the first.</div>;

  return (
    <div className="w-full max-w-xs text-xs">
      {title && <div className="text-center text-gray-400 mb-2">{title}</div>}
      <ol className="space-y-1">
        {entries.map((e) => (
          <li key={`${e.rank}-${e.playerName}-${e.endedAt}`} className="grid grid-cols-[2ch_1fr_auto] gap-3 items-baseline">
            <span className="text-gray-500 text-right">{e.rank}</span>
            <span className="truncate">{e.playerName}</span>
            <span className="text-yellow-300 font-bold">{e.score}</span>
          </li>
        ))}
      </ol>
    </div>
  );
}
