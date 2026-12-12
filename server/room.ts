import { getServerByName, Server, type Connection, type WSMessage } from "partyserver";
import { RULES } from "../shared/rules";
import type { IceServer } from "../shared/types";
import { RoomCore, type RoomStatus } from "./roomCore";
import type { Env } from "./index";

/** close an empty room after this long */
const EMPTY_FOR = 60;

/** Durable Object shell around RoomCore: sockets, the 20 Hz clock, the matchmaker. Nothing is stored on disk. */
export class Room extends Server<Env> {
  private core: RoomCore | null = null;
  private timer: ReturnType<typeof setInterval> | null = null;
  private last = 0;
  private empty = 0;
  private ice: IceServer[] = [];

  private open(): RoomCore {
    if (!this.core) {
      this.core = new RoomCore(this.name, {
        adminKey: this.env.ADMIN_KEY,
        log: (m) => console.log(m),
        onStatus: (s) => this.tell(s),
      });
      this.core.iceServers = this.ice;
    }
    if (!this.timer) {
      this.last = Date.now();
      this.empty = 0;
      this.timer = setInterval(() => this.loop(), 1000 / RULES.tickHz);
    }
    return this.core;
  }

  private loop() {
    const now = Date.now(), dt = Math.min(0.2, (now - this.last) / 1000);
    this.last = now;
    const core = this.core;
    if (!core) return;
    core.tick(dt);
    this.empty = core.humansOnline ? 0 : this.empty + dt;
    if (this.empty >= EMPTY_FOR) {
      if (this.timer) clearInterval(this.timer);
      this.timer = null;
      this.core = null;
    }
  }

  private tell(s: RoomStatus) {
    this.ctx.waitUntil(
      getServerByName(this.env.Matchmaker, "main").then((m) => m.report(s)).catch((e) => console.warn("matchmaker", String(e))),
    );
  }

  /** runs once, before the first connection */
  async onStart() { this.ice = await iceServers(this.env); }
  onConnect(conn: Connection) { this.open().connect(conn); }
  onMessage(conn: Connection, message: WSMessage) { this.core?.message(conn, message); }
  onClose(conn: Connection) { this.core?.disconnect(conn); }
  onError(conn: Connection) { this.core?.disconnect(conn); }
}

const STUN: IceServer[] = [{ urls: "stun:stun.l.google.com:19302" }];

/** STUN is free and enough for most networks. Short-lived TURN credentials are added only when the Worker has a TURN key. */
async function iceServers(env: Env): Promise<IceServer[]> {
  if (!env.TURN_KEY_ID || !env.TURN_KEY_API_TOKEN) return STUN;
  try {
    const r = await fetch(`https://rtc.live.cloudflare.com/v1/turn/keys/${env.TURN_KEY_ID}/credentials/generate-ice-servers`, {
      method: "POST",
      headers: { Authorization: `Bearer ${env.TURN_KEY_API_TOKEN}`, "Content-Type": "application/json" },
      body: JSON.stringify({ ttl: 14400 }),
      signal: AbortSignal.timeout(3000),
    });
    if (!r.ok) return STUN;
    const j = (await r.json()) as { iceServers?: IceServer | IceServer[] };
    return j.iceServers ? ([] as IceServer[]).concat(j.iceServers) : STUN;
  } catch {
    return STUN;
  }
}
