/**
 * One online room: seats, host, rejoin, bot fill, limits, redacted broadcasts. No Cloudflare APIs in here, so the same
 * class runs in the Durable Object (room.ts) and in unit tests.
 */
import { Engine, type Player } from "../shared/engine";
import { botThink, uniqueBotName } from "../shared/bots";
import { buildView } from "../shared/views";
import { RULES } from "../shared/rules";
import { DEFAULT_SETTINGS, parseClientMsg, type ClientMsg, type IceServer, type Phase, type ServerMsg } from "../shared/types";

/** what we need from a socket */
export interface Conn {
  send(data: string): void;
  close(code: number, reason: string): void;
}

export interface RoomStatus {
  code: string;
  humans: number;
  bots: number;
  phase: Phase;
  isPublic: boolean;
  /** seats a newcomer could take right now */
  free: number;
}

export interface RoomHooks {
  /** joins, leaves, phase changes (and a heartbeat): tells the matchmaker */
  onStatus?: (s: RoomStatus) => void;
  log?: (m: string) => void;
  adminKey?: string;
}

interface Session {
  conn: Conn;
  /** player id once "hello" was accepted */
  pid: string;
  tokens: number;
  bad: number;
  age: number;
  adminTries: number;
  revealAll: boolean;
}

export const ROOM = {
  /** seats shown in a room with few humans; bots fill up to here */
  seats: RULES.botSeats,
  minPlayers: RULES.minMatch,
  msgsPerSecond: 60,
  maxBad: 20,
  helloTimeout: 10,
  /** how long a lobby seat waits for someone who dropped */
  lobbyGrace: 15,
  publicCountdown: 10,
  resultsTime: 30,
  idleLobby: 15 * 60,
  heartbeat: 15,
} as const;

/** close codes ≥ 4000 tell the client not to reconnect */
export const CLOSE = { full: 4001, kicked: 4002, rate: 4003, replaced: 4004, noRoom: 4005, taken: 4006, idle: 4007, hello: 4008 } as const;

const SEAT_ORDER: Record<Player["role"], number> = { hider: 0, seeker: 1, ghost: 2, spectator: 3 };

export class RoomCore {
  engine: Engine | null = null;
  host = "";
  iceServers: IceServer[] = [];
  private sessions = new Map<Conn, Session>();
  /** private browser key → public player id */
  private keys = new Map<string, string>();
  private banned = new Set<string>();
  private awaySince = new Map<string, number>();
  private ready = new Set<string>();
  private clock = 0;
  private countdown = 0;
  private results = 0;
  private lastMsgAt = 0;
  private beat = 0;
  private lastRound: ServerMsg | null = null;
  private lastMatch: ServerMsg | null = null;
  private rosterDirty = false;

  constructor(readonly code: string, private hooks: RoomHooks = {}) {}

  get humansOnline() {
    let n = 0;
    for (const s of this.sessions.values()) if (s.pid) n++;
    return n;
  }

  status(): RoomStatus {
    const e = this.engine;
    const bots = e ? e.bots().filter((b) => !this.awaySince.has(b.id)).length : 0;
    return {
      code: this.code, humans: this.humansOnline, bots, phase: e?.phase ?? "lobby", isPublic: !!e?.settings.isPublic,
      free: e ? RULES.maxPlayers - e.players.size + bots : RULES.maxPlayers,
    };
  }

  // ---------------------------------------------------------------- sockets
  connect(conn: Conn) {
    this.sessions.set(conn, { conn, pid: "", tokens: ROOM.msgsPerSecond, bad: 0, age: 0, adminTries: 0, revealAll: false });
  }

  disconnect(conn: Conn) {
    const s = this.sessions.get(conn);
    if (!s) return;
    this.sessions.delete(conn);
    if (s.pid) this.leave(s.pid);
  }

  private drop(s: Session, code: number, msg: string) {
    this.send(s, { t: "error", msg, fatal: true });
    this.disconnect(s.conn);
    try { s.conn.close(code, msg.slice(0, 100)); } catch { /* already gone */ }
  }

