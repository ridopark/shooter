"use client";

import { useEffect, useState } from "react";
import { buyUpgrade, fetchPlayer, type Player, type UpgradeKind } from "@/lib/api";
import { getPlayerId } from "@/lib/player";

type Row = { kind: UpgradeKind; label: string; base: number; per: string };

const ROWS: Row[] = [
  { kind: "damage", label: "Damage", base: 10, per: "+1 per tier" },
  { kind: "fireRate", label: "Fire Rate", base: 15, per: "+1 per tier" },
  { kind: "maxHp", label: "Max HP", base: 20, per: "+1 per tier" },
  { kind: "startAllies", label: "Start Allies", base: 30, per: "+1 per tier" },
];

function costFor(base: number, tier: number) {
  return base * Math.pow(2, tier);
}

export function Upgrades() {
  const [player, setPlayer] = useState<Player | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [buying, setBuying] = useState<UpgradeKind | null>(null);

  useEffect(() => {
    const id = getPlayerId();
    if (!id) return;
    fetchPlayer(id)
      .then(setPlayer)
      .catch(() => setError("Unavailable."));
  }, []);

  async function buy(kind: UpgradeKind) {
    if (!player || buying) return;
    setBuying(kind);
    setError(null);
    try {
      const p = await buyUpgrade(player.id, kind);
      setPlayer(p);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed.");
    } finally {
      setBuying(null);
    }
  }

  if (error && !player) return <div className="text-xs text-gray-500">Upgrades unavailable.</div>;
  if (!player) return <div className="text-xs text-gray-500">Loading upgrades...</div>;

  return (
    <div className="w-full max-w-xs text-sm">
      <div className="flex justify-between mb-2">
        <span className="text-gray-400">Upgrades</span>
        <span className="text-yellow-300 font-bold">{player.coins} coins</span>
      </div>
      <ul className="space-y-1">
        {ROWS.map((row) => {
          const tier = player.upgrades[row.kind];
          const cost = costFor(row.base, tier);
          const afford = player.coins >= cost;
          return (
            <li key={row.kind} className="flex items-center justify-between gap-2 bg-gray-900 border border-gray-800 rounded px-2 py-1">
              <div className="min-w-0">
                <div className="truncate">
                  {row.label} <span className="text-gray-500">Tier {tier}</span>
                </div>
                <div className="text-xs text-gray-500 truncate">{row.per}</div>
              </div>
              <button
                onClick={() => buy(row.kind)}
                disabled={!afford || buying === row.kind}
                className={`px-3 py-1 rounded text-xs font-bold whitespace-nowrap ${
                  afford ? "bg-emerald-600 hover:bg-emerald-500 text-gray-950" : "bg-gray-800 text-gray-500"
                } disabled:opacity-60`}
              >
                {cost}c
              </button>
            </li>
          );
        })}
      </ul>
      {error && <div className="text-xs text-red-400 mt-1">{error}</div>}
    </div>
  );
}
