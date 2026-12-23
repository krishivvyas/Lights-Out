/**
 * Rule-based utility AI for hider / seeker / ghost bots. No LLM.
 * Bots only perceive the world through buildView()/eventsFor() — the same redacted data a human client gets
 * (plus the public house layout). They never read hidden engine state about other players.
 */
import type { Engine, Player } from "./engine";
import { buildView, eventsFor } from "./views";
import { findPath, isSolid, floodFill, type Vec } from "./grid";
import { RULES, BOT_DIFFICULTY } from "./rules";
import { PROP_BY_ID, fitsRoom } from "./props";
import type { View, ViewEvent } from "./types";

// balance knobs, tuned with `npm run sim` so Normal seekers win 45–55 % of rounds
/** chance per look (4 Hz) that a disguised bot creeps away while the seeker's back is turned */
const BOT_CREEP = 0.1;
/** how reliably a seeker bot notices that a prop wasn't there before (minus 2 × mistake) */
const BOT_NOTICE = 0.7;
/** suspicion a prop needs before a seeker bot goes to poke it (drops as time runs out) */
const BOT_SUSPECT = 0.6;

const NAMES = [
  "Bittu", "Pinky", "Chintu", "Golu", "Munni", "Pappu", "Dolly", "Bablu", "Sonu", "Monu", "Tinku", "Guddi",
  "Chikki", "Bunty", "Rinku", "Laddoo", "Jalebi", "Pakoda", "Gappu", "Tuntun",
];

export function botName(i: number): string {
  return "Bot " + NAMES[i % NAMES.length];
}

/** A bot name not already used by anyone in `taken`. */
export function uniqueBotName(taken: Iterable<string>, rnd: () => number = Math.random): string {
  const used = new Set(taken);
  const start = Math.floor(rnd() * NAMES.length);
  for (let k = 0; k < NAMES.length; k++) {
    const n = "Bot " + NAMES[(start + k) % NAMES.length];
    if (!used.has(n)) return n;
  }
  return "Bot " + NAMES[start] + " " + Math.floor(rnd() * 90 + 10);
}

interface Brain {
  role: string;
  path: Vec[];
  goal: Vec | null;
  nextThink: number;
  view: View | null;
  // hider
  spot: Vec | null;
  fleeing: boolean;
  /** hold sprint while walking (hiders) */
  sprint: boolean;
  giggleUntil: number;
  lastGiggle: number;
  /** disguised creeping away from a seeker who's looking elsewhere */
  creepUntil: number;
  creepX: number;
  creepY: number;
  // seeker
  known: Map<string, { kind: string; x: number; y: number; first: number; last: number; fresh: boolean; wobble: number }>;
  seenEmpty: Map<number, number>;
  poked: Set<string>;
  visited: Set<number>;
  sweepRoom: number;
  sweepPoints: Vec[];
  target: string | null;
  targetSince: number;
  leads: { x: number; y: number; t: number; w: number }[];
  stuckT: number;
  lastPos: Vec;
  // ghost
  booAt: number;
  powerThink: number;
}

function brainOf(e: Engine, p: Player): Brain {
  let b = p.brain as Brain | null;
  if (!b || b.role !== p.role) {
    b = {
      role: p.role, path: [], goal: null, nextThink: 0, view: null,
      spot: null, fleeing: false, sprint: false, giggleUntil: 0, lastGiggle: -99, creepUntil: -99, creepX: 0, creepY: 0,
      known: new Map(), seenEmpty: new Map(), poked: new Set(), visited: new Set(), sweepRoom: -1, sweepPoints: [],
      target: null, targetSince: 0, leads: [], stuckT: 0, lastPos: { x: p.x, y: p.y },
      booAt: e.time + 10 + e.rng() * 40, powerThink: 0,
    };
    p.brain = b;
  }
  return b;
}

/** Main entry: installed as engine.hooks.botThink. */
export function botThink(e: Engine, p: Player, dt: number) {
  const b = brainOf(e, p);
  const diff = BOT_DIFFICULTY[p.difficulty];
  if (p.role === "hider") thinkHider(e, p, b, diff, dt);
  else if (p.role === "seeker") thinkSeeker(e, p, b, diff, dt);
  else if (p.role === "ghost") thinkGhost(e, p, b, diff);
  // giggle mic envelope
  if (p.role === "hider" && b.giggleUntil > 0 && e.time > b.giggleUntil) {
    b.giggleUntil = 0;
    e.input(p.id, { t: "mic", v: 0 });
  }
}

