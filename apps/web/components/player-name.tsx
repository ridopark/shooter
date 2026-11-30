"use client";

import { useEffect, useState } from "react";

const KEY = "shooter.playerName";

export function PlayerName() {
  const [name, setName] = useState("");
  const [saved, setSaved] = useState("");

  useEffect(() => {
    const stored = localStorage.getItem(KEY) || "";
    // Read after mount: localStorage does not exist during server render.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setName(stored);
    setSaved(stored);
  }, []);

  function save(value: string) {
    const trimmed = value.trim().slice(0, 16);
    localStorage.setItem(KEY, trimmed);
    setSaved(trimmed);
  }

  return (
    <label className="flex items-center gap-2 text-sm">
      <span className="text-gray-400">Name</span>
      <input
        value={name}
        onChange={(e) => setName(e.target.value)}
        onBlur={() => save(name)}
        onKeyDown={(e) => {
          if (e.key === "Enter") (e.target as HTMLInputElement).blur();
        }}
        maxLength={16}
        placeholder="anon"
        className="px-3 py-1 bg-gray-800 border border-gray-700 rounded text-white w-32 focus:outline-none focus:border-emerald-500"
      />
      {saved && saved === name.trim() && <span className="text-emerald-500 text-xs">saved</span>}
    </label>
  );
}
