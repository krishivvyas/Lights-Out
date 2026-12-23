/** Runs shared/engine.ts in the browser with bots. No network, $0 server time. Used by Practice, Tutorial and offline play. */
import { Engine } from "../../shared/engine";
import { botThink, uniqueBotName } from "../../shared/bots";
import { buildView } from "../../shared/views";
import { RULES, type Difficulty } from "../../shared/rules";
import { DEFAULT_SETTINGS, type ClientMsg, type MatchSettings, type RosterEntry } from "../../shared/types";
import { Emitter, type Transport } from "./transport";

export interface LocalOptions {
  seed?: number;
  name: string;
  color?: number;
  look?: string;
  bots?: number;
  difficulty?: Difficulty;
  settings?: Partial<MatchSettings>;
  /** start the match immediately (Practice) */
  autoStart?: boolean;
  /** a bot seeks first so newcomers hide first (default true) */
  firstSeekerBot?: boolean;
}

export class LocalTransport implements Transport {
  readonly kind = "local" as const;
  you = "me";
  engine: Engine;
  private em = new Emitter();
  private timer: ReturnType<typeof setInterval> | null = null;
  private last = 0;
  revealAll = false;
  paused = false;

  constructor(opts: LocalOptions) {
    const settings: MatchSettings = { ...DEFAULT_SETTINGS, rounds: 3, botDifficulty: opts.difficulty ?? "normal", ...opts.settings };
    this.engine = new Engine(opts.seed ?? (Math.random() * 2 ** 31) | 0, settings, {
      botThink,
      onHouse: (layout, version) => this.em.emit({ t: "house", version, layout }),
      onRoundEnd: (summary) => { this.em.emit({ t: "round", summary }); this.roster(); },
      onMatchEnd: (awards, final) => { this.em.emit({ t: "match", awards, final, matchId: this.engine.matchId }); this.roster(); },
      onPhase: () => this.roster(),
      log: (m) => console.info(m),
    });
    const me = this.engine.addPlayer(this.you, opts.name, { color: opts.color, look: opts.look });
    me.admin = true; // offline admin unlocks freely
    const nBots = opts.bots ?? 5;
    for (let i = 0; i < nBots; i++) this.engine.addPlayer("bot" + i, this.freeName(), { bot: true, difficulty: settings.botDifficulty });
    // new players hide first: a bot seeks in round 1
    if (opts.firstSeekerBot !== false && nBots > 0) this.engine.forcedSeeker = "bot0";
    this.em.emit({ t: "welcome", you: this.you, code: "SOLO", host: this.you, settings, key: "" });
    this.em.emit({ t: "house", version: this.engine.houseVersion, layout: this.engine.layout });
    if (opts.autoStart !== false) this.engine.startMatch();
    this.roster();
    this.start();
  }

  private freeName() {
    return uniqueBotName([...this.engine.players.values()].map((p) => p.name));
  }

  private roster() {
    const roster: RosterEntry[] = [...this.engine.players.values()].map((p) => ({
      id: p.id, name: p.name, color: p.color, look: p.look, bot: p.bot, difficulty: p.bot ? p.difficulty : undefined,
      role: p.role, score: p.score, connected: true, admin: p.admin, host: p.id === this.you,
    }));
    this.em.emit({ t: "roster", roster, host: this.you, settings: this.engine.settings, phase: this.engine.phase, code: "SOLO" });
  }

  private start() {
    this.last = performance.now();
    this.timer = setInterval(() => {
      const now = performance.now();
      const dt = Math.min(0.1, (now - this.last) / 1000);
      this.last = now;
      // paused (e.g. while the loading screen is still up): time stands still, but the picture is still sent so
      // the house and the kids can load behind the loading screen
      if (!this.paused) this.engine.step(dt);
      if (this.engine.players.has(this.you)) this.em.emit({ t: "view", v: buildView(this.engine, this.you, { revealAll: this.revealAll }) });
      if (this.paused) return;
      this.engine.flushEvents();
      if (this.engine.tick % 20 === 0) this.roster();
    }, 1000 / RULES.tickHz);
  }

  send(m: ClientMsg) {
    const e = this.engine;
    switch (m.t) {
      case "move": case "action": case "secondary": case "power": case "emote": case "mic":
        e.input(this.you, m);
        break;
      case "start":
        if (e.phase === "lobby" || e.phase === "matchEnd") e.startMatch();
        break;
      case "look": {
        const me = e.players.get(this.you);
        if (me) { me.look = m.look; this.roster(); }
        break;
      }
      case "playAgain":
        e.startMatch();
        break;
      case "settings":
        Object.assign(e.settings, m.s);
        if (m.s.botDifficulty) for (const b of e.bots()) b.difficulty = m.s.botDifficulty;
        this.roster();
        break;
      case "admin": {
        let msg: string;
        if (m.cmd === "reveal") { this.revealAll = !this.revealAll; msg = this.revealAll ? "revealing hiders (your view only)" : "reveal off"; }
        else if (m.cmd === "spawnBot") {
          if (e.players.size >= RULES.maxPlayers) msg = "room full";
          else { e.addPlayer("bot" + Math.random().toString(36).slice(2, 7), this.freeName(), { bot: true }); msg = "bot added"; }
        } else if (m.cmd === "removeBot") {
          const b = e.bots().find((x) => x.role !== "seeker") ?? e.bots()[0];
          if (b) { e.removePlayer(b.id); msg = "bot removed"; } else msg = "no bots";
        } else msg = e.admin(this.you, m.cmd, m.arg);
        this.em.emit({ t: "admin", ok: true, msg });
        this.roster();
        break;
      }
      default:
        break;
    }
  }

  subscribe(fn: (m: import("../../shared/types").ServerMsg) => void) {
    return this.em.subscribe(fn);
  }

  close() {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
  }
}
