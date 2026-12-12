/**
 * Voice between browsers (WebRTC mesh). The server only relays the handshake and says how loud each person is for you;
 * sound never touches it. The player with the smaller id always makes the offer, so two offers can't collide.
 */
import { audio } from "../audio/audio";
import type { ClientMsg, IceServer, RosterEntry, View, VoiceMode } from "../../shared/types";
import type { Mic } from "./mic";

type Signal =
  | { k: "hi"; re?: boolean }
  | { k: "offer" | "answer"; s: string; sdp: string }
  | { k: "ice"; s: string; c: RTCIceCandidateInit };

interface Peer {
  id: string;
  /** one connection attempt; stale answers and candidates are ignored */
  session: string;
  pc: RTCPeerConnection;
  sender: RTCRtpSender | null;
  sending: boolean;
  early: RTCIceCandidateInit[];
  stream: MediaStream | null;
  el: HTMLAudioElement | null;
  nodes: { src: MediaStreamAudioSourceNode; low: BiquadFilterNode; gain: GainNode; pan: StereoPannerNode } | null;
  since: number;
  badSince: number;
}

const CONNECT_TIMEOUT = 12_000, LOST_AFTER = 5_000, MAX_TRIES = 4;

export class VoiceMesh {
  /** true when somebody couldn't be reached (strict networks need a TURN relay) */
  blocked = false;
  muted = new Set<string>();
  private active = false;
  private me = "";
  private ice: RTCIceServer[] = [];
  private mode: VoiceMode = "proximity";
  private isPublic = false;
  private humans = new Set<string>();
  private peers = new Map<string, Peer>();
  private tries = new Map<string, number>();
  private view: View | null = null;
  private talkHeld = false;
  private timer = setInterval(() => this.watch(), 1500);
  private unsub: () => void;

  constructor(private mic: Mic, private send: (m: ClientMsg) => void, private onChange: () => void) {
    this.unsub = mic.subscribe(() => this.refresh());
  }

  welcome(me: string, ice: IceServer[]) {
    // a reconnect keeps running calls; a different seat starts over
    if (me !== this.me) this.closeAll();
    this.me = me;
    this.ice = ice;
  }

  roster(list: RosterEntry[], mode: VoiceMode, isPublic: boolean) {
    this.mode = mode;
    this.isPublic = isPublic;
    const now = new Set(list.filter((r) => !r.bot && r.connected && r.id !== this.me).map((r) => r.id));
    for (const id of this.peers.keys()) if (!now.has(id)) this.close(id);
    for (const id of this.tries.keys()) if (!now.has(id)) this.tries.delete(id);
    const fresh = [...now].filter((id) => !this.humans.has(id));
    this.humans = now;
    if (this.active) for (const id of fresh) this.signal(id, { k: "hi" });
    this.refresh();
  }

  /** Friends' rooms connect by themselves (you can listen without a mic). With strangers nothing connects until you tap the mic. */
  private refresh() {
    const wants = this.mode !== "off" && !!this.me && (!this.isPublic || this.mic.state === "on" || this.mic.state === "muted" || this.active);
    if (wants && !this.active) {
      this.active = true;
      for (const id of this.humans) this.signal(id, { k: "hi" });
    } else if (!wants && this.active) {
      this.active = false;
      this.closeAll();
    }
    this.gate();
    this.route();
  }

  hold(on: boolean) { if (on !== this.talkHeld) { this.talkHeld = on; this.gate(); } }
  private gate() { this.mic.setOpen(this.mode !== "ptt" || this.talkHeld); }

  toggleMute(id: string) {
    if (this.muted.has(id)) this.muted.delete(id); else this.muted.add(id);
    this.mix();
    this.onChange();
  }

  // ---------------------------------------------------------------- handshake
  private signal(to: string, data: Signal) { this.send({ t: "signal", to, data }); }
  private offers(id: string) { return this.me < id; }

  async onSignal(from: string, raw: unknown) {
    const m = raw as Signal;
    if (!this.active || !m || typeof m !== "object" || !this.humans.has(from)) return;
    try {
      if (m.k === "hi") {
        // they just arrived (or reloaded): the offering side starts a fresh call
        if (this.offers(from)) await this.call(from);
        else if (!m.re) this.signal(from, { k: "hi", re: true });
      } else if (m.k === "offer" && !this.offers(from)) {
        const p = this.open(from, m.s);
        await p.pc.setRemoteDescription({ type: "offer", sdp: m.sdp });
        const tr = p.pc.getTransceivers()[0];
        if (tr) { tr.direction = "sendrecv"; p.sender = tr.sender; }
        await p.pc.setLocalDescription(await p.pc.createAnswer());
        this.signal(from, { k: "answer", s: m.s, sdp: p.pc.localDescription!.sdp });
        await this.flushIce(p);
        this.route();
      } else if (m.k === "answer") {
        const p = this.peers.get(from);
        if (!p || p.session !== m.s || p.pc.signalingState !== "have-local-offer") return;
        await p.pc.setRemoteDescription({ type: "answer", sdp: m.sdp });
        await this.flushIce(p);
      } else if (m.k === "ice") {
        const p = this.peers.get(from);
        if (!p || p.session !== m.s) return;
        if (p.pc.remoteDescription) await p.pc.addIceCandidate(m.c); else p.early.push(m.c);
      }
    } catch (e) {
      console.warn("voice handshake", e);
    }
  }

  private async flushIce(p: Peer) { for (const c of p.early.splice(0)) await p.pc.addIceCandidate(c); }

