/** Every sound effect, synthesized with plain Web Audio (no samples). Works on any BaseAudioContext, so tests can render offline. */
export type SfxName =
  | "poof" | "unpoof" | "hop" | "scrape" | "patter" | "bonk" | "whiff" | "catch" | "caughtYou" | "giggle" | "pickup" | "listen" | "thunder"
  | "boo_thump" | "boo_giggle" | "boo_pan" | "last30" | "roundStart" | "seekStart" | "denied" | "win" | "levelUp" | "lose" | "fanfare"
  | "tick" | "batteryLow" | "woo" | "click" | "confetti" | "emote" | "stepWood" | "stepTile" | "stepRug" | "teleport" | "toy" | "revive";

type Ctx = BaseAudioContext;
const noiseBufs = new WeakMap<Ctx, AudioBuffer>();
function noiseBuf(c: Ctx) {
  let b = noiseBufs.get(c);
  if (!b) {
    b = c.createBuffer(1, c.sampleRate * 2, c.sampleRate);
    const d = b.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    noiseBufs.set(c, b);
  }
  return b;
}

class Voice {
  constructor(private c: Ctx, private out: AudioNode, private t0: number) {}
  private env(at: number, dur: number, vol: number, attack: number) {
    const g = this.c.createGain(), t = this.t0 + at;
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(vol, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0008, t + Math.max(attack + 0.01, dur));
    g.connect(this.out);
    return g;
  }
  /** pitched blip gliding f0 → f1 */
  tone(at: number, dur: number, f0: number, f1 = f0, vol = 0.3, type: OscillatorType = "sine", attack = 0.005) {
    const o = this.c.createOscillator(), t = this.t0 + at;
    o.type = type;
    o.frequency.setValueAtTime(f0, t);
    if (f1 !== f0) o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
    o.connect(this.env(at, dur, vol, attack));
    o.start(t);
    o.stop(t + dur + 0.05);
  }
  /** filtered noise burst */
  noise(at: number, dur: number, f0: number, f1 = f0, vol = 0.3, type: BiquadFilterType = "bandpass", q = 1, attack = 0.005) {
    const s = this.c.createBufferSource(), f = this.c.createBiquadFilter(), t = this.t0 + at;
    s.buffer = noiseBuf(this.c);
    s.loop = true;
    f.type = type;
    f.Q.value = q;
    f.frequency.setValueAtTime(f0, t);
    f.frequency.exponentialRampToValueAtTime(Math.max(30, f1), t + dur);
    s.connect(f).connect(this.env(at, dur, vol, attack));
    s.start(t, Math.random());
    s.stop(t + dur + 0.05);
  }
  notes(at: number, gap: number, freqs: number[], dur: number, vol: number, type: OscillatorType = "triangle") {
    freqs.forEach((f, i) => { this.tone(at + i * gap, dur, f, f, vol, type); this.tone(at + i * gap, dur * 0.6, f * 2, f * 2, vol * 0.25); });
  }
}

const rnd = (a: number, b: number) => a + Math.random() * (b - a);
function giggle(v: Voice, base: number) {
  const k = rnd(0.92, 1.1);
  for (let i = 0; i < 5; i++) v.tone(i * 0.095, 0.09, base * k * (1 - i * 0.045), base * k * (0.82 - i * 0.04), 0.2, "triangle", 0.015);
}

const C5 = 523.25, D5 = 587.33, E5 = 659.25, G5 = 783.99, A5 = 880, C6 = 1046.5, G4 = 392, A4 = 440, E4 = 329.63, C4 = 261.63;

