"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { GameEngine } from "@/lib/engine";
import { isMuted, setMuted, stopMusic } from "@/lib/audio";
import { loadAssets } from "@/lib/assets";
import { fetchPlayer, submitRun, type Upgrades } from "@/lib/api";
import { getPlayerId, getPlayerName } from "@/lib/player";
import { Leaderboard } from "@/components/leaderboard";
import type { GameState } from "@/lib/types";

export function GameCanvas() {
  const wrapRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const engineRef = useRef<GameEngine | null>(null);
  const submittedRef = useRef(false);
  const [state, setState] = useState<GameState | null>(null);
  const [muted, setMutedUI] = useState(false);
  const [ready, setReady] = useState(false);
  const [isFs, setIsFs] = useState(false);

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
    const onFsChange = () => setIsFs(!!document.fullscreenElement);
    document.addEventListener("fullscreenchange", onFsChange);
    return () => document.removeEventListener("fullscreenchange", onFsChange);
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

  const toggleFullscreen = useCallback(() => {
    const el = wrapRef.current;
    if (!el) return;
    if (!document.fullscreenElement) {
      el.requestFullscreen?.().catch(() => {});
    } else {
      document.exitFullscreen?.().catch(() => {});
    }
  }, []);

  function retry() {
    submittedRef.current = false;
    engineRef.current?.reset();
  }

  return (
    <div ref={wrapRef} className="relative w-full h-[100dvh] max-w-[480px] mx-auto bg-gray-900 no-touch">
      <canvas
        ref={canvasRef}
        className="absolute inset-0 w-full h-full select-none"
      />
      {!ready && (
        <div className="absolute inset-0 flex items-center justify-center text-gray-400 text-sm pointer-events-none">
          Loading assets...
        </div>
      )}
      {state && (
        <div className="absolute top-0 left-0 right-0 flex justify-between items-center gap-1 text-xs sm:text-sm font-bold px-2 pt-2 safe-top">
          <span
            title={`HP: ${state.hp} of ${state.maxHp}. Lose 1 each time a zombie reaches the bottom (3 for a boss). At 0 the run ends.`}
            className="pointer-events-auto cursor-help text-red-400 whitespace-nowrap"
          >
            {"\u2764"} {state.hp}/{state.maxHp}
          </span>
          <span
            title={`Shot multiplier: you fire ${1 + state.allies} bullet stream(s). Pass through a blue (+) gate to add allies. Red (-) gates or unshot negatives cost them.`}
            className="pointer-events-auto cursor-help text-blue-300 whitespace-nowrap"
          >
            x{1 + state.allies}
          </span>
          <span
            title={`Current wave. Advances after ${15 + (state.wave - 1) * 5} more kills. Enemy spawn rate and speed scale with wave.`}
            className="pointer-events-auto cursor-help whitespace-nowrap"
          >
            W{state.wave}
          </span>
          <span
            title="Score: +10 per zombie, +200 per boss."
            className="pointer-events-auto cursor-help whitespace-nowrap"
          >
            {state.score}
          </span>
          <span
            title="Coins earned this run: +1 per zombie, +50 per boss. Banked to your account at game over and spent on permanent upgrades."
            className="pointer-events-auto cursor-help text-yellow-300 whitespace-nowrap"
          >
            {state.coins}c
          </span>
          <button
            onClick={toggleMute}
            title={muted ? "Unmute" : "Mute"}
            className="px-2 py-1 bg-black/50 rounded text-white leading-none"
            aria-label={muted ? "Unmute" : "Mute"}
          >
            {muted ? "\uD83D\uDD07" : "\uD83D\uDD0A"}
          </button>
          <button
            onClick={toggleFullscreen}
            title={isFs ? "Exit fullscreen" : "Enter fullscreen"}
            className="px-2 py-1 bg-black/50 rounded text-white leading-none"
            aria-label={isFs ? "Exit fullscreen" : "Fullscreen"}
          >
            {isFs ? "\u2922" : "\u26F6"}
          </button>
        </div>
      )}
      {state?.gameOver && (
        <div className="absolute inset-0 flex items-center justify-center bg-black/75 overflow-y-auto p-4 safe-top safe-bottom">
          <div className="flex flex-col items-center gap-3 p-5 rounded-lg bg-gray-900 border border-red-600/40 text-white w-full max-w-xs">
            <div className="text-2xl font-bold text-red-400">You Died</div>
            <div className="grid grid-cols-2 gap-x-6 gap-y-1 text-sm w-full">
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
              className="w-full px-6 py-3 bg-red-600 hover:bg-red-500 active:bg-red-700 rounded font-bold"
            >
              Retry
            </button>
            <div className="w-full">
              <Leaderboard limit={5} title="Top 5" />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
