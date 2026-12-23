/**
 * Authoritative simulation (runs on the server AND in the browser as LocalEngine).
 * Clients only send inputs; everything else is decided here. Per-viewer redaction lives in views.ts.
 */
import { botLook, cleanLook } from "./cosmetics";
import { generateHouse, buildGrid, type HouseLayout, type HouseSecret } from "./housegen";
import { bodyOverlapsSolid, moveBody, wallsBetween, isSolid, type Grid, type Vec } from "./grid";
import { RULES, type Difficulty } from "./rules";
import { mulberry32, pick, shuffle, type Rng } from "./rng";
import { PROP_BY_ID, ROOM_NAMES, fitsRoom } from "./props";
import {
  DEFAULT_SETTINGS, MODIFIERS, MODIFIER_NAMES,
  type Award, type GameInput, type HiderClass, type MatchSettings, type Modifier, type Phase, type Role, type RoundSummary, type SoundKind,
} from "./types";

export interface MatchStats {
  catches: number;
  wrongPokes: number;
  fastestCatch: number;
  booHits: number;
  roundsHid: number;
  roundsSurvived: number;
  laughSeconds: number;
  longestProp: number;
  longestPropKind: string;
  listenCatches: number;
  propRoundsSurvived: Record<string, number>;
}

export interface Player {
  id: string;
  name: string;
  color: number;
  /** outfit code, see shared/cosmetics.ts */
  look: string;
  bot: boolean;
  difficulty: Difficulty;
  connected: boolean;
  admin: boolean;
  joinOrder: number;
  role: Role;
  x: number;
  y: number;
  dir: number;
  mx: number;
  my: number;
  moving: boolean;
  dis: string | null;
  propId: string;
  propRot: number;
  disSince: number;
  undisT: number;
  transformCd: number;
  hopCd: number;
  hopT: number;
  hopTo: Vec | null;
  battery: number;
  listenCd: number;
  listenT: number;
  lastListenAt: number;
  stunT: number;
  pokeCd: number;
  booLeft: number;
  caughtT: number;
  mic: number;
  heard: boolean;
  /** decaying noise level from voice + actions (see RULES.noise*) */
  noiseLvl: number;
  /** disguised: tile the prop is gliding back onto after moving */
  settleTo: Vec | null;
  lastScrape: number;
  /** sprint: held down, bar 0..1, really sprinting this tick, last pitter-patter */
  sprintHeld: boolean;
  stamina: number;
  sprinting: boolean;
  wasSprinting: boolean;
  lastPatter: number;
  lastTalkNoise: number;
  /** last time the microphone was above the noise gate */
  voiceAt: number;
  emoteCd: number;
  score: number;
  seekCount: number;
  /** dealt per match; its power only works while hiding */
  cls: HiderClass;
  uses: number;
  powerCd: number;
  stats: MatchStats;
  /** opaque per-bot brain state (bots.ts) */
  brain: unknown;
}

export interface RealProp { id: string; kind: string; x: number; y: number; rot: number }
export interface Noise { x: number; y: number; t: number; src: string; fake: boolean }
export interface Battery { x: number; y: number; alive: boolean }
/** a Taunter's squeaky toy: lands, squeaks a few times, then lies quiet until it's tidied away */
export interface Toy { id: string; owner: string; x: number; y: number; t: number; squeaks: number; fooled: boolean }

/** Event before per-viewer filtering. */
export interface EngineEvent {
  k: SoundKind | "feed" | "emote" | "caughtYou" | "stunned";
  x?: number;
  y?: number;
  /** hearing range in tiles (undefined = global) */
  range?: number;
  /** only this player receives it */
  only?: string;
  /** actor id */
  a?: string;
  /** actor id is public (e.g. catches) */
  pub?: boolean;
  /** never delivered to seekers */
  noSeeker?: boolean;
  /** only delivered to ghosts (and spectators) */
  ghostOnly?: boolean;
  text?: string;
  e?: number;
}

export interface EngineHooks {
  onRoundEnd?: (s: RoundSummary) => void;
  onMatchEnd?: (awards: Award[], final: { id: string; score: number }[]) => void;
  onHouse?: (layout: HouseLayout, version: number) => void;
  onPhase?: (phase: Phase) => void;
  /** bot brain, called each tick for bots (set by bots.ts) */
  botThink?: (e: Engine, p: Player, dt: number) => void;
  log?: (msg: string) => void;
}

const COLORS = 8;

export class Engine {
  settings: MatchSettings;
  rng: Rng;
  hooks: EngineHooks;
  players = new Map<string, Player>();
  private joinCounter = 0;

  phase: Phase = "lobby";
  phaseT = 0;
  round = 0;
  totalRounds = 0;
  modifier: Modifier = "none";
  forcedModifier: Modifier | null = null;
  forcedSeeker: string | null = null;
  time = 0;
  tick = 0;
  seekElapsed = 0;
  /** this round's seeking time (shorter with more seekers) */
  seekLength = 150;
  private survivalTicks = 0;
  private last30Sent = false;
  private roundWrongPokes = new Map<string, number>();

  layout!: HouseLayout;
  secret!: HouseSecret;
  grid!: Grid;
  houseVersion = 0;
  props: RealProp[] = [];
  batteries: Battery[] = [];
  noises: Noise[] = [];
  toys: Toy[] = [];
  beacons: { x: number; y: number; t: number }[] = [];
  boos: { ghost: string; x: number; y: number; t: number; credited: boolean }[] = [];
  events: EngineEvent[] = [];
  thunderNext = 0;
  lastThunder = -999;
  private usedIds = new Set<string>();
  catches: RoundSummary["catches"] = [];
  summaries: RoundSummary[] = [];
  matchId = "";
  awards: Award[] = [];
  finalScores: { id: string; score: number }[] = [];

  constructor(seed: number, settings: Partial<MatchSettings> = {}, hooks: EngineHooks = {}) {
    this.rng = mulberry32(seed);
    this.settings = { ...DEFAULT_SETTINGS, ...settings };
    this.hooks = hooks;
    // a house exists even in the lobby (so views always have one)
    this.buildHouse(4);
  }

  // ---------------------------------------------------------------- players

