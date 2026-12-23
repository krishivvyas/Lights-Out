/** Glue between a Transport (local/online), the Three.js scene, input, and the HUD store. Framework-free. */
import { GameScene, type EntityDraw, type PropDraw } from "./scene";
import { Input } from "./input";
import { Store } from "./store";
import type { Transport } from "../net/transport";
import type { HouseLayout } from "../../shared/housegen";
import { buildGrid } from "../../shared/housegen";
import { DEFAULT_LOOK, parseLook, type Look } from "../../shared/cosmetics";
import { RULES } from "../../shared/rules";
import { hasLineOfSight, wallsBetween, type Grid } from "../../shared/grid";
import type { PropTuple, ServerMsg, View, ViewEvent } from "../../shared/types";
import type { Mood, Quality } from "./lighting";
import { buzz } from "./haptics";
import { prefs } from "../profile/prefs";
import { Predictor } from "./prediction";
import { Mic } from "../voice/mic";
import { VoiceMesh } from "../voice/proximity";
import { SoundDirector } from "../audio/director";

export interface ControllerHooks {
  onEvent?: (ev: ViewEvent, view: View) => void;
  onView?: (view: View) => void;
}

export class GameController {
  scene: GameScene;
  input: Input;
  store = new Store();
  private sound = new SoundDirector();
  mic = new Mic((v) => this.transport.send({ t: "mic", v }));
  /** online only: talking to the people in the room */
  voice: VoiceMesh | null = null;
  private unsub: () => void;
  private raf = 0;
  private last = performance.now();
  private sent = { x: 0, y: 0, s: false, at: 0 };
  private layout: HouseLayout | null = null;
  /** frames drawn with a house and players in them (the loading screen waits for a few) */
  framesDrawn = 0;
  private grid: Grid | null = null;
  private houseVersion = -1;
  private view: View | null = null;
  /** seeker prop memory: props seen earlier stay drawn where they were last seen */
  private memory = new Map<string, PropTuple>();
  private colors = new Map<string, number>();
  private looks = new Map<string, Look>();
  private feedId = 0;
  private predictor = new Predictor();
  private noticeTimer: ReturnType<typeof setTimeout> | undefined;
  private onResize = () => this.scene.resize();
  private keepaliveTimer: ReturnType<typeof setInterval>;

  constructor(host: HTMLElement, public transport: Transport, quality: Quality | "auto", private hooks: ControllerHooks = {}) {
    this.scene = new GameScene(host, quality);
    this.applyPrefs();
    this.unprefs = prefs.subscribe(() => this.applyPrefs());
    this.scene.onStep = (id, x, y) => this.sound.step(x, y, id === this.view?.you.id);
    this.input = new Input(host, {
      onAction: () => this.action(),
      onSecondary: () => this.secondary(),
      onPower: () => this.power(),
      onTalk: (on) => this.voice?.hold(on),
      onEmote: (i) => this.transport.send({ t: "emote", e: i }),
    });
    transport.onConn = (connected) => this.store.set({ connected });
    if (transport.kind === "online") this.voice = new VoiceMesh(this.mic, (m) => transport.send(m), () => this.store.set({ voiceRev: this.store.state.voiceRev + 1 }));
    this.unsub = transport.subscribe((m) => this.onMsg(m));
    window.addEventListener("resize", this.onResize);
    this.raf = requestAnimationFrame(this.loop);
    // 1 Hz keepalive of the current input
    this.keepaliveTimer = setInterval(() => {
      if (performance.now() - this.sent.at > 1000) { this.sendMove(); this.sent.at = performance.now(); }
    }, 1000);
    // zero input on blur / hidden tab (no ghost walking)
    window.addEventListener("blur", this.zeroInput);
    document.addEventListener("visibilitychange", this.zeroInput);
  }

  private unprefs: () => void;
  private applyPrefs() {
    const p = prefs.get();
    this.scene.applyPrefs(p.quality, p.calm, p.safeColors);
  }

  private sendMove() {
    const { x, y, s } = this.sent;
    this.transport.send(s ? { t: "move", x, y, s: 1 } : { t: "move", x, y });
  }
  /** the on-screen Sprint button */
  setSprint(on: boolean) { this.input.sprintButton = on; }

  private zeroInput = () => {
    this.sent = { x: 0, y: 0, s: false, at: performance.now() };
    this.transport.send({ t: "move", x: 0, y: 0 });
  };

