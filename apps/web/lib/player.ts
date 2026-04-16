const ID_KEY = "shooter.playerId";
const NAME_KEY = "shooter.playerName";

export function getPlayerId(): string {
  if (typeof window === "undefined") return "";
  let id = localStorage.getItem(ID_KEY);
  if (!id) {
    id = crypto.randomUUID();
    localStorage.setItem(ID_KEY, id);
  }
  return id;
}

export function getPlayerName(): string {
  if (typeof window === "undefined") return "anon";
  return localStorage.getItem(NAME_KEY) || "anon";
}
