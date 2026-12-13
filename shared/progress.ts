/** XP, levels and the daily challenge. Pure functions; the browser keeps the result in localStorage. */
import { PROP_BY_ID } from "./props";
import type { Award, RoundSummary } from "./types";

export const MAX_LEVEL = 30;
/** XP to go from `level` to the next one */
export const xpForNext = (level: number) => 80 + level * 30;

export function levelOf(xp: number): { level: number; into: number; need: number } {
  let level = 1, left = Math.max(0, Math.floor(xp));
  while (level < MAX_LEVEL && left >= xpForNext(level)) left -= xpForNext(level++);
  const need = xpForNext(level);
  return { level, into: level === MAX_LEVEL ? need : left, need };
}

// ---------------------------------------------------------------- what happened to you during a match
export type Deed = "survive" | "surviveSmall" | "surviveSoft" | "catch" | "catchListen" | "hop" | "boo" | "match" | "transform" | "award";
export type Tally = Partial<Record<Deed, number>>;

const small = (kind: string) => (PROP_BY_ID[kind]?.height ?? 9) <= 0.5;
const SOFT = new Set(["cushion", "laundry_pile", "toy_box", "potted_plant", "tulsi_pot", "school_bag", "rice_sack"]);

/** Deeds from a finished round (catches are counted live, so a Listen can be matched to them). */
export function roundDeeds(s: RoundSummary, me: string): Tally {
  const mine = s.survivors.find((x) => x.id === me);
  if (!mine) return {};
  return { survive: 1, surviveSmall: mine.prop && small(mine.prop) ? 1 : 0, surviveSoft: mine.prop && SOFT.has(mine.prop) ? 1 : 0 };
}
export function addDeeds(a: Tally, b: Tally): Tally {
  const o = { ...a };
  for (const k of Object.keys(b) as Deed[]) if (b[k]) o[k] = (o[k] ?? 0) + b[k]!;
  return o;
}

export interface XpLine { label: string; xp: number }
export function matchXp(t: Tally, me: string, final: { id: string; score: number }[], awards: Award[]): XpLine[] {
  const out: XpLine[] = [{ label: "Played a match", xp: 50 }];
  if (t.survive) out.push({ label: `Survived ×${t.survive}`, xp: 25 * t.survive });
  if (t.catch) out.push({ label: `Found ×${t.catch}`, xp: 15 * Math.min(12, t.catch) });
  if (final[0]?.id === me) out.push({ label: "Won the match", xp: 40 });
  const n = awards.filter((a) => a.playerId === me).length;
  if (n) out.push({ label: `Awards ×${n}`, xp: 20 * n });
  return out;
}

// ---------------------------------------------------------------- one challenge a day, the same for everyone
export interface Challenge { deed: Deed; goal: number; text: string; xp: number }
export const CHALLENGES: Challenge[] = [
  { deed: "survive", goal: 2, text: "Survive 2 rounds as a hider", xp: 100 },
  { deed: "surviveSmall", goal: 1, text: "Survive a round as something small", xp: 100 },
  { deed: "surviveSoft", goal: 1, text: "Survive a round as something soft or leafy", xp: 100 },
  { deed: "catch", goal: 3, text: "Find 3 hiders", xp: 100 },
  { deed: "catchListen", goal: 2, text: "Use Listen, then find 2 hiders", xp: 120 },
  { deed: "hop", goal: 10, text: "Hop 10 times while disguised", xp: 80 },
  { deed: "transform", goal: 8, text: "Transform 8 times", xp: 80 },
  { deed: "boo", goal: 1, text: "BOO! somebody as a ghost", xp: 80 },
  { deed: "match", goal: 2, text: "Play 2 whole matches", xp: 100 },
  { deed: "award", goal: 1, text: "Win an award", xp: 100 },
];
/** local calendar day, "2026-07-29" */
export const dayKey = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
export function dailyChallenge(day: string): Challenge {
  // walk through the list in steps so neighbouring days always differ
  const n = Math.round(Date.parse(day + "T00:00:00Z") / 86400000);
  return CHALLENGES[(((n * 7) % CHALLENGES.length) + CHALLENGES.length) % CHALLENGES.length];
}

// ---------------------------------------------------------------- saving to an account
/** what gets saved per player (localStorage, and the account when signed in) */
export interface SavedProgress { xp: number; matches: number; wins: number; lastMatch: string; day: string; count: number; done: boolean; seen: number }

/** XP needed to reach the top level (the server never stores more than this) */
export const MAX_XP = Array.from({ length: MAX_LEVEL - 1 }, (_, i) => xpForNext(i + 1)).reduce((a, b) => a + b, 0);

/**
 * Two saves of the same player (this device and the account) become one, losing nothing:
 * the bigger numbers win, and today's challenge keeps the furthest progress.
 */
export function mergeProgress(a: SavedProgress, b: SavedProgress): SavedProgress {
  const today = a.day >= b.day ? a.day : b.day;
  const sa = a.day === today, sb = b.day === today;
  return {
    xp: Math.min(MAX_XP, Math.max(a.xp, b.xp)),
    matches: Math.max(a.matches, b.matches),
    wins: Math.max(a.wins, b.wins),
    lastMatch: a.xp >= b.xp ? a.lastMatch : b.lastMatch,
    day: today,
    count: Math.max(sa ? a.count : 0, sb ? b.count : 0),
    done: (sa && a.done) || (sb && b.done),
    seen: Math.max(a.seen, b.seen),
  };
}
