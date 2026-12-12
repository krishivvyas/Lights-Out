import { describe, it, expect } from "vitest";
import { Engine, type Player } from "../shared/engine";
import { bodyOverlapsSolid } from "../shared/grid";
import { RULES } from "../shared/rules";
import { parseClientMsg, cleanName } from "../shared/types";
import { buildView } from "../shared/views";
import { simulateMatch } from "../shared/simcore";

const DT = 1 / RULES.tickHz;

function setup(n = 4, settings = {}) {
  const e = new Engine(1234, { rounds: 4, modifiers: false, ...settings });
  for (let i = 0; i < n; i++) e.addPlayer("P" + i, "Player" + i);
  e.startMatch();
  return e;
}
function run(e: Engine, seconds: number) {
  for (let t = 0; t < seconds; t += DT) { e.step(DT); e.flushEvents(); }
}
function toSeek(e: Engine) {
  while (e.phase !== "seek") { e.step(DT); e.flushEvents(); }
}
const seeker = (e: Engine) => e.seekers()[0];
const hiders = (e: Engine) => e.livingHiders();

/** Put a player on a free tile next to the seeker, facing it. */
function placeNextTo(e: Engine, s: Player, h: Player) {
  for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
    const tx = Math.floor(s.x) + dx, ty = Math.floor(s.y) + dy;
    if (e.tileOccupied(tx, ty)) continue;
    h.x = tx + 0.5; h.y = ty + 0.5;
    s.dir = Math.atan2(dy, dx);
    return true;
  }
  return false;
}
function moveSeekerToOpenArea(e: Engine, s: Player) {
  for (let y = 1; y < e.layout.h - 1; y++) for (let x = 1; x < e.layout.w - 1; x++) {
    let ok = !e.tileOccupied(x, y);
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if (e.tileOccupied(x + dx, y + dy)) ok = false;
    if (ok) { s.x = x + 0.5; s.y = y + 0.5; return; }
  }
}

describe("engine phases", () => {
  it("runs reveal → hide → seek with the right timers and a locked seeker", () => {
    const e = setup();
    expect(e.phase).toBe("reveal");
    expect(e.seekers().length).toBe(1);
    run(e, RULES.roleRevealTime + 0.1);
    expect(e.phase).toBe("hide");
    const s = seeker(e);
    const x0 = s.x;
    e.input(s.id, { t: "move", x: 1, y: 0 });
    run(e, 2);
    expect(s.x).toBe(x0); // locked in the closet
    toSeek(e);
    expect(e.phaseT).toBeGreaterThan(e.settings.seekTime - 1);
  });

  it("rotates the seeker so everyone seeks once before anyone seeks twice", () => {
    const e = setup(4, { rounds: 4 });
    const seen: string[] = [];
    for (let r = 0; r < 4; r++) {
      seen.push(seeker(e).id);
      e.admin(seeker(e).id, "endRound");
      run(e, RULES.roundEndTime + 0.2);
    }
    expect(new Set(seen).size).toBe(4);
    expect(e.phase).toBe("matchEnd");
  });

  it("ends the round when time runs out and pays survivors", () => {
    const e = setup();
    toSeek(e);
    const h = hiders(e)[0];
    const before = h.score;
    run(e, e.settings.seekTime + 0.5);
    expect(e.phase).toBe("roundEnd");
    // 15 survival ticks * 10 + 100 for surviving
    expect(h.score - before).toBe(RULES.scoreSurviveRound + Math.floor(e.settings.seekTime / 10) * RULES.scoreSurvive10s);
    expect(e.summaries[0].seekerWon).toBe(false);
  });
});