// ------------------------------------------------------------------ movement helpers

function steer(e: Engine, p: Player, b: Brain, speedScale = 1) {
  while (b.path.length && Math.hypot(b.path[0].x - p.x, b.path[0].y - p.y) < 0.25) b.path.shift();
  if (!b.path.length) { move(e, p, 0, 0); return true; }
  const t = b.path[0];
  const dx = t.x - p.x, dy = t.y - p.y;
  const d = Math.hypot(dx, dy) || 1;
  move(e, p, (dx / d) * speedScale, (dy / d) * speedScale, b.sprint);
  return false;
}

function move(e: Engine, p: Player, x: number, y: number, sprint = false) {
  x = Math.round(x * 100) / 100;
  y = Math.round(y * 100) / 100;
  if (p.mx !== x || p.my !== y || p.sprintHeld !== sprint) e.input(p.id, sprint ? { t: "move", x, y, s: 1 } : { t: "move", x, y });
}

function pathTo(e: Engine, p: Player, b: Brain, goal: Vec): boolean {
  const path = findPath(e.grid, p, goal);
  if (!path) return false;
  b.path = path;
  b.goal = goal;
  return true;
}

function face(e: Engine, p: Player, x: number, y: number) {
  const dx = x - p.x, dy = y - p.y;
  const d = Math.hypot(dx, dy) || 1;
  // a single tick of input turns the body; tiny step is fine (props don't block)
  e.input(p.id, { t: "move", x: dx / d, y: dy / d });
}

// ------------------------------------------------------------------ HIDER


function thinkHider(e: Engine, p: Player, b: Brain, diff: (typeof BOT_DIFFICULTY)["easy"], dt: number) {
  if (p.caughtT > 0) return;
  const events = eventsFor(e, p);
  if (usePower(e, p, b, diff)) return;

  if (p.dis) {
    if (e.time < b.creepUntil) e.input(p.id, { t: "move", x: b.creepX, y: b.creepY });
    else move(e, p, 0, 0);
    if (e.phase !== "seek") { b.creepUntil = -99; return; }
    if (e.time < b.nextThink) return;
    b.nextThink = e.time + 0.25;
    const v = buildView(e, p.id, { bot: true });
    const seekers = v.players.filter((q) => q.role === "seeker");
    let nearest = Infinity;
    let ns: (typeof seekers)[number] | null = null;
    for (const s of seekers) { const d = Math.hypot(s.x - p.x, s.y - p.y); if (d < nearest) { nearest = d; ns = s; } }
    // giggle when the seeker passes close (keeps "don't laugh" alive with bots)
    if (ns && nearest < 3 && e.time - b.lastGiggle > 3 && e.rng() < diff.giggle * 0.25) {
      b.lastGiggle = e.time;
      b.giggleUntil = e.time + 0.5 + e.rng() * 0.5;
      e.input(p.id, { t: "mic", v: 0.45 + e.rng() * 0.3 });
      e.emit({ k: "giggle", x: p.x, y: p.y, range: e.voiceRange(), a: p.id });
    }
    // a missed poke nearby: maybe panic and flee
    const bonk = events.find((ev) => ev.k === "bonk" && ev.x !== undefined && Math.hypot(ev.x - p.x, ev.y! - p.y) < 2.2);
    if (bonk && e.rng() < diff.mistake * 1.6) {
      e.input(p.id, { t: "action" }); // undisguise, then flee
      b.fleeing = true;
      b.spot = null;
      return;
    }
    // sneak away (slow + noisy) when a seeker is near but looking the other way; freeze the moment they turn around
    if (ns && nearest < 7) {
      let off = Math.abs(Math.atan2(p.y - ns.y, p.x - ns.x) - ns.dir);
      if (off > Math.PI) off = 2 * Math.PI - off;
      if (off < 1 && e.time < b.creepUntil) b.creepUntil = e.time;
      if (off > 1.6 && nearest > 1.6 && nearest < 4.5 && e.time > b.creepUntil + 4 && e.rng() < (1 - diff.mistake) * BOT_CREEP) {
        const len = Math.hypot(p.x - ns.x, p.y - ns.y) || 1;
        b.creepX = (p.x - ns.x) / len;
        b.creepY = (p.y - ns.y) / len;
        b.creepUntil = e.time + 0.7 + e.rng() * 0.8;
      }
    }
    // nervous hop when the seeker is close (easy bots more often)
    if (ns && nearest < 2.5 && p.hopCd <= 0 && e.rng() < diff.mistake * 0.15) {
      const ax = p.x - ns.x, ay = p.y - ns.y;
      e.input(p.id, { t: "move", x: ax, y: ay });
      e.input(p.id, { t: "secondary" });
    }
    return;
  }

  // undisguised: go to a spot, then transform
  if (e.time >= b.nextThink && (!b.spot || b.fleeing)) {
    b.nextThink = e.time + diff.reaction * (0.6 + e.rng() * 0.8);
    const v = buildView(e, p.id, { bot: true });
    b.view = v;
    const spot = chooseHidingSpot(e, p, v, diff);
    if (spot && pathTo(e, p, b, { x: spot.x + 0.5, y: spot.y + 0.5 })) { b.spot = spot; b.fleeing = false; }
  }
  // sprint when it matters: running away, a seeker in sight close by, or still far from a spot as hiding time runs out
  const seen = b.view?.players.filter((q) => q.role === "seeker") ?? [];
  b.sprint = b.fleeing || seen.some((s) => Math.hypot(s.x - p.x, s.y - p.y) < 5) || (e.phase === "hide" && e.phaseT < 6 && b.path.length > 4);
  const arrived = steer(e, p, b);
  const timeLow = e.phase === "hide" && e.phaseT < 2.5;
  if ((arrived && b.spot) || timeLow || (e.phase === "seek" && !b.spot)) {
    if (p.transformCd <= 0 && p.undisT <= 0) {
      const before = p.dis;
      e.input(p.id, { t: "action" });
      if (!p.dis && !before) {
        // tile taken: pick another spot soon
        b.spot = null;
        b.nextThink = e.time + 0.2;
      }
    }
  }
  void dt;
}

