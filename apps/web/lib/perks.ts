export const PERKS = {
  ricochet: { name: "Ricochet", desc: "Bullets bounce to one more zombie.", max: 2 },
  volatile: { name: "Volatile", desc: "Dead zombies may explode and hurt their neighbors.", max: 3 },
  demolition: { name: "Demolition", desc: "More barrels, bigger blasts.", max: 2 },
  armor: { name: "Field Medic", desc: "+2 max HP and heal 2.", max: 5 },
  scavenger: { name: "Scavenger", desc: "More pickups, and they drift toward you.", max: 2 },
  frenzy: { name: "Frenzy", desc: "Fire faster the higher your combo multiplier.", max: 2 },
  tar: { name: "Tar Rounds", desc: "Hits slow zombies down.", max: 2 },
  guard: { name: "Bodyguards", desc: "A hit costs 3 squad members instead of HP, while you have them.", max: 1 },
  drone: { name: "Gun Drone", desc: "A drone orbits the squad and shoots the nearest zombie.", max: 2 },
  secondWind: { name: "Second Wind", desc: "Survive one fatal hit and clear the screen.", max: 1 },
} as const;

export type PerkId = keyof typeof PERKS;

export const PERK_IDS = Object.keys(PERKS) as PerkId[];
