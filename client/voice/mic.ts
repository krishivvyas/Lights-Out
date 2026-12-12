/**
 * Microphone loudness for "Don't laugh!". Audio never leaves this file: it is analysed in the browser, nothing is
 * recorded or uploaded, and the game only receives one loudness number (0..1). Opt-in, off by default.
 */
export type MicState = "off" | "asking" | "on" | "muted" | "denied";

export class Mic {
  state: MicState = "off";
  /** smoothed loudness 0..1 */
  level = 0;
  /** recent loudness history, newest last (drives the waveform) */
  readonly history = new Float32Array(48);
  /** the live stream, shared with proximity voice */
  stream: MediaStream | null = null;
  private ctx: AudioContext | null = null;
  private analyser: AnalyserNode | null = null;
  private buf = new Float32Array(1024);
  private timer: ReturnType<typeof setInterval> | null = null;
  private sent = 0;
  private sentAt = 0;
  private fns = new Set<() => void>();

  constructor(private send: (v: number) => void) {}

  subscribe = (fn: () => void) => { this.fns.add(fn); return () => { this.fns.delete(fn); }; };
  getState = () => this.state;
  private set(s: MicState) { this.state = s; for (const f of this.fns) f(); }

  /** off → on, on ↔ muted */
  async toggle() {
    if (this.state === "asking") return;
    if (this.state === "on") { this.mute(true); return; }
    if (this.state === "muted") { this.mute(false); return; }
    if (!navigator.mediaDevices?.getUserMedia) { this.set("denied"); return; }
    this.set("asking");
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: false } });
      if ((this.state as MicState) !== "asking") { stream.getTracks().forEach((t) => t.stop()); return; } // left the game meanwhile
      this.stream = stream;
      this.ctx = new AudioContext();
      this.analyser = this.ctx.createAnalyser();
      this.analyser.fftSize = 1024;
      this.ctx.createMediaStreamSource(stream).connect(this.analyser); // not connected to the speakers
      stream.getAudioTracks()[0]?.addEventListener("ended", () => this.stop());
      this.timer = setInterval(() => this.tick(), 50);
      this.set("on");
      this.apply();
    } catch {
      this.set("denied");
    }
  }

  private open = true;
  /** push-to-talk: the mic only listens while open */
  setOpen(open: boolean) { this.open = open; this.apply(); }
  private apply() { this.stream?.getAudioTracks().forEach((t) => { t.enabled = this.open && this.state !== "muted"; }); }

  private mute(m: boolean) {
    this.set(m ? "muted" : "on");
    this.apply();
  }

  private tick() {
    if (!this.analyser) return;
    this.analyser.getFloatTimeDomainData(this.buf);
    let sum = 0;
    for (const v of this.buf) sum += v * v;
    // -50 dB (a quiet room) → 0, -12 dB (a proper laugh) → 1
    const db = 20 * Math.log10(Math.sqrt(sum / this.buf.length) + 1e-7);
    const raw = this.state === "muted" ? 0 : Math.max(0, Math.min(1, (db + 50) / 38));
    this.level += (raw - this.level) * (raw > this.level ? 0.7 : 0.25);
    this.history.copyWithin(0, 1);
    this.history[this.history.length - 1] = this.level;
    // at most 10 messages a second, only when it changed
    const q = this.level < 0.04 ? 0 : Math.round(this.level * 20) / 20;
    const now = performance.now();
    if (q !== this.sent && now - this.sentAt >= 100) { this.sent = q; this.sentAt = now; this.send(q); }
  }

  stop() {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
    this.stream?.getTracks().forEach((t) => t.stop());
    this.stream = null;
    void this.ctx?.close().catch(() => {});
    this.ctx = null;
    this.analyser = null;
    this.level = 0;
    this.history.fill(0);
    if (this.sent) { this.sent = 0; this.send(0); }
    this.set("off");
  }
}