/** Class powers, judged from the bot's own view like everything else. Returns true if the bot acted. */
function usePower(e: Engine, p: Player, b: Brain, diff: (typeof BOT_DIFFICULTY)["easy"]): boolean {
  if (e.phase !== "seek" || p.uses <= 0 || p.powerCd > 0 || p.hopT > 0 || p.undisT > 0 || e.time < b.powerThink) return false;
  b.powerThink = e.time + 0.5;
  const v = buildView(e, p.id, { bot: true });
  const seekers = v.players.filter((q) => q.role === "seeker");
  let nearest = Infinity, ns: (typeof seekers)[number] | null = null;
  for (const s of seekers) { const d = Math.hypot(s.x - p.x, s.y - p.y); if (d < nearest) { nearest = d; ns = s; } }
  if (p.cls === "saint") {
    const ghost = v.players.find((q) => q.role === "ghost" && !q.caught && Math.hypot(q.x - p.x, q.y - p.y) < RULES.reviveRange - 0.2);
    if (ghost && nearest > 2.5) { e.input(p.id, { t: "power" }); return true; }
  } else if (p.cls === "teleporter" && ns && nearest < 2.4) {
    // the seeker is right here and looking: jump far away (the landing light gives a few seconds' head start to hide again)
    let off = Math.abs(Math.atan2(p.y - ns.y, p.x - ns.x) - ns.dir);
    if (off > Math.PI) off = 2 * Math.PI - off;
    if (off < 0.9 && e.rng() < 0.6 * (1 - diff.mistake)) {
      for (let tries = 0; tries < 40; tries++) {
        const x = 1 + e.rng() * (e.layout.w - 2), y = 1 + e.rng() * (e.layout.h - 2);
        if (seekers.some((s) => Math.hypot(s.x - x, s.y - y) < 9) || !e.teleportSpot(x, y)) continue;
        e.input(p.id, { t: "power", x, y });
        b.spot = null; b.fleeing = true; b.path = []; b.nextThink = e.time + 0.6;
        return true;
      }
    }
  } else if (p.cls === "taunter" && ns && nearest > 4.5 && nearest < 10 && e.rng() < 0.08) {
    // lob a toy away from yourself, roughly across the seeker's path
    const a = Math.atan2(ns.y - p.y, ns.x - p.x) + (e.rng() < 0.5 ? 1.2 : -1.2);
    e.input(p.id, { t: "move", x: Math.cos(a), y: Math.sin(a) });
    e.input(p.id, { t: "power" });
    e.input(p.id, { t: "move", x: 0, y: 0 });
    return true;
  }
  return false;
}

