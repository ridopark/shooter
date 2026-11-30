"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { GameEngine } from "@/lib/engine";
import { isMuted, setMuted, stopMusic } from "@/lib/audio";
import { loadAssets } from "@/lib/assets";
import { fetchPlayer, submitRun, type Upgrades } from "@/lib/api";
import { getPlayerId, getPlayerName } from "@/lib/player";
import { Leaderboard } from "@/components/leaderboard";
import { PERKS } from "@/lib/perks";
import type { GameState } from "@/lib/types";

const BEST_KEY = "shooter.bestScore";
const HUD_BUTTON = "pointer-events-auto w-8 h-8 flex items-center justify-center bg-black/55 border border-white/10 rounded text-white leading-none";
const CHIP = "px-1.5 py-0.5 bg-black/55 border border-white/10 rounded";
const OVERLAY = "absolute inset-0 flex items-center justify-center p-4 safe-top safe-bottom";
const PRIMARY_BUTTON = "w-full px-6 py-3 bg-red-600 hover:bg-red-500 active:bg-red-700 rounded font-bold tracking-wider";
const SECONDARY_BUTTON = "flex-1 px-3 py-2 text-center text-sm bg-gray-800 hover:bg-gray-700 border border-gray-700 rounded";

export function GameCanvas() {
  const wrapRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const engineRef = useRef<GameEngine | null>(null);
  const submittedRef = useRef(false);
  const [state, setState] = useState<GameState | null>(null);
  const [muted, setMutedUI] = useState(false);
  const [ready, setReady] = useState(false);
  const [isFs, setIsFs] = useState(false);
  const [best, setBest] = useState({ score: 0, isNew: false });
  const [runsSubmitted, setRunsSubmitted] = useState(0);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const onState = (s: GameState) => {
      if (s.gameOver && s.score > (Number(localStorage.getItem(BEST_KEY)) || 0)) {
        localStorage.setItem(BEST_KEY, String(s.score));
        setBest({ score: s.score, isNew: true });
      }
      setState(s);
    };

    let cancelled = false;
    const playerId = getPlayerId();
    Promise.all([
      loadAssets(),
      fetchPlayer(playerId)
        .then((p) => p.upgrades)
        .catch((): Upgrades => ({ damage: 0, fireRate: 0, maxHp: 0, startAllies: 0 })),
    ]).then(([, upgrades]) => {
      if (cancelled) return;
      setMutedUI(isMuted());
      setBest({ score: Number(localStorage.getItem(BEST_KEY)) || 0, isNew: false });
      setReady(true);
      const engine = new GameEngine(canvas, onState, upgrades);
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
    })
      .then(() => setRunsSubmitted((n) => n + 1))
      .catch(() => {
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

  const retry = useCallback(() => {
    submittedRef.current = false;
    setBest((b) => ({ ...b, isNew: false }));
    engineRef.current?.reset();
  }, []);

  const started = state?.started ?? false;
  const paused = state?.paused ?? false;
  const gameOver = state?.gameOver ?? false;
  const perkChoices = state?.perkChoices ?? null;

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const engine = engineRef.current;
      if (!engine || e.repeat) return;
      const perk = perkChoices?.[Number(e.key) - 1];
      if (perk && !paused) {
        engine.choosePerk(perk);
      } else if (e.key === "p" || e.key === "P" || e.key === "Escape") {
        engine.setPaused(!paused);
      } else if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        if (!started) engine.begin();
        else if (gameOver) retry();
        else if (paused) engine.setPaused(false);
      }
    };
    const onHide = () => {
      if (document.hidden) engineRef.current?.setPaused(true);
    };
    window.addEventListener("keydown", onKey);
    document.addEventListener("visibilitychange", onHide);
    return () => {
      window.removeEventListener("keydown", onKey);
      document.removeEventListener("visibilitychange", onHide);
    };
  }, [started, paused, gameOver, perkChoices, retry]);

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
      {state && started && (
        <div className="absolute top-0 left-0 right-0 px-2 pt-2 safe-top pointer-events-none select-none text-white">
          <div className="flex items-center gap-2">
            <div className="flex-1 min-w-0" aria-label={`HP ${state.hp} of ${state.maxHp}`}>
              <div className="relative h-4 max-w-[9rem] bg-black/60 border border-white/15 rounded-sm overflow-hidden">
                <div
                  className={`h-full transition-[width] duration-200 ${state.hp / state.maxHp <= 0.34 ? "bg-red-500 animate-pulse" : "bg-emerald-500"}`}
                  style={{ width: `${(state.hp / state.maxHp) * 100}%` }}
                />
                <span className="absolute inset-0 flex items-center justify-center text-[10px] font-bold leading-none">
                  HP {state.hp}/{state.maxHp}
                </span>
              </div>
            </div>
            <div className="relative text-xl font-bold tabular-nums drop-shadow-[0_2px_2px_rgba(0,0,0,0.9)]" aria-label="Score">
              {state.score}
              {state.combo >= 3 && (
                <div className="absolute left-1/2 top-[5.75rem] -translate-x-1/2 flex flex-col items-center text-amber-300 whitespace-nowrap">
                  <span className="text-sm leading-none">
                    {state.combo} KILLS{state.comboMult > 1 && ` x${state.comboMult}`}
                  </span>
                  <span className="mt-1 block w-14 h-1 bg-black/60 rounded-full overflow-hidden">
                    <span className="block h-full bg-amber-300" style={{ width: `${state.comboLeft * 100}%` }} />
                  </span>
                </div>
              )}
            </div>
            <div className="flex-1 flex justify-end gap-1">
              <button
                onClick={() => engineRef.current?.setPaused(true)}
                title="Pause (P)"
                aria-label="Pause"
                className={`${HUD_BUTTON} text-xs font-bold`}
              >
                II
              </button>
              <button
                onClick={toggleMute}
                title={muted ? "Unmute" : "Mute"}
                className={HUD_BUTTON}
                aria-label={muted ? "Unmute" : "Mute"}
              >
                {muted ? "\uD83D\uDD07" : "\uD83D\uDD0A"}
              </button>
              <button
                onClick={toggleFullscreen}
                title={isFs ? "Exit fullscreen" : "Enter fullscreen"}
                className={HUD_BUTTON}
                aria-label={isFs ? "Exit fullscreen" : "Fullscreen"}
              >
                {isFs ? "\u2922" : "\u26F6"}
              </button>
            </div>
          </div>
          <div className="mt-1.5 flex items-center gap-2 text-[11px] font-bold drop-shadow-[0_1px_1px_rgba(0,0,0,0.9)]">
            <span className="flex-1 text-blue-300 whitespace-nowrap">SQUAD {1 + state.allies}</span>
            <div className="flex items-center gap-1.5">
              <span className="whitespace-nowrap">WAVE {state.wave}</span>
              <div className="w-16 h-1.5 bg-black/60 border border-white/15 rounded-full overflow-hidden">
                <div
                  className="h-full bg-amber-400 transition-[width] duration-150"
                  style={{ width: `${Math.min(100, (state.waveKills / state.waveTarget) * 100)}%` }}
                />
              </div>
            </div>
            <span className="flex-1 text-right text-yellow-300 whitespace-nowrap tabular-nums">{state.coins} COINS</span>
          </div>
          <div className="mt-1 flex flex-wrap gap-1 text-[10px] font-bold">
            {state.shield && <span className={`${CHIP} text-cyan-300`}>SHIELD</span>}
            {state.rapidT > 0 && <span className={`${CHIP} text-yellow-300`}>RAPID {Math.ceil(state.rapidT)}s</span>}
            {state.doubleT > 0 && <span className={`${CHIP} text-pink-300`}>x2 SCORE {Math.ceil(state.doubleT)}s</span>}
            {state.mods.damage > 0 && <span className={`${CHIP} text-amber-300`}>DMG +{state.mods.damage}</span>}
            {state.mods.fireRate > 0 && <span className={`${CHIP} text-amber-300`}>RATE +{state.mods.fireRate}</span>}
            {state.mods.pierce > 0 && <span className={`${CHIP} text-amber-300`}>PIERCE {state.mods.pierce}</span>}
            {state.mods.spread > 0 && <span className={`${CHIP} text-amber-300`}>SPREAD {state.mods.spread}</span>}
            {Object.entries(PERKS).map(([id, perk]) => {
              const level = state.perks[id as keyof typeof PERKS];
              const spent = id === "secondWind" && level > 1;
              return (
                level > 0 && (
                  <span key={id} className={`${CHIP} ${spent ? "text-gray-500 line-through" : "text-violet-300"}`}>
                    {perk.name.toUpperCase()}
                    {perk.max > 1 && ` ${level}`}
                  </span>
                )
              );
            })}
          </div>
        </div>
      )}
      {state && !started && (
        <div className={`${OVERLAY} bg-black/60`}>
          <div className="animate-pop flex flex-col items-center gap-4 p-5 rounded-lg bg-gray-900/95 border border-red-600/40 text-white w-full max-w-xs text-center">
            <div className="text-2xl font-bold tracking-widest text-red-400">HOLD THE LINE</div>
            <ul className="text-xs text-gray-300 space-y-1.5 text-left w-full">
              <li><span className="text-white font-bold">Move:</span> drag, or A/D and arrow keys. Fire is automatic.</li>
              <li><span className="text-blue-300 font-bold">Blue gates</span> grow the squad, <span className="text-amber-300 font-bold">amber</span> upgrade weapons, <span className="text-red-400 font-bold">red</span> hurt.</li>
              <li>Shoot a numbered gate to raise it before you pass.</li>
              <li>Grab the glowing pickups big zombies drop.</li>
              <li><span className="text-red-400 font-bold">Sinkholes</span> take out half the road and are fatal. Stay on the other half.</li>
              <li>Chain kills without getting hit for a score multiplier.</li>
            </ul>
            {best.score > 0 && <div className="text-xs text-gray-400">Best: <span className="text-yellow-300 font-bold">{best.score}</span></div>}
            <button onClick={() => engineRef.current?.begin()} className={PRIMARY_BUTTON} autoFocus>
              START
            </button>
          </div>
        </div>
      )}
      {perkChoices && !paused && (
        <div className={`${OVERLAY} bg-black/65`}>
          <div className="animate-pop flex flex-col gap-2 w-full max-w-xs text-white">
            <div className="text-center text-xl font-bold tracking-widest text-violet-300">CHOOSE A PERK</div>
            {perkChoices.map((id, i) => (
              <button
                key={id}
                onClick={() => engineRef.current?.choosePerk(id)}
                className="flex items-center gap-3 p-3 text-left rounded-lg bg-gray-900 border border-violet-500/40 hover:border-violet-300 hover:bg-gray-800 active:bg-gray-700"
              >
                <span className="w-6 h-6 shrink-0 flex items-center justify-center rounded bg-violet-500/20 text-violet-200 text-xs font-bold">
                  {i + 1}
                </span>
                <span className="min-w-0">
                  <span className="block font-bold">
                    {PERKS[id].name}
                    {state && state.perks[id] > 0 && <span className="text-violet-300"> +1</span>}
                  </span>
                  <span className="block text-xs text-gray-400">{PERKS[id].desc}</span>
                </span>
              </button>
            ))}
          </div>
        </div>
      )}
      {paused && (
        <div className={`${OVERLAY} bg-black/70`}>
          <div className="animate-pop flex flex-col items-center gap-3 p-5 rounded-lg bg-gray-900 border border-gray-700 text-white w-full max-w-xs">
            <div className="text-2xl font-bold tracking-widest">PAUSED</div>
            <button onClick={() => engineRef.current?.setPaused(false)} className={PRIMARY_BUTTON}>
              RESUME
            </button>
            <div className="flex gap-2 w-full">
              <button onClick={toggleMute} className={SECONDARY_BUTTON}>
                {muted ? "Sound: off" : "Sound: on"}
              </button>
              <Link href="/" className={SECONDARY_BUTTON}>
                Quit
              </Link>
            </div>
          </div>
        </div>
      )}
      {state && gameOver && (
        <div className={`${OVERLAY} bg-black/60 overflow-y-auto`}>
          <div className="animate-pop flex flex-col items-center gap-3 p-5 rounded-lg bg-gray-900 border border-red-600/40 text-white w-full max-w-xs">
            <div className="text-2xl font-bold tracking-widest text-red-400">YOU DIED</div>
            {best.isNew && (
              <div className="px-3 py-1 rounded-full bg-yellow-400 text-gray-950 text-xs font-bold tracking-wider animate-pulse">
                NEW BEST
              </div>
            )}
            <div className="text-4xl font-bold tabular-nums">{state.score}</div>
            <div className="grid grid-cols-2 gap-x-6 gap-y-1 text-sm w-full">
              <span className="text-gray-400">Best</span>
              <span className="text-right">{best.score}</span>
              <span className="text-gray-400">Wave</span>
              <span className="text-right">{state.wave}</span>
              <span className="text-gray-400">Best combo</span>
              <span className="text-right">{state.bestCombo}</span>
              <span className="text-gray-400">Coins earned</span>
              <span className="text-right text-yellow-300">+{state.coins}</span>
              <span className="text-gray-400">Time</span>
              <span className="text-right">{(state.durationMs / 1000).toFixed(1)}s</span>
            </div>
            <button onClick={retry} className={PRIMARY_BUTTON}>
              RETRY
            </button>
            <div className="flex gap-2 w-full">
              <Link href="/#progression" className={SECONDARY_BUTTON}>
                Spend coins
              </Link>
              <Link href="/" className={SECONDARY_BUTTON}>
                Home
              </Link>
            </div>
            <div className="w-full">
              <Leaderboard key={runsSubmitted} limit={5} title="Top 5" />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
