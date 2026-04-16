import Link from "next/link";

export function Footer() {
  return (
    <footer className="border-t border-gray-800/50 py-8">
      <div className="mx-auto max-w-[1200px] px-4 sm:px-6 lg:px-8">
        <div className="flex flex-col sm:flex-row items-center justify-between gap-4 text-sm text-gray-600">
          <div>
            <span className="bg-gradient-to-r from-red-400 via-amber-400 to-lime-400 bg-clip-text text-transparent font-bold">
              SHOOTER
            </span>
            <span className="ml-2">The game those mobile ads promised.</span>
          </div>
          <div className="flex gap-6">
            <Link href="/" className="hover:text-gray-400 transition-colors">Home</Link>
            <Link href="/play" className="hover:text-gray-400 transition-colors">Play</Link>
          </div>
        </div>
      </div>
    </footer>
  );
}