  action() { buzz(8); this.transport.send({ t: "action" }); }
  secondary() { buzz(8); this.transport.send({ t: "secondary" }); }
  /** class power; the Teleporter first picks a spot on the map */
  power() {
    const v = this.view;
    if (!v || v.you.role !== "hider" || v.phase !== "seek" || v.you.uses <= 0 || v.you.powerCd > 0) return;
    buzz(8);
    if (v.you.cls === "teleporter") this.store.set({ picking: !this.store.state.picking });
    else this.transport.send({ t: "power" });
  }
  teleportTo(x: number, y: number) {
    this.store.set({ picking: false });
    buzz([20, 30, 40]);
    this.transport.send({ t: "power", x, y });
  }
  /** the house, for the Teleporter's map */
  get houseLayout() { return this.layout; }

  private onMsg(m: ServerMsg) {
    switch (m.t) {
      case "welcome":
        this.voice?.welcome(m.you, m.iceServers ?? []);
        this.store.set({ you: m.you, code: m.code, host: m.host, settings: m.settings });
        break;
      case "house":
        if (m.version !== this.houseVersion) {
          this.houseVersion = m.version;
          this.layout = m.layout;
          this.grid = buildGrid(m.layout);
          this.sound.layout = m.layout;
          this.sound.grid = this.grid;
          this.memory.clear();
          this.scene.setHouse(m.layout);
        }
        break;
      case "roster":
        this.voice?.roster(m.roster, m.settings.voice, m.settings.isPublic);
        for (const r of m.roster) { this.colors.set(r.id, r.color); this.looks.set(r.id, parseLook(r.look)); }
        this.store.set({ roster: m.roster, host: m.host, settings: m.settings, code: m.code, startsIn: m.startsIn ?? 0 });
        break;
      case "view":
        this.applyView(m.v);
        break;
      case "round":
        this.store.set({ summary: m.summary });
        break;
      case "match":
        this.store.set({ match: { awards: m.awards, final: m.final, matchId: m.matchId } });
        break;
      case "signal":
        void this.voice?.onSignal(m.from, m.data);
        break;
      case "notice":
        this.notice(m.msg);
        break;
      case "error":
        if (m.fatal) this.store.set({ error: { msg: m.msg, code: m.code ?? 0 } });
        else this.notice(m.msg);
        break;
      case "admin":
        this.store.set({ adminMsg: m.msg ?? (m.ok ? "ok" : "denied") });
        break;
      default:
        break;
    }
  }

  /** a short message at the top of the screen */
  notice(msg: string) {
    clearTimeout(this.noticeTimer);
    this.store.set({ notice: msg });
    this.noticeTimer = setTimeout(() => this.store.set({ notice: "" }), 4000);
  }

  private applyView(v: View) {
    const prev = this.view;
    this.view = v;
    // your own kid moves the moment you push, online and in Practice (the game itself only updates 20 times a second)
    this.predictor.server(v, performance.now() / 1000, this.transport.kind === "online" ? (this.transport.rtt ?? 0.1) : 0);
    if (prev && prev.phase !== v.phase) {
      if (v.phase === "reveal") this.store.set({ summary: null, match: null });
      if (v.phase === "lobby") this.store.set({ summary: null, match: null });
    }
    if (this.store.state.picking && (v.phase !== "seek" || v.you.role !== "hider" || v.you.uses <= 0)) this.store.set({ picking: false });
    // events → feed / effects
    const feed = this.store.state.feed.filter((f) => performance.now() - f.t < 5000);
    this.scene.localId = v.you.id;
    for (const ev of v.events) {
      if (ev.k === "feed" && ev.text) feed.push({ id: ++this.feedId, text: ev.text, t: performance.now() });
      this.effects(ev, v);
      this.sound.event(ev, v);
      this.hooks.onEvent?.(ev, v);
    }
    this.sound.view(v);
    this.voice?.onView(v);
    this.hooks.onView?.(v);
    this.store.set({ view: v, feed: feed.slice(-5) });
  }

