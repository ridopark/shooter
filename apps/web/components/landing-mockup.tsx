"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { loadAssets } from "@/lib/assets";
import { GameDemo } from "@/lib/demo";

type Hud = { score: number; wave: number; squad: number; hp: number };

const CHIP = "absolute bg-gray-900 border border-gray-800 rounded-lg px-3 py-1.5 text-xs";

/** The hero preview: the actual game, playing itself. */
export function LandingMockup() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [hud, setHud] = useState<Hud | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    let demo: GameDemo | null = null;
    let cancelled = false;
    loadAssets().then(() => {
      if (cancelled) return;
      demo = new GameDemo(canvas, (s) => {
        const next = { score: s.score, wave: s.wave, squad: 1 + s.allies, hp: s.hp / s.maxHp };
        // The simulation reports every frame; only re-render when a shown number actually changed.
        setHud((prev) =>
          prev && prev.score === next.score && prev.wave === next.wave && prev.squad === next.squad && prev.hp === next.hp
            ? prev
            : next
        );
      });
      demo.start();
    });
    return () => {
      cancelled = true;
      demo?.stop();
    };
  }, []);

  return (
    <div className="relative mx-auto w-full max-w-[320px]">
      <Link
        href="/play"
        aria-label="Play Shooter"
        className="group relative block rounded-xl border border-gray-800 overflow-hidden bg-gray-900"
        style={{
          aspectRatio: "3 / 5",
          boxShadow: "0 0 60px rgba(239,68,68,0.12), 0 20px 40px rgba(0,0,0,0.5)",
        }}
      >
        <canvas ref={canvasRef} className="absolute inset-0 w-full h-full" aria-hidden />

        {hud && (
          <div className="absolute top-0 inset-x-0 flex items-center gap-2 px-2.5 pt-2.5 text-white select-none">
            <div className="h-2.5 w-20 bg-black/60 border border-white/15 rounded-sm overflow-hidden">
              <div
                className={`h-full transition-[width] duration-200 ${hud.hp <= 0.34 ? "bg-red-500" : "bg-emerald-500"}`}
                style={{ width: `${hud.hp * 100}%` }}
              />
            </div>
            <div className="flex-1 text-center text-base font-bold tabular-nums drop-shadow-[0_2px_2px_rgba(0,0,0,0.9)]">
              {hud.score}
            </div>
            <div className="w-20 text-right text-[10px] font-bold tracking-wider text-gray-300">LIVE DEMO</div>
          </div>
        )}

        <div className="absolute inset-x-0 bottom-0 flex justify-center pb-4 opacity-0 group-hover:opacity-100 group-focus-visible:opacity-100 transition-opacity">
          <span className="rounded-lg bg-emerald-500 px-5 py-2 text-sm font-semibold text-gray-950">Play this</span>
        </div>
      </Link>

      {hud && (
        <>
          <div className={`${CHIP} -top-3 -right-4 sm:-right-8 animate-float-slow`}>
            <span className="text-amber-300">WAVE {hud.wave}</span> <span className="text-gray-400">autopilot</span>
          </div>
          <div className={`${CHIP} -bottom-3 -left-4 sm:-left-8 animate-float-slow-reverse`}>
            <span className="text-blue-300">SQUAD {hud.squad}</span> <span className="text-gray-400">and a drone</span>
          </div>
        </>
      )}
    </div>
  );
}