  addPlayer(id: string, name: string, opts: { bot?: boolean; difficulty?: Difficulty; color?: number; look?: string } = {}): Player {
    const used = new Set([...this.players.values()].map((p) => p.color));
    let color = opts.color ?? 0;
    if (opts.color === undefined || used.has(color)) for (let c = 0; c < COLORS; c++) if (!used.has(c)) { color = c; break; }
    const inRound = this.phase !== "lobby" && this.phase !== "matchEnd";
    const spawn = this.layout.hiderSpawns[this.players.size % this.layout.hiderSpawns.length];
    const p: Player = {
      id, name, color, look: opts.look ?? (opts.bot ? botLook(name) : cleanLook("")), bot: !!opts.bot, difficulty: opts.difficulty ?? this.settings.botDifficulty,
      connected: true, admin: false, joinOrder: this.joinCounter++,
      role: inRound ? "spectator" : "hider",
      x: spawn.x, y: spawn.y, dir: 0, mx: 0, my: 0, moving: false,
      dis: null, propId: "", propRot: 0, disSince: 0, undisT: 0, transformCd: 0, hopCd: 0, hopT: 0, hopTo: null,
      battery: RULES.batterySeconds, listenCd: 0, listenT: 0, lastListenAt: -99, stunT: 0, pokeCd: 0, booLeft: RULES.booPerRound, caughtT: 0, noiseLvl: 0, settleTo: null, lastScrape: -99,
      sprintHeld: false, stamina: 1, sprinting: false, wasSprinting: false, lastPatter: -99,
      mic: 0, heard: false, lastTalkNoise: -9, voiceAt: -9, emoteCd: 0, score: 0, seekCount: 0, cls: "normal", uses: 0, powerCd: 0, stats: emptyStats(), brain: null,
    };
    // late joiners don't get a free pass on seeking
    if (this.players.size) p.seekCount = Math.min(...[...this.players.values()].map((q) => q.seekCount));
    this.players.set(id, p);
    return p;
  }

  removePlayer(id: string) {
    if (!this.players.delete(id)) return;
    this.checkRoundOver();
  }

  /** A human takes over a bot seat (keeps role, position, score). */
  takeOverBot(botId: string, newId: string, name: string, opts: { color?: number; look?: string } = {}): Player | null {
    const b = this.players.get(botId);
    if (!b || !b.bot) return null;
    this.players.delete(botId);
    const p: Player = { ...b, id: newId, name, bot: false, brain: null, connected: true, look: opts.look ?? cleanLook(""), mx: 0, my: 0, mic: 0 };
    if (opts.color !== undefined && ![...this.players.values()].some((q) => q.color === opts.color)) p.color = opts.color;
    this.players.set(newId, p);
    return p;
  }

  setBot(id: string, bot: boolean) {
    const p = this.players.get(id);
    if (!p) return;
    p.bot = bot;
    p.brain = null;
    p.mx = p.my = 0;
    p.mic = 0;
  }

  bots(): Player[] { return [...this.players.values()].filter((p) => p.bot); }
  humans(): Player[] { return [...this.players.values()].filter((p) => !p.bot); }
  seekers(): Player[] { return [...this.players.values()].filter((p) => p.role === "seeker"); }
  livingHiders(): Player[] { return [...this.players.values()].filter((p) => p.role === "hider"); }

  // ---------------------------------------------------------------- match flow

  startMatch() {
    this.matchId = ((this.rng() * 2 ** 32) >>> 0).toString(36) + Date.now().toString(36);
    const humans = this.humans().length;
    this.totalRounds = this.settings.rounds > 0 ? this.settings.rounds : Math.max(3, Math.min(8, humans));
    this.round = 0;
    this.summaries = [];
    this.awards = [];
    this.finalScores = [];
    this.tieSalt = Math.floor(this.rng() * 1000003);
    for (const p of this.players.values()) {
      p.score = 0;
      p.seekCount = 0;
      p.stats = emptyStats();
    }
    this.dealClasses();
    this.beginRound();
  }

  /** One Teleporter and one Taunter every match, a Saint about half the time; everyone else hides the plain way. */
  private dealClasses() {
    const order = shuffle(this.rng, [...this.players.values()]);
    const deal: HiderClass[] = ["teleporter", "taunter"];
    if (this.rng() < RULES.saintChance) deal.push("saint");
    order.forEach((p, i) => { p.cls = deal[i] ?? "normal"; p.uses = usesOf(p.cls); p.powerCd = 0; });
  }

  /** Back to the lobby (Play Again keeps the room and bots). */
  toLobby() {
    for (const p of this.players.values()) { p.role = "hider"; p.dis = null; p.caughtT = 0; p.mx = p.my = 0; }
    this.setPhase("lobby", 0);
  }

  private buildHouse(hiders: number) {
    const seed = (this.rng() * 2 ** 32) >>> 0;
    const h = generateHouse(seed, {
      hiders: Math.max(1, hiders),
      decoyParty: this.modifier === "decoyParty",
      deadBatteries: this.modifier === "deadBatteries",
    });
    this.layout = h.layout;
    this.secret = h.secret;
    this.grid = buildGrid(this.layout);
    this.usedIds.clear();
    this.props = h.secret.props.map((p) => ({ id: this.newId(), kind: p.kind, x: p.x, y: p.y, rot: p.rot }));
    this.batteries = h.secret.batteries.map((b) => ({ x: b.x, y: b.y, alive: true }));
    this.houseVersion++;
    this.hooks.onHouse?.(this.layout, this.houseVersion);
  }

  /** Random per-round id: no ordering or naming tells. */
  newId(): string {
    for (;;) {
      const id = Math.floor(this.rng() * 36 ** 5).toString(36).padStart(5, "0");
      if (!this.usedIds.has(id)) { this.usedIds.add(id); return id; }
    }
  }

  private chooseSeekers(): Player[] {
    const all = [...this.players.values()];
    // the lobby setting (1..3), the Two Seekers twist, and always at least two people left to hide
    const want = Math.max(this.settings.seekers || 1, this.modifier === "twoSeekers" ? 2 : 1);
    const n = Math.max(1, Math.min(RULES.maxSeekers, want, all.length - 2));
    // least-seeked first; ties broken by a per-match shuffled order (fair, but not always the host)
    const sorted = all.slice().sort((a, b) => a.seekCount - b.seekCount || this.tieOrder(a) - this.tieOrder(b));
    const out: Player[] = [];
    if (this.forcedSeeker && this.players.has(this.forcedSeeker)) out.push(this.players.get(this.forcedSeeker)!);
    for (const p of sorted) if (out.length < n && !out.includes(p)) out.push(p);
    this.forcedSeeker = null;
    return out;
  }

  private tieSalt = 0;
  private tieOrder(p: Player): number {
    return ((p.joinOrder + 1) * 2654435761 + this.tieSalt) % 1000003;
  }

  /** Who seeks next round (used by the round-end screen). */
  peekNextSeeker(): Player | null {
    if (this.forcedSeeker && this.players.has(this.forcedSeeker)) return this.players.get(this.forcedSeeker)!;
    return [...this.players.values()].sort((a, b) => a.seekCount - b.seekCount || this.tieOrder(a) - this.tieOrder(b))[0] ?? null;
  }

