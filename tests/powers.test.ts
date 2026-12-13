import { describe, it, expect } from "vitest";
import { Engine, type Player } from "../shared/engine";
import { RULES } from "../shared/rules";
import { parseClientMsg } from "../shared/types";
import { buildView, eventsFor } from "../shared/views";
import { checkSeekerView } from "../shared/simcore";

const DT = 1 / RULES.tickHz;

function setup(n = 6, settings = {}, seed = 99) {
  const e = new Engine(seed, { rounds: 4, modifiers: false, ...settings });
  for (let i = 0; i < n; i++) e.addPlayer("P" + i, "Player" + i);
  e.startMatch();
  return e;
}
function toSeek(e: Engine) {
  while (e.phase !== "seek") { e.step(DT); e.flushEvents(); }
}
function run(e: Engine, seconds: number) {
  for (let t = 0; t < seconds; t += DT) { e.step(DT); e.flushEvents(); }
}
/** The hider holding a class, made sure it is hiding this round. */
function withClass(e: Engine, cls: Player["cls"]): Player {
  const p = [...e.players.values()].find((q) => q.cls === cls && q.role === "hider");
  if (p) return p;
  // the class owner is seeking this round: hand the class to a hider instead
  const h = e.livingHiders()[0];
  h.cls = cls; h.uses = cls === "taunter" ? RULES.toyUses : 1;
  return h;
}
/** a free spot inside the house, far from (x, y) */
function farSpot(e: Engine, x: number, y: number) {
  let best = { x: 0, y: 0 }, bd = -1;
  for (let ty = 1; ty < e.layout.h - 1; ty++) for (let tx = 1; tx < e.layout.w - 1; tx++) {
    const s = e.teleportSpot(tx + 0.5, ty + 0.5);
    if (!s) continue;
    const d = Math.hypot(s.x - x, s.y - y);
    if (d > bd) { bd = d; best = s; }
  }
  return best;
}

describe("hider classes", () => {
  it("deals exactly one Teleporter and one Taunter, and a Saint only some matches", () => {
    let saints = 0;
    for (let seed = 1; seed <= 40; seed++) {
      const e = setup(6, {}, seed);
      const all = [...e.players.values()];
      expect(all.filter((p) => p.cls === "teleporter").length).toBe(1);
      expect(all.filter((p) => p.cls === "taunter").length).toBe(1);
      const s = all.filter((p) => p.cls === "saint").length;
      expect(s).toBeLessThanOrEqual(1);
      saints += s;
      for (const p of all) expect(p.uses).toBe(p.cls === "taunter" ? RULES.toyUses : p.cls === "normal" ? 0 : 1);
    }
    expect(saints).toBeGreaterThan(5);
    expect(saints).toBeLessThan(35);
  });

  it("never tells a seeker who has which class", () => {
    const e = setup();
    toSeek(e);
    const s = e.seekers()[0];
    const v = buildView(e, s.id);
    expect(v.team).toBeUndefined();
    const h = e.livingHiders()[0];
    expect(buildView(e, h.id).team?.length).toBeGreaterThanOrEqual(2);
  });
});

describe("seekers setting", () => {
  it("puts 1 to 3 seekers in a round but always leaves two hiders", () => {
    expect(setup(8, { seekers: 3 }).seekers().length).toBe(3);
    expect(setup(8, { seekers: 2 }).seekers().length).toBe(2);
    expect(setup(4, { seekers: 3 }).seekers().length).toBe(2);
    expect(setup(3, { seekers: 3 }).seekers().length).toBe(1);
  });

  it("gives more seekers less time to search", () => {
    const one = setup(8, { seekers: 1 }), three = setup(8, { seekers: 3 });
    toSeek(one); toSeek(three);
    expect(three.phaseT).toBeLessThan(one.phaseT * 0.5);
  });

  it("validates the setting and the power input", () => {
    expect(parseClientMsg(JSON.stringify({ t: "settings", s: { seekers: 2 } }))).toEqual({ t: "settings", s: { seekers: 2 } });
    expect(parseClientMsg(JSON.stringify({ t: "settings", s: { seekers: 4 } }))).toBeNull();
    expect(parseClientMsg(JSON.stringify({ t: "settings", s: { seekers: 1.5 } }))).toBeNull();
    expect(parseClientMsg(JSON.stringify({ t: "power" }))).toEqual({ t: "power" });
    expect(parseClientMsg(JSON.stringify({ t: "power", x: 3.456, y: 7 }))).toEqual({ t: "power", x: 3.46, y: 7 });
    expect(parseClientMsg(JSON.stringify({ t: "power", x: "a", y: 7 }))).toBeNull();
    expect(parseClientMsg(JSON.stringify({ t: "power", x: -1, y: 7 }))).toBeNull();
  });
});

