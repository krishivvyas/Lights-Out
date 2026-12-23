/**
 * Per-player REDACTED snapshot builder (anti-cheat).
 * - A seeker never receives the identity of a disguised hider: disguised hiders are plain PropTuples, same format
 *   as real props, random ids, tile-snapped, no extra fields, and only props the seeker can currently perceive.
 * - A seeker never receives ghost positions or hidden (unlit, far) undisguised hiders.
 * - Bots get the exact same view (plus a fuzzed "voices" list = what a human would hear through the speakers).
 */
import type { Engine, Player } from "./engine";
import { RULES } from "./rules";
import { hasLineOfSight, wallsBetween } from "./grid";
import type { PlayerView, PropTuple, View, ViewEvent } from "./types";

const NEAR_SIGHT = 2.2;

export interface ViewOpts {
  bot?: boolean;
  /** admin "reveal all hiders" for the admin's own view */
  revealAll?: boolean;
}

/** Can seeker-side viewer `me` perceive point (x,y) right now? */
export function seekerCanSee(e: Engine, me: Player, x: number, y: number): boolean {
  if (e.phase !== "seek") return false;
  if (e.time - e.lastThunder < 0.4) return true;
  if (Math.hypot(x - me.x, y - me.y) <= NEAR_SIGHT && hasLineOfSight(e.grid, me, { x, y })) return true;
  return e.isLit(x, y);
}

