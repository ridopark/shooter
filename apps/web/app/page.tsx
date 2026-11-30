import Link from "next/link";
import { Header } from "@/components/header";
import { Footer } from "@/components/footer";
import { LandingMockup } from "@/components/landing-mockup";
import { PlayerName } from "@/components/player-name";
import { Upgrades } from "@/components/upgrades";
import { Leaderboard } from "@/components/leaderboard";

const features = [
  {
    title: "Shootable Gates",
    description: "Paired gates slide down the road: blue grows the squad, amber upgrades your weapon, red hurts. Shoot a numbered gate to raise it before you steer through.",
    icon: "\uD83D\uDEA7",
    gradient: "from-blue-500/20 to-red-500/20",
  },
  {
    title: "A Squad That Grows",
    description: "Every recruit marches beside you and adds to your fire. A gun drone can join them, turning to pick off whatever gets close.",
    icon: "\uD83E\uDE96",
    gradient: "from-emerald-500/20 to-teal-500/20",
  },
  {
    title: "Seven Kinds of Zombie",
    description: "Runners weave, tanks soak bullets, spitters lob acid you have to dodge, exploders punish close kills, and splitters come apart into two.",
    icon: "\uD83E\uDDDF",
    gradient: "from-lime-500/20 to-green-500/20",
  },
  {
    title: "Two Bosses",
    description: "A horned brute, then an armored truck whose turret tracks you. Watch the barrel, step aside, and the shell lands where you were.",
    icon: "\uD83D\uDE9A",
    gradient: "from-red-500/20 to-rose-500/20",
  },
  {
    title: "Perks Every Other Wave",
    description: "Pick one of three: ricochet rounds, exploding corpses, bodyguards, a second wind. No two runs build the same way.",
    icon: "\uD83C\uDCCF",
    gradient: "from-violet-500/20 to-fuchsia-500/20",
  },
  {
    title: "Pickups Worth Chasing",
    description: "Rapid fire, a shield, a screen-clearing bomb, double score. Big zombies drop them; you have to go and get them.",
    icon: "\uD83C\uDF81",
    gradient: "from-amber-500/20 to-yellow-500/20",
  },
  {
    title: "Combo Scoring",
    description: "Chain kills without taking a hit and the multiplier climbs to x5. One zombie through the line and it resets.",
    icon: "\uD83D\uDD25",
    gradient: "from-orange-500/20 to-red-500/20",
  },
  {
    title: "Barrels and Wrecks",
    description: "Shoot a barrel and it spins, rocks, then takes the crowd with it. Burnt-out cars and barricades line a road drawn in perspective.",
    icon: "\uD83D\uDCA5",
    gradient: "from-rose-500/20 to-orange-500/20",
  },
];

const steps = [
  {
    step: "1",
    title: "Drag to Move",
    description: "Hold anywhere and slide, or use the arrow keys. Fire is automatic, always up the road.",
    icon: "\u261D",
  },
  {
    step: "2",
    title: "Pick Your Gate",
    description: "Blue grows the squad, amber upgrades weapons, red hurts. Shoot a numbered gate to raise it first.",
    icon: "\uD83C\uDFAF",
  },
  {
    step: "3",
    title: "Hold the Line",
    description: "Every zombie that gets past costs health. Grab pickups, choose perks, steer around sinkholes, and dodge what the bosses throw.",
    icon: "\uD83D\uDC80",
  },
];

const floatingDots = [0, 1, 2, 3, 4, 5, 6].map((i) => ({
  delay: i * 2.5,
  left: 5 + i * 13,
  size: 8 + (i % 3) * 4,
}));