function chooseHidingSpot(e: Engine, p: Player, v: View, diff: (typeof BOT_DIFFICULTY)["easy"]): Vec | null {
  const L = e.layout;
  const occupied = new Set<number>();
  for (const pr of v.props) occupied.add(pr[3] * L.w + pr[2]);
  for (const bt of v.batteries) occupied.add(Math.floor(bt[1]) * L.w + Math.floor(bt[0]));
  for (const d of L.doors) occupied.add(d.y * L.w + d.x);
  occupied.add(L.closet.y * L.w + L.closet.x);
  const seekers = v.players.filter((q) => q.role === "seeker");
  // distance from the seeker closet (BFS)
  const reach = floodFill(e.grid, Math.floor(p.x), Math.floor(p.y));
  const cands: { x: number; y: number; s: number }[] = [];
  for (let tries = 0; tries < 90; tries++) {
    const x = 1 + Math.floor(e.rng() * (L.w - 2));
    const y = 1 + Math.floor(e.rng() * (L.h - 2));
    const i = y * L.w + x;
    if (isSolid(e.grid, x, y) || occupied.has(i) || !reach[i]) continue;
    const room = e.roomAt(x + 0.5, y + 0.5);
    if (!room) continue;
    let s = 0;
    const dc = Math.hypot(x - L.closet.x, y - L.closet.y);
    s += Math.min(1, dc / 18) * 1.2;
    // how many props in this room, and would my copy fit in?
    const roomProps = v.props.filter((pr) => e.roomAt(pr[2] + 0.5, pr[3] + 0.5)?.id === room.id);
    s += Math.min(1, roomProps.length / 5) * 0.8;
    // the prop I'd copy: nearest in room
    let nearestKind: string | null = null, nd = Infinity;
    for (const pr of roomProps) { const d = Math.hypot(pr[2] - x, pr[3] - y); if (d < nd) { nd = d; nearestKind = pr[1]; } }
    if (nearestKind) {
      const sameKind = roomProps.filter((pr) => pr[1] === nearestKind).length;
      if (sameKind >= PROP_BY_ID[nearestKind].maxPerRoom) s -= 0.5 * (1 - diff.mistake); // would be a duplicate
      if (!fitsRoom(nearestKind, room.type)) s -= 0.4;
    }
    // corners & against furniture
    let walls = 0;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, -1], [1, -1], [-1, 1]]) if (isSolid(e.grid, x + dx, y + dy)) walls++;
    s += walls * 0.12;
    // shadows: away from windows and night-lights
    let light = 0;
    for (const w of L.windows) if (Math.hypot(w.x - x, w.y - y) < 2.5) light++;
    for (const n of L.nightLights) if (Math.hypot(n.x - x, n.y - y) < 3) light++;
    s -= light * 0.25;
    // away from seekers and from other bots' spots
    for (const sk of seekers) if (e.phase === "seek") s += Math.min(1, Math.hypot(sk.x - x, sk.y - y) / 10) * 0.8;
    for (const q of v.players) if (q.role === "hider" && q.id !== p.id && Math.hypot(q.x - x, q.y - y) < 2) s -= 0.4;
    s += e.rng() * (0.5 + diff.mistake * 2);
    cands.push({ x, y, s });
  }
  if (!cands.length) return null;
  cands.sort((a, b) => b.s - a.s);
  return cands[0];
}

// ------------------------------------------------------------------ SEEKER

