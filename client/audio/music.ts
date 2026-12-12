/**
 * Adaptive procedural music (Tone.js, loaded on demand). One 16th-note clock drives three moods; intensity 0..1
 * fades layers in (bass → percussion → high strings) and quickens the pulse.
 */
import * as Tone from "tone";

export type MusicMood = "home" | "hide" | "seek" | "silent";

// a sleepy loop: Am9 – Fmaj7 – C – E7sus
const CHORDS = [["A3", "C4", "E4", "B4"], ["F3", "A3", "C4", "E4"], ["G3", "C4", "E4", "G4"], ["E3", "A3", "B3", "D4"]];
const BASS = ["A1", "F1", "C2", "E1"];
const SITAR = ["A4", "C5", "D5", "E5", "G5", "A5", "E5", "D5"];
const SITAR_STEPS = [0, -1, 3, -1, 4, -1, -1, 2, -1, 3, -1, -1, 1, -1, 0, -1];
const TABLA = "x..o..x.x.o...oo"; // x = deep "ge", o = ringing "na"
const PIZZ = ["A3", "E4", "C4", "E4", "B3", "D4", "C4", "G#3"];

export class Music {
  private out: Tone.Gain;
  private layers: Record<"home" | "hide" | "seek", Tone.Gain>;
  private perc: Tone.Gain;
  private high: Tone.Gain;
  private nodes: { dispose(): unknown }[] = [];
  private mood: MusicMood = "silent";
  private intensity = 0;
  private step = 0;
  private lastT = -1;
  private clock: number;
  private tp: ReturnType<typeof Tone.getTransport>;