export function buildView(e: Engine, id: string, opts: ViewOpts = {}): View {
  const me = e.players.get(id);
  if (!me) throw new Error("no such player " + id);
  const seekerView = me.role === "seeker" && !opts.revealAll && e.phase !== "roundEnd" && e.phase !== "matchEnd" && e.phase !== "lobby";
  const omniscient = me.role === "ghost" || me.role === "spectator" || opts.revealAll || e.phase === "roundEnd" || e.phase === "matchEnd";

  // ---------- players ----------
  const players: PlayerView[] = [];
  for (const p of e.players.values()) {
    const caughtAnim = p.caughtT > 0;
    let visible: boolean;
    let showDis = false;
    if (p === me) { visible = true; showDis = true; }
    else if (seekerView) {
      if (p.role === "seeker") visible = true;
      else if (caughtAnim) visible = true;
      else if (p.role === "hider" && !p.dis) visible = seekerCanSee(e, me, p.x, p.y);
      else visible = false; // disguised hiders, ghosts, spectators
    } else if (omniscient) {
      visible = p.role !== "spectator";
      showDis = true;
    } else {
      // living hider: sees seekers and hiders, not ghosts (unless being caught) — but a Saint who can still revive sees them
      visible = p.role === "seeker" || p.role === "hider" || caughtAnim || (p.role === "ghost" && me.cls === "saint" && me.uses > 0 && me.role === "hider");
      showDis = true;
    }
    if (!visible) continue;
    const pv: PlayerView = {
      id: p.id,
      x: round2(p.x),
      y: round2(p.y),
      dir: round2(p.dir),
      role: p.role,
    };
    if (p.moving) pv.moving = true;
    if (showDis && p.dis) { pv.dis = p.dis; pv.pid = p.propId; }
    if (caughtAnim) pv.caught = round2(p.caughtT);
    if (p.stunT > 0) pv.stun = round2(p.stunT);
    if (p.hopT > 0 && showDis) pv.hop = round2(p.hopT);
    const talk = talkLevel(e, me, p);
    if (talk > 0) pv.talk = talk;
    players.push(pv);
  }

  // ---------- props (real + disguised hiders, identical format) ----------
  const props: PropTuple[] = [];
  if (!(seekerView && e.phase !== "seek")) {
    for (const q of e.allPropLike()) {
      const cx = q.x + 0.5, cy = q.y + 0.5;
      if (seekerView && !seekerCanSee(e, me, cx, cy)) continue;
      let wobble = 0;
      if (q.owner && e.phase === "seek") {
        const o = q.owner;
        const active = o.mic >= RULES.micNoiseGate || o.hopT > 0 || o.undisT > 0;
        if (active && e.isLit(cx, cy)) wobble = 1;
      }
      props.push([q.id, q.kind, q.x, q.y, q.rot, wobble]);
    }
    props.sort((a, b) => (a[0] < b[0] ? -1 : 1));
  }

  const events = eventsFor(e, me, seekerView);

  // ---------- listen ripples (seeker only) ----------
  const ripples: [number, number, number][] = [];
  if (me.role === "seeker" && me.listenT > 0) {
    for (const n of e.noises) {
      const age = e.time - n.t;
      if (age > RULES.listenMemory) continue;
      const src = e.players.get(n.src);
      if (src && src.role === "seeker") continue;
      ripples.push([round2(n.x), round2(n.y), round2(age)]);
    }
  }

  // ---------- bot-only hearing (equivalent to the audio a human seeker hears) ----------
  let voices: [number, number, number][] | undefined;
  if (opts.bot && me.role === "seeker" && e.phase === "seek") {
    voices = [];
    for (const p of e.players.values()) {
      if (p.role !== "hider" || p.mic < RULES.micNoiseGate) continue;
      const g = e.voiceGain(p, me) * p.mic;
      if (g < 0.08) continue;
      const fuzz = 1.2 * (1 - Math.min(1, g));
      voices.push([round2(p.x + (e.rng() - 0.5) * 2 * fuzz), round2(p.y + (e.rng() - 0.5) * 2 * fuzz), round2(g)]);
    }
  }

  const next = me.role === "hider" && !me.dis && (e.phase === "hide" || e.phase === "seek") ? e.nextDisguise(me) : null;
  const frozen = e.phase === "reveal" || e.phase === "roundEnd" || e.phase === "lobby" || e.phase === "matchEnd" || (e.phase === "hide" && me.role === "seeker");

  return {
    tick: e.tick,
    phase: e.phase,
    timeLeft: round2(Math.max(0, e.phaseT)),
    round: e.round,
    totalRounds: e.totalRounds,
    modifier: e.modifier,
    hidersLeft: e.livingHiders().length,
    you: {
      id: me.id,
      role: me.role,
      x: round2(me.x),
      y: round2(me.y),
      dir: round2(me.dir),
      dis: me.dis,
      undisguising: round2(me.undisT),
      battery: round2(me.battery),
      hopCd: round2(me.hopCd),
      listenCd: round2(me.listenCd),
      listenT: round2(me.listenT),
      pokeCd: round2(me.pokeCd),
      stun: round2(me.stunT),
      booLeft: me.booLeft,
      loud: me.mic,
      heard: me.heard,
      noise: round2(Math.max(me.mic, me.noiseLvl)),
      radar: me.role === "seeker" && e.phase === "seek" ? round2(e.radarFor(me)) : 0,
      nextDis: next?.kind ?? null,
      nextDisFrom: next?.from ?? null,
      caught: round2(me.caughtT),
      frozen,
      flashRange: e.flashRange(me),
      cls: me.cls,
      uses: me.uses,
      powerCd: round2(me.powerCd),
      stamina: round2(me.stamina),
      sprinting: me.sprinting,
    },
    players,
    props,
    batteries: e.batteries.filter((b) => b.alive).map((b) => [round2(b.x), round2(b.y)]),
    ripples,
    voices,
    toys: e.toys.filter((t) => !seekerView || seekerCanSee(e, me, t.x, t.y)).map((t) => [t.x, t.y]),
    beacons: e.beacons.map((b) => [round2(b.x), round2(b.y), round2(e.time - b.t)]),
    // the team knows who can do what; seekers only find out when a power is used
    team: me.role === "seeker" && !omniscientEnd(e) ? undefined : [...e.players.values()].filter((p) => p.cls !== "normal").map((p) => [p.id, p.cls, p.uses]),
    ...(opts.bot ? undefined : voiceMix(e, me)),
    events,
    thunder: e.time - e.lastThunder < 5 ? round2(e.time - e.lastThunder) : -1,
    houseVersion: e.houseVersion,
  };
}