  private send(s: Session, m: ServerMsg) {
    try { s.conn.send(JSON.stringify(m)); } catch { /* closing */ }
  }

  private broadcast(m: ServerMsg) {
    const data = JSON.stringify(m);
    for (const s of this.sessions.values()) if (s.pid) try { s.conn.send(data); } catch { /* closing */ }
  }

  private sessionOf(pid: string): Session | undefined {
    for (const s of this.sessions.values()) if (s.pid === pid) return s;
    return undefined;
  }

  message(conn: Conn, raw: unknown) {
    const s = this.sessions.get(conn);
    if (!s) return;
    if (--s.tokens < 0) { this.drop(s, CLOSE.rate, "Too many messages"); return; }
    const m = typeof raw === "string" ? parseClientMsg(raw) : null;
    if (!m) {
      if (!s.pid && typeof raw === "string" && raw.includes('"hello"')) { this.drop(s, CLOSE.hello, "Please pick another nickname (2 to 16 letters)"); return; }
      if (++s.bad > ROOM.maxBad) this.drop(s, CLOSE.rate, "Too many bad messages");
      return;
    }
    if (m.t === "ping") { this.send(s, { t: "pong", ts: m.ts }); return; }
    if (m.t === "hello") { if (!s.pid) this.hello(s, m); return; }
    if (!s.pid || !this.engine) return;
    if (m.t !== "move") this.lastMsgAt = this.clock;
    else if (m.x || m.y) this.lastMsgAt = this.clock;
    this.handle(s, m, this.engine);
  }

  // ---------------------------------------------------------------- joining and leaving
  private hello(s: Session, m: Extract<ClientMsg, { t: "hello" }>) {
    if (this.banned.has(m.key)) { this.drop(s, CLOSE.kicked, "The host removed you from this room"); return; }
    const known = this.keys.get(m.key);
    const seat = known ? this.engine?.players.get(known) : undefined;
    let notice = "";
    if (this.engine && seat) {
      // same browser: take the seat back (a second tab replaces the first one)
      const old = this.sessionOf(seat.id);
      if (old) { old.pid = ""; this.drop(old, CLOSE.replaced, "You opened this room in another tab"); }
      this.engine.setBot(seat.id, false);
      seat.connected = true;
      this.awaySince.delete(seat.id);
      s.pid = seat.id;
    } else {
      if (!this.engine && !m.create) { this.drop(s, CLOSE.noRoom, "No room with that code"); return; }
      // a brand-new private code must not land inside somebody else's room
      if (this.engine && m.create && !(m.pub && this.engine.settings.isPublic)) { this.drop(s, CLOSE.taken, "That room code is taken"); return; }
      if (!this.engine) this.open(!!m.pub);
      const joined = this.seat(m);
      if (!joined) { this.drop(s, CLOSE.full, "This room is full"); return; }
      this.keys.set(m.key, joined.player.id);
      s.pid = joined.player.id;
      notice = joined.notice;
    }
    const e = this.engine!;
    if (!this.host || !this.sessionOf(this.host)) this.host = s.pid;
    this.lastMsgAt = this.clock;
    this.send(s, { t: "welcome", you: s.pid, code: this.code, host: this.host, settings: e.settings, key: m.key, iceServers: this.iceServers });
    this.send(s, { t: "house", version: e.houseVersion, layout: e.layout });
    if (e.phase === "roundEnd" && this.lastRound) this.send(s, this.lastRound);
    if (e.phase === "matchEnd" && this.lastMatch) this.send(s, this.lastMatch);
    if (notice) this.send(s, { t: "notice", msg: notice });
    this.fillBots();
    this.sendRoster();
    this.report();
  }