  private async call(id: string) {
    const p = this.open(id, Math.random().toString(36).slice(2, 10));
    p.sender = p.pc.addTransceiver("audio", { direction: "sendrecv" }).sender;
    await p.pc.setLocalDescription(await p.pc.createOffer());
    if (this.peers.get(id) === p) this.signal(id, { k: "offer", s: p.session, sdp: p.pc.localDescription!.sdp });
    this.route();
  }

  private open(id: string, session: string): Peer {
    this.close(id);
    const pc = new RTCPeerConnection({ iceServers: this.ice });
    const p: Peer = { id, session, pc, sender: null, sending: false, early: [], stream: null, el: null, nodes: null, since: performance.now(), badSince: 0 };
    pc.onicecandidate = (e) => { if (e.candidate) this.signal(id, { k: "ice", s: session, c: e.candidate.toJSON() }); };
    pc.ontrack = (e) => { p.stream = e.streams[0] ?? new MediaStream([e.track]); this.plug(p); this.mix(); };
    pc.onconnectionstatechange = () => {
      const s = pc.connectionState;
      if (s === "connected") { p.badSince = 0; this.tries.delete(id); this.blocked = false; this.onChange(); }
      else if (s === "failed" || s === "disconnected") p.badSince ||= performance.now();
    };
    this.peers.set(id, p);
    return p;
  }

  private close(id: string) {
    const p = this.peers.get(id);
    if (!p) return;
    this.peers.delete(id);
    p.pc.onicecandidate = p.pc.ontrack = p.pc.onconnectionstatechange = null;
    p.pc.close();
    if (p.nodes) for (const n of Object.values(p.nodes)) n.disconnect();
    if (p.el) p.el.srcObject = null;
  }
  private closeAll() { for (const id of [...this.peers.keys()]) this.close(id); this.tries.clear(); }

  /** rebuild calls that never connected or died */
  private watch() {
    if (!this.active) return;
    const now = performance.now();
    for (const id of this.humans) {
      const p = this.peers.get(id);
      if (p) {
        if (!p.nodes && p.stream) this.plug(p); // sound may have been unlocked after the call connected
        if (p.pc.connectionState === "connected") continue;
        if (now - p.since < CONNECT_TIMEOUT && !(p.badSince && now - p.badSince > LOST_AFTER)) continue;
      }
      const n = (this.tries.get(id) ?? 0) + 1;
      if (n > MAX_TRIES) continue;
      this.tries.set(id, n);
      if (p) {
        if (n === MAX_TRIES) { this.blocked = true; this.onChange(); }
        this.close(id);
      }
      // no answer at all usually means they haven't turned voice on yet: they say hi when they do
      this.signal(id, { k: "hi" });
      if (p && this.offers(id)) void this.call(id).catch(() => {});
    }
    this.mix();
  }

  // ---------------------------------------------------------------- sound
  private plug(p: Peer) {
    const c = audio.ctx;
    if (!c || !p.stream || p.nodes) return;
    // Chrome only delivers remote sound to Web Audio while some media element plays the stream
    p.el = new Audio();
    p.el.muted = true;
    p.el.srcObject = p.stream;
    void p.el.play().catch(() => {});
    const src = c.createMediaStreamSource(p.stream), low = c.createBiquadFilter(), gain = c.createGain(), pan = c.createStereoPanner();
    low.type = "lowpass";
    low.frequency.value = 18000;
    gain.gain.value = 0;
    src.connect(low).connect(gain).connect(pan).connect(audio.voiceBus);
    p.nodes = { src, low, gain, pan };
  }

  onView(v: View) { this.view = v; this.mix(); this.route(); }

  /** volume, muffling and left/right for everybody, as told by the server */
  private mix() {
    const c = audio.ctx;
    if (!c || !this.view) return;
    let talking = false;
    const heard = new Map((this.view.voice ?? []).map((h) => [h[0], h]));
    for (const p of this.peers.values()) {
      if (!p.nodes) continue;
      const h = this.muted.has(p.id) ? undefined : heard.get(p.id), t = c.currentTime;
      p.nodes.gain.gain.setTargetAtTime(h ? h[1] : 0, t, h ? 0.04 : 0.06);
      if (!h) continue;
      p.nodes.low.frequency.setTargetAtTime(h[2] === CLOSET ? 600 : h[2] ? Math.max(900, 5000 / (h[2] + 1)) : 18000, t, 0.08);
      p.nodes.pan.pan.setTargetAtTime(h[3], t, 0.1);
      if (h[4] && h[1] > 0.15) talking = true;
    }
    audio.setDuck(talking);
  }

  /** only send my voice to people who are allowed to hear it right now */
  private route() {
    const list = this.view?.voiceTo ?? [], to = new Set(list === "*" ? this.humans : list);
    const track = this.mic.stream?.getAudioTracks()[0] ?? null;
    for (const p of this.peers.values()) {
      const on = !!track && to.has(p.id);
      if (!p.sender || on === p.sending) continue;
      p.sending = on;
      p.sender.replaceTrack(on ? track : null).catch(() => { p.sending = !on; });
    }
  }

  /** for tests */
  stats() {
    return [...this.peers.values()].map((p) => ({ id: p.id, state: p.pc.connectionState, sending: p.sending, gain: p.nodes ? +p.nodes.gain.gain.value.toFixed(2) : null }));
  }

  dispose() {
    clearInterval(this.timer);
    this.unsub();
    this.closeAll();
    audio.setDuck(false);
  }
}

/** matches CLOSET_MUFFLE in shared/views.ts */
const CLOSET = 9;