describe("Teleporter", () => {
  it("jumps once, drops the disguise, and lights the landing for the seekers", () => {
    const e = setup();
    toSeek(e);
    const t = withClass(e, "teleporter");
    const s = e.seekers()[0];
    const to = farSpot(e, t.x, t.y);
    t.dis = "pillow";
    e.input(t.id, { t: "power", x: to.x, y: to.y });
    expect(Math.hypot(t.x - to.x, t.y - to.y)).toBeLessThan(0.01);
    expect(t.dis).toBeNull();
    expect(t.uses).toBe(0);
    const sv = buildView(e, s.id);
    expect(sv.beacons.length).toBe(1);
    expect(eventsFor(e, s).some((ev) => ev.k === "teleport" && ev.e === 1 && !ev.a)).toBe(true);
    expect(checkSeekerView(e, s.id, sv)).toEqual([]);
    // only once a match
    const back = { x: t.x, y: t.y };
    run(e, RULES.powerCooldown + 0.1);
    t.x = back.x; t.y = back.y;
    e.input(t.id, { t: "power", x: farSpot(e, t.x, t.y).x, y: farSpot(e, t.x, t.y).y });
    expect(Math.hypot(t.x - back.x, t.y - back.y)).toBeLessThan(0.3);
    run(e, RULES.beaconTime + 0.1);
    expect(buildView(e, s.id).beacons.length).toBe(0);
  });

  it("can't teleport into a wall or during hiding", () => {
    const e = setup();
    while (e.phase !== "hide") { e.step(DT); e.flushEvents(); }
    const t = withClass(e, "teleporter");
    const to = farSpot(e, t.x, t.y);
    e.input(t.id, { t: "power", x: to.x, y: to.y });
    expect(t.uses).toBe(1); // not yet: powers wake up when the seek starts
    toSeek(e);
    e.input(t.id, { t: "power", x: 150, y: 150 }); // outside the house
    expect(t.uses).toBe(1);
  });
});

describe("Taunter", () => {
  it("throws 3 toys that squeak as fake noises, then is out", () => {
    const e = setup();
    toSeek(e);
    const t = withClass(e, "taunter");
    e.input(t.id, { t: "power" });
    expect(e.toys.length).toBe(1);
    const n0 = e.noises.length;
    run(e, 4);
    const squeaks = e.noises.slice(n0).filter((n) => n.fake);
    expect(squeaks.length).toBe(RULES.toySqueaks.length);
    e.input(t.id, { t: "power" });
    run(e, RULES.powerCooldown + 0.1);
    e.input(t.id, { t: "power" });
    run(e, RULES.powerCooldown + 0.1);
    e.input(t.id, { t: "power" });
    expect(t.uses).toBe(0);
    run(e, RULES.toyLife + 0.1);
    expect(e.toys.length).toBe(0);
  });

  it("a seeker only sees a toy it could see, and poking one is harmless", () => {
    const e = setup();
    toSeek(e);
    const t = withClass(e, "taunter");
    const s = e.seekers()[0];
    e.input(t.id, { t: "power" });
    const toy = e.toys[0];
    // far away: not in the seeker's view
    const far = farSpot(e, toy.x, toy.y);
    s.x = far.x; s.y = far.y;
    expect(buildView(e, s.id).toys.length).toBe(0);
    // right next to it, facing it
    s.x = toy.x - 0.6; s.y = toy.y; s.dir = 0;
    for (const p of e.props) if (Math.hypot(p.x + 0.5 - s.x, p.y + 0.5 - s.y) < 1.3) p.x += 40; // move props out of the way
    for (const h of e.livingHiders()) if (Math.hypot(h.x - s.x, h.y - s.y) < 1.6) h.x += 40;
    expect(buildView(e, s.id).toys.length).toBe(1);
    s.pokeCd = 0;
    e.input(s.id, { t: "action" });
    expect(e.toys.length).toBe(0);
    expect(s.stunT).toBe(0);
  });
});

describe("Saint", () => {
  it("brings one nearby ghost back as a hider", () => {
    const e = setup();
    toSeek(e);
    const saint = withClass(e, "saint");
    const victim = e.livingHiders().find((h) => h !== saint)!;
    const s = e.seekers()[0];
    e.catchHider(victim, s);
    run(e, 2); // the caught animation ends
    expect(victim.role).toBe("ghost");
    victim.x = saint.x + 3; victim.y = saint.y;
    e.input(saint.id, { t: "power" });
    expect(victim.role).toBe("ghost"); // too far
    victim.x = saint.x + 1; victim.y = saint.y;
    const score = saint.score;
    e.input(saint.id, { t: "power" });
    expect(victim.role).toBe("hider");
    expect(saint.uses).toBe(0);
    expect(saint.score).toBe(score + RULES.scoreRevive);
    expect(e.livingHiders()).toContain(victim);
  });
});
