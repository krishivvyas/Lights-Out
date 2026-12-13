/** XP, unlocks and the daily challenge, kept on this device only (localStorage). The rules live in shared/progress.ts. */
import { COSMETICS, parseLook, lookCode, type Cosmetic, type CosmeticKind } from "../../shared/cosmetics";
import { MAX_XP, addDeeds, dailyChallenge, dayKey, levelOf, matchXp, roundDeeds, type Challenge, type SavedProgress, type Tally, type XpLine } from "../../shared/progress";
import type { ServerMsg } from "../../shared/types";
import { getProfile, saveProfile } from "./profile";

type Saved = SavedProgress;
export interface Gain { lines: XpLine[]; from: number; to: number; unlocked: Cosmetic[] }
export interface ProgressState extends Saved { challenge: Challenge; gain: Gain | null }

const KEY = "lo.progress";
const whole = (v: unknown) => (typeof v === "number" && Number.isFinite(v) && v > 0 ? Math.floor(v) : 0);

class ProgressStore {
  private s: ProgressState;
  private fns = new Set<() => void>();
  constructor() {
    let o: Partial<Saved> = {};
    try { o = (JSON.parse(localStorage.getItem(KEY) ?? "{}") ?? {}) as Partial<Saved>; } catch { /* start fresh */ }
    const today = dayKey(new Date());
    const same = o.day === today;
    const xp = Math.min(MAX_XP, whole(o.xp));
    this.s = { xp, matches: whole(o.matches), wins: whole(o.wins), lastMatch: String(o.lastMatch ?? ""), day: today, count: same ? whole(o.count) : 0, done: same && !!o.done, seen: whole(o.seen) || 1, challenge: dailyChallenge(today), gain: null };
  }
  get = () => this.s;
  subscribe = (fn: () => void) => { this.fns.add(fn); return () => { this.fns.delete(fn); }; };
  private set(p: Partial<ProgressState>) {
    this.s = { ...this.s, ...p };
    const { challenge: _c, gain: _g, ...save } = this.s;
    try { localStorage.setItem(KEY, JSON.stringify(save)); } catch { /* private mode: keep it for this visit */ }
    for (const f of this.fns) f();
  }
  get level() { return levelOf(this.s.xp).level; }

  /** what gets saved (also to the account) */
  saved(): Saved {
    const { challenge: _c, gain: _g, ...save } = this.s;
    return save;
  }
  /** take over a save merged with the account's */
  adopt(v: Saved) {
    const today = dayKey(new Date());
    this.set({ ...v, xp: Math.min(MAX_XP, whole(v.xp)), day: today, count: v.day === today ? v.count : 0, done: v.day === today && v.done, challenge: dailyChallenge(today) });
  }

  /** a new day brings a new challenge, even if the page stayed open */
  refreshDay() {
    const today = dayKey(new Date());
    if (today !== this.s.day) this.set({ day: today, count: 0, done: false, challenge: dailyChallenge(today) });
  }
  /** count deeds toward today's challenge; returns its XP the moment it is finished */
  deeds(t: Tally): number {
    const n = t[this.s.challenge.deed] ?? 0;
    if (!n || this.s.done) return 0;
    const count = Math.min(this.s.challenge.goal, this.s.count + n), done = count >= this.s.challenge.goal;
    this.set({ count, done, xp: this.s.xp + (done ? this.s.challenge.xp : 0) });
    return done ? this.s.challenge.xp : 0;
  }
  finish(matchId: string, won: boolean, lines: XpLine[], from: number) {
    if (matchId === this.s.lastMatch) return;
    const to = from + lines.reduce((a, l) => a + l.xp, 0);
    const a = levelOf(from).level, b = levelOf(to).level;
    this.set({ xp: to, matches: this.s.matches + 1, wins: this.s.wins + (won ? 1 : 0), lastMatch: matchId, gain: { lines, from, to, unlocked: COSMETICS.filter((c) => c.level > a && c.level <= b) } });
  }
  /** the Locker was opened: no more "new" dots up to this level */
  markSeen() { if (this.s.seen !== this.level) this.set({ seen: this.level }); }
  get fresh() { return COSMETICS.filter((c) => c.level > this.s.seen && c.level <= this.level).length; }

  equip(kind: CosmeticKind, id: string) {
    const p = getProfile();
    saveProfile({ ...p, look: lookCode(parseLook(lookCode({ ...parseLook(p.look), [kind]: id }), this.level)) });
  }
}
export const progress = new ProgressStore();

const LISTEN_WINDOW = 12_000;
/** Watches one game's messages and turns what you did into XP and challenge progress. */
export class ProgressTracker {
  private tally: Tally = {};
  private rounds = new Set<number>();
  private listened = -Infinity;
  private bonus = 0;
  constructor(private you: () => string, private onDaily: (c: Challenge) => void) { progress.refreshDay(); }

  private did(t: Tally) {
    this.tally = addDeeds(this.tally, t);
    const xp = progress.deeds(t);
    if (xp) { this.bonus += xp; this.onDaily(progress.get().challenge); }
  }

  onMsg = (m: ServerMsg) => {
    const me = this.you();
    if (m.t === "view") {
      if (m.v.you.listenT > 0) this.listened = performance.now();
      for (const e of m.v.events) {
        if (e.a !== me) continue;
        if (e.k === "catch") this.did({ catch: 1, catchListen: performance.now() - this.listened < LISTEN_WINDOW ? 1 : 0 });
        else if (e.k === "hop") this.did({ hop: 1 });
        else if (e.k === "poof") this.did({ transform: 1 });
        else if (e.k === "boo_thump" || e.k === "boo_pan" || e.k === "boo_giggle") this.did({ boo: 1 });
      }
    } else if (m.t === "round") {
      // a reconnect sends the last round again
      if (this.rounds.has(m.summary.round)) return;
      this.rounds.add(m.summary.round);
      this.did(roundDeeds(m.summary, me));
    } else if (m.t === "match") {
      if (m.matchId === progress.get().lastMatch) return;
      const mine = m.awards.filter((a) => a.playerId === me).length;
      this.did({ match: 1, award: mine });
      const lines = matchXp(this.tally, me, m.final, m.awards), from = progress.get().xp - this.bonus;
      if (this.bonus) lines.push({ label: "Daily challenge", xp: this.bonus });
      progress.finish(m.matchId, m.final[0]?.id === me, lines, from);
      this.tally = {};
      this.bonus = 0;
      this.rounds.clear();
    }
  };
}
