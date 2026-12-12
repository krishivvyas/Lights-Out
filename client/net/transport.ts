/** A transport delivers server messages and accepts client messages. LocalTransport runs the engine in-browser; NetTransport (online.ts) talks to the game server. */
import type { ClientMsg, ServerMsg } from "../../shared/types";

export type Listener = (m: ServerMsg) => void;

export interface Transport {
  readonly kind: "local" | "online";
  /** my player id (known after welcome) */
  you: string;
  send(m: ClientMsg): void;
  subscribe(fn: Listener): () => void;
  close(): void;
  /** online only: round-trip time in seconds, and connection up/down */
  rtt?: number;
  onConn?: ((up: boolean) => void) | null;
}

export class Emitter {
  private fns = new Set<Listener>();
  /** messages that arrived before anyone subscribed (StrictMode-safe) */
  private backlog: ServerMsg[] = [];
  subscribe(fn: Listener) {
    this.fns.add(fn);
    for (const m of this.backlog) fn(m);
    this.backlog = [];
    return () => { this.fns.delete(fn); };
  }
  emit(m: ServerMsg) {
    if (!this.fns.size) { if (m.t !== "view") this.backlog.push(m); return; }
    for (const f of this.fns) f(m);
  }
}