export default function Home() {
  return (
    <div className="bg-gray-950 text-white w-full overflow-y-auto">
      <Header />

      <section className="relative overflow-hidden">
        <div aria-hidden className="absolute inset-0 overflow-hidden pointer-events-none">
          {floatingDots.map((d, i) => (
            <span
              key={i}
              className="absolute animate-float"
              style={{
                left: `${d.left}%`,
                top: "-40px",
                width: d.size,
                height: d.size,
                borderRadius: "50%",
                animationDelay: `${d.delay}s`,
                animationDuration: `${14 + d.delay}s`,
                background: "radial-gradient(circle at 35% 30%, #9fc564, #2a3f1a)",
                boxShadow: `0 0 ${d.size}px rgba(159,197,100,0.35)`,
              }}
            />
          ))}
        </div>

        <div className="mx-auto max-w-[1200px] px-4 sm:px-6 lg:px-8 py-16 sm:py-24">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-12 lg:gap-16 items-center">
            <div className="text-center lg:text-left">
              <div className="inline-flex items-center gap-2 rounded-full border border-gray-800 bg-gray-900/50 px-4 py-1.5 text-sm text-gray-400 mb-6">
                <span className="relative flex h-2 w-2">
                  <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-green-400 opacity-75" />
                  <span className="relative inline-flex rounded-full h-2 w-2 bg-green-500" />
                </span>
                Free to play. No sign-up, no download.
              </div>

              <h1 className="text-4xl sm:text-5xl lg:text-[56px] font-bold leading-[1.1] tracking-[-1.5px]">
                The Game Those<br />
                <span className="bg-gradient-to-r from-red-400 via-amber-400 to-lime-400 bg-clip-text text-transparent">
                  Mobile Ads Promised
                </span>
              </h1>
              <p className="mt-6 text-lg text-gray-400 max-w-lg mx-auto lg:mx-0 leading-relaxed">
                A crowd shooter with gates that change your squad, seven kinds of zombie,
                perks to pick and bosses that shoot back. That is the real game playing on
                the right. Take over in your browser.
              </p>

              <div className="mt-8 max-w-xs mx-auto lg:mx-0">
                <PlayerName />
              </div>

              <div className="mt-6 flex flex-col sm:flex-row items-center gap-4 justify-center lg:justify-start">
                <Link
                  href="/play"
                  className="rounded-lg bg-emerald-500 px-8 py-3.5 text-base font-semibold text-gray-950 hover:bg-emerald-400 transition-all hover:scale-[1.02] hover:shadow-[0_0_20px_rgba(52,211,153,0.4)]"
                >
                  Play Now
                </Link>
                <a
                  href="#how-it-works"
                  className="rounded-lg border border-gray-700 px-8 py-3.5 text-base text-gray-300 hover:bg-gray-900 transition-all"
                >
                  How It Works
                </a>
              </div>

              <div className="grid grid-cols-3 gap-4 max-w-lg mx-auto lg:mx-0 mt-12 sm:mt-16">
                {[
                  { value: "7", label: "Zombie types" },
                  { value: "10", label: "Perks" },
                  { value: "\u221E", label: "Waves" },
                ].map((s) => (
                  <div key={s.label} className="text-center lg:text-left">
                    <div className="text-xl sm:text-2xl font-bold tracking-tight text-white">{s.value}</div>
                    <div className="text-xs text-gray-500 mt-1">{s.label}</div>
                  </div>
                ))}
              </div>
            </div>

            <div className="flex justify-center lg:justify-end">
              <LandingMockup />
            </div>
          </div>
        </div>

        <div aria-hidden className="absolute inset-0 -z-10 overflow-hidden">
          <div className="absolute -top-40 right-0 h-[500px] w-[500px] rounded-full bg-red-500/8 blur-[100px]" />
          <div className="absolute bottom-0 -left-20 h-[400px] w-[400px] rounded-full bg-amber-500/8 blur-[100px]" />
          <div className="absolute top-1/3 left-1/2 h-[300px] w-[300px] rounded-full bg-emerald-500/5 blur-[80px]" />
        </div>
      </section>

      <section className="border-y border-gray-800/50 py-5">
        <div className="mx-auto max-w-[1200px] px-4 sm:px-6 lg:px-8">
          <div className="flex flex-wrap items-center justify-center gap-4 sm:gap-6 text-sm text-gray-500">
            <span>{"\uD83E\uDDDF"} Endless zombie waves</span>
            <span className="hidden sm:inline text-gray-800">|</span>
            <span>{"\uD83C\uDCCF"} Perks and pickups</span>
            <span className="hidden sm:inline text-gray-800">|</span>
            <span>{"\uD83D\uDCAA"} Permanent upgrades</span>
            <span className="hidden sm:inline text-gray-800">|</span>
            <span>{"\uD83D\uDCF1"} Mobile friendly</span>
          </div>
        </div>
      </section>

      <section id="features" className="py-16 sm:py-24">
        <div className="mx-auto max-w-[1200px] px-4 sm:px-6 lg:px-8">
          <div className="text-center mb-12 sm:mb-16">
            <p className="text-sm text-gray-500 mb-3 uppercase tracking-wider">Features</p>
            <h2 className="text-3xl sm:text-[44px] font-bold leading-tight tracking-[-1.2px]">
              Exactly What the Ad Showed
            </h2>
            <p className="mt-4 text-gray-400 max-w-xl mx-auto">
              Drag, auto-fire, gates, barrels, bosses, coins, and then some. No city-builder pivot, no energy timers, no paywall.
            </p>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
            {features.map((f) => (
              <div
                key={f.title}
                className="group rounded-xl border border-gray-800/50 bg-gray-900/30 p-6 hover:border-gray-700 transition-all"
              >
                <div className={`h-24 -mx-6 -mt-6 mb-5 rounded-t-xl bg-gradient-to-br ${f.gradient} flex items-center justify-center`}>
                  <span className="text-4xl group-hover:scale-110 transition-transform duration-300">{f.icon}</span>
                </div>
                <h3 className="text-base font-semibold mb-1">{f.title}</h3>
                <p className="text-sm text-gray-500">{f.description}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section id="how-it-works" className="py-16 sm:py-24">
        <div className="mx-auto max-w-[1200px] px-4 sm:px-6 lg:px-8">
          <div className="text-center mb-12 sm:mb-16">
            <p className="text-sm text-gray-500 mb-3 uppercase tracking-wider">How It Works</p>
            <h2 className="text-3xl sm:text-[44px] font-bold leading-tight tracking-[-1.2px]">
              One Thumb. Three Rules.
            </h2>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-8 relative">
            <div aria-hidden className="hidden md:block absolute top-14 left-[20%] right-[20%] h-px bg-gray-800" />
            {steps.map((s) => (
              <div key={s.step} className="text-center relative">
                <div className="inline-flex h-16 w-16 items-center justify-center rounded-2xl bg-gray-900 border border-gray-800 text-2xl mb-5 relative z-10">
                  {s.icon}
                </div>
                <div className="inline-block bg-emerald-500 text-gray-950 text-xs font-medium px-2.5 py-0.5 rounded-full mb-3">
                  Step {s.step}
                </div>
                <h3 className="text-lg font-semibold mb-2">{s.title}</h3>
                <p className="text-sm text-gray-500 max-w-xs mx-auto">{s.description}</p>
              </div>
            ))}
          </div>
          <div className="text-center mt-10">
            <Link
              href="/play"
              className="inline-block rounded-lg bg-emerald-500 px-8 py-3.5 text-base font-semibold text-gray-950 hover:bg-emerald-400 transition-all hover:scale-[1.02] hover:shadow-[0_0_20px_rgba(52,211,153,0.4)]"
            >
              Play Free
            </Link>
          </div>
        </div>
      </section>

      <section id="progression" className="py-16 sm:py-24 relative overflow-hidden">
        <div className="mx-auto max-w-[1200px] px-4 sm:px-6 lg:px-8">
          <div className="text-center mb-12 sm:mb-16">
            <p className="text-sm text-gray-500 mb-3 uppercase tracking-wider">Progression</p>
            <h2 className="text-3xl sm:text-[44px] font-bold leading-tight tracking-[-1.2px]">
              Coins Stick Around
            </h2>
            <p className="mt-4 text-gray-400 max-w-xl mx-auto">
              Every kill banks a coin. Spend them on permanent upgrades or chase the leaderboard.
              Your save syncs across reloads.
            </p>
          </div>
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-8 max-w-3xl mx-auto">
            <div className="rounded-xl border border-gray-800/50 bg-gray-900/30 p-5 flex flex-col items-center">
              <h3 className="text-sm font-semibold text-gray-300 mb-4 uppercase tracking-wider">Upgrades</h3>
              <Upgrades />
            </div>
            <div className="rounded-xl border border-gray-800/50 bg-gray-900/30 p-5 flex flex-col items-center">
              <h3 className="text-sm font-semibold text-gray-300 mb-4 uppercase tracking-wider">Top Runs</h3>
              <Leaderboard limit={10} title="" />
            </div>
          </div>
        </div>
        <div aria-hidden className="absolute -bottom-20 -right-20 h-[300px] w-[300px] rounded-full bg-emerald-500/5 blur-[80px]" />
      </section>

      <section className="py-16 sm:py-24">
        <div className="mx-auto max-w-[1200px] px-4 sm:px-6 lg:px-8">
          <div className="max-w-2xl mx-auto text-center rounded-2xl border border-gray-800/50 bg-gray-900/30 p-10 sm:p-16 relative overflow-hidden">
            <div className="relative z-10">
              <span className="text-4xl mb-5 block">{"\uD83D\uDD2B"}</span>
              <h2 className="text-3xl sm:text-4xl font-bold tracking-[-1.2px] mb-4">
                Ready to Drop In?
              </h2>
              <p className="text-gray-400 text-lg mb-8">
                No account, no wait. One tap and the first wave is already descending.
              </p>
              <Link
                href="/play"
                className="inline-block rounded-lg bg-emerald-500 px-10 py-4 text-lg font-semibold text-gray-950 hover:bg-emerald-400 transition-all hover:scale-[1.02] hover:shadow-[0_0_20px_rgba(52,211,153,0.4)]"
              >
                Play Now
              </Link>
              <p className="mt-4 text-sm text-gray-600">
                No install. No energy timer. Just zombies.
              </p>
            </div>
            <div aria-hidden className="absolute top-0 right-0 h-40 w-40 rounded-full bg-red-500/5 blur-[60px]" />
            <div aria-hidden className="absolute bottom-0 left-0 h-40 w-40 rounded-full bg-emerald-500/5 blur-[60px]" />
          </div>
        </div>
      </section>

      <Footer />
    </div>
  );
}