  beginRound() {
    this.round++;
    const all = [...this.players.values()];
    this.modifier = "none";
    if (this.forcedModifier) this.modifier = this.forcedModifier;
    else if (this.settings.modifiers && this.round > 1 && this.rng() < 0.6) {
      const options = MODIFIERS.filter((m) => m !== "twoSeekers" || (all.length >= 6 && (this.settings.seekers || 1) < 2));
      this.modifier = pick(this.rng, options);
    }
    if (this.modifier === "twoSeekers" && all.length < 6) this.modifier = "none";
    this.forcedModifier = null;
    const seekers = this.chooseSeekers();
    this.buildHouse(all.length - seekers.length);
    const spawns = shuffle(this.rng, this.layout.hiderSpawns.slice());
    let si = 0;
    for (const p of all) {
      const isSeeker = seekers.includes(p);
      p.role = isSeeker ? "seeker" : "hider";
      if (isSeeker) {
        p.seekCount++;
        p.x = this.layout.closet.x + 0.5;
        p.y = this.layout.closet.y + 0.5;
        p.dir = Math.atan2(this.layout.closet.ny, this.layout.closet.nx);
      } else {
        const s = spawns[si++ % spawns.length];
        p.x = s.x; p.y = s.y; p.dir = Math.PI / 2;
        p.stats.roundsHid++;
      }
      p.mx = p.my = 0; p.moving = false;
      p.dis = null; p.undisT = 0; p.transformCd = 0; p.hopCd = 0; p.hopT = 0; p.hopTo = null; p.noiseLvl = 0; p.settleTo = null;
      p.stamina = 1; p.sprinting = false; p.wasSprinting = false;
      p.battery = this.modifier === "deadBatteries" ? RULES.batterySeconds / 2 : RULES.batterySeconds;
      p.listenCd = 0; p.listenT = 0; p.lastListenAt = -99; p.stunT = 0; p.pokeCd = 0; p.booLeft = RULES.booPerRound; p.caughtT = 0;
      p.heard = false; p.brain = null; p.powerCd = 0;
    }
    this.noises = [];
    this.toys = [];
    this.beacons = [];
    this.boos = [];
    this.catches = [];
    this.roundWrongPokes.clear();
    this.seekElapsed = 0;
    this.survivalTicks = 0;
    this.last30Sent = false;
    this.lastThunder = -999;
    this.thunderNext = 15 + this.rng() * 10;
    this.setPhase("reveal", RULES.roleRevealTime);
    this.emit({ k: "roundStart" });
  }

  private setPhase(phase: Phase, t: number) {
    this.phase = phase;
    this.phaseT = t;
    this.hooks.onPhase?.(phase);
  }

  private endRound(seekerWon: boolean) {
    const seekers = this.seekers();
    const survivors = this.livingHiders();
    for (const h of survivors) {
      h.score += RULES.scoreSurviveRound;
      h.stats.roundsSurvived++;
      if (h.dis) h.stats.propRoundsSurvived[h.dis] = (h.stats.propRoundsSurvived[h.dis] ?? 0) + 1;
      this.closeDisguiseStat(h);
    }
    if (seekerWon) for (const s of seekers) s.score += RULES.scoreCleanSweep;
    const summary: RoundSummary = {
      round: this.round,
      seekerIds: seekers.map((s) => s.id),
      seekerWon,
      catches: this.catches.slice(),
      survivors: survivors.map((h) => ({ id: h.id, prop: h.dis })),
      funny: this.funnyMoment(survivors, seekers),
      nextSeeker: this.round < this.totalRounds ? this.peekNextSeeker()?.id ?? null : null,
    };
    this.summaries.push(summary);
    for (const p of this.players.values()) { p.mx = p.my = 0; p.mic = 0; p.heard = false; }
    this.setPhase("roundEnd", RULES.roundEndTime);
    this.hooks.onRoundEnd?.(summary);
  }

  private funnyMoment(survivors: Player[], seekers: Player[]): string {
    const opts: string[] = [];
    for (const h of survivors) {
      if (!h.dis) continue;
      const room = this.roomAt(h.x, h.y);
      if (room && !fitsRoom(h.dis, room.type)) opts.push(`${h.name} survived as a ${PROP_BY_ID[h.dis].name} in the ${ROOM_NAMES[room.type]} 🤭`);
    }
    for (const s of seekers) {
      const wrong = this.roundWrongPokes.get(s.id) ?? 0;
      if (wrong >= 3) opts.push(`${s.name} bonked ${wrong} innocent props 🤕`);
    }
    if (this.catches.length) {
      const c = this.catches.reduce((a, b) => (a.t < b.t ? a : b));
      const hn = this.players.get(c.hider)?.name ?? "someone";
      if (c.t < 20) opts.push(`${hn} lasted only ${Math.round(c.t)} seconds 😅`);
    }
    const boo = this.boos.find((b) => b.credited);
    if (boo) opts.push(`👻 ${this.players.get(boo.ghost)?.name ?? "A ghost"} fooled the seeker with a BOO!`);
    if (!opts.length) {
      if (survivors.length) opts.push(`${survivors.map((s) => s.name).join(", ")} stayed perfectly still 🤫`);
      else opts.push(`Nobody could hide from ${seekers.map((s) => s.name).join(" & ") || "the dark"} 🔦`);
    }
    return pick(this.rng, opts);
  }

  private endMatch() {
    this.awards = computeAwards([...this.players.values()]);
    this.finalScores = [...this.players.values()].map((p) => ({ id: p.id, score: p.score })).sort((a, b) => b.score - a.score);
    this.setPhase("matchEnd", 0);
    this.hooks.onMatchEnd?.(this.awards, this.finalScores);
  }

  private checkRoundOver() {
    if (this.phase !== "seek" && this.phase !== "hide") return;
    if (this.seekers().length === 0 || this.livingHiders().length === 0) {
      // wait until caught animations have played
      if ([...this.players.values()].some((p) => p.caughtT > 0)) return;
      this.endRound(this.livingHiders().length === 0 && this.seekers().length > 0);
    }
  }

  // ---------------------------------------------------------------- inputs

  input(id: string, m: GameInput) {
    const p = this.players.get(id);
    if (!p) return;
    switch (m.t) {
      case "move": {
        let { x, y } = m;
        const len = Math.hypot(x, y);
        if (!Number.isFinite(len)) return;
        if (len > 1) { x /= len; y /= len; }
        p.mx = x; p.my = y;
        p.sprintHeld = m.s === 1;
        if ((x !== 0 || y !== 0) && p.stunT <= 0 && p.caughtT <= 0) p.dir = Math.atan2(y, x);
        break;
      }
      case "action":
        if (p.role === "hider") this.transform(p);
        else if (p.role === "seeker") this.poke(p);
        break;
      case "secondary":
        if (p.role === "hider") this.hop(p);
        else if (p.role === "seeker") this.listen(p);
        else if (p.role === "ghost") this.boo(p);
        break;
      case "power":
        this.power(p, m.x, m.y);
        break;
      case "emote":
        if (p.emoteCd > 0 || p.role === "spectator") return;
        p.emoteCd = 1.5;
        if (p.role === "ghost") this.emit({ k: "emote", e: m.e, a: p.id, pub: true, ghostOnly: true });
        else if (p.role === "hider") this.emit({ k: "emote", e: m.e, a: p.id, pub: true, noSeeker: true });
        else this.emit({ k: "emote", e: m.e, a: p.id, pub: true });
        break;
      case "mic":
        p.mic = p.role === "spectator" ? 0 : m.v;
        if (m.v >= RULES.micNoiseGate) p.voiceAt = this.time;
        break;
    }
  }

  emit(e: EngineEvent) {
    this.events.push(e);
  }

  /** Call after this tick's views were built. */
  flushEvents() {
    this.events = [];
  }