  private open(isPublic: boolean) {
    const seed = crypto.getRandomValues(new Uint32Array(1))[0];
    this.engine = new Engine(seed, { ...DEFAULT_SETTINGS, isPublic, voice: isPublic ? "ptt" : "proximity" }, {
      botThink,
      onHouse: (layout, version) => this.broadcast({ t: "house", version, layout }),
      onRoundEnd: (summary) => { this.lastRound = { t: "round", summary }; this.broadcast(this.lastRound); this.rosterDirty = true; },
      onMatchEnd: (awards, final) => {
        this.lastMatch = { t: "match", awards, final, matchId: this.engine!.matchId };
        this.results = ROOM.resultsTime;
        this.broadcast(this.lastMatch);
        this.rosterDirty = true;
      },
      onPhase: () => { this.rosterDirty = true; this.report(); },
      log: this.hooks.log,
    });
    this.countdown = isPublic ? ROOM.publicCountdown : 0;
  }

  /** Find a seat: in the lobby a fresh one (a bot makes room), mid-round a bot's body. */
  private seat(m: Extract<ClientMsg, { t: "hello" }>): { player: Player; notice: string } | null {
    const e = this.engine!;
    const name = this.freeName(m.name);
    const opts = { color: m.color, look: m.look };
    const bots = e.bots().filter((b) => !this.awaySince.has(b.id)).sort((a, b) => SEAT_ORDER[a.role] - SEAT_ORDER[b.role]);
    if (e.phase === "lobby" || e.phase === "matchEnd") {
      if (e.players.size >= RULES.maxPlayers) { if (!bots.length) return null; e.removePlayer(bots[0].id); }
      return { player: e.addPlayer(newId(), name, opts), notice: "" };
    }
    if (bots.length) {
      const was = bots[0].name;
      // the id stays, so catches and scores already recorded keep pointing at this seat
      const player = e.takeOverBot(bots[0].id, bots[0].id, name, opts);
      if (player) return { player, notice: `You took over ${was}!` };
    }
    if (e.players.size >= RULES.maxPlayers) return null;
    return { player: e.addPlayer(newId(), name, opts), notice: "" }; // watches until the next round
  }

  private leave(pid: string) {
    const e = this.engine, p = e?.players.get(pid);
    if (!e || !p) return;
    // a bot plays on at once, with the same role; the seat waits for its owner
    e.setBot(pid, true);
    p.connected = false;
    p.admin = false;
    this.awaySince.set(pid, this.clock);
    this.ready.delete(pid);
    if (this.host === pid) {
      const next = [...this.sessions.values()].filter((s) => s.pid).map((s) => e.players.get(s.pid)!).sort((a, b) => a.joinOrder - b.joinOrder)[0];
      if (next) this.host = next.id;
    }
    this.sendRoster();
    this.report();
  }

  private freeName(name: string): string {
    const used = new Set([...this.engine!.players.values()].map((p) => p.name));
    if (!used.has(name)) return name;
    for (let i = 2; ; i++) { const n = `${name.slice(0, 14)} ${i}`; if (!used.has(n)) return n; }
  }

  /** Lobby only. Public rooms: bots top the room up to ROOM.seats and step aside for humans. Friends' rooms show only
   *  people (the host is asked about bots on Start), so `to` defaults to 0 there. */
  private fillBots(to = this.engine?.settings.isPublic ? ROOM.seats : 0) {
    const e = this.engine;
    if (!e || e.phase !== "lobby") return;
    const bots = e.bots().filter((b) => !this.awaySince.has(b.id));
    for (let n = e.players.size; n > to && bots.length; n--) e.removePlayer(bots.pop()!.id);
    while (e.players.size < to) e.addPlayer(newId(), uniqueBotName([...e.players.values()].map((p) => p.name)), { bot: true, difficulty: e.settings.botDifficulty });
  }