function thinkSeeker(e: Engine, p: Player, b: Brain, diff: (typeof BOT_DIFFICULTY)["easy"], dt: number) {
  if (e.phase !== "seek") { move(e, p, 0, 0); return; }
  if (p.stunT > 0) return;
  const events = eventsFor(e, p);
  for (const ev of events) absorbEvent(e, b, ev);

  // perceive ~4x per second
  if (e.time >= b.nextThink) {
    b.nextThink = e.time + 0.25;
    const v = buildView(e, p.id, { bot: true });
    b.view = v;
    perceive(e, p, b, v);
    decideSeeker(e, p, b, diff, v);
  }

  // stuck detection
  if (Math.hypot(p.x - b.lastPos.x, p.y - b.lastPos.y) < 0.02 && b.path.length) {
    b.stuckT += dt;
    if (b.stuckT > 1) { b.path = []; b.target = null; b.stuckT = 0; }
  } else b.stuckT = 0;
  b.lastPos = { x: p.x, y: p.y };

  // act on target
  if (b.target) {
    const k = b.known.get(b.target);
    const vis = b.view?.players.find((q) => q.id === b.target);
    const tx = k ? k.x + 0.5 : vis?.x, ty = k ? k.y + 0.5 : vis?.y;
    if (tx === undefined || ty === undefined) { b.target = null; return; }
    const d = Math.hypot(tx - p.x, ty - p.y);
    if (d < RULES.pokeRange - 0.15 && e.time - b.targetSince >= diff.reaction) {
      face(e, p, tx, ty);
      e.input(p.id, { t: "action" });
      move(e, p, 0, 0);
      if (k) b.poked.add(b.target);
      b.target = null;
      b.path = [];
      return;
    }
    if (!b.path.length || (b.goal && Math.hypot(b.goal.x - tx, b.goal.y - ty) > 0.6)) {
      if (!pathTo(e, p, b, { x: tx, y: ty })) {
        // target tile itself may be blocked-adjacent; approach the nearest free neighbour
        const n = nearestFreeNeighbour(e, tx, ty, p);
        if (!n || !pathTo(e, p, b, n)) { b.target = null; return; }
      }
    }
    // stop next to the target instead of walking through it
    if (d < 0.9) { b.path = []; face(e, p, tx, ty); move(e, p, 0, 0); return; }
  }
  steer(e, p, b);
}

function nearestFreeNeighbour(e: Engine, x: number, y: number, from: Vec): Vec | null {
  const tx = Math.floor(x), ty = Math.floor(y);
  let best: Vec | null = null, bd = Infinity;
  for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
    if (isSolid(e.grid, tx + dx, ty + dy)) continue;
    const c = { x: tx + dx + 0.5, y: ty + dy + 0.5 };
    const d = Math.hypot(c.x - from.x, c.y - from.y);
    if (d < bd) { bd = d; best = c; }
  }
  return best;
}

function absorbEvent(e: Engine, b: Brain, ev: ViewEvent) {
  if (ev.x === undefined || ev.y === undefined) return;
  const w: Record<string, number> = { poof: 0.9, unpoof: 0.9, hop: 1.0, giggle: 0.9, boo_thump: 0.7, boo_giggle: 0.7, boo_pan: 0.7, toy: 0.45, teleport: 1.4, revive: 1.0, patter: 1.1 };
  if (w[ev.k]) b.leads.push({ x: ev.x, y: ev.y, t: e.time, w: w[ev.k] });
}

function perceive(e: Engine, p: Player, b: Brain, v: View) {
  const L = e.layout;
  // nobody remembers a whole house perfectly: chance to notice that a prop wasn't there before
  const notice = Math.max(0.2, BOT_NOTICE - BOT_DIFFICULTY[p.difficulty].mistake * 2);
  // props in view
  const seenNow = new Set<number>();
  for (const pr of v.props) {
    const [id, kind, x, y, , wob] = pr;
    const tile = Math.round(y) * L.w + Math.round(x); // a creeping disguise sits between tiles
    seenNow.add(tile);
    const k = b.known.get(id);
    if (!k) {
      // was this tile seen empty earlier? then this prop "appeared"
      const fresh = (b.seenEmpty.get(tile) ?? -1) > 0 && e.rng() < notice;
      b.known.set(id, { kind, x, y, first: e.time, last: e.time, fresh, wobble: wob });
    } else {
      const live = !Number.isInteger(x) || !Number.isInteger(y); // caught sliding in the torchlight: obvious
      if (live || ((k.x !== x || k.y !== y) && e.rng() < notice)) k.fresh = true;
      k.x = x; k.y = y; k.last = e.time; k.wobble = wob;
    }
  }
  // tiles that are visible and empty (cheap approximation: tiles in flashlight range with LOS)
  const r = v.you.flashRange;
  for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
    const x = Math.floor(p.x) + dx, y = Math.floor(p.y) + dy;
    if (x < 0 || y < 0 || x >= L.w || y >= L.h) continue;
    const tile = y * L.w + x;
    if (seenNow.has(tile) || isSolid(e.grid, x, y)) continue;
    if (!e.isLitBy(p, x + 0.5, y + 0.5)) continue;
    b.seenEmpty.set(tile, e.time);
  }
  // known props that should be visible but aren't → gone (an undisguised hider)
  for (const [id, k] of b.known) {
    if (seenNow.has(Math.round(k.y) * L.w + Math.round(k.x))) continue;
    if (e.isLitBy(p, k.x + 0.5, k.y + 0.5) && Math.hypot(k.x + 0.5 - p.x, k.y + 0.5 - p.y) < r - 0.5) b.known.delete(id);
  }
  for (const bc of v.beacons) if (bc[2] < 0.6) b.leads.push({ x: bc[0], y: bc[1], t: e.time, w: 1.4 });
  for (const rp of v.ripples) b.leads.push({ x: rp[0], y: rp[1], t: e.time - rp[2], w: 0.8 });
  for (const vc of v.voices ?? []) b.leads.push({ x: vc[0], y: vc[1], t: e.time, w: 0.6 + vc[2] });
  b.leads = b.leads.filter((l) => e.time - l.t < 8).slice(-40);
  const room = e.roomAt(p.x, p.y);
  if (room) b.visited.add(room.id);
}