describe("hider actions", () => {
  it("transform copies the nearest prop in the room and snaps to a tile", () => {
    const e = setup();
    run(e, RULES.roleRevealTime + 0.1);
    const h = hiders(e)[0];
    const next = e.nextDisguise(h)!;
    e.input(h.id, { t: "action" });
    expect(h.dis).toBe(next.kind);
    expect(h.x % 1).toBeCloseTo(0.5);
    expect(h.y % 1).toBeCloseTo(0.5);
  });

  it("a disguised hider creeps slowly and noisily, then settles back onto a free tile", () => {
    const e = setup();
    run(e, RULES.roleRevealTime + 0.1);
    const h = hiders(e)[0];
    e.input(h.id, { t: "action" });
    run(e, 0.2);
    let moved = false;
    for (const [mx, my] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const x0 = h.x, y0 = h.y;
      e.input(h.id, { t: "move", x: mx, y: my });
      let scrapes = 0;
      const ticks = Math.round(0.5 / DT);
      for (let i = 0; i < ticks; i++) { e.step(DT); scrapes += e.events.filter((ev) => ev.k === "scrape").length; e.flushEvents(); }
      const d = Math.hypot(h.x - x0, h.y - y0);
      if (d < RULES.propMoveSpeed * 0.5 * 0.5) continue; // bumped into a wall or furniture that way
      moved = true;
      expect(h.dis).not.toBeNull();
      expect(d).toBeLessThanOrEqual(RULES.propMoveSpeed * 0.5 + 0.06);
      expect(d).toBeGreaterThan(RULES.propMoveSpeed * 0.5 * 0.5);
      expect(scrapes).toBeGreaterThanOrEqual(1);
      expect(buildView(e, h.id).you.noise).toBeGreaterThanOrEqual(RULES.noisePropMove - 0.05);
      // let go: glides back onto a free tile, and on the wire it looks exactly like a real prop again
      e.input(h.id, { t: "move", x: 0, y: 0 });
      run(e, 2);
      expect(h.x % 1).toBeCloseTo(0.5);
      expect(h.y % 1).toBeCloseTo(0.5);
      expect(e.tileOccupied(Math.floor(h.x), Math.floor(h.y), h)).toBe(false);
      const mine = e.allPropLike().find((q) => q.owner === h)!;
      expect(Number.isInteger(mine.x) && Number.isInteger(mine.y)).toBe(true);
      // noise fades once still
      run(e, 1.5);
      expect(buildView(e, h.id).you.noise).toBeLessThan(0.05);
      break;
    }
    expect(moved).toBe(true);
  });

  it("undisguise takes 0.5 s", () => {
    const e = setup();
    run(e, RULES.roleRevealTime + 0.1);
    const h = hiders(e)[0];
    e.input(h.id, { t: "action" });
    run(e, RULES.transformCooldown + 0.1);
    e.input(h.id, { t: "action" });
    run(e, 0.3);
    expect(h.dis).not.toBeNull();
    run(e, 0.3);
    expect(h.dis).toBeNull();
  });

  it("hop moves exactly one tile with a cooldown", () => {
    const e = setup();
    run(e, RULES.roleRevealTime + 0.1);
    const h = hiders(e)[0];
    e.input(h.id, { t: "action" });
    let hopped = false;
    for (const [mx, my] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      e.input(h.id, { t: "move", x: mx, y: my });
      if (!e.hopTarget(h)) continue;
      const x0 = h.x, y0 = h.y;
      e.input(h.id, { t: "move", x: 0, y: 0 }); // aimed; let go so the prop doesn't creep after landing
      e.input(h.id, { t: "secondary" });
      run(e, RULES.hopDuration + 0.1);
      expect(Math.abs(h.x - x0) + Math.abs(h.y - y0)).toBeCloseTo(1);
      const x1 = h.x;
      e.input(h.id, { t: "secondary" }); // on cooldown
      run(e, RULES.hopDuration + 0.1);
      expect(h.x).toBe(x1);
      hopped = true;
      break;
    }
    expect(hopped).toBe(true);
  });
});

describe("creeping disguises", () => {
  it("never clip into walls or furniture while creeping or settling (many houses)", () => {
    for (let seed = 1; seed <= 25; seed++) {
      const e = new Engine(seed, { modifiers: false });
      for (let i = 0; i < 5; i++) e.addPlayer("p" + i, "P" + i);
      e.startMatch();
      run(e, RULES.roleRevealTime + 0.1);
      const hs = hiders(e);
      for (const h of hs) e.input(h.id, { t: "action" });
      for (let t = 0; t < 300; t++) {
        for (const h of hs) if (e.rng() < 0.12) {
          const a = e.rng() * Math.PI * 2, go = e.rng() < 0.5;
          e.input(h.id, { t: "move", x: go ? Math.cos(a) : 0, y: go ? Math.sin(a) : 0 });
        }
        e.step(DT);
        e.flushEvents();
        for (const h of hs) expect(bodyOverlapsSolid(e.grid, h, e.bodyRadius() - 0.01), `seed ${seed} ${h.x},${h.y}`).toBe(false);
      }
    }
  });
});