  private sendRoster() {
    const e = this.engine;
    if (!e) return;
    this.rosterDirty = false;
    this.broadcast({
      t: "roster", host: this.host, settings: e.settings, phase: e.phase, code: this.code,
      startsIn: e.phase === "lobby" && this.countdown > 0 ? Math.ceil(this.countdown) : undefined,
      roster: [...e.players.values()].map((p) => ({
        id: p.id, name: p.name, color: p.color, look: p.look, bot: p.bot, difficulty: p.bot ? p.difficulty : undefined,
        role: p.role, score: p.score, connected: p.connected, admin: p.admin || undefined, host: p.id === this.host || undefined, ready: this.ready.has(p.id) || undefined,
      })),
    });
  }

  private report() { this.beat = 0; this.hooks.onStatus?.(this.status()); }

  // ---------------------------------------------------------------- messages
  private handle(s: Session, m: ClientMsg, e: Engine) {
    const isHost = s.pid === this.host;
    const idle = e.phase === "lobby" || e.phase === "matchEnd";
    switch (m.t) {
      case "move": case "action": case "secondary": case "power": case "emote": case "mic":
        e.input(s.pid, m);
        break;
      case "look": {
        const p = e.players.get(s.pid);
        if (p && p.look !== m.look) { p.look = m.look; this.rosterDirty = true; }
        break;
      }
      case "ready":
        if (m.v) this.ready.add(s.pid); else this.ready.delete(s.pid);
        this.sendRoster();
        break;
      case "settings":
        if (!isHost || !idle) return;
        Object.assign(e.settings, m.s);
        if (m.s.botDifficulty) for (const b of e.bots()) b.difficulty = m.s.botDifficulty;
        if (m.s.isPublic !== undefined) { this.countdown = 0; this.fillBots(); } // a host who flips the switch starts by hand; bots come or go with it
        this.sendRoster();
        this.report();
        break;
      case "start":
        if (isHost && e.phase === "lobby") this.start(e, m.bots !== false);
        break;
      case "playAgain":
        if (e.phase !== "matchEnd") return;
        if (isHost) this.backToLobby(e);
        else this.send(s, { t: "notice", msg: "Waiting for the host…" });
        break;
      case "kick": {
        const target = this.sessionOf(m.id);
        if (!isHost || !target || m.id === s.pid) return;
        for (const [key, id] of this.keys) if (id === m.id) { this.banned.add(key); this.keys.delete(key); }
        this.drop(target, CLOSE.kicked, "The host removed you from this room");
        if (idle) { e.removePlayer(m.id); this.awaySince.delete(m.id); this.fillBots(); }
        this.sendRoster();
        break;
      }
      case "report":
        if (e.players.has(m.id) && m.id !== s.pid) this.hooks.log?.(`[report] room ${this.code}: ${s.pid} reported ${m.id}`);
        break;
      case "signal": {
        // WebRTC handshake only; voice itself goes browser to browser
        const to = this.sessionOf(m.to);
        if (to && to !== s && e.settings.voice !== "off") this.send(to, { t: "signal", from: s.pid, data: m.data });
        break;
      }
      case "admin":
        this.admin(s, m, e);
        break;
    }
  }

  private admin(s: Session, m: Extract<ClientMsg, { t: "admin" }>, e: Engine) {
    const p = e.players.get(s.pid);
    if (!p) return;
    const secret = this.hooks.adminKey;
    if (!secret) { this.send(s, { t: "admin", ok: false, msg: "Admin is off on this server" }); return; }
    if (!p.admin) {
      if (s.adminTries >= 5) { this.send(s, { t: "admin", ok: false, msg: "Locked: too many wrong tries" }); return; }
      if (!m.key || !sameText(m.key, secret)) {
        s.adminTries++;
        this.send(s, { t: "admin", ok: false, msg: "Wrong key" });
        return;
      }
      p.admin = true;
      this.sendRoster();
      if (m.cmd === "login") { this.send(s, { t: "admin", ok: true, msg: "Admin unlocked" }); return; }
    }
    let msg: string;
    if (m.cmd === "reveal") { s.revealAll = !s.revealAll; msg = s.revealAll ? "revealing hiders (your view only)" : "reveal off"; }
    else if (m.cmd === "spawnBot") {
      if (e.players.size >= RULES.maxPlayers) msg = "room full";
      else { e.addPlayer(newId(), uniqueBotName([...e.players.values()].map((q) => q.name)), { bot: true }); msg = "bot added"; }
    } else if (m.cmd === "removeBot") {
      const b = e.bots().filter((x) => !this.awaySince.has(x.id)).sort((x) => (x.role === "seeker" ? 1 : -1))[0];
      if (b) { e.removePlayer(b.id); msg = "bot removed"; } else msg = "no bots";
    } else msg = e.admin(s.pid, m.cmd, m.arg);
    this.hooks.log?.(`[admin] room ${this.code}: ${s.pid} ${m.cmd}`);
    this.send(s, { t: "admin", ok: true, msg });
    this.sendRoster();
  }

