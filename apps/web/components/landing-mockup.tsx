"use client";

const zombies = [0, 1, 2, 3, 4].map((i) => ({
  delay: i * 0.6,
  lane: [-0.4, 0.3, -0.1, 0.45, -0.35][i],
}));

const tracers = [0, 1, 2].map((i) => ({ delay: i * 0.15 }));

export function LandingMockup() {
  return (
    <div className="relative mx-auto w-full max-w-[320px]">
      <div
        className="relative rounded-xl border border-gray-800 overflow-hidden"
        style={{
          aspectRatio: "3 / 5",
          background: "linear-gradient(180deg, #141414 0%, #1f1a14 100%)",
          boxShadow: "0 0 60px rgba(239,68,68,0.12), 0 20px 40px rgba(0,0,0,0.5)",
        }}
      >
        <div
          aria-hidden
          className="absolute inset-0"
          style={{
            background:
              "linear-gradient(180deg, #1f1f1f 0%, #363636 100%)",
            clipPath: "polygon(36% 0%, 64% 0%, 104% 100%, -4% 100%)",
          }}
        />

        <div aria-hidden className="absolute inset-0 flex justify-center">
          <div className="relative w-1 h-full">
            {[0, 1, 2, 3, 4].map((i) => (
              <div
                key={i}
                className="absolute left-1/2 -translate-x-1/2 bg-amber-300/80"
                style={{
                  top: `${i * 20 + 5}%`,
                  height: `${2 + i * 1.2}%`,
                  width: `${1 + i * 0.8}px`,
                  borderRadius: "1px",
                  animation: `descend ${4}s linear infinite`,
                  animationDelay: `${i * 0.8}s`,
                }}
              />
            ))}
          </div>
        </div>

        {zombies.map((z, i) => (
          <div
            key={i}
            className="absolute left-1/2 animate-descend"
            style={{
              top: 0,
              animationDelay: `${z.delay}s`,
              transform: `translateX(${z.lane * 80}px)`,
            }}
          >
            <div
              className="rounded-full"
              style={{
                width: 22,
                height: 22,
                background: "radial-gradient(circle at 35% 30%, #9fc564, #2a3f1a)",
                boxShadow: "0 2px 4px rgba(0,0,0,0.6)",
              }}
            />
          </div>
        ))}

        <div className="absolute left-1/2 -translate-x-1/2" style={{ bottom: "12%" }}>
          <div
            className="rounded-full"
            style={{
              width: 26,
              height: 26,
              background: "radial-gradient(circle at 40% 30%, #7dcc53, #2a3f1a)",
              boxShadow: "0 0 18px rgba(52,211,153,0.45)",
            }}
          />
          {tracers.map((t, i) => (
            <div
              key={i}
              className="absolute left-1/2 -translate-x-1/2 animate-tracer"
              style={{
                bottom: "100%",
                width: 3,
                height: 14,
                background: "linear-gradient(180deg, rgba(255,240,160,1), rgba(255,200,80,0))",
                animationDelay: `${t.delay}s`,
              }}
            />
          ))}
        </div>

        <div
          aria-hidden
          className="absolute inset-0 pointer-events-none"
          style={{
            background:
              "radial-gradient(circle at 50% 50%, transparent 30%, rgba(0,0,0,0.55) 90%)",
          }}
        />
      </div>

      <div className="absolute -top-3 -right-4 sm:-right-8 bg-gray-900 border border-gray-800 rounded-lg px-3 py-1.5 text-xs animate-float-slow">
        <span className="text-blue-300">+8</span> <span className="text-gray-400">gate</span>
      </div>
      <div className="absolute -bottom-3 -left-4 sm:-left-8 bg-gray-900 border border-gray-800 rounded-lg px-3 py-1.5 text-xs animate-float-slow-reverse">
        <span className="text-red-400">BOSS</span> <span className="text-gray-400">42 HP</span>
      </div>
    </div>
  );
}
