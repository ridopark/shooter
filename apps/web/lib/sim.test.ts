import { beforeEach, describe, expect, it, vi } from "vitest";
import { Simulation } from "./sim";
import type { Enemy, Gate, GameState } from "./types";

const TICK = 0.001;

function enemy(kind: Enemy["kind"], x: number, y: number, hp = 1): Enemy {
  return { pos: { x, y }, vel: { x: 0, y: 0 }, radius: 14, hp, maxHp: hp, kind, phase: 0, hitFlash: 0, slowT: 0, cooldown: 99, aim: Math.PI / 2 };
}

function gate(side: Gate["side"], y: number, kind: Gate["kind"], value: number): Gate {
  return { pairId: 1, side, y, kind, value, hits: 0, bumps: 0, passed: false };
}

function run(sim: Simulation, seconds: number, step = 0.05) {
  for (let t = 0; t < seconds; t += step) sim.update(step);
}

describe("Simulation", () => {
  let sim: Simulation;
  let last: GameState | null;

  beforeEach(() => {
    // 0.99 keeps every random drop, explosion and spawn roll on its "nothing special" branch.
    vi.spyOn(Math, "random").mockReturnValue(0.99);
    last = null;
    sim = new Simulation((s) => (last = s));
    sim.resize(400, 800);
    sim.begin();
    sim.player.pos.x = -0.5;
  });

  function passGate(left: [Gate["kind"], number], right: [Gate["kind"], number]) {
    sim.gates.push(gate("left", sim.playerScreenY - 1, ...left), gate("right", sim.playerScreenY - 1, ...right));
    sim.update(0.05);
  }

  function leak(kind: Enemy["kind"] = "grunt") {
    sim.enemies.push(enemy(kind, 0, sim.groundY + 1));
    sim.update(TICK);
  }

  describe("gates", () => {
    it("applies the gate on the player's side only", () => {
      passGate(["allies", 5], ["allies", -3]);
      expect(sim.state.allies).toBe(5);
      expect(sim.state.hp).toBe(5);
    });

    it("takes the overflow of a negative gate out of HP", () => {
      sim.state.allies = 1;
      passGate(["allies", -3], ["allies", 5]);
      expect(sim.state.allies).toBe(0);
      expect(sim.state.hp).toBe(3);
    });

    it("doubles and halves the whole squad, counting the player", () => {
      sim.state.allies = 3;
      passGate(["mult", 2], ["allies", 1]);
      expect(sim.state.allies).toBe(7);
      sim.gates = [];
      passGate(["mult", 0.5], ["allies", 1]);
      expect(sim.state.allies).toBe(3);
    });

    it("grants weapon upgrades and heals", () => {
      passGate(["pierce", 1], ["allies", 1]);
      expect(sim.state.mods.pierce).toBe(1);
      sim.gates = [];
      sim.state.hp = 3;
      passGate(["heal", 1], ["allies", 1]);
      expect(sim.state.hp).toBe(4);
    });

    it("charges more hits for each successive +1", () => {
      const g = gate("left", 400, "allies", 2);
      sim.gates.push(g);
      const hit = (count: number) => {
        for (let i = 0; i < count; i++) {
          sim.bullets.push({ pos: { x: -0.5, y: 400 }, vel: { x: 0, y: 0 }, damage: 1, pierce: 0, bounces: 0 });
        }
        sim.update(TICK);
        sim.bullets = [];
      };
      hit(3);
      expect(g.value).toBe(3);
      hit(5);
      expect(g.value).toBe(3);
      hit(1);
      expect(g.value).toBe(4);
    });

    it("ignores bullets on gates without a number", () => {
      const g = gate("left", 400, "mult", 2);
      sim.gates.push(g);
      sim.bullets.push({ pos: { x: -0.5, y: 400 }, vel: { x: 0, y: 0 }, damage: 1, pierce: 0, bounces: 0 });
      sim.update(TICK);
      expect(g.value).toBe(2);
      expect(g.hits).toBe(0);
    });
  });

  describe("damage", () => {
    it("costs HP and resets the combo when a zombie gets through", () => {
      sim.state.combo = 20;
      sim.comboT = 2;
      leak();
      expect(sim.state.hp).toBe(4);
      expect(sim.state.combo).toBe(0);
      expect(sim.enemies).toHaveLength(0);
    });

    it("charges more for bigger zombies", () => {
      leak("tank");
      expect(sim.state.hp).toBe(3);
    });

    it("spends a shield instead of HP and keeps the combo", () => {
      sim.state.shield = true;
      sim.state.combo = 20;
      sim.comboT = 2;
      leak();
      expect(sim.state.hp).toBe(5);
      expect(sim.state.shield).toBe(false);
      expect(sim.state.combo).toBe(20);
    });

    it("spends three squad members with Bodyguards", () => {
      sim.state.perks.guard = 1;
      sim.state.allies = 4;
      leak();
      expect(sim.state.hp).toBe(5);
      expect(sim.state.allies).toBe(1);
    });

    it("ends the run after the death sequence", () => {
      sim.state.hp = 1;
      leak();
      expect(sim.state.gameOver).toBe(false);
      run(sim, 1.2);
      expect(sim.state.gameOver).toBe(true);
      expect(last?.gameOver).toBe(true);
    });

    it("revives once with Second Wind", () => {
      sim.state.perks.secondWind = 1;
      sim.state.hp = 1;
      leak();
      expect(sim.state.hp).toBe(2);
      sim.state.hp = 1;
      leak();
      run(sim, 1.2);
      expect(sim.state.gameOver).toBe(true);
    });
  });

  describe("kills", () => {
    it("scores with the combo multiplier", () => {
      sim.state.combo = 14;
      sim.comboT = 2;
      sim.enemies.push(enemy("grunt", 0, 300, 0));
      sim.update(TICK);
      expect(sim.state.combo).toBe(15);
      expect(sim.state.comboMult).toBe(1.5);
      expect(sim.state.score).toBe(15);
      expect(sim.state.coins).toBe(1);
    });

    it("doubles score and coins while the double pickup is active", () => {
      sim.state.doubleT = 5;
      sim.enemies.push(enemy("tank", 0, 300, 0));
      sim.update(TICK);
      expect(sim.state.score).toBe(80);
      expect(sim.state.coins).toBe(6);
    });

    it("drops the combo after a lull", () => {
      sim.enemies.push(enemy("grunt", 0, 300, 0));
      sim.update(TICK);
      expect(sim.state.combo).toBe(1);
      sim.update(0.05);
      sim.enemyAccum = -10;
      run(sim, 2.6);
      expect(sim.state.combo).toBe(0);
    });

    it("splits a splitter into two runners", () => {
      sim.enemies.push(enemy("splitter", 0, 300, 0));
      sim.update(TICK);
      expect(sim.enemies.map((e) => e.kind)).toEqual(["runner", "runner"]);
    });

    it("hurts the player when an exploder dies next to them", () => {
      sim.player.pos.x = 0;
      sim.enemies.push(enemy("exploder", 0, sim.playerScreenY - 20, 0));
      sim.update(TICK);
      expect(sim.state.hp).toBe(4);
    });

    it("damages other zombies when an exploder dies far away", () => {
      const bystander = enemy("tank", 0.05, 310, 5);
      sim.enemies.push(enemy("exploder", 0, 300, 0), bystander);
      sim.update(TICK);
      expect(sim.state.hp).toBe(5);
      expect(bystander.hp).toBe(2);
    });

    it("lets a piercing bullet hit a second zombie", () => {
      const shoot = (pierce: number) => {
        sim.enemies = [enemy("tank", 0.3, 400, 5), enemy("tank", 0.3, 380, 5)];
        sim.bullets = [{ pos: { x: 0.3, y: 405 }, vel: { x: 0, y: -360 }, damage: 1, pierce, bounces: 0 }];
        for (let i = 0; i < 40 && sim.bullets.length > 0; i++) sim.update(0.005);
        return sim.enemies.map((e) => e.hp);
      };
      expect(shoot(0)).toEqual([4, 5]);
      expect(shoot(1)).toEqual([4, 4]);
    });
  });

  describe("perks", () => {
    function reachWaveTwo() {
      sim.state.waveKills = sim.state.waveTarget - 1;
      sim.enemies.push(enemy("grunt", 0, 300, 0));
      sim.update(TICK);
      sim.enemyAccum = -10;
      run(sim, 1);
    }

    it("offers three perks on reaching wave 2 and freezes the run", () => {
      reachWaveTwo();
      expect(sim.state.wave).toBe(2);
      expect(sim.state.perkChoices).toHaveLength(3);
      const frozenAt = sim.state.durationMs;
      run(sim, 1);
      expect(sim.state.durationMs).toBe(frozenAt);
    });

    it("applies the chosen perk and resumes", () => {
      reachWaveTwo();
      const pick = sim.state.perkChoices![0];
      sim.choosePerk(pick);
      expect(sim.state.perks[pick]).toBe(1);
      expect(sim.state.perkChoices).toBeNull();
      const before = sim.state.durationMs;
      sim.update(0.05);
      expect(sim.state.durationMs).toBeGreaterThan(before);
    });

    it("does not offer a perk that is already maxed", () => {
      sim.state.perks.guard = 1;
      sim.state.perks.secondWind = 2;
      reachWaveTwo();
      expect(sim.state.perkChoices).not.toContain("guard");
      expect(sim.state.perkChoices).not.toContain("secondWind");
    });
  });

  describe("sinkholes", () => {
    const hole = (x: number) => ({ pos: { x, y: 0 }, half: 0.25, len: 70, seed: 1, taken: [] as number[] });

    it("kills a player standing in one when it reaches them", () => {
      sim.player.pos.x = 0.3;
      sim.holes.push({ ...hole(0.3), pos: { x: 0.3, y: sim.playerScreenY } });
      sim.update(TICK);
      expect(sim.state.hp).toBe(0);
      expect(sim.fell).toBe(true);
      run(sim, 1.2);
      expect(sim.state.gameOver).toBe(true);
    });

    it("spares a player beside it, and ignores the shield", () => {
      sim.player.pos.x = -0.3;
      sim.state.shield = true;
      sim.holes.push({ ...hole(0.3), pos: { x: 0.3, y: sim.playerScreenY } });
      sim.update(TICK);
      expect(sim.state.hp).toBe(5);
      sim.player.pos.x = 0.3;
      sim.update(TICK);
      expect(sim.state.hp).toBe(0);
    });

    it("lets Second Wind pull the player back out once", () => {
      sim.state.perks.secondWind = 1;
      sim.player.pos.x = 0.3;
      sim.holes.push({ ...hole(0.3), pos: { x: 0.3, y: sim.playerScreenY } });
      run(sim, 0.5, 0.01);
      expect(sim.state.hp).toBe(2);
      expect(sim.fell).toBe(false);
    });

    it("swallows zombies that walk into it, but not bosses", () => {
      sim.holes.push({ ...hole(0), pos: { x: 0, y: 300 } });
      sim.enemies.push(enemy("grunt", 0, 300), enemy("boss", 0, 300, 50), enemy("grunt", 0.6, 300));
      sim.update(TICK);
      expect(sim.enemies.map((e) => e.kind)).toEqual(["boss", "grunt"]);
      expect(sim.state.score).toBe(0);
    });

    it("takes the squad members standing over it, once each, and spares the leader", () => {
      sim.state.allies = 6;
      sim.player.pos.x = -0.1;
      const pit = { pos: { x: 0.5, y: sim.playerScreenY }, half: 0.5, len: 120, seed: 1, taken: [] as number[] };
      sim.holes.push(pit);
      sim.update(TICK);
      // Of the three soldiers on the right, the nearest is still on solid road at lane 0.02.
      expect(sim.state.allies).toBe(4);
      expect(pit.taken).toEqual([3, 5]);
      expect(sim.state.hp).toBe(5);
      run(sim, 0.2, 0.01);
      expect(sim.state.allies).toBe(4);
      expect(sim.squadSlots()).toEqual([0, 1, 2, 4]);
    });

    it("closes ranks once the hole has gone by", () => {
      sim.state.allies = 4;
      sim.holes.push({ pos: { x: 0.5, y: sim.groundY + 200 }, half: 0.5, len: 120, seed: 1, taken: [3, 5] });
      expect(sim.squadSlots()).toEqual([0, 1, 2, 4]);
      sim.update(TICK);
      expect(sim.squadSlots()).toEqual([0, 1, 2, 3]);
    });

    it("has zombies sidestep onto the open half as they approach", () => {
      sim.holes.push({ pos: { x: 0.5, y: 400 }, half: 0.5, len: 120, seed: 1, taken: [] });
      const walker = enemy("grunt", 0.3, 300);
      walker.vel.y = 60;
      sim.enemies.push(walker);
      sim.enemyAccum = -100;
      run(sim, 2, 0.016);
      expect(sim.enemies).toHaveLength(1);
      expect(walker.pos.x).toBeLessThan(0);
    });

    it("opens across one half of the road, away from any gate", () => {
      sim.state.wave = 2;
      sim.holeAccum = 100;
      sim.gateAccum = 1;
      sim.update(TICK);
      expect(sim.holes).toHaveLength(0);
      sim.gateAccum = 6;
      sim.update(TICK);
      expect(sim.holes).toHaveLength(1);
      expect(sim.holes[0].half).toBe(0.5);
      expect(Math.abs(sim.holes[0].pos.x)).toBe(0.5);
    });

    it("does not open any during wave 1", () => {
      sim.holeAccum = 100;
      sim.gateAccum = 6;
      sim.update(TICK);
      expect(sim.holes).toHaveLength(0);
      sim.state.wave = 2;
      sim.update(TICK);
      expect(sim.holes).toHaveLength(1);
    });
  });

  describe("difficulty", () => {
    function advanceTo(wave: number) {
      sim.state.wave = wave - 1;
      sim.state.waveKills = sim.state.waveTarget - 1;
      sim.enemies = [enemy("grunt", 0, 300, 0)];
      sim.update(TICK);
      sim.enemies = [];
    }

    it("sends a line of zombies across the whole road on every third wave", () => {
      advanceTo(3);
      sim.enemyAccum = -100;
      run(sim, 1.6, 0.01);
      const xs = sim.enemies.map((e) => e.pos.x);
      expect(xs).toHaveLength(8);
      expect(Math.min(...xs)).toBeCloseTo(-0.86);
      expect(Math.max(...xs)).toBeCloseTo(0.86);
      expect(new Set(sim.enemies.map((e) => e.pos.y)).size).toBe(1);
    });

    it("does not send a line on other waves", () => {
      advanceTo(4);
      sim.state.perkChoices = null;
      sim.enemyAccum = -100;
      run(sim, 3, 0.01);
      expect(sim.enemies).toHaveLength(0);
    });

    it("sends more rows in later waves", () => {
      advanceTo(6);
      expect(sim.lineRows).toBe(2);
    });
  });

  describe("armored truck", () => {
    function truck() {
      const t = enemy("truck", 0, 300, 500);
      sim.enemies.push(t);
      sim.enemyAccum = -100;
      sim.bossAccum = -100;
      return t;
    }

    it("turns its turret toward the player at a limited rate", () => {
      const t = truck();
      sim.player.pos.x = 0.8;
      sim.update(0.05);
      const afterOneTick = t.aim;
      expect(afterOneTick).toBeLessThan(Math.PI / 2);
      expect(Math.PI / 2 - afterOneTick).toBeLessThan(0.05);
      run(sim, 2);
      expect(t.aim).toBeLessThan(afterOneTick);
    });

    it("hits a player who stays where the barrel points", () => {
      const t = truck();
      sim.player.pos.x = 0;
      t.cooldown = 0;
      run(sim, 1.5, 0.01);
      expect(sim.state.hp).toBe(3);
    });

    it("misses a player who steps aside after the shot", () => {
      const t = truck();
      sim.player.pos.x = 0;
      t.cooldown = 0;
      sim.update(0.01);
      expect(sim.spits).toHaveLength(1);
      sim.player.pos.x = 0.6;
      run(sim, 1.5, 0.01);
      expect(sim.spits).toHaveLength(0);
      expect(sim.state.hp).toBe(5);
    });

    it("counts as the boss, so no second one arrives while it lives", () => {
      truck();
      sim.bossAccum = 31;
      sim.update(0.05);
      expect(sim.enemies).toHaveLength(1);
    });
  });

  describe("stacked props", () => {
    it("has a gun drone turn toward the nearest zombie and shoot it", () => {
      sim.state.perks.drone = 1;
      const target = enemy("tank", 0.4, sim.playerScreenY - 200, 5);
      sim.enemies.push(target);
      sim.enemyAccum = -10;
      run(sim, 1.5, 0.01);
      expect(sim.drones).toHaveLength(1);
      expect(target.hp).toBeLessThan(5);
    });

    it("leaves a drone idle when nothing is in range", () => {
      sim.state.perks.drone = 1;
      sim.enemyAccum = -10;
      run(sim, 0.5, 0.01);
      expect(sim.drones[0].aim).toBeCloseTo(-Math.PI / 2);
    });

    it("spins and rocks a barrel that is shot", () => {
      const barrel = { pos: { x: 0.5, y: 400 }, hp: 2, hitFlash: 0, spin: 0, spinV: 0, wobble: 0 };
      sim.barrels.push(barrel);
      sim.bullets.push({ pos: { x: 0.5, y: 400 }, vel: { x: 0, y: 0 }, damage: 1, pierce: 0, bounces: 0 });
      sim.update(TICK);
      expect(barrel.hp).toBe(1);
      expect(Math.abs(barrel.spinV)).toBeGreaterThan(0);
      expect(barrel.wobble).toBeGreaterThan(0);
    });
  });

  it("does not advance while paused", () => {
    sim.setPaused(true);
    sim.update(0.05);
    expect(sim.state.durationMs).toBe(0);
    sim.setPaused(false);
    sim.update(0.05);
    expect(sim.state.durationMs).toBe(50);
  });
});