function suspicion(e: Engine, b: Brain, id: string, diff: (typeof BOT_DIFFICULTY)["easy"]): number {
  const k = b.known.get(id)!;
  if (b.poked.has(id)) return -9;
  const room = e.roomAt(k.x + 0.5, k.y + 0.5);
  let s = 0;
  if (room && !fitsRoom(k.kind, room.type)) s += 0.6;
  if (room) {
    let same = 0;
    for (const o of b.known.values()) if (o.kind === k.kind && e.roomAt(o.x + 0.5, o.y + 0.5)?.id === room.id) same++;
    if (same > PROP_BY_ID[k.kind].maxPerRoom) s += 0.35;
  }
  if (k.fresh) s += 0.7;
  if (k.wobble) s += 1.0;
  for (const l of b.leads) {
    const d = Math.hypot(l.x - (k.x + 0.5), l.y - (k.y + 0.5));
    if (d < 1.6) s += l.w * (1 - d / 1.6) * Math.max(0, 1 - (e.time - l.t) / 8);
  }
  // imperfect judgement
  s += (hashNoise(id, e.round) - 0.5) * diff.mistake * 1.6;
  return s;
}

function hashNoise(id: string, salt: number): number {
  let h = salt * 2654435761;
  for (let i = 0; i < id.length; i++) h = Math.imul(h ^ id.charCodeAt(i), 16777619);
  return ((h >>> 0) % 1000) / 1000;
}

function decideSeeker(e: Engine, p: Player, b: Brain, diff: (typeof BOT_DIFFICULTY)["easy"], v: View) {
  // 1. visible undisguised hider → chase
  const body = v.players.find((q) => q.role === "hider" && q.id !== p.id);
  if (body) {
    if (b.target !== body.id) { b.target = body.id; b.targetSince = e.time; b.path = []; }
    return;
  }
  if (b.target && !b.known.has(b.target)) b.target = null;

  // 2. most suspicious known prop
  // get bolder as time runs out
  const urgency = 1 - Math.max(0, Math.min(1, e.phaseT / e.seekLength));
  let best: string | null = null, bs = BOT_SUSPECT - 0.2 * urgency;
  for (const id of b.known.keys()) {
    const s = suspicion(e, b, id, diff);
    const k = b.known.get(id)!;
    const d = Math.hypot(k.x + 0.5 - p.x, k.y + 0.5 - p.y);
    const adj = s - d * 0.03;
    if (adj > bs) { bs = adj; best = id; }
  }
  if (best && best !== b.target) { b.target = best; b.targetSince = e.time; b.path = []; return; }
  if (b.target) return;

  // 3. battery low → nearest visible battery
  if (v.you.battery < RULES.batterySeconds * 0.3 && v.batteries.length) {
    let bb: [number, number] | null = null, bd = Infinity;
    for (const bt of v.batteries) { const d = Math.hypot(bt[0] - p.x, bt[1] - p.y); if (d < bd) { bd = d; bb = bt; } }
    if (bb && bd < 12 && (!b.goal || Math.hypot(b.goal.x - bb[0], b.goal.y - bb[1]) > 0.3)) { pathTo(e, p, b, { x: bb[0], y: bb[1] }); return; }
  }

  // 4. Listen when there are no leads
  const freshLeads = b.leads.filter((l) => e.time - l.t < 4);
  if (!freshLeads.length && v.you.listenCd <= 0 && e.seekElapsed > 4) e.input(p.id, { t: "secondary" });

  // 5. investigate the freshest lead
  if (freshLeads.length && (!b.path.length || e.rng() < 0.1)) {
    const l = freshLeads.reduce((a, c) => (c.t * c.w > a.t * a.w ? c : a));
    if (Math.hypot(l.x - p.x, l.y - p.y) > 1.2) {
      const g = nearestWalkable(e, l.x, l.y);
      if (g && pathTo(e, p, b, g)) return;
    }
  }

  // 6. sweep rooms: nearest unvisited room
  if (!b.path.length) {
    if (b.sweepPoints.length) { pathTo(e, p, b, b.sweepPoints.shift()!); return; }
    const rooms = e.layout.rooms.filter((r) => !b.visited.has(r.id));
    if (!rooms.length) { b.visited.clear(); return; }
    let target = rooms[0], td = Infinity;
    for (const r of rooms) {
      const d = Math.hypot(r.x + r.w / 2 - p.x, r.y + r.h / 2 - p.y) + e.rng() * 3 * diff.mistake * 3;
      if (d < td) { td = d; target = r; }
    }
    const pts: Vec[] = [];
    const inset = (x: number, y: number) => nearestWalkable(e, x, y);
    const c1 = inset(target.x + 1.5, target.y + 1.5), c2 = inset(target.x + target.w - 1.5, target.y + target.h - 1.5);
    const c3 = inset(target.x + target.w / 2, target.y + target.h / 2);
    for (const c of [c3, e.rng() < 0.5 ? c1 : c2]) if (c) pts.push(c);
    b.sweepPoints = pts;
    b.visited.add(target.id);
    if (b.sweepPoints.length) pathTo(e, p, b, b.sweepPoints.shift()!);
  }
}