  /** Visuals + haptics for one event. A seeker only gets puffs it could actually see (the sound already tells it "somewhere near"). */
  private effects(ev: ViewEvent, v: View) {
    const me = v.you.id;
    const mine = ev.a === me;
    const seeker = v.you.role === "seeker";
    const at = ev.x !== undefined && ev.y !== undefined;
    const visible = !seeker || mine || (at && this.canSee(v, ev.x!, ev.y!));
    switch (ev.k) {
      case "thunder": this.scene.thunder(); buzz(30); break;
      case "poof": case "unpoof":
        if (at && visible) this.scene.event(ev.k, ev.x!, ev.y!, mine, seeker ? undefined : this.look(ev.a).poof); // a seeker can't read who it was from the puff
        if (mine) buzz(15);
        break;
      case "hop":
        if (at && visible) this.scene.event("hop", ev.x!, ev.y!, mine);
        if (mine) buzz(12);
        break;
      case "scrape":
        if (at && visible) this.scene.event("scrape", ev.x!, ev.y!, mine);
        if (mine) buzz(6);
        break;
      case "patter":
        if (at && visible) this.scene.event("scrape", ev.x!, ev.y!, mine); // a puff of dust at the feet
        break;
      case "catch":
        if (at) this.scene.event("catch", ev.x!, ev.y!, mine);
        if (ev.a) this.scene.act(ev.a, "poke");
        this.scene.addShake(mine ? 0.3 : 0.15);
        if (mine) buzz([30, 30, 60]);
        break;
      case "bonk": if (ev.a) this.scene.act(ev.a, "poke"); if (at) this.scene.event("bonk", ev.x!, ev.y!, mine); break;
      case "whiff": if (ev.a) this.scene.act(ev.a, "poke"); if (at && visible) this.scene.event("whiff", ev.x!, ev.y!, mine); break;
      case "pickup":
        if (at && visible) this.scene.event("pickup", ev.x!, ev.y!, mine);
        if (mine) buzz(25);
        break;
      case "boo_thump": case "boo_pan": case "boo_giggle":
        // fakes are meant to fool the seeker: it hears them but sees nothing
        if (!seeker && at) this.scene.event("boo", ev.x!, ev.y!, mine);
        if (!seeker && ev.a) this.scene.act(ev.a, "boo");
        this.scene.addShake(0.12);
        break;
      case "teleport":
        // the departure puff is only seen if you could see it; the landing light is for everybody
        if (at && (visible || ev.e === 1)) this.scene.event("teleport", ev.x!, ev.y!, mine);
        if (mine) buzz([20, 30, 40]);
        break;
      case "toy": if (at && visible) this.scene.event("toy", ev.x!, ev.y!, false); break;
      case "revive":
        if (at) this.scene.event("revive", ev.x!, ev.y!, mine);
        if (mine) buzz([30, 40, 30]);
        break;
      case "caughtYou": buzz([80, 50, 160]); break;
      case "stunned": buzz([40, 30, 40]); break;
      case "denied": buzz(10); break;
      case "emote":
        if (ev.a !== undefined && ev.e !== undefined) {
          const id = ev.a;
          this.scene.emote(ev.e, () => {
            const pos = this.scene.entityPos(id);
            if (pos) return pos;
            const pid = this.view?.players.find((p) => p.id === id)?.pid;
            return pid ? this.scene.propWorld(pid) : null;
          });
        }
        break;
    }
  }

  private look(id?: string): Look { return (id && this.looks.get(id)) || DEFAULT_LOOK; }

  /** Props to draw this frame (seeker uses memory; others see the live list). */
  private propsToDraw(v: View): PropDraw[] {
    const meSeeker = v.you.role === "seeker" && (v.phase === "seek" || v.phase === "hide" || v.phase === "reveal");
    let tuples: PropTuple[];
    if (meSeeker && this.grid) {
      const live = new Set(v.props.map((p) => p[0]));
      for (const p of v.props) this.memory.set(p[0], p);
      // forget remembered props whose spot I can see now but that aren't there anymore
      for (const [id, p] of this.memory) {
        if (live.has(id)) continue;
        const cx = p[2] + 0.5, cy = p[3] + 0.5;
        if (this.canSee(v, cx, cy)) this.memory.delete(id);
      }
      tuples = [...this.memory.values()];
    } else {
      tuples = v.props;
    }
    const selfPid = v.players.find((p) => p.id === v.you.id)?.pid;
    const hiderPids = new Set(v.players.filter((p) => p.pid && p.id !== v.you.id).map((p) => p.pid!));
    return tuples.map((p) => ({
      id: p[0], kind: p[1], x: p[2], y: p[3], rot: p[4], wobble: p[5],
      mark: p[0] === selfPid ? 2 : p[0] === v.you.nextDisFrom ? 1 : hiderPids.has(p[0]) && v.you.role !== "seeker" ? 3 : 0,
    }));
  }

  private canSee(v: View, x: number, y: number): boolean {
    if (!this.grid) return false;
    const me = v.you;
    const d = Math.hypot(x - me.x, y - me.y);
    if (d <= 2.0 && hasLineOfSight(this.grid, me, { x, y })) return true;
    if (d > me.flashRange - 0.3) return false;
    let ang = Math.abs(Math.atan2(y - me.y, x - me.x) - me.dir);
    if (ang > Math.PI) ang = 2 * Math.PI - ang;
    return ang < 0.4 && hasLineOfSight(this.grid, me, { x, y });
  }