const BANK: Record<SfxName, (v: Voice) => void> = {
  poof: (v) => { v.noise(0, 0.32, 900, 250, 0.55, "lowpass", 0.6, 0.015); v.tone(0.02, 0.2, 320, 760, 0.16); v.notes(0.1, 0.05, [C6, 1318], 0.18, 0.06, "sine"); },
  unpoof: (v) => { v.noise(0, 0.28, 400, 1100, 0.45, "lowpass", 0.6, 0.01); v.tone(0, 0.18, 700, 300, 0.16); },
  hop: (v) => { v.tone(0, 0.1, 260, 420, 0.14); v.tone(0.28, 0.14, 150, 60, 0.6); v.noise(0.28, 0.07, 500, 200, 0.25, "lowpass"); },
  scrape: (v) => { const p = rnd(0.85, 1.15); v.noise(0, 0.26, 520 * p, 340 * p, 0.5, "bandpass", 3, 0.05); v.noise(0.05, 0.16, 1500 * p, 900, 0.1, "bandpass", 5, 0.03); },
  // quick running feet: three soft thuds, slightly different each time
  patter: (v) => { const p = rnd(0.85, 1.15); for (let i = 0; i < 3; i++) { v.tone(i * 0.09, 0.07, 150 * p, 70, 0.28, "sine", 0.004); v.noise(i * 0.09, 0.05, 900 * p, 400, 0.12, "lowpass", 1, 0.004); } },
  bonk: (v) => { v.tone(0, 0.22, 520, 190, 0.5, "triangle"); v.tone(0, 0.1, 1240, 900, 0.16, "square"); v.tone(0.12, 0.35, 900, 1300, 0.05); },
  whiff: (v) => v.noise(0, 0.2, 700, 2400, 0.28, "bandpass", 1.4, 0.06),
  catch: (v) => { v.notes(0, 0.07, [C5, E5, G5, C6], 0.4, 0.26); v.noise(0, 0.3, 3000, 6000, 0.12, "highpass"); },
  caughtYou: (v) => { v.notes(0, 0.16, [G4, 370, 349, 330], 0.3, 0.24, "sawtooth"); v.tone(0.64, 0.6, 311, 150, 0.2, "sawtooth"); },
  giggle: (v) => giggle(v, 720),
  pickup: (v) => v.notes(0, 0.07, [E5, A5, 1318], 0.2, 0.2, "square"),
  listen: (v) => { v.tone(0, 0.9, 880, 880, 0.12, "sine", 0.1); v.tone(0.12, 1.2, 1320, 1320, 0.07, "sine", 0.2); },
  thunder: (v) => { v.noise(0, 0.12, 2500, 800, 0.4, "lowpass"); v.noise(0.05, 2.2, 260, 60, 0.95, "lowpass", 0.5, 0.08); v.noise(0.7, 1.4, 160, 50, 0.5, "lowpass", 0.5, 0.3); },
  boo_thump: (v) => { v.tone(0, 0.22, 140, 48, 0.7); v.tone(0.26, 0.22, 120, 44, 0.6); },
  boo_giggle: (v) => giggle(v, 640),
  boo_pan: (v) => {
    for (const [f, g] of [[620, 0.2], [1470, 0.14], [2310, 0.1], [3660, 0.05]]) { v.tone(0, 0.9, f, f * 0.99, g, "triangle"); v.tone(0.2, 0.4, f * 1.03, f, g * 0.5, "triangle"); }
    v.noise(0, 0.05, 3000, 3000, 0.3);
  },
  last30: (v) => { v.notes(0, 0.18, [A5, A5, A5], 0.15, 0.2, "square"); v.tone(0.54, 0.5, 1174, 1174, 0.18, "square"); },
  roundStart: (v) => v.notes(0, 0.13, [E4, G4, A4, D5], 0.45, 0.2),
  seekStart: (v) => { v.tone(0, 0.02, 2600, 1800, 0.3, "square"); v.tone(0.05, 0.02, 1800, 1300, 0.2, "square"); v.tone(0.15, 1.1, 110, 92, 0.3, "sawtooth", 0.2); },
  denied: (v) => { v.tone(0, 0.09, 220, 200, 0.2, "square"); v.tone(0.11, 0.12, 185, 160, 0.2, "square"); },
  levelUp: (v) => { v.notes(0, 0.08, [C5, E5, G5, C6, 1318], 0.35, 0.2, "triangle"); v.noise(0.3, 0.4, 4000, 8000, 0.06, "highpass"); },
  win: (v) => v.notes(0, 0.12, [C5, E5, G5, E5, G5, C6], 0.4, 0.22),
  lose: (v) => v.notes(0, 0.2, [A4, G4, E4, C4], 0.5, 0.2),
  fanfare: (v) => { v.notes(0, 0.14, [G4, C5, E5, G5], 0.35, 0.22, "square"); for (const f of [C5, E5, G5, C6]) v.tone(0.62, 1.3, f, f, 0.12, "triangle", 0.02); },
  tick: (v) => { v.tone(0, 0.05, 1500, 1100, 0.22, "triangle"); v.noise(0, 0.02, 4000, 4000, 0.12); },
  batteryLow: (v) => { v.tone(0, 0.08, 990, 990, 0.1, "square"); v.tone(0.14, 0.08, 740, 740, 0.1, "square"); },
  woo: (v) => { v.tone(0, 0.9, 420, 640, 0.14, "sine", 0.25); v.tone(0.4, 0.9, 640, 360, 0.12, "sine", 0.2); },
  click: (v) => { v.tone(0, 0.05, 640, 880, 0.16, "triangle"); v.noise(0, 0.015, 2500, 2500, 0.08); },
  confetti: (v) => { v.noise(0, 0.12, 1200, 3000, 0.5, "bandpass", 0.8); for (let i = 0; i < 6; i++) v.tone(0.1 + i * 0.06, 0.12, rnd(1400, 2800), rnd(1400, 2800), 0.05); },
  emote: (v) => v.tone(0, 0.12, 480, 920, 0.16, "sine", 0.01),
  stepWood: (v) => { v.tone(0, 0.06, rnd(150, 190), 80, 0.2); v.noise(0, 0.04, 700, 300, 0.1, "lowpass"); },
  stepTile: (v) => v.noise(0, 0.05, rnd(1500, 2100), 1200, 0.3, "bandpass", 2),
  stepRug: (v) => v.noise(0, 0.07, 280, 140, 0.9, "lowpass"),
  teleport: (v) => { v.tone(0, 0.5, 300, 1800, 0.16, "sine", 0.02); v.tone(0.05, 0.45, 450, 2400, 0.08, "triangle"); v.noise(0, 0.5, 2000, 6000, 0.12, "bandpass", 2, 0.1); v.notes(0.4, 0.06, [C6, 1318, 1568], 0.25, 0.08, "sine"); },
  toy: (v) => { const p = rnd(0.95, 1.08); v.tone(0, 0.11, 900 * p, 1500 * p, 0.22, "square", 0.004); v.tone(0.13, 0.16, 1250 * p, 820 * p, 0.2, "square", 0.004); },
  revive: (v) => { v.notes(0, 0.09, [G4, C5, E5, G5, C6], 0.6, 0.16, "sine"); v.tone(0.1, 1.2, 1568, 1568, 0.05, "triangle", 0.3); },
};
export const SFX_NAMES = Object.keys(BANK) as SfxName[];

export function playSfx(c: Ctx, out: AudioNode, name: SfxName, when = c.currentTime) {
  BANK[name](new Voice(c, out, when));
}