  private canAct(p: Player): boolean {
    if (p.caughtT > 0) return false;
    if (this.phase === "seek") return true;
    if (this.phase === "hide") return p.role !== "seeker";
    return false;
  }

  roomAt(x: number, y: number) {
    const tx = Math.floor(x), ty = Math.floor(y);
    if (tx < 0 || ty < 0 || tx >= this.layout.w || ty >= this.layout.h) return null;
    const r = this.layout.roomOf[ty * this.layout.w + tx];
    return r >= 0 ? this.layout.rooms[r] : null;
  }

  /** Every prop-like thing (real props + disguised hiders), tile coordinates. */
  allPropLike(): { id: string; kind: string; x: number; y: number; rot: number; owner: Player | null }[] {
    const out: { id: string; kind: string; x: number; y: number; rot: number; owner: Player | null }[] =
      this.props.map((p) => ({ id: p.id, kind: p.kind, x: p.x, y: p.y, rot: p.rot, owner: null }));
    for (const h of this.players.values()) if (h.role === "hider" && h.dis) {
      const t = h.hopTo ?? h;
      out.push({ id: h.propId, kind: h.dis, x: Math.round((t.x - 0.5) * 100) / 100, y: Math.round((t.y - 0.5) * 100) / 100, rot: h.propRot, owner: h });
    }
    return out;
  }

  tileOccupied(tx: number, ty: number, except?: Player): boolean {
    if (isSolid(this.grid, tx, ty)) return true;
    for (const p of this.props) if (p.x === tx && p.y === ty) return true;
    for (const h of this.players.values()) {
      if (h === except || h.role !== "hider" || !h.dis) continue;
      const t = h.hopTo ?? h;
      if (Math.floor(t.x) === tx && Math.floor(t.y) === ty) return true;
    }
    for (const b of this.batteries) if (b.alive && Math.floor(b.x) === tx && Math.floor(b.y) === ty) return true;
    const c = this.layout.closet;
    if (c.x === tx && c.y === ty) return true;
    for (const d of this.layout.doors) if (d.x === tx && d.y === ty) return true;
    return false;
  }

  /** Which prop a hider would copy right now (nearest prop in the same room, else nearest anywhere). */
  nextDisguise(p: Player): { kind: string; from: string } | null {
    const room = this.roomAt(p.x, p.y);
    let best: { kind: string; from: string } | null = null;
    let bestD = Infinity;
    let bestAny: { kind: string; from: string } | null = null;
    let bestAnyD = Infinity;
    for (const q of this.allPropLike()) {
      if (q.owner === p) continue;
      const d = Math.hypot(q.x + 0.5 - p.x, q.y + 0.5 - p.y);
      const r = this.roomAt(q.x + 0.5, q.y + 0.5);
      if (room && r && r.id === room.id && d < bestD) { bestD = d; best = { kind: q.kind, from: q.id }; }
      if (d < bestAnyD) { bestAnyD = d; bestAny = { kind: q.kind, from: q.id }; }
    }
    return best ?? bestAny;
  }