  constructor(ctx: AudioContext, dest: AudioNode) {
    Tone.setContext(new Tone.Context(ctx));
    this.tp = Tone.getTransport();
    const keep = <T extends { dispose(): unknown }>(n: T): T => { this.nodes.push(n); return n; };
    this.out = keep(new Tone.Gain(0.9));
    this.out.connect(dest);
    const mk = () => keep(new Tone.Gain(0).connect(this.out));
    this.layers = { home: mk(), hide: mk(), seek: mk() };
    this.perc = keep(new Tone.Gain(0).connect(this.layers.seek));
    this.high = keep(new Tone.Gain(0).connect(this.layers.seek));

    const soft = keep(new Tone.Filter(1400, "lowpass").connect(this.layers.home));
    const keys = keep(new Tone.PolySynth(Tone.FMSynth, { harmonicity: 2, modulationIndex: 1.2, envelope: { attack: 0.02, decay: 0.8, sustain: 0.15, release: 1.4 }, volume: -19 }).connect(soft));
    const bass = keep(new Tone.Synth({ oscillator: { type: "triangle" }, envelope: { attack: 0.02, decay: 0.5, sustain: 0.25, release: 0.4 }, volume: -13 }).connect(this.layers.home));
    const sitar = keep(new Tone.FMSynth({ harmonicity: 3, modulationIndex: 6, envelope: { attack: 0.002, decay: 0.35, sustain: 0, release: 0.3 }, portamento: 0.02, volume: -22 }).connect(soft));
    const tabla = keep(new Tone.MembraneSynth({ pitchDecay: 0.03, octaves: 2.5, envelope: { attack: 0.001, decay: 0.28, sustain: 0, release: 0.1 }, volume: -20 }).connect(this.layers.home));
    const brush = keep(new Tone.NoiseSynth({ noise: { type: "pink" }, envelope: { attack: 0.01, decay: 0.08, sustain: 0 }, volume: -34 }).connect(this.layers.home));

    const pizz = keep(new Tone.Synth({ oscillator: { type: "triangle" }, envelope: { attack: 0.002, decay: 0.16, sustain: 0, release: 0.1 }, volume: -13 }).connect(this.layers.hide));
    const clock = keep(new Tone.MembraneSynth({ pitchDecay: 0.005, octaves: 1.5, envelope: { attack: 0.001, decay: 0.04, sustain: 0, release: 0.02 }, volume: -19 }).connect(this.layers.hide));

    const dark = keep(new Tone.Filter(520, "lowpass").connect(this.layers.seek));
    const pad = keep(new Tone.PolySynth(Tone.AMSynth, { harmonicity: 1.5, envelope: { attack: 1.6, decay: 0.5, sustain: 0.7, release: 2.5 }, volume: -20 }).connect(dark));
    const heart = keep(new Tone.MembraneSynth({ pitchDecay: 0.05, octaves: 3, envelope: { attack: 0.002, decay: 0.25, sustain: 0, release: 0.1 }, volume: -9 }).connect(this.layers.seek));
    const tap = keep(new Tone.MembraneSynth({ pitchDecay: 0.01, octaves: 2, envelope: { attack: 0.001, decay: 0.09, sustain: 0, release: 0.05 }, volume: -20 }).connect(this.perc));
    const strings = keep(new Tone.PolySynth(Tone.Synth, { oscillator: { type: "sawtooth" }, envelope: { attack: 0.04, decay: 0.1, sustain: 0.2, release: 0.1 }, volume: -32 }).connect(this.high));

    this.clock = this.tp.scheduleRepeat((t) => {
      // Tone moves notes that are already late to "now", and synths refuse two notes at one instant: skip late steps
      if (t <= ctx.currentTime + 0.005 || t <= this.lastT + 0.01) return;
      this.lastT = t;
      const s = this.step++ % 64, bar = s >> 4, i = s % 16;
      if (this.mood === "home") {
        if (i === 0) keys.triggerAttackRelease(CHORDS[bar], "2n", t, 0.6);
        if (i === 10) keys.triggerAttackRelease(CHORDS[bar].slice(1), "8n", t, 0.35);
        if (i === 0 || i === 7 || i === 10) bass.triggerAttackRelease(BASS[bar], "8n", t, i ? 0.5 : 0.8);
        const n = SITAR_STEPS[(i + bar * 5) % 16];
        if (n >= 0 && bar % 2) sitar.triggerAttackRelease(SITAR[(n + bar) % SITAR.length], "16n", t, 0.6);
        if (TABLA[i] === "x") tabla.triggerAttackRelease("A1", "16n", t, 0.7);
        if (TABLA[i] === "o") tabla.triggerAttackRelease("E3", "16n", t, 0.4);
        if (i % 4 === 2) brush.triggerAttackRelease("16n", t, 0.6);
      } else if (this.mood === "hide") {
        if (i % 2 === 0 && i % 8 !== 6) pizz.triggerAttackRelease(PIZZ[(i / 2 + bar * 3) % 8], "16n", t, i % 4 ? 0.5 : 0.9);
        if (i % 4 === 0) clock.triggerAttackRelease(i % 8 ? "C5" : "G5", "32n", t, 0.7);
        else if (this.intensity > 0.6 && i % 4 === 2) clock.triggerAttackRelease("C5", "32n", t, 0.4);
      } else if (this.mood === "seek") {
        if (i === 0 && bar % 2 === 0) pad.triggerAttackRelease(bar ? ["F2", "C3", "E3"] : ["A2", "E3", "B3"], "1m", t, 0.6);
        // lub-dub; twice as often once things get close
        const beat = i % (this.intensity > 0.55 ? 8 : 16);
        if (beat === 0) heart.triggerAttackRelease("A0", "16n", t, 0.6 + this.intensity * 0.4);
        if (beat === 2) heart.triggerAttackRelease("G0", "16n", t, 0.35 + this.intensity * 0.4);
        if ("x.x.xx.x"[i % 8] === "x") tap.triggerAttackRelease(i % 3 ? "A2" : "D3", "32n", t, 0.5);
        if (i % 2 === 0) strings.triggerAttackRelease(bar % 2 ? ["E5", "F5"] : ["E5", "B5"], "32n", t, 0.5);
      }
    }, "16n");
  }

  set(mood: MusicMood, intensity: number) {
    this.intensity = Math.max(0, Math.min(1, intensity));
    const k = this.intensity;
    if (mood !== this.mood) {
      this.mood = mood;
      this.step = 0;
      for (const n of ["home", "hide", "seek"] as const) this.layers[n].gain.rampTo(n === mood ? 1 : 0, 0.8);
      if (mood === "silent") this.tp.pause();
      else this.tp.start();
    }
    this.perc.gain.rampTo(Math.max(0, Math.min(1, (k - 0.3) / 0.3)), 0.8);
    this.high.gain.rampTo(Math.max(0, Math.min(1, (k - 0.6) / 0.3)), 0.8);
    const bpm = mood === "home" ? 82 : mood === "hide" ? 96 + k * 54 : 66 + k * 44;
    if (Math.abs(this.tp.bpm.value - bpm) > 2) this.tp.bpm.rampTo(bpm, 0.5);
  }

  dispose() {
    this.tp.clear(this.clock);
    this.tp.stop();
    for (const n of this.nodes) n.dispose();
  }
}
