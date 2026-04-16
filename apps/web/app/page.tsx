import Link from "next/link";

export default function Home() {
  return (
    <main className="flex-1 flex flex-col items-center justify-center gap-8 p-8">
      <h1 className="text-4xl font-bold">Shooter</h1>
      <p className="max-w-md text-center text-gray-400">
        The vertical shooter those mobile ads actually promised. Drag to move, auto-fire, pick the best gates, beat the boss.
      </p>
      <Link
        href="/play"
        className="px-8 py-3 bg-emerald-500 hover:bg-emerald-400 text-gray-950 font-bold rounded-lg"
      >
        Play Now
      </Link>
    </main>
  );
}