  /** Free tile for a disguise near the player, or null. */
  disguiseSpot(p: Player): Vec | null {
    const tx0 = Math.floor(p.x), ty0 = Math.floor(p.y);
    const cands: Vec[] = [{ x: tx0, y: ty0 }];
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, 1], [1, -1], [-1, -1]]) cands.push({ x: tx0 + dx, y: ty0 + dy });
    cands.sort((a, b) => Math.hypot(a.x + 0.5 - p.x, a.y + 0.5 - p.y) - Math.hypot(b.x + 0.5 - p.x, b.y + 0.5 - p.y));
    for (const c of cands) {
      if (this.tileOccupied(c.x, c.y, p)) continue;
      if (wallsBetween(this.grid, p, { x: c.x + 0.5, y: c.y + 0.5 }) > 0) continue;
      return c;
    }
    return null;
  }

  private transform(p: Player) {
    if (!this.canAct(p) || p.transformCd > 0 || p.hopT > 0) return;
    if (p.dis) {
      if (p.undisT > 0) return;
      p.undisT = RULES.undisguiseTime;
      return;
    }
    const next = this.nextDisguise(p);
    const spot = next ? this.disguiseSpot(p) : null;
    if (!next || !spot) { this.emit({ k: "denied", only: p.id }); return; }
    p.x = spot.x + 0.5;
    p.y = spot.y + 0.5;
    p.dis = next.kind;
    p.propId = this.newId();
    p.propRot = Math.floor(this.rng() * 4);
    p.disSince = this.time;
    p.transformCd = RULES.transformCooldown;
    p.mx = p.my = 0;
    p.settleTo = null;
    this.bumpNoise(p, RULES.noisePoof);
    this.noise(p.x, p.y, p.id, false);
    this.emit({ k: "poof", x: p.x, y: p.y, range: RULES.poofHearRange, a: p.id });
  }

  /** The tile a hop would land on (or null if blocked). */
  hopTarget(p: Player): Vec | null {
    const a = p.dir;
    const c = Math.cos(a), s = Math.sin(a);
    const [sx, sy] = Math.abs(c) >= Math.abs(s) ? [Math.sign(c) || 1, 0] : [0, Math.sign(s) || 1];
    const tx = Math.floor(p.x) + sx, ty = Math.floor(p.y) + sy;
    if (this.tileOccupied(tx, ty, p) || wallsBetween(this.grid, p, { x: tx + 0.5, y: ty + 0.5 }) > 0) return null;
    return { x: tx, y: ty };
  }

  private hop(p: Player) {
    if (!this.canAct(p) || !p.dis || p.hopCd > 0 || p.hopT > 0 || p.undisT > 0) return;
    // hop from the tile you're on (snap first if you were creeping between tiles)
    p.x = Math.floor(p.x) + 0.5;
    p.y = Math.floor(p.y) + 0.5;
    const t = this.hopTarget(p);
    if (!t) { this.emit({ k: "denied", only: p.id }); return; }
    p.hopTo = { x: t.x + 0.5, y: t.y + 0.5 };
    p.hopT = RULES.hopDuration;
    p.hopCd = RULES.hopCooldown;
    p.settleTo = null;
    this.bumpNoise(p, RULES.noiseHop);
    this.noise(p.hopTo.x, p.hopTo.y, p.id, false);
    this.emit({ k: "hop", x: p.hopTo.x, y: p.hopTo.y, range: RULES.hopHearRange, a: p.id });
  }

  /** What a poke would hit right now. */
  pokeTarget(s: Player): { hider: Player | null; prop: RealProp | null } | null {
    let best: { score: number; hider: Player | null; prop: RealProp | null } | null = null;
    const consider = (x: number, y: number, hider: Player | null, prop: RealProp | null) => {
      const dx = x - s.x, dy = y - s.y;
      const d = Math.hypot(dx, dy);
      if (d > RULES.pokeRange + 0.25) return;
      let ang = Math.abs(Math.atan2(dy, dx) - s.dir);
      if (ang > Math.PI) ang = 2 * Math.PI - ang;
      if (d > 0.55 && ang > (75 * Math.PI) / 180) return;
      if (wallsBetween(this.grid, s, { x, y }) > 0) return;
      const score = d + ang * 0.3;
      if (!best || score < best.score) best = { score, hider, prop };
    };
    for (const p of this.props) consider(p.x + 0.5, p.y + 0.5, null, p);
    for (const h of this.players.values()) {
      if (h.role !== "hider" || h.caughtT > 0) continue;
      const t = h.dis ? h.hopTo ?? h : h;
      consider(t.x, t.y, h, null);
    }
    for (const t of this.toys) consider(t.x, t.y, null, null);
    return best;
  }

  private poke(s: Player) {
    if (!this.canAct(s) || s.stunT > 0 || s.pokeCd > 0) return;
    s.pokeCd = RULES.pokeCooldown;
    const b = this.pokeTarget(s);
    if (!b) { this.emit({ k: "whiff", x: s.x, y: s.y, range: 3, a: s.id, pub: true }); return; }
    if (b.hider) { this.catchHider(b.hider, s); return; }
    if (!b.prop) {
      // a squeaky toy: it pops, no harm done
      const toy = this.toys.reduce<Toy | null>((a, t) => (!a || Math.hypot(t.x - s.x, t.y - s.y) < Math.hypot(a.x - s.x, a.y - s.y) ? t : a), null);
      if (toy) { this.toys = this.toys.filter((t) => t !== toy); this.emit({ k: "whiff", x: toy.x, y: toy.y, range: 3, a: s.id, pub: true }); }
      return;
    }
    const prop = b.prop;
    s.stunT = RULES.wrongPokeStun;
    s.mx = s.my = 0;
    s.stats.wrongPokes++;
    this.roundWrongPokes.set(s.id, (this.roundWrongPokes.get(s.id) ?? 0) + 1);
    this.emit({ k: "bonk", x: prop.x + 0.5, y: prop.y + 0.5, range: 6, a: s.id, pub: true });
    this.emit({ k: "stunned", only: s.id });
    // BOO credit: a ghost's fake noise near this prop, recently
    for (const boo of this.boos) {
      if (boo.credited || this.time - boo.t > RULES.booCreditWindow) continue;
      if (Math.hypot(boo.x - (prop.x + 0.5), boo.y - (prop.y + 0.5)) > 3.5) continue;
      boo.credited = true;
      const g = this.players.get(boo.ghost);
      if (g) { g.score += RULES.scoreBooFake; g.stats.booHits++; }
      break;
    }
    // the Taunter fooled them too
    for (const t of this.toys) {
      if (t.fooled || Math.hypot(t.x - (prop.x + 0.5), t.y - (prop.y + 0.5)) > 3.5) continue;
      t.fooled = true;
      const o = this.players.get(t.owner);
      if (o) o.score += RULES.scoreToyFool;
      break;
    }
  }

  catchHider(h: Player, s: Player) {
    const t = this.seekElapsed;
    this.closeDisguiseStat(h);
    const prop = h.dis;
    if (h.hopTo) { h.x = h.hopTo.x; h.y = h.hopTo.y; h.hopTo = null; h.hopT = 0; }
    h.role = "ghost";
    h.caughtT = 1.6;
    h.dis = null;
    h.undisT = 0;
    h.mx = h.my = 0;
    h.mic = 0;
    h.booLeft = RULES.booPerRound;
    s.score += RULES.scoreCatch;
    if (t <= RULES.speedBonusWindow) s.score += RULES.scoreSpeedBonus;
    s.stats.catches++;
    if (this.time - s.lastListenAt < 8) s.stats.listenCatches++;
    if (t < s.stats.fastestCatch) s.stats.fastestCatch = t;
    this.catches.push({ seeker: s.id, hider: h.id, prop, t });
    const what = prop ? `the ${PROP_BY_ID[prop].name} (${h.name})` : h.name;
    this.emit({ k: "catch", x: h.x, y: h.y, a: s.id, pub: true });
    this.emit({ k: "feed", text: `🔦 ${s.name} found ${what}!`, a: h.id, pub: true });
    this.emit({ k: "caughtYou", only: h.id });
    const saint = [...this.players.values()].find((q) => q.cls === "saint" && q.role === "hider" && q.uses > 0);
    if (saint) this.emit({ k: "feed", text: `😇 ${saint.name} is the Saint: float over to them and they can bring you back!`, only: h.id });
  }

  private closeDisguiseStat(h: Player) {
    if (!h.dis) return;
    const dur = this.time - h.disSince;
    if (dur > h.stats.longestProp) { h.stats.longestProp = dur; h.stats.longestPropKind = h.dis; }
  }

  private listen(s: Player) {
    if (this.phase !== "seek" || s.listenCd > 0 || s.caughtT > 0) return;
    s.listenCd = RULES.listenCooldown;
    s.listenT = RULES.listenDuration;
    s.lastListenAt = this.time;
    this.emit({ k: "listen", only: s.id });
  }

  private boo(g: Player) {
    if (this.phase !== "seek" || g.booLeft <= 0 || g.caughtT > 0) return;
    g.booLeft--;
    this.noise(g.x, g.y, g.id, true);
    this.boos.push({ ghost: g.id, x: g.x, y: g.y, t: this.time, credited: false });
    const kind = pick(this.rng, ["boo_thump", "boo_giggle", "boo_pan"] as const);
    this.emit({ k: kind, x: g.x, y: g.y, range: 9 });
  }

  // ---------------------------------------------------------------- class powers

  private power(p: Player, x?: number, y?: number) {
    if (p.role !== "hider" || this.phase !== "seek" || !this.canAct(p) || p.uses <= 0 || p.powerCd > 0 || p.hopT > 0 || p.undisT > 0) return;
    let ok = false;
    if (p.cls === "teleporter") ok = x !== undefined && y !== undefined && this.teleport(p, x, y);
    else if (p.cls === "taunter") ok = this.throwToy(p);
    else if (p.cls === "saint") ok = this.revive(p);
    if (!ok) { this.emit({ k: "denied", only: p.id }); return; }
    p.uses--;
    p.powerCd = RULES.powerCooldown;
  }

  /** A walkable spot inside the house near (x, y), or null. */
  teleportSpot(x: number, y: number): Vec | null {
    const r = this.bodyRadius();
    const tx0 = Math.floor(x), ty0 = Math.floor(y);
    let best: Vec | null = null, bd = Infinity;
    for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) {
      const tx = tx0 + dx, ty = ty0 + dy;
      const c = { x: tx + 0.5, y: ty + 0.5 };
      const d = Math.hypot(c.x - x, c.y - y);
      if (d >= bd || !this.roomAt(c.x, c.y) || bodyOverlapsSolid(this.grid, c, r)) continue;
      if (this.layout.closet.x === tx && this.layout.closet.y === ty) continue;
      bd = d; best = c;
    }
    return best;
  }

  /** Once a match: vanish and land anywhere in the house — but a light shows the seekers where. */
  private teleport(p: Player, x: number, y: number): boolean {
    const to = this.teleportSpot(x, y);
    if (!to) return false;
    if (p.dis) { this.closeDisguiseStat(p); p.dis = null; p.settleTo = null; }
    this.emit({ k: "teleport", x: p.x, y: p.y, range: RULES.poofHearRange, a: p.id });
    p.x = to.x; p.y = to.y;
    p.mx = p.my = 0;
    p.transformCd = RULES.transformCooldown;
    this.beacons.push({ x: to.x, y: to.y, t: this.time });
    this.noise(to.x, to.y, p.id, false);
    this.emit({ k: "teleport", x: to.x, y: to.y, a: p.id, e: 1 }); // e: 1 = the landing
    this.emit({ k: "feed", text: "✨ Someone teleported! Their landing spot is lit up.", pub: true });
    return true;
  }

  /** Throw a squeaky toy a few steps ahead; it squeaks to lure the seekers away. */
  private throwToy(p: Player): boolean {
    const r = 0.2;
    let land: Vec = { x: p.x, y: p.y };
    for (let d = 0.25; d <= RULES.toyThrow; d += 0.25) {
      const c = { x: p.x + Math.cos(p.dir) * d, y: p.y + Math.sin(p.dir) * d };
      if (bodyOverlapsSolid(this.grid, c, r) || wallsBetween(this.grid, p, c, 1) > 0) break;
      land = c;
    }
    this.toys.push({ id: this.newId(), owner: p.id, x: round2(land.x), y: round2(land.y), t: this.time, squeaks: 0, fooled: false });
    return true;
  }

  /** Bring one nearby ghost back into the game as a hider. */
  private revive(s: Player): boolean {
    let g: Player | null = null, bd: number = RULES.reviveRange;
    for (const q of this.players.values()) {
      if (q.role !== "ghost" || q.caughtT > 0) continue;
      const d = Math.hypot(q.x - s.x, q.y - s.y);
      if (d <= bd) { bd = d; g = q; }
    }
    if (!g) return false;
    const spot = this.teleportSpot(s.x, s.y) ?? { x: s.x, y: s.y };
    g.role = "hider";
    g.x = spot.x; g.y = spot.y;
    g.dis = null; g.undisT = 0; g.caughtT = 0; g.mx = g.my = 0; g.brain = null;
    g.transformCd = 0; g.hopCd = 0; g.noiseLvl = 0; g.settleTo = null;
    s.score += RULES.scoreRevive;
    this.noise(g.x, g.y, g.id, false);
    this.emit({ k: "revive", x: g.x, y: g.y, range: 7, a: s.id });
    this.emit({ k: "feed", text: `😇 ${g.name} is back in the game!`, pub: true });
    return true;
  }

  private stepToys() {
    for (const t of this.toys) {
      const age = this.time - t.t;
      while (t.squeaks < RULES.toySqueaks.length && age >= RULES.toySqueaks[t.squeaks]) {
        t.squeaks++;
        this.noise(t.x, t.y, t.owner, true);
        this.emit({ k: "toy", x: t.x, y: t.y, range: RULES.toyHearRange });
      }
    }
    this.toys = this.toys.filter((t) => this.time - t.t < RULES.toyLife);
  }

  noise(x: number, y: number, src: string, fake: boolean) {
    this.noises.push({ x, y, t: this.time, src, fake });
  }

  bumpNoise(p: Player, level: number) {
    p.noiseLvl = Math.max(p.noiseLvl, level);
  }

  /** Can a body slide in a straight line a→b without touching anything solid? */
  private glideClear(a: Vec, b: Vec): boolean {
    const r = this.bodyRadius();
    const n = Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) / 0.03));
    for (let i = 1; i <= n; i++) {
      const t = i / n;
      if (bodyOverlapsSolid(this.grid, { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t }, r)) return false;
    }
    return true;
  }

  /** Nearest free tile a disguised hider can glide onto (its own tile if free). */
  settleSpot(p: Player): Vec | null {
    const tx0 = Math.floor(p.x), ty0 = Math.floor(p.y);
    let best: Vec | null = null;
    let bestD = Infinity;
    for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) {
      const tx = tx0 + dx, ty = ty0 + dy;
      const c = { x: tx + 0.5, y: ty + 0.5 };
      const d = Math.hypot(c.x - p.x, c.y - p.y);
      if (d >= bestD || this.tileOccupied(tx, ty, p) || !this.glideClear(p, c)) continue;
      bestD = d;
      best = c;
    }
    return best;
  }

  /** Seeker noise radar: total noise reaching this seeker, 0..1, with no direction. */
  radarFor(s: Player): number {
    let sum = 0;
    for (const h of this.players.values()) {
      if (h.role !== "hider" || h.caughtT > 0 || h.noiseLvl < 0.02) continue;
      sum += this.voiceGain(h, s) * h.noiseLvl;
    }
    for (const n of this.noises) {
      if (!n.fake || this.time - n.t > 1) continue;
      sum += this.voiceGain(n, s) * 0.6 * (1 - (this.time - n.t));
    }
    return Math.min(1, sum * RULES.radarGain);
  }

  // ---------------------------------------------------------------- admin

  admin(id: string, cmd: string, arg?: string): string {
    const p = this.players.get(id);
    this.hooks.log?.(`[admin] ${p?.name ?? id}: ${cmd} ${arg ?? ""}`);
    switch (cmd) {
      case "skip": this.phaseT = 0.01; return "phase skipped";
      case "plus30": this.phaseT += 30; return "+30 s";
      case "minus30": this.phaseT = Math.max(0.5, this.phaseT - 30); return "-30 s";
      case "forceSeeker": this.forcedSeeker = id; return "you'll seek next round";
      case "battery": if (p) p.battery = RULES.batterySeconds; return "battery refilled";
      case "modifier": {
        const m = (MODIFIERS as string[]).includes(arg ?? "") ? (arg as Modifier) : pick(this.rng, MODIFIERS);
        this.forcedModifier = m;
        return `next round: ${MODIFIER_NAMES[m]}`;
      }
      case "endRound":
        if (this.phase === "seek" || this.phase === "hide" || this.phase === "reveal") this.endRound(this.livingHiders().length === 0);
        return "round ended";
      default: return "unknown command";
    }
  }

  // ---------------------------------------------------------------- simulation

  flashRange(s: Player): number {
    return s.battery > 0 ? RULES.flashlightRange : RULES.flashlightDeadRange;
  }

  /** Is (x,y) inside seeker s's flashlight cone with line of sight? */
  isLitBy(s: Player, x: number, y: number): boolean {
    if (this.phase !== "seek" || s.role !== "seeker") return false;
    const dx = x - s.x, dy = y - s.y;
    const d = Math.hypot(dx, dy);
    if (d > this.flashRange(s)) return false;
    if (d > 0.4) {
      let ang = Math.abs(Math.atan2(dy, dx) - s.dir);
      if (ang > Math.PI) ang = 2 * Math.PI - ang;
      if (ang > (RULES.flashlightAngleDeg / 2) * (Math.PI / 180)) return false;
    }
    return wallsBetween(this.grid, s, { x, y }, 1) === 0;
  }

  isLit(x: number, y: number): boolean {
    for (const s of this.seekers()) if (this.isLitBy(s, x, y)) return true;
    return false;
  }

  voiceRange(): number {
    return this.modifier === "whisperNight" ? RULES.whisperVoiceRange : RULES.voiceRange;
  }

  /** Voice gain 0..1 between two points (distance falloff × wall loss). */
  voiceGain(a: Vec, b: Vec): number {
    const range = this.voiceRange();
    const d = Math.hypot(a.x - b.x, a.y - b.y);
    if (d >= range) return 0;
    const fall = d <= RULES.voiceFullRange ? 1 : 1 - (d - RULES.voiceFullRange) / (range - RULES.voiceFullRange);
    const walls = wallsBetween(this.grid, a, b, 4);
    return fall * Math.pow(1 - RULES.wallVoiceLoss, walls);
  }

  bodyRadius(): number {
    return this.modifier === "tiny" ? 0.18 : RULES.bodyRadius;
  }

  step(dt: number) {
    this.tick++;
    this.time += dt;
    if (this.phase === "lobby" || this.phase === "matchEnd") return;

    this.phaseT -= dt;
    if (this.phase === "seek") this.seekElapsed += dt;

    const r = this.bodyRadius();
    for (const p of this.players.values()) {
      p.transformCd = Math.max(0, p.transformCd - dt);
      p.hopCd = Math.max(0, p.hopCd - dt);
      p.pokeCd = Math.max(0, p.pokeCd - dt);
      p.emoteCd = Math.max(0, p.emoteCd - dt);
      p.powerCd = Math.max(0, p.powerCd - dt);
      if (this.phase === "seek") p.listenCd = Math.max(0, p.listenCd - dt);
      p.listenT = Math.max(0, p.listenT - dt);
      if (p.stunT > 0) p.stunT = Math.max(0, p.stunT - dt);
      if (p.caughtT > 0) p.caughtT = Math.max(0, p.caughtT - dt);
      if (p.undisT > 0) {
        p.undisT -= dt;
        if (p.undisT <= 0) {
          p.undisT = 0;
          this.closeDisguiseStat(p);
          p.dis = null;
          p.transformCd = RULES.transformCooldown;
          this.bumpNoise(p, RULES.noisePoof);
          this.noise(p.x, p.y, p.id, false);
          this.emit({ k: "unpoof", x: p.x, y: p.y, range: RULES.poofHearRange, a: p.id });
        }
      }
      if (p.hopT > 0) {
        p.hopT -= dt;
        if (p.hopT <= 0 && p.hopTo) { p.x = p.hopTo.x; p.y = p.hopTo.y; p.hopTo = null; p.hopT = 0; }
      }

      // facing follows input (also while disguised, to aim hops)
      const frozen = this.phase === "reveal" || this.phase === "roundEnd" || (this.phase === "hide" && p.role === "seeker");
      if (!frozen && p.stunT <= 0 && (p.mx !== 0 || p.my !== 0)) p.dir = Math.atan2(p.my, p.mx);

      p.noiseLvl = Math.max(p.mic, p.noiseLvl - RULES.noiseDecay * dt);
      p.moving = false;
      p.sprinting = false;
      if (frozen || p.caughtT > 0 || p.stunT > 0 || p.role === "spectator") continue;
      if (p.role === "hider" && p.dis) { this.stepProp(p, dt, r); continue; }
      if (p.mx === 0 && p.my === 0) continue;
      if (p.role === "ghost") {
        p.x = Math.max(0.5, Math.min(this.layout.w - 0.5, p.x + p.mx * RULES.ghostSpeed * dt));
        p.y = Math.max(0.5, Math.min(this.layout.h - 0.5, p.y + p.my * RULES.ghostSpeed * dt));
        p.moving = true;
        continue;
      }
      const sprint = this.sprintStep(p, dt);
      const speed = RULES.hiderSpeed * (p.role === "seeker" ? RULES.seekerSpeedMul : 1) * (sprint ? RULES.sprintMul : 1);
      const np = moveBody(this.grid, p, p.mx * speed * dt, p.my * speed * dt, r);
      p.moving = Math.abs(np.x - p.x) + Math.abs(np.y - p.y) > 1e-4;
      p.x = np.x;
      p.y = np.y;
      if (p.moving && p.role === "hider" && this.phase === "seek") this.bumpNoise(p, sprint ? RULES.noiseSprint : RULES.noiseWalk);
      // running feet carry: seekers nearby hear a pitter-patter (only once seeking has started)
      if (sprint && p.moving && this.phase === "seek" && this.time - p.lastPatter >= RULES.patterEvery) {
        p.lastPatter = this.time;
        this.noise(p.x, p.y, p.id, false);
        this.emit({ k: "patter", x: p.x, y: p.y, range: RULES.patterHearRange, a: p.id });
      }
    }

    // the sprint bar refills whenever you're not sprinting (standing still included)
    for (const p of this.players.values()) if (!p.sprinting) p.stamina = Math.min(1, p.stamina + dt / RULES.sprintRefill);
    if (this.phase === "seek") { this.stepSeek(dt); this.stepToys(); }
    this.beacons = this.beacons.filter((b) => this.time - b.t < RULES.beaconTime);
    this.stepVoices(dt);
    this.noises = this.noises.filter((n) => this.time - n.t <= 5);
    this.checkRoundOver();

    // bots decide at the end of the tick, so they see this tick's events (alternate order each tick for fairness)
    if (this.hooks.botThink && (this.phase === "hide" || this.phase === "seek")) {
      const bots = this.bots();
      if (this.tick % 2) bots.reverse();
      for (const b of bots) this.hooks.botThink(this, b, dt);
    }

    if (this.phaseT <= 0 && (this.phase as Phase) !== "matchEnd" && (this.phase as Phase) !== "lobby") this.advancePhase();
  }

  /** Sprinting this tick? Only an undisguised hider holding sprint while moving, with bar left (to start again it
   *  needs sprintMinStart of it). Drains the bar; it refills at the end of the tick for everyone not sprinting. */
  private sprintStep(p: Player, dt: number): boolean {
    const want = p.sprintHeld && p.role === "hider" && !p.dis && (p.mx !== 0 || p.my !== 0);
    const go = want && (p.wasSprinting ? p.stamina > 0 : p.stamina >= RULES.sprintMinStart);
    p.wasSprinting = go;
    p.sprinting = go;
    if (go) p.stamina = Math.max(0, p.stamina - dt / RULES.sprintTime);
    return go;
  }

  /** A disguised hider creeping around (slow + noisy), then gliding back onto a free tile when input stops. */
  private stepProp(p: Player, dt: number, r: number) {
    if (p.hopT > 0 || p.undisT > 0) return;
    const sp = RULES.propMoveSpeed * dt;
    if (p.mx !== 0 || p.my !== 0) {
      p.settleTo = null;
      const np = moveBody(this.grid, p, p.mx * sp, p.my * sp, r);
      p.moving = Math.abs(np.x - p.x) + Math.abs(np.y - p.y) > 1e-4;
      p.x = np.x;
      p.y = np.y;
      if (!p.moving) return;
      this.bumpNoise(p, RULES.noisePropMove);
      if (this.time - p.lastScrape >= RULES.propScrapeEvery) {
        p.lastScrape = this.time;
        this.noise(p.x, p.y, p.id, false);
        this.emit({ k: "scrape", x: p.x, y: p.y, range: RULES.scrapeHearRange, a: p.id });
      }
      return;
    }
    const cx = Math.floor(p.x) + 0.5, cy = Math.floor(p.y) + 0.5;
    if (!p.settleTo && (Math.abs(p.x - cx) > 1e-3 || Math.abs(p.y - cy) > 1e-3 || this.tileOccupied(Math.floor(p.x), Math.floor(p.y), p))) p.settleTo = this.settleSpot(p);
    const t = p.settleTo;
    if (!t) return;
    const dx = t.x - p.x, dy = t.y - p.y, d = Math.hypot(dx, dy);
    if (d <= sp) { p.x = t.x; p.y = t.y; p.settleTo = null; }
    else { p.x += (dx / d) * sp; p.y += (dy / d) * sp; }
    p.moving = true;
  }

  private stepSeek(dt: number) {
    for (const s of this.seekers()) {
      s.battery = Math.max(0, s.battery - dt);
      for (const b of this.batteries) {
        if (!b.alive || Math.hypot(b.x - s.x, b.y - s.y) >= 0.6) continue;
        b.alive = false;
        s.battery = Math.min(RULES.batterySeconds, s.battery + RULES.batteryPickup);
        this.emit({ k: "pickup", x: b.x, y: b.y, range: 4, a: s.id, pub: true });
      }
    }
    const ticks = Math.floor(this.seekElapsed / 10);
    while (this.survivalTicks < ticks) {
      this.survivalTicks++;
      for (const h of this.livingHiders()) h.score += RULES.scoreSurvive10s;
    }
    if (!this.last30Sent && this.phaseT <= RULES.lastCallTime) {
      this.last30Sent = true;
      this.emit({ k: "last30" });
    }
    if (this.modifier === "thunderstorm") {
      this.thunderNext -= dt;
      if (this.thunderNext <= 0) {
        this.thunderNext = 15 + this.rng() * 10;
        this.lastThunder = this.time;
        this.emit({ k: "thunder" });
      }
    }
  }

  /** Mic levels → "seeker can hear you", talk noises, laugh stats. */
  private stepVoices(dt: number) {
    const seekers = this.seekers();
    for (const p of this.players.values()) {
      if (p.mic >= RULES.micNoiseGate) p.voiceAt = this.time;
      p.heard = false;
      if (p.role !== "hider") continue;
      if (this.phase !== "seek" && this.phase !== "hide") continue;
      const level = Math.max(p.mic, p.noiseLvl);
      if (level < RULES.micNoiseGate) continue;
      for (const s of seekers) if (this.voiceGain(p, s) * level >= RULES.hearLevel) { p.heard = true; break; }
      if (p.heard && p.mic >= RULES.micNoiseGate) p.stats.laughSeconds += dt;
      if (p.mic < RULES.micNoiseGate) continue;
      if (p.mic >= RULES.micLoudThreshold && this.time - p.lastTalkNoise > 0.5) {
        p.lastTalkNoise = this.time;
        this.noise(p.x, p.y, p.id, false);
      }
    }
  }

  private advancePhase() {
    switch (this.phase) {
      case "reveal":
        this.setPhase("hide", this.settings.hideTime);
        break;
      case "hide":
        // extra seekers picked in the lobby search for less time (the Two Seekers twist keeps the full time, as before)
        const extra = Math.min(this.settings.seekers || 1, this.seekers().length);
        this.seekLength = Math.round(this.settings.seekTime * (RULES.seekTimeScale[extra - 1] ?? 0.3));
        this.setPhase("seek", this.seekLength);
        this.emit({ k: "seekStart" });
        break;
      case "seek":
        this.endRound(this.livingHiders().length === 0);
        break;
      case "roundEnd":
        if (this.round >= this.totalRounds) this.endMatch();
        else this.beginRound();
        break;
      default:
        break;
    }
  }
}

