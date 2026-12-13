/**
 * The app's one AudioContext: volume buses, positional sound effects, music. Created on the first tap (autoplay and
 * iOS rules). Positional sounds use the same wall rules as proximity voice.
 */
import type { Music, MusicMood } from "./music";
import { playSfx, type SfxName } from "./sfx";
import { wallsBetween, type Grid } from "../../shared/grid";
import { RULES } from "../../shared/rules";

export interface Volumes { master: number; music: number; sfx: number; voice: number; muted: boolean }
const KEY = "lo.volumes";
const DEFAULTS: Volumes = { master: 0.8, music: 0.5, sfx: 0.9, voice: 1, muted: false };

function load(): Volumes {
  try { return { ...DEFAULTS, ...JSON.parse(localStorage.getItem(KEY) ?? "{}") }; } catch { return { ...DEFAULTS }; }
}

class GameAudio {
  ctx: AudioContext | null = null;
  vol = load();
  private master!: GainNode;
  private sfxBus!: GainNode;
  musicBus!: GainNode;
  private duck!: GainNode;
  /** proximity voice (Phase 9) plugs in here */
  voiceBus!: GainNode;
  private music: Music | null = null;
  private loadingMusic = false;
  want: { mood: MusicMood; k: number } = { mood: "silent", k: 0 };
  private musicAt = 0;
  private listener = { x: 0, y: 0, ghost: false };
  private grid: Grid | null = null;
  private lastAt = new Map<SfxName, number>();
  private fns = new Set<() => void>();
  private ready = false;
  subscribe = (fn: () => void) => { this.fns.add(fn); return () => { this.fns.delete(fn); }; };
  getVol = () => this.vol;

  /** call once: unlocks on the first gesture, sleeps in the background */
  init() {
    if (this.ready) return;
    this.ready = true;
    if (import.meta.env.DEV) (window as unknown as { __audio: unknown }).__audio = this; // browser tests
    const unlock = () => this.unlock();
    for (const ev of ["pointerdown", "keydown", "touchend"]) window.addEventListener(ev, unlock, { passive: true });
    document.addEventListener("visibilitychange", () => {
      if (!this.ctx) return;
      if (document.hidden) void this.ctx.suspend(); else void this.ctx.resume();
    });
    // iOS: coming back from the app switcher or the back-forward cache leaves the context "interrupted";
    // resume() works again on the next tap, which the listeners above already catch
    addEventListener("pageshow", () => { if (this.ctx && !document.hidden) void this.ctx.resume().catch(() => {}); });
  }

  private unlock() {
    if (!this.ctx) {
      const c = (this.ctx = new AudioContext({ latencyHint: "interactive" }));
      const limiter = c.createDynamicsCompressor();
      limiter.threshold.value = -8;
      limiter.ratio.value = 8;
      this.master = c.createGain();
      this.master.connect(limiter).connect(c.destination);
      this.sfxBus = c.createGain();
      this.voiceBus = c.createGain();
      this.duck = c.createGain();
      this.musicBus = c.createGain();
      this.musicBus.connect(this.duck).connect(this.master);
      this.sfxBus.connect(this.master);
      this.voiceBus.connect(this.master);
      this.applyVolumes();
      // iOS: a silent buffer inside the gesture opens the audio route
      const s = c.createBufferSource();
      s.buffer = c.createBuffer(1, 1, 22050);
      s.connect(c.destination);
      s.start();
      this.ensureMusic();
    }
    if (this.ctx.state !== "running" && !document.hidden) void this.ctx.resume();
  }

  setVol(patch: Partial<Volumes>) {
    this.vol = { ...this.vol, ...patch };
    try { localStorage.setItem(KEY, JSON.stringify(this.vol)); } catch { /* private mode */ }
    if (this.ctx) this.applyVolumes();
    this.ensureMusic();
    for (const f of this.fns) f();
  }

  private applyVolumes() {
    const t = this.ctx!.currentTime, v = this.vol;
    this.master.gain.setTargetAtTime(v.muted ? 0 : v.master, t, 0.03);
    this.musicBus.gain.setTargetAtTime(v.music, t, 0.05);
    this.sfxBus.gain.setTargetAtTime(v.sfx, t, 0.03);
    this.voiceBus.gain.setTargetAtTime(v.voice, t, 0.03);
  }

  // ---------------------------------------------------------------- music
  /** safe to call every tick: the same mood is only refreshed twice a second */
  setMusic(mood: MusicMood, intensity = 0) {
    const now = performance.now();
    if (mood === this.want.mood && now - this.musicAt < 500) return;
    this.musicAt = now;
    this.want = { mood, k: intensity };
    if (this.music) this.music.set(mood, intensity);
    else this.ensureMusic();
  }

  private ensureMusic() {
    if (this.music || this.loadingMusic || !this.ctx || this.vol.muted || this.vol.music <= 0 || this.want.mood === "silent") return;
    this.loadingMusic = true;
    import("./music")
      .then(({ Music }) => {
        this.music = new Music(this.ctx!, this.musicBus);
        this.music.set(this.want.mood, this.want.k);
      })
      .catch((e) => console.warn("music unavailable", e))
      .finally(() => { this.loadingMusic = false; });
  }

  /** −6 dB on the music while someone nearby is talking */
  setDuck(on: boolean) {
    if (this.ctx) this.duck.gain.setTargetAtTime(on ? 0.5 : 1, this.ctx.currentTime, on ? 0.08 : 0.5);
  }

  // ---------------------------------------------------------------- effects
  setListener(x: number, y: number, grid: Grid | null, ghost: boolean) {
    this.listener.x = x;
    this.listener.y = y;
    this.listener.ghost = ghost;
    this.grid = grid;
  }

  /** a sound with no place in the world (UI, stingers) */
  play(name: SfxName, gain = 1) {
    const c = this.ctx;
    if (!c || c.state !== "running" || this.vol.muted) return;
    const g = c.createGain();
    g.gain.value = gain;
    this.fire(c, g, g, name);
  }

  /** a sound somewhere in the house: quieter with distance, duller and quieter behind walls, panned left/right */
  playAt(name: SfxName, x: number, y: number, range: number, gain = 1) {
    const c = this.ctx;
    if (!c || c.state !== "running" || this.vol.muted) return;
    const { x: lx, y: ly, ghost } = this.listener;
    const d = Math.hypot(x - lx, y - ly);
    const k = d <= 1 ? 1 : 1 - (0.8 * (d - 1)) / Math.max(1, range - 1); // still audible at the edge of its range
    if (k <= 0.02) return;
    const walls = this.grid && !ghost ? wallsBetween(this.grid, { x: lx, y: ly }, { x, y }, 4) : 0;
    const f = c.createBiquadFilter(), g = c.createGain(), p = c.createStereoPanner();
    f.type = "lowpass";
    f.frequency.value = walls ? Math.max(900, 5000 / (walls + 1)) : 18000;
    g.gain.value = gain * k * Math.pow(1 - RULES.wallVoiceLoss, walls);
    p.pan.value = Math.max(-0.85, Math.min(0.85, (x - lx) / 6));
    f.connect(g).connect(p);
    this.fire(c, f, p, name);
  }

  private fire(c: AudioContext, input: AudioNode, output: AudioNode, name: SfxName) {
    // the same sound twice within 30 ms is just louder: skip it
    if (c.currentTime - (this.lastAt.get(name) ?? -1) < 0.03) return;
    this.lastAt.set(name, c.currentTime);
    output.connect(this.sfxBus);
    playSfx(c, input, name);
    setTimeout(() => output.disconnect(), 4000);
  }
}

export const audio = new GameAudio();
