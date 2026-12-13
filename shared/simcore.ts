/** Headless match runner shared by `npm run sim` and the Vitest suite. Bots only; checks invariants + anti-cheat. */
import { Engine } from "./engine";
import { botThink, botName } from "./bots";
import { buildView } from "./views";
import { bodyOverlapsSolid } from "./grid";
import { RULES, type Difficulty } from "./rules";
import { PROP_BY_ID } from "./props";
import type { MatchSettings, View } from "./types";

export interface SimResult {
  rounds: number;
  seekerWins: number;
  catches: number;
  hidersTotal: number;
  violations: string[];
  leaks: string[];
  avgRoundSeconds: number;
  wrongPokes: number;
  boos: number;
  teleports: number;
  toys: number;
  revives: number;
}

/** Inspect one seeker view for hidden-information leaks. */
export function checkSeekerView(e: Engine, seekerId: string, v: View): string[] {
  const out: string[] = [];

  const json = JSON.stringify(v);
  for (const p of e.players.values()) {
    if (p.id === seekerId) continue;
    const pv = v.players.find((q) => q.id === p.id);
    if (p.role === "hider" && p.dis) {
      if (pv) out.push(`disguised hider ${p.id} listed as a player`);
      // the disguised hider's player id must never appear anywhere (prop ids are random)
      if (json.includes(`"${p.id}"`)) out.push(`disguised hider id ${p.id} present in seeker view`);
    }
    if (p.role === "ghost" && p.caughtT <= 0 && pv) out.push(`ghost ${p.id} visible to seeker`);
    if (pv && (pv.dis !== undefined || pv.pid !== undefined)) out.push(`disguise info leaked for ${p.id}`);
    if (p.role === "hider" && !p.dis && pv && e.phase === "seek") {
      const d = Math.min(...e.seekers().map((sk) => Math.hypot(p.x - sk.x, p.y - sk.y)));
      if (d > RULES.flashlightRange + 0.5 && e.time - e.lastThunder > 0.4) out.push(`far unlit hider ${p.id} visible at ${d.toFixed(1)}`);
    }
  }
  for (const pr of v.props) {
    if (pr.length !== 6) out.push("prop tuple has extra fields");
    if (!PROP_BY_ID[pr[1]]) out.push("unknown prop kind " + pr[1]);
    if (e.phase !== "seek") out.push("seeker sees props outside SEEK");
    const d = Math.min(...e.seekers().map((sk) => Math.hypot(pr[2] + 0.5 - sk.x, pr[3] + 0.5 - sk.y)));
    if (d > RULES.flashlightRange + 1 && e.time - e.lastThunder > 0.4) out.push(`prop seen too far away (${d.toFixed(1)})`);
  }
  for (const ev of v.events) {
    if (ev.a && e.players.get(ev.a)?.role === "hider" && ev.k !== "feed" && ev.k !== "emote") out.push(`event ${ev.k} reveals hider id`);
  }
  if (v.voices) out.push("voices sent to a non-bot view");
  if (v.team) out.push("seeker was told the hiders' classes");
  for (const t of v.toys) if (Math.min(...e.seekers().map((sk) => Math.hypot(t[0] - sk.x, t[1] - sk.y))) > RULES.flashlightRange + 1 && e.time - e.lastThunder > 0.4) out.push("toy seen too far away");
  if (v.you.nextDis || v.you.nextDisFrom) out.push("seeker got disguise hints");
  return out;
}

export function simulateMatch(seed: number, difficulty: Difficulty, opts: { players?: number; settings?: Partial<MatchSettings>; checkLeaks?: boolean } = {}): SimResult {
  const players = opts.players ?? 8;
  const res: SimResult = { rounds: 0, seekerWins: 0, catches: 0, hidersTotal: 0, violations: [], leaks: [], avgRoundSeconds: 0, wrongPokes: 0, boos: 0, teleports: 0, toys: 0, revives: 0 };
  let roundSeconds = 0;
  const e = new Engine(seed, { rounds: Math.min(8, players), botDifficulty: difficulty, ...opts.settings }, {
    botThink,
    onRoundEnd: (s) => {
      res.rounds++;
      if (s.seekerWon) res.seekerWins++;
      res.catches += s.catches.length;
      res.hidersTotal += s.catches.length + s.survivors.length;
      roundSeconds += e.seekElapsed;
    },
  });
  for (let i = 0; i < players; i++) e.addPlayer("PLAYER_" + i, botName(i), { bot: true, difficulty });
  e.startMatch();
  const dt = 1 / RULES.tickHz;
  let guard = 0;
  const maxTicks = 20 * 60 * 40;
  let lastScores = new Map<string, number>();
  while (e.phase !== "matchEnd" && guard++ < maxTicks) {
    e.step(dt);
    // invariants
    if (e.phaseT < -dt * 2) res.violations.push(`negative timer ${e.phaseT} in ${e.phase}`);
    const r = e.bodyRadius();
    for (const p of e.players.values()) {
      if (p.role === "ghost" || p.role === "spectator") continue;
      if (bodyOverlapsSolid(e.grid, p, r - 0.01)) { res.violations.push(`${p.id} inside a wall at ${p.x.toFixed(2)},${p.y.toFixed(2)}`); }
      const prev = lastScores.get(p.id) ?? 0;
      if (p.score < prev) res.violations.push(`score went down for ${p.id}`);
    }
    lastScores = new Map([...e.players.values()].map((p) => [p.id, p.score]));
    if (opts.checkLeaks && e.tick % 4 === 0 && (e.phase === "reveal" || e.phase === "hide" || e.phase === "seek")) {
      for (const s of e.seekers()) {
        const v = buildView(e, s.id);
        for (const l of checkSeekerView(e, s.id, v)) if (res.leaks.length < 20) res.leaks.push(l);
      }
    }
    for (const ev of e.events) {
      if (ev.k === "boo_thump" || ev.k === "boo_giggle" || ev.k === "boo_pan") res.boos++;
      if (ev.k === "teleport" && ev.e === 1) res.teleports++;
      if (ev.k === "revive") res.revives++;
    }
    res.toys += e.toys.filter((t) => t.t === e.time).length;
    e.flushEvents();
  }
  if (e.phase !== "matchEnd") res.violations.push("match did not end");
  for (const p of e.players.values()) res.wrongPokes += p.stats.wrongPokes;
  // scores add up: total = sum of awarded events (sanity: non-negative and finite)
  for (const p of e.players.values()) if (!Number.isFinite(p.score) || p.score < 0) res.violations.push("bad score " + p.id);
  res.avgRoundSeconds = res.rounds ? roundSeconds / res.rounds : 0;
  return res;
}
