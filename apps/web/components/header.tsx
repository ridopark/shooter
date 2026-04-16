"use client";

import Link from "next/link";
import { useState } from "react";

export function Header() {
  const [menuOpen, setMenuOpen] = useState(false);

  return (
    <header className="sticky top-0 z-50 border-b border-gray-800/50 bg-gray-950/80 backdrop-blur-xl">
      <div className="mx-auto max-w-[1200px] px-4 sm:px-6 lg:px-8">
        <div className="flex h-14 items-center justify-between">
          <Link href="/" className="text-lg font-bold tracking-wider">
            <span className="bg-gradient-to-r from-red-400 via-amber-400 to-lime-400 bg-clip-text text-transparent">
              SHOOTER
            </span>
          </Link>

          <nav className="hidden sm:flex items-center gap-6 text-sm text-gray-400">
            <a href="#features" className="hover:text-white transition-colors">Features</a>
            <a href="#how-it-works" className="hover:text-white transition-colors">How It Works</a>
            <a href="#progression" className="hover:text-white transition-colors">Progression</a>
          </nav>

          <div className="hidden sm:block">
            <Link
              href="/play"
              className="rounded-lg bg-emerald-500 px-5 py-2 text-sm font-semibold text-gray-950 hover:bg-emerald-400 transition-colors"
            >
              Play Now
            </Link>
          </div>

          <button
            className="sm:hidden text-gray-400 p-2"
            onClick={() => setMenuOpen(!menuOpen)}
            aria-label="Toggle menu"
          >
            {menuOpen ? (
              <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
              </svg>
            ) : (
              <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 6h16M4 12h16M4 18h16" />
              </svg>
            )}
          </button>
        </div>

        {menuOpen && (
          <nav className="sm:hidden py-4 border-t border-gray-800/50 flex flex-col gap-3 text-sm">
            <a href="#features" className="text-gray-400 hover:text-white py-1" onClick={() => setMenuOpen(false)}>Features</a>
            <a href="#how-it-works" className="text-gray-400 hover:text-white py-1" onClick={() => setMenuOpen(false)}>How It Works</a>
            <a href="#progression" className="text-gray-400 hover:text-white py-1" onClick={() => setMenuOpen(false)}>Progression</a>
            <Link
              href="/play"
              className="rounded-lg bg-emerald-500 px-5 py-2.5 text-sm font-semibold text-gray-950 text-center mt-2"
              onClick={() => setMenuOpen(false)}
            >
              Play Now
            </Link>
          </nav>
        )}
      </div>
    </header>
  );
}
