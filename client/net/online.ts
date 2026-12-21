/** Online rooms: WebSocket transport with automatic reconnect, and the Quick Join / online-counter calls. */
import PartySocket from "partysocket";
import type { ClientMsg, ServerMsg } from "../../shared/types";
import { Emitter, type Listener, type Transport } from "./transport";

/** where the game server is: VITE_SERVER_HOST if set; local dev talks to `npm run server:dev`;
 *  a deployed build is served by the same Worker as the server, so it uses its own address */
export const SERVER_HOST: string = import.meta.env.VITE_SERVER_HOST || (import.meta.env.DEV ? `${location.hostname}:1999` : location.host);
const local = /^(localhost|127\.|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(SERVER_HOST);
const matchmaker = () => `${local ? "http" : "https"}://${SERVER_HOST}/parties/matchmaker/main`;

export async function quickJoin(): Promise<{ roomCode: string; create: boolean }> {
  const r = await fetch(matchmaker(), { method: "POST", signal: AbortSignal.timeout(6000) });
  if (!r.ok) throw new Error("matchmaker " + r.status);
  return r.json();
}
export async function playersOnline(): Promise<number | null> {
  if (!SERVER_HOST) return null;
  try { return ((await (await fetch(matchmaker(), { signal: AbortSignal.timeout(4000) })).json()) as { humans: number }).humans; } catch { return null; }
}
export function randomCode(): string {
  return [...crypto.getRandomValues(new Uint8Array(4))].map((b) => String.fromCharCode(65 + (b % 26))).join("");
}

export interface RoomRequest { code: string; create?: boolean; pub?: boolean }
export interface OnlineOptions extends RoomRequest { name: string; color: number; look: string; key: string }

/** give up on the first connection after this long and offer Practice */
const UNREACHABLE = 9000;

export class NetTransport implements Transport {
  readonly kind = "online" as const;
  you = "";
  rtt = 0.08;
  onConn: ((up: boolean) => void) | null = null;
  private em = new Emitter();
  private ws: PartySocket;
  private pinger: ReturnType<typeof setInterval>;
  private giveUp: ReturnType<typeof setTimeout>;
  private fatal = "";
  private done = false;

  constructor(o: OnlineOptions) {
    this.ws = new PartySocket({ host: SERVER_HOST, party: "room", room: o.code, maxReconnectionDelay: 4000, minReconnectionDelay: 400, maxEnqueuedMessages: 0 });
    this.ws.addEventListener("open", () => {
      // after the first welcome the room must still exist: never re-create it on a reconnect
      this.raw({ t: "hello", name: o.name, color: o.color, look: o.look, key: o.key, create: !!o.create && !this.you, pub: !!o.pub && !this.you });
    });
    this.ws.addEventListener("message", (e) => this.receive(JSON.parse(String(e.data)) as ServerMsg));
    this.ws.addEventListener("close", (e) => {
      if (this.done) return;
      if (e.code >= 4000 && e.code < 5000) this.fail(this.fatal || "Disconnected", e.code);
      else if (this.you) this.onConn?.(false);
    });
    // leaving the page frees the seat at once, even if the browser keeps the page in its back/forward cache
    window.addEventListener("pagehide", this.onHide);
    window.addEventListener("pageshow", this.onShow);
    this.pinger = setInterval(() => this.raw({ t: "ping", ts: Math.round(performance.now()) }), 3000);
    this.giveUp = setTimeout(() => { if (!this.you) this.fail("The game server isn't answering right now", 0); }, UNREACHABLE);
  }

  private onHide = () => this.ws.close(1000, "left");
  private onShow = (e: PageTransitionEvent) => { if (e.persisted && !this.done) this.ws.reconnect(); };

  private receive(m: ServerMsg) {
    if (m.t === "welcome") { this.you = m.you; this.onConn?.(true); this.raw({ t: "ping", ts: Math.round(performance.now()) }); }
    if (m.t === "pong") { this.rtt += (Math.min(1, (performance.now() - m.ts) / 1000) - this.rtt) * 0.4; return; }
    if (m.t === "error" && m.fatal) { this.fatal = m.msg; return; } // the close code follows
    this.em.emit(m);
  }

  private fail(msg: string, code: number) {
    if (this.done) return;
    this.close();
    this.em.emit({ t: "error", msg, fatal: true, code });
  }

  private raw(m: ClientMsg) { if (this.ws.readyState === WebSocket.OPEN) this.ws.send(JSON.stringify(m)); }
  /** inputs made while disconnected are dropped on purpose (stale moves would walk you into walls) */
  send(m: ClientMsg) { if (this.you) this.raw(m); }
  subscribe(fn: Listener) { return this.em.subscribe(fn); }
  close() {
    this.done = true;
    clearInterval(this.pinger);
    clearTimeout(this.giveUp);
    window.removeEventListener("pagehide", this.onHide);
    window.removeEventListener("pageshow", this.onShow);
    this.ws.close();
  }
}