describe("seeker noise radar", () => {
  it("is zero when hiders are silent and rises when a nearby disguise creeps", () => {
    const e = setup();
    toSeek(e);
    const s = seeker(e);
    moveSeekerToOpenArea(e, s);
    const h = hiders(e)[0];
    for (const o of hiders(e)) if (o !== h) { o.x = 1.5; o.y = 1.5; }
    placeNextTo(e, s, h);
    run(e, 3);
    expect(buildView(e, s.id).you.radar).toBe(0);
    e.input(h.id, { t: "action" });
    run(e, 0.1);
    // the poof itself is loud
    expect(buildView(e, s.id).you.radar).toBeGreaterThan(0.3);
    // hiders never get a radar reading
    expect(buildView(e, h.id).you.radar).toBe(0);
  });
});

describe("seeker actions", () => {
  it("poking a hider catches them → ghost, with catch + speed bonus", () => {
    const e = setup();
    toSeek(e);
    const s = seeker(e);
    const h = hiders(e)[0];
    moveSeekerToOpenArea(e, s);
    expect(placeNextTo(e, s, h)).toBe(true);
    const before = s.score;
    e.input(s.id, { t: "action" });
    expect(h.role).toBe("ghost");
    expect(s.score - before).toBe(RULES.scoreCatch + RULES.scoreSpeedBonus);
  });

  it("poking a real prop stuns the seeker", () => {
    const e = setup();
    toSeek(e);
    const s = seeker(e);
    const prop = e.props[0];
    // stand next to the prop, facing it
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const tx = prop.x + dx, ty = prop.y + dy;
      if (e.tileOccupied(tx, ty)) continue;
      s.x = tx + 0.5; s.y = ty + 0.5; s.dir = Math.atan2(-dy, -dx);
      break;
    }
    for (const h of hiders(e)) { h.x = 1.5; h.y = 1.5; } // far away
    e.input(s.id, { t: "action" });
    expect(s.stunT).toBeCloseTo(RULES.wrongPokeStun);
    expect(s.stats.wrongPokes).toBe(1);
    const x0 = s.x;
    e.input(s.id, { t: "move", x: 1, y: 0 });
    run(e, 0.5);
    expect(s.x).toBe(x0);
  });

  it("battery drains during seek, shrinks the light, and pickups refill it", () => {
    const e = setup();
    toSeek(e);
    const s = seeker(e);
    run(e, 5);
    expect(s.battery).toBeCloseTo(RULES.batterySeconds - 5, 0);
    s.battery = 0;
    expect(e.flashRange(s)).toBe(RULES.flashlightDeadRange);
    const b = e.batteries[0];
    s.x = b.x; s.y = b.y;
    run(e, DT * 2);
    expect(b.alive).toBe(false);
    expect(s.battery).toBeGreaterThan(RULES.batteryPickup - 1);
  });

  it("listen has a cooldown and shows ripples for recent noises", () => {
    const e = setup();
    toSeek(e);
    const s = seeker(e);
    const h = hiders(e)[0];
    e.input(h.id, { t: "action" }); // poof = noise
    e.input(s.id, { t: "secondary" });
    const v = buildView(e, s.id);
    expect(v.ripples.length).toBeGreaterThan(0);
    expect(s.listenCd).toBe(RULES.listenCooldown);
    run(e, RULES.listenDuration + 0.1);
    expect(buildView(e, s.id).ripples.length).toBe(0);
  });
});