  private start(e: Engine, bots = true) {
    this.countdown = 0;
    this.ready.clear();
    this.fillBots(bots || e.settings.isPublic ? ROOM.seats : ROOM.minPlayers);
    e.startMatch();
    this.sendRoster();
  }

  private backToLobby(e: Engine) {
    this.results = 0;
    this.lastMatch = this.lastRound = null;
    this.dropAway(0);
    e.toLobby();
    this.fillBots();
    this.countdown = e.settings.isPublic ? ROOM.publicCountdown : 0;
    this.sendRoster();
  }

  /** free the seats of people who left and didn't come back */
  private dropAway(grace: number) {
    const e = this.engine!;
    let changed = false;
    for (const [id, t] of this.awaySince) {
      if (this.clock - t < grace) continue;
      e.removePlayer(id);
      this.awaySince.delete(id);
      for (const [key, pid] of this.keys) if (pid === id) this.keys.delete(key);
      changed = true;
    }
    return changed;
  }

  // ---------------------------------------------------------------- clock
  /** 20 Hz while anybody is connected */
  tick(dt: number) {
    this.clock += dt;
    for (const s of [...this.sessions.values()]) {
      s.tokens = Math.min(ROOM.msgsPerSecond, s.tokens + ROOM.msgsPerSecond * dt);
      s.age += dt;
      if (!s.pid && s.age > ROOM.helloTimeout) this.drop(s, CLOSE.hello, "No hello");
    }
    const e = this.engine;
    if (!e || !this.humansOnline) return; // nobody is looking: the round waits
    e.step(dt);
    if (e.phase === "lobby") {
      if (this.dropAway(ROOM.lobbyGrace)) { this.fillBots(); this.rosterDirty = true; }
      if (this.countdown > 0) {
        const before = Math.ceil(this.countdown);
        this.countdown -= dt;
        if (this.countdown <= 0) this.start(e);
        else if (Math.ceil(this.countdown) !== before) this.rosterDirty = true;
      }
      if (this.clock - this.lastMsgAt > ROOM.idleLobby) for (const s of [...this.sessions.values()]) this.drop(s, CLOSE.idle, "This room fell asleep");
    } else if (e.phase === "matchEnd" && this.results > 0) {
      this.results -= dt;
      if (this.results <= 0) this.backToLobby(e);
    }
    // a quiet lobby doesn't need 20 snapshots a second
    if ((e.phase !== "lobby" && e.phase !== "matchEnd") || e.tick % 10 === 0) {
      for (const s of this.sessions.values()) if (s.pid && e.players.has(s.pid)) this.send(s, { t: "view", v: buildView(e, s.pid, { revealAll: s.revealAll }) });
    }
    e.flushEvents();
    if (this.rosterDirty || e.tick % 20 === 0) this.sendRoster();
    this.beat += dt;
    if (this.beat >= ROOM.heartbeat) this.report();
  }
}

function newId(): string {
  return [...crypto.getRandomValues(new Uint8Array(6))].map((b) => (b % 36).toString(36)).join("");
}

/** compares every character, so timing says nothing about the key */
function sameText(a: string, b: string): boolean {
  let diff = a.length ^ b.length;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i % b.length);
  return diff === 0;
}