function nearestWalkable(e: Engine, x: number, y: number): Vec | null {
  const tx = Math.floor(x), ty = Math.floor(y);
  for (let r = 0; r <= 3; r++)
    for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
      if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;
      if (!isSolid(e.grid, tx + dx, ty + dy)) return { x: tx + dx + 0.5, y: ty + dy + 0.5 };
    }
  return null;
}

// ------------------------------------------------------------------ GHOST

function thinkGhost(e: Engine, p: Player, b: Brain, diff: (typeof BOT_DIFFICULTY)["easy"]) {
  if (p.caughtT > 0 || e.phase !== "seek") { move(e, p, 0, 0); return; }
  if (e.time >= b.nextThink) {
    b.nextThink = e.time + 0.5 + e.rng() * 0.5;
    const v = buildView(e, p.id, { bot: true });
    const hiders = v.players.filter((q) => q.role === "hider");
    const seeker = v.players.find((q) => q.role === "seeker");
    // a Saint with a revive left: go and stand next to them
    const saint = v.team?.find((t) => t[1] === "saint" && t[2] > 0);
    const sp = saint && hiders.find((h) => h.id === saint[0]);
    if (sp && e.rng() < 0.8) {
      b.goal = { x: sp.x + (e.rng() - 0.5), y: sp.y + (e.rng() - 0.5) };
    } else if (hiders.length) {
      // hover near a hider (a few tiles away)
      const h = hiders[Math.floor(e.rng() * hiders.length)];
      const a = e.rng() * Math.PI * 2;
      b.goal = { x: h.x + Math.cos(a) * 3.5, y: h.y + Math.sin(a) * 3.5 };
    }
    // BOO to misdirect when the seeker is close to a hider and the ghost is far from all hiders
    if (p.booLeft > 0 && seeker) {
      const danger = hiders.some((h) => Math.hypot(h.x - seeker.x, h.y - seeker.y) < 4);
      const farFromHiders = hiders.every((h) => Math.hypot(h.x - p.x, h.y - p.y) > 3);
      const nearSeeker = Math.hypot(seeker.x - p.x, seeker.y - p.y) < 8;
      if ((danger && farFromHiders && nearSeeker && e.rng() < 0.5 * (1 - diff.mistake)) || e.time > b.booAt) {
        e.input(p.id, { t: "secondary" });
      }
    }
  }
  if (b.goal) {
    const dx = b.goal.x - p.x, dy = b.goal.y - p.y;
    const d = Math.hypot(dx, dy);
    if (d < 0.3) move(e, p, 0, 0);
    else move(e, p, (dx / d) * 0.7, (dy / d) * 0.7);
  }
}
