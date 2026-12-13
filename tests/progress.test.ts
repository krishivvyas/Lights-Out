import { describe, expect, it } from "vitest";
import { BEAM_COLORS, botLook, cleanLook, COSMETICS, DEFAULT_LOOK, KINDS, lookCode, ofKind, parseLook } from "../shared/cosmetics";
import { CHALLENGES, dailyChallenge, dayKey, levelOf, matchXp, MAX_LEVEL, MAX_XP, mergeProgress, roundDeeds, xpForNext } from "../shared/progress";
import { parseClientMsg, type RoundSummary } from "../shared/types";

describe("looks", () => {
  it("rejects anything that is not in the catalogue", () => {
    const plain = lookCode(DEFAULT_LOOK);
    for (const bad of [undefined, 7, "", "x.y.z.w", "<b>.warm.dust.wisp", "crown", "a".repeat(500), { hat: "crown" }])
      expect(parseLook(bad).beam).toBe("warm");
    expect(cleanLook("nope.nope.nope.nope")).toBe(plain);
    expect(cleanLook("crown.mint.petals.notes")).toBe("crown.mint.petals.notes");
    expect(cleanLook("mint.crown.notes.petals")).toBe(plain); // right names, wrong slots
  });
  it("keeps locked things off", () => {
    expect(parseLook("crown.mint.petals.notes", 4)).toEqual({ hat: "nightcap", beam: "warm", poof: "petals", trail: "wisp" });
  });
  it("everybody starts with one of each, and every torch has a colour", () => {
    for (const k of KINDS) expect(ofKind(k)[0].level).toBe(1);
    for (const b of ofKind("beam")) expect(BEAM_COLORS[b.id]).toBeGreaterThan(0);
    expect(Math.max(...COSMETICS.map((c) => c.level))).toBeLessThanOrEqual(MAX_LEVEL);
  });
  it("bots always wear the same valid outfit", () => {
    for (const n of ["Bot Munni", "Bot Golu", ""]) { expect(botLook(n)).toBe(botLook(n)); expect(cleanLook(botLook(n))).toBe(botLook(n)); }
  });
  it("is cleaned on the way into the server", () => {
    expect(parseClientMsg(JSON.stringify({ t: "look", look: "evil" }))).toEqual({ t: "look", look: lookCode(DEFAULT_LOOK) });
    expect(parseClientMsg(JSON.stringify({ t: "look", look: 5 }))).toBeNull();
  });
});

describe("XP", () => {
  it("levels up exactly at the boundary and stops at the top", () => {
    expect(levelOf(0)).toMatchObject({ level: 1, into: 0 });
    expect(levelOf(xpForNext(1) - 1).level).toBe(1);
    expect(levelOf(xpForNext(1))).toMatchObject({ level: 2, into: 0 });
    expect(levelOf(1e9).level).toBe(MAX_LEVEL);
    expect(levelOf(-5).level).toBe(1);
  });
  it("adds up a match", () => {
    const lines = matchXp({ survive: 2, catch: 3 }, "me", [{ id: "me", score: 9 }], [{ id: "ninja", title: "", playerId: "me", detail: "" }]);
    expect(lines.reduce((a, l) => a + l.xp, 0)).toBe(50 + 50 + 45 + 40 + 20);
  });
  it("reads survivals from the round summary", () => {
    const s: RoundSummary = { round: 1, seekerIds: ["b"], seekerWon: false, catches: [], survivors: [{ id: "me", prop: "cushion" }], funny: "", nextSeeker: null };
    expect(roundDeeds(s, "me")).toEqual({ survive: 1, surviveSmall: 1, surviveSoft: 1 });
    expect(roundDeeds(s, "b")).toEqual({});
  });
});

describe("daily challenge", () => {
  it("is the same for everyone on a day, and changes every day", () => {
    const d = new Date(2026, 0, 1), seen = new Set<string>();
    for (let i = 0; i < CHALLENGES.length; i++) {
      const a = dayKey(d);
      d.setDate(d.getDate() + 1);
      expect(dailyChallenge(a)).not.toBe(dailyChallenge(dayKey(d)));
      seen.add(dailyChallenge(a).text);
    }
    expect(seen.size).toBe(CHALLENGES.length);
  });
});

describe("saving to an account", () => {
  const base = { xp: 0, matches: 0, wins: 0, lastMatch: "", day: "2026-12-13", count: 0, done: false, seen: 1 };
  it("keeps the bigger numbers from both devices", () => {
    const phone = { ...base, xp: 900, matches: 4, wins: 1, lastMatch: "m-phone", seen: 5 };
    const laptop = { ...base, xp: 400, matches: 7, wins: 3, lastMatch: "m-laptop", seen: 3 };
    expect(mergeProgress(phone, laptop)).toEqual({ ...base, xp: 900, matches: 7, wins: 3, lastMatch: "m-phone", seen: 5 });
    expect(mergeProgress(laptop, phone)).toEqual(mergeProgress(phone, laptop));
  });
  it("only keeps today's challenge progress, and never goes past the top level", () => {
    const old = { ...base, day: "2026-12-12", count: 3, done: true };
    const now = { ...base, day: "2026-12-13", count: 1 };
    expect(mergeProgress(old, now)).toMatchObject({ day: "2026-12-13", count: 1, done: false });
    expect(mergeProgress({ ...now, done: true, count: 2 }, { ...now, count: 1 })).toMatchObject({ count: 2, done: true });
    expect(mergeProgress({ ...base, xp: 10 ** 9 }, base).xp).toBe(MAX_XP);
    expect(levelOf(MAX_XP).level).toBe(MAX_LEVEL);
    expect(levelOf(MAX_XP - 1).level).toBe(MAX_LEVEL - 1);
  });
});