export function usesOf(c: HiderClass): number {
  return c === "teleporter" ? RULES.teleportUses : c === "taunter" ? RULES.toyUses : c === "saint" ? RULES.reviveUses : 0;
}

const round2 = (v: number) => Math.round(v * 100) / 100;

function emptyStats(): MatchStats {
  return {
    catches: 0, wrongPokes: 0, fastestCatch: Infinity, booHits: 0, roundsHid: 0, roundsSurvived: 0,
    laughSeconds: 0, longestProp: 0, longestPropKind: "", listenCatches: 0, propRoundsSurvived: {},
  };
}

export function computeAwards(players: Player[]): Award[] {
  const out: Award[] = [];
  const best = <T>(f: (p: Player) => T, better: (a: T, b: T) => boolean, ok: (v: T) => boolean) => {
    let w: Player | null = null;
    let wv: T | null = null;
    for (const p of players) {
      const v = f(p);
      if (!ok(v)) continue;
      if (wv === null || better(v, wv)) { w = p; wv = v; }
    }
    return w ? { p: w, v: wv as T } : null;
  };
  const lamp = best((p) => p.stats.longestProp, (a, b) => a > b, (v) => v >= 20);
  if (lamp) out.push({ id: "lamp", title: "Lamp of the Year", playerId: lamp.p.id, detail: `${Math.round(lamp.v)} s as a ${PROP_BY_ID[lamp.p.stats.longestPropKind]?.name ?? "prop"}` });
  const laugh = best((p) => p.stats.laughSeconds, (a, b) => a > b, (v) => v >= 2);
  if (laugh) out.push({ id: "laugh", title: "Couldn't Stop Laughing", playerId: laugh.p.id, detail: `heard by the seeker for ${Math.round(laugh.v)} s` });
  const sniper = best((p) => p.stats.fastestCatch, (a, b) => a < b, (v) => Number.isFinite(v));
  if (sniper) out.push({ id: "sniper", title: "Sniper", playerId: sniper.p.id, detail: `caught someone in ${Math.round(sniper.v)} s` });
  const poker = best((p) => p.stats.wrongPokes, (a, b) => a > b, (v) => v >= 3);
  if (poker) out.push({ id: "poker", title: "Professional Poker", playerId: poker.p.id, detail: `${poker.v} innocent props bonked` });
  const chaos = best((p) => p.stats.booHits, (a, b) => a > b, (v) => v >= 1);
  if (chaos) out.push({ id: "chaos", title: "Chaos Ghost", playerId: chaos.p.id, detail: `${chaos.v} successful BOO${chaos.v > 1 ? "s" : ""}` });
  const ninjas = players.filter((p) => p.stats.roundsHid >= 2 && p.stats.roundsSurvived === p.stats.roundsHid);
  if (ninjas.length) out.push({ id: "ninja", title: "Ninja", playerId: ninjas[0].id, detail: `survived all ${ninjas[0].stats.roundsHid} rounds` });
  return out.slice(0, 5);
}