describe("ghosts", () => {
  it("ghost BOO creates a fake noise and scores when the seeker pokes a fake nearby", () => {
    const e = setup();
    toSeek(e);
    const s = seeker(e);
    const [h, ...rest] = hiders(e);
    moveSeekerToOpenArea(e, s);
    placeNextTo(e, s, h);
    e.input(s.id, { t: "action" });
    run(e, 2); // caught animation
    expect(h.role).toBe("ghost");
    // ghost flies through walls
    const prop = e.props[0];
    h.x = prop.x + 0.5; h.y = prop.y + 0.5;
    e.input(h.id, { t: "secondary" });
    expect(h.booLeft).toBe(0);
    expect(e.noises.some((n) => n.fake)).toBe(true);
    e.input(h.id, { t: "secondary" }); // only once per round
    expect(e.noises.filter((n) => n.fake).length).toBe(1);
    for (const r of rest) { r.x = 1.5; r.y = 1.5; }
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const tx = prop.x + dx, ty = prop.y + dy;
      if (e.tileOccupied(tx, ty)) continue;
      s.x = tx + 0.5; s.y = ty + 0.5; s.dir = Math.atan2(-dy, -dx); s.pokeCd = 0; s.stunT = 0;
      break;
    }
    const g0 = h.score;
    e.input(s.id, { t: "action" });
    expect(h.score - g0).toBe(RULES.scoreBooFake);
  });

  it("living players never see ghosts; seekers never see disguised hiders as players", () => {
    const e = setup();
    toSeek(e);
    const s = seeker(e);
    const [h1, h2] = hiders(e);
    e.input(h2.id, { t: "action" });
    moveSeekerToOpenArea(e, s);
    placeNextTo(e, s, h1);
    e.input(s.id, { t: "action" });
    run(e, 2);
    const vs = buildView(e, s.id);
    expect(vs.players.find((p) => p.id === h1.id)).toBeUndefined();
    expect(vs.players.find((p) => p.id === h2.id)).toBeUndefined();
    expect(JSON.stringify(vs)).not.toContain(h2.id);
    const vh = buildView(e, h2.id);
    expect(vh.players.find((p) => p.id === h1.id)).toBeUndefined();
    const vg = buildView(e, h1.id);
    expect(vg.players.find((p) => p.id === h2.id)?.dis).toBe(h2.dis);
  });
});

describe("modifiers", () => {
  it("two seekers, dead batteries, decoy party", () => {
    const e = setup(8);
    e.forcedModifier = "twoSeekers";
    e.admin("P0", "endRound");
    run(e, RULES.roundEndTime + 0.1);
    expect(e.modifier).toBe("twoSeekers");
    expect(e.seekers().length).toBe(2);
    e.forcedModifier = "deadBatteries";
    e.admin("P0", "endRound");
    run(e, RULES.roundEndTime + 0.1);
    expect(e.seekers()[0].battery).toBe(RULES.batterySeconds / 2);
    const normalProps = e.props.length;
    e.forcedModifier = "decoyParty";
    e.admin("P0", "endRound");
    run(e, RULES.roundEndTime + 0.1);
    expect(e.modifier).toBe("decoyParty");
    expect(e.props.length).toBeGreaterThan(normalProps * 0.9);
  });
  it("whisper night halves voice range", () => {
    const e = setup();
    expect(e.voiceRange()).toBe(RULES.voiceRange);
    e.modifier = "whisperNight";
    expect(e.voiceRange()).toBe(RULES.whisperVoiceRange);
  });
});

describe("validators", () => {
  it("reject garbage", () => {
    for (const bad of ["", "null", "[]", "{}", '{"t":"move","x":5,"y":0}', '{"t":"move","x":"a","y":0}', '{"t":"nope"}',
      '{"t":"emote","e":99}', '{"t":"mic","v":2}', '{"t":"hello","name":"x","key":"abcdefgh"}', '{"t":"hello","name":"Okay","key":"short"}',
      '{"t":"settings","s":{"hideTime":17}}', "x".repeat(9000), '{"t":"kick","id":' + JSON.stringify("x".repeat(50)) + "}"]) {
      expect(parseClientMsg(bad)).toBeNull();
    }
    expect(parseClientMsg('{"t":"move","x":0.5,"y":-1}')).toEqual({ t: "move", x: 0.5, y: -1 });
    expect(parseClientMsg('{"t":"mic","v":0.33}')).toEqual({ t: "mic", v: 0.35 });
    expect(cleanName("  Sleepy   Almirah ")).toBe("Sleepy Almirah");
    expect(cleanName("a")).toBeNull();
    expect(cleanName("<script>")).toBe("script");
  });
});

describe("simulation", () => {
  it("bot matches end, keep invariants and never leak to the seeker", () => {
    for (const d of ["easy", "normal", "hard"] as const) {
      const r = simulateMatch(99 + d.length, d, { players: 6, checkLeaks: true });
      expect(r.violations).toEqual([]);
      expect(r.leaks).toEqual([]);
      expect(r.rounds).toBe(6);
    }
  });
});
