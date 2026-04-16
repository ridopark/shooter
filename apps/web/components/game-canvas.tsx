"use client";

import { useEffect, useRef, useState } from "react";
import { GameEngine } from "@/lib/engine";
import { isMuted, setMuted, stopMusic } from "@/lib/audio";
import { loadAssets } from "@/lib/assets";
import { fetchPlayer, submitRun, type Upgrades } from "@/lib/api";
import { getPlayerId, getPlayerName } from "@/lib/player";
import { Leaderboard } from "@/components/leaderboard";
import type { GameState } from "@/lib/types";

export function GameCanvas() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const engineRef = useRef<GameEngine | null>(null);
  const submittedRef = useRef(false);
  const [state, setState] = useState<GameState | null>(null);
  const [muted, setMutedUI] = useState(false);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    setMutedUI(isMuted());

    let cancelled = false;
    const playerId = getPlayerId();
    Promise.all([
      loadAssets(),
      fetchPlayer(playerId)
        .then((p) => p.upgrades)
        .catch((): Upgrades => ({ damage: 0, fireRate: 0, maxHp: 0, startAllies: 0 })),
    ]).then(([, upgrades]) => {
      if (cancelled) return;
      setReady(true);
      const engine = new GameEngine(canvas, setState, upgrades);
      engineRef.current = engine;
      engine.start();
    });

    return () => {
      cancelled = true;
      engineRef.current?.stop();
      engineRef.current = null;
      stopMusic();
    };
  }, []);

  useEffect(() => {
    if (!state?.gameOver || submittedRef.current) return;
    submittedRef.current = true;
    submitRun({
      playerId: getPlayerId(),
      playerName: getPlayerName(),
      score: state.score,
      wavesBeaten: state.wave,
      coinsEarned: state.coins,
      durationMs: Math.round(state.durationMs),
    }).catch(() => {
      submittedRef.current = false;
    });
  }, [state?.gameOver, state?.score, state?.wave, state?.coins, state?.durationMs]);

  function toggleMute() {
    const next = !muted;
    setMuted(next);
    setMutedUI(next);
  }

  function retry() {
    submittedRef.current = false;
    engineRef.current?.reset();
  }

  return (
    <div className="relative w-full h-[100dvh] max-w-[480px] mx-auto">
      <canvas
        ref={canvasRef}
        className="absolute inset-0 w-full h-full bg-gray-900 touch-none select-none"
      />
      {!ready && (
        <div className="absolute inset-0 flex items-center justify-center text-gray-400 text-sm pointer-events-none">
          Loading assets...
        </div>
      )}
      {state && (
        <div className="absolute top-2 left-2 right-2 flex justify-between items-center text-sm font-bold">
          <span className="pointer-events-none text-red-400">
            HP {state.hp}/{state.maxHp}
          </span>
          <span className="pointer-events-none text-blue-300">x{1 + state.allies}</span>
          <span className="pointer-events-none">Score {state.score}</span>
          <span className="pointer-events-none text-yellow-300">Coins {state.coins}</span>
          <button
            onClick={toggleMute}
            className="px-2 py-1 bg-black/40 rounded text-white"
            aria-label={muted ? "Unmute" : "Mute"}
          >
            {muted ? "Off" : "On"}
          </button>
        </div>
      )}
      {state?.gameOver && (
        <div className="absolute inset-0 flex items-center justify-center bg-black/75">
          <div className="flex flex-col items-center gap-4 p-6 rounded-lg bg-gray-900 border border-red-600/40 text-white max-w-xs w-full">
            <div className="text-2xl font-bold text-red-400">You Died</div>
            <div className="grid grid-cols-2 gap-x-6 gap-y-1 text-sm">
              <span className="text-gray-400">Score</span>
              <span className="text-right">{state.score}</span>
              <span className="text-gray-400">Wave</span>
              <span className="text-right">{state.wave}</span>
              <span className="text-gray-400">Coins</span>
              <span className="text-right">{state.coins}</span>
              <span className="text-gray-400">Time</span>
              <span className="text-right">{(state.durationMs / 1000).toFixed(1)}s</span>
            </div>
            <button
              onClick={retry}
              className="mt-2 px-6 py-2 bg-red-600 hover:bg-red-500 rounded font-bold"
            >
              Retry
            </button>
            <div className="mt-2 w-full">
              <Leaderboard limit={5} title="Top 5" />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