const omniscientEnd = (e: Engine) => e.phase === "roundEnd" || e.phase === "matchEnd" || e.phase === "lobby";

/** Events this viewer may receive this tick. */
export function eventsFor(e: Engine, me: Player, seekerView = me.role === "seeker"): ViewEvent[] {
  const id = me.id;
  const events: ViewEvent[] = [];
  for (const ev of e.events) {
    if (ev.only && ev.only !== id) continue;
    if (ev.ghostOnly && me.role !== "ghost" && me.role !== "spectator") continue;
    if (ev.noSeeker && me.role === "seeker") continue;
    if (ev.range !== undefined && ev.x !== undefined && ev.y !== undefined && me.role !== "spectator") {
      if (Math.hypot(ev.x - me.x, ev.y - me.y) > ev.range) continue;
    }
    const out: ViewEvent = { k: ev.k };
    if (ev.x !== undefined) { out.x = round2(ev.x); out.y = round2(ev.y!); }
    if (ev.text) out.text = ev.text;
    if (ev.e !== undefined) out.e = ev.e;
    if (ev.a && (ev.pub || !seekerView)) out.a = ev.a;
    events.push(out);
  }
  return events;
}

/** "walls" value for the seeker listening through the closet door */
export const CLOSET_MUFFLE = 9;

/** How loud the listener hears the speaker, by the rules (0 = not at all). */
function hears(e: Engine, listener: Player, speaker: Player): number {
  if (e.phase !== "hide" && e.phase !== "seek") return 1;
  const gone = (p: Player) => p.role === "ghost" || p.role === "spectator";
  if (gone(speaker)) return gone(listener) ? 1 : 0; // the living can't hear ghosts
  if (gone(listener)) return 0.4;
  if (e.phase === "hide" && listener.role === "seeker") return 0.5;
  return e.voiceGain(listener, speaker);
}

/** Voice volumes for the real people in the room (bots have no microphone). */
function voiceMix(e: Engine, me: Player): Pick<View, "voice" | "voiceTo"> {
  const voice: NonNullable<View["voice"]> = [], voiceTo: string[] = [];
  const playing = e.phase === "hide" || e.phase === "seek";
  for (const p of e.players.values()) {
    if (p === me || p.bot) continue;
    if (hears(e, p, me) > 0) voiceTo.push(p.id);
    const g = hears(e, me, p);
    if (g < 0.03) continue;
    const talking = e.time - p.voiceAt < 0.6;
    if (playing && me.role === "seeker" && !talking) continue;
    const near = playing && (me.role === "hider" || me.role === "seeker");
    const closet = near && e.phase === "hide" && me.role === "seeker";
    const walls = closet ? CLOSET_MUFFLE : near ? wallsBetween(e.grid, me, p, 4) : 0;
    const pan = near && !closet ? Math.round(Math.max(-0.75, Math.min(0.75, (p.x - me.x) / 6)) * 4) / 4 : 0;
    voice.push([p.id, Math.round(g * 20) / 20, walls, pan, talking ? 1 : 0]);
  }
  // the list would tell a seeker who is near, and everybody may hear the seeker anyway
  return { voice, voiceTo: playing && me.role === "seeker" ? "*" : voiceTo };
}

/** Talking level of p as heard by me (0 if I can't hear them). */
function talkLevel(e: Engine, me: Player, p: Player): number {
  if (p === me || p.mic < RULES.micNoiseGate) return 0;
  const meGhost = me.role === "ghost" || me.role === "spectator";
  const pGhost = p.role === "ghost";
  if (pGhost && !meGhost) return 0; // the living cannot hear ghosts
  if (e.phase !== "hide" && e.phase !== "seek") return round2(p.mic);
  if (pGhost && meGhost) return round2(p.mic);
  if (meGhost) return round2(p.mic * 0.4);
  const g = e.voiceGain(me, p);
  return g > 0.05 ? round2(p.mic * g) : 0;
}

function round2(v: number): number {
  return Math.round(v * 100) / 100;
}
