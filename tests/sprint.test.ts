import { describe, expect, it } from "vitest";
import { Engine, type Player } from "../shared/engine";
import { isSolid } from "../shared/grid";
import { RULES } from "../shared/rules";
import { parseClientMsg } from "../shared/types";
import { buildView, eventsFor } from "../shared/views";

const DT = 1 / RULES.tickHz;

function setup(seed = 5) {
  const e = new Engine(seed, { rounds: 4, modifiers: false });
  for (let i = 0; i < 6; i++) e.addPlayer("P" + i, "Player" + i);
  e.startMatch();
  while (e.phase !== "hide") { e.step(DT); e.flushEvents(); }
  return e;
}
function run(e: Engine, seconds: number) {
  for (let t = 0; t < seconds - 1e-9; t += DT) { e.step(DT); e.flushEvents(); }
}
/** put p at the start of a free straight run of `len` tiles going right, so speed isn't cut short by a wall */
function onOpenRow(e: Engine, p: Player, len = 12) {
  for (let y = 1; y < e.layout.h - 1; y++) for (let x = 1; x < e.layout.w - len; x++) {
    let ok = true;
    for (let i = 0; i < len && ok; i++) if (isSolid(e.grid, x + i, y)) ok = false; // centred in the row, the body stays inside it
    if (ok) { p.x = x + 0.5; p.y = y + 0.5; return; }
  }
  throw new Error("no open row in this house");
}
const hider = (e: Engine) => [...e.players.values()].find((p) => p.role === "hider")!;
const seeker = (e: Engine) => [...e.players.values()].find((p) => p.role === "seeker")!;

describe("sprint", () => {
  it("is 1.6× faster while the bar lasts, then back to walking", () => {
    const e = setup(), p = hider(e);
    onOpenRow(e, p, 5);
    let x0 = p.x;
    e.input(p.id, { t: "move", x: 1, y: 0 });
    run(e, 0.5);
    const walk = p.x - x0;
    onOpenRow(e, p, 5);
    x0 = p.x;
    e.input(p.id, { t: "move", x: 1, y: 0, s: 1 });
    run(e, 0.5);
    const sprint = p.x - x0;
    expect(sprint / walk).toBeCloseTo(RULES.sprintMul, 1);
    expect(p.sprinting).toBe(true);
    expect(p.stamina).toBeCloseTo(1 - 0.5 / RULES.sprintTime, 1);
    // keep holding: the bar runs out and you walk again
    run(e, RULES.sprintTime - 0.5 + 2 * DT); // what was left of the bar, and a moment more
    expect(p.stamina).toBeLessThan(0.05); // empty, then a tick or two of refilling
    expect(p.sprinting).toBe(false);
  });

  it("refills when you stop (standing still counts) and needs a little bar to start again", () => {
    const e = setup(), p = hider(e);
    onOpenRow(e, p, 4);
    p.stamina = 0.05;
    e.input(p.id, { t: "move", x: 1, y: 0, s: 1 });
    e.step(DT);
    expect(p.sprinting).toBe(false); // below sprintMinStart
    e.input(p.id, { t: "move", x: 0, y: 0 });
    run(e, RULES.sprintRefill / 2);
    expect(p.stamina).toBeGreaterThan(0.5);
    run(e, RULES.sprintRefill);
    expect(p.stamina).toBe(1);
  });

  it("only undisguised hiders can sprint", () => {
    const e = setup(), s = seeker(e);
    while (e.phase !== "seek") { e.step(DT); e.flushEvents(); }
    e.input(s.id, { t: "move", x: 1, y: 0, s: 1 });
    run(e, 0.3);
    expect(s.sprinting).toBe(false);
    expect(s.stamina).toBe(1);
    const p = hider(e);
    p.dis = "lamp";
    e.input(p.id, { t: "move", x: 1, y: 0, s: 1 });
    run(e, 0.3);
    expect(p.sprinting).toBe(false);
  });

  it("seekers nearby hear running feet while seeking; far away or while hiding, nobody does", () => {
    const e = setup(), p = hider(e), s = seeker(e);
    onOpenRow(e, p, 5);
    // hiding phase: run all you like
    e.input(p.id, { t: "move", x: 1, y: 0, s: 1 });
    e.step(DT);
    expect(eventsFor(e, s).some((ev) => ev.k === "patter")).toBe(false);
    e.flushEvents();
    while (e.phase !== "seek") { e.step(DT); e.flushEvents(); }
    for (const [d, heard] of [[RULES.patterHearRange - 1.5, true], [RULES.patterHearRange + 3, false]] as const) {
      onOpenRow(e, p, 5);
      s.x = p.x; s.y = p.y + d; // straight below: distance d
      p.stamina = 1; p.lastPatter = -99;
      e.input(p.id, { t: "move", x: 1, y: 0, s: 1 });
      e.step(DT);
      const evs = eventsFor(e, s);
      e.flushEvents();
      expect(evs.some((ev) => ev.k === "patter"), `distance ${d}`).toBe(heard);
      // a seeker never learns who it was
      for (const ev of evs) if (ev.k === "patter") expect(ev.a).toBeUndefined();
    }
  });

  it("the bar is in your own view only", () => {
    const e = setup(), p = hider(e), s = seeker(e);
    onOpenRow(e, p, 6);
    e.input(p.id, { t: "move", x: 1, y: 0, s: 1 });
    run(e, 0.5);
    const mine = buildView(e, p.id).you;
    expect(mine.sprinting).toBe(true);
    expect(mine.stamina).toBeLessThan(1);
    const theirs = buildView(e, s.id);
    expect(JSON.stringify(theirs.players)).not.toContain("stamina");
  });

  it("only s: 1 means sprint in a message", () => {
    expect(parseClientMsg(JSON.stringify({ t: "move", x: 1, y: 0, s: 1 }))).toEqual({ t: "move", x: 1, y: 0, s: 1 });
    expect(parseClientMsg(JSON.stringify({ t: "move", x: 1, y: 0, s: 9 }))).toEqual({ t: "move", x: 1, y: 0 });
    expect(parseClientMsg(JSON.stringify({ t: "move", x: 1, y: 0 }))).toEqual({ t: "move", x: 1, y: 0 });
  });
});
