import Link from "next/link";
import { Leaderboard } from "@/components/leaderboard";
import { PlayerName } from "@/components/player-name";
import { Upgrades } from "@/components/upgrades";

export default function Home() {
  return (
    <main className="flex-1 w-full overflow-y-auto">
      <div className="mx-auto w-full max-w-sm flex flex-col items-center gap-5 px-4 py-8 safe-top safe-bottom">
        <h1 className="text-3xl sm:text-4xl font-bold">Shooter</h1>
        <p className="text-center text-gray-400 text-sm max-w-xs">
          The vertical shooter those mobile ads actually promised. Drag to move, auto-fire, pick the best gates.
        </p>
        <PlayerName />
        <Link
          href="/play"
          className="w-full max-w-xs text-center px-8 py-4 bg-emerald-500 hover:bg-emerald-400 active:bg-emerald-600 text-gray-950 font-bold rounded-lg text-lg"
        >
          Play Now
        </Link>
        <Upgrades />
        <Leaderboard limit={10} />
      </div>
    </main>
  );
}