  /** A torch without a shadow map would shine through walls: end its beam at the first wall instead. */
  private torchReach(x: number, y: number, dir: number, range: number, mine: boolean): number {
    if (!this.grid || (mine && this.scene.torchShadows)) return range;
    for (let d = 0.4; d < range; d += 0.2) {
      if (wallsBetween(this.grid, { x, y }, { x: x + Math.cos(dir) * d, y: y + Math.sin(dir) * d }, 1) > 0) return Math.max(1, d);
    }
    return range;
  }

  private mood(v: View): Mood {
    if (v.phase === "lobby" || v.phase === "roundEnd" || v.phase === "matchEnd") return "bright";
    if (v.you.role === "ghost" || v.you.role === "spectator") return "ghost";
    if (v.you.role === "seeker") return v.phase === "seek" ? "seek" : "closet";
    return "hide"; // the dark is only for the seeker
  }

  private loop = (now: number) => {
    const real = (now - this.last) / 1000, dt = Math.min(0.1, real);
    this.last = now;
    const v = this.view;
    // input
    const mv = this.input.vector();
    // sprint only means something for an undisguised hider on the move
    const sprint = this.input.sprint() && v?.you.role === "hider" && !v.you.dis && (mv.x !== 0 || mv.y !== 0);
    if (mv.x !== this.sent.x || mv.y !== this.sent.y || sprint !== this.sent.s) {
      this.sent = { x: mv.x, y: mv.y, s: sprint, at: now };
      this.sendMove();
    }
    if (v && this.layout) {
      const ents: EntityDraw[] = [];
      const ahead = this.grid ? this.predictor.step(v, this.grid, mv.x, mv.y, Math.min(0.4, real), now / 1000, sprint) : null;
      const walking = mv.x !== 0 || mv.y !== 0;
      const over = v.phase === "roundEnd" || v.phase === "matchEnd", won = this.store.state.summary?.seekerWon;
      for (let p of v.players) {
        if (p.dis) continue; // drawn as its prop
        const own = !!ahead && p.id === v.you.id;
        if (own) p = { ...p, x: ahead.x, y: ahead.y, moving: walking, dir: walking ? Math.atan2(mv.y, mv.x) : p.dir };
        ents.push({
          id: p.id, x: p.x, y: p.y, exact: own, dir: p.dir, color: this.colors.get(p.id) ?? 0, look: this.look(p.id), role: p.role,
          cheer: over && won !== undefined && (p.role === "seeker") === won && p.role !== "spectator" && (won || p.role === "hider"),
          moving: !!p.moving, caught: p.caught ?? 0, stun: p.stun ?? 0, talk: p.talk ?? 0,
          battery: p.id === v.you.id ? v.you.battery : 100,
          range: p.role === "seeker" ? this.torchReach(p.x, p.y, p.dir, p.id === v.you.id ? v.you.flashRange : RULES.flashlightRange, p.id === v.you.id) : undefined,
        });
      }
      this.scene.lighting.shadowOwner = v.you.role === "seeker" ? v.you.id : "";
      this.scene.setEntities(ents, dt);
      this.scene.setProps(this.propsToDraw(v));
      this.scene.setBatteries(v.you.role === "seeker" || v.you.role === "hider" ? v.batteries : v.batteries);
      this.scene.setRipples(v.ripples);
      this.scene.setToys(v.toys);
      this.scene.setBeacons(v.beacons);
      this.scene.setHalos(v.you.role === "seeker" ? [] : (v.team ?? []).filter((t) => t[1] === "saint" && t[2] > 0).map((t) => t[0]));
      const pid = v.players.find((p) => p.id === v.you.id)?.pid;
      const pos = this.scene.entityPos(v.you.id) ?? (pid ? this.scene.propWorld(pid) : null);
      const fx = pos?.x ?? v.you.x, fy = pos?.z ?? v.you.y;
      this.scene.frame(dt, fx, fy, mv.x, mv.y, this.mood(v));
      this.framesDrawn++;
    }
    this.raf = requestAnimationFrame(this.loop);
  };

  dispose() {
    cancelAnimationFrame(this.raf);
    clearInterval(this.keepaliveTimer);
    window.removeEventListener("resize", this.onResize);
    window.removeEventListener("blur", this.zeroInput);
    document.removeEventListener("visibilitychange", this.zeroInput);
    clearTimeout(this.noticeTimer);
    this.transport.onConn = null;
    this.unprefs();
    this.voice?.dispose();
    this.mic.stop();
    this.unsub();
    this.input.dispose();
    this.scene.dispose();
  }
}
