import { Server } from "partyserver";
import { Registry } from "./registry";
import type { RoomStatus } from "./roomCore";
import type { Env } from "./index";

/** The single public-room list. Memory only: rooms report again within 15 s if this object restarts. */
export class Matchmaker extends Server<Env> {
  private reg = new Registry();

  /** called by rooms over Durable Object RPC; browsers can't reach it */
  async report(s: RoomStatus) { this.reg.update(s, Date.now()); }

  /** GET = who is online, POST = Quick Join */
  onRequest(req: Request): Response {
    if (req.method === "POST") return Response.json(this.reg.quickJoin(Date.now()));
    if (req.method === "GET") return Response.json(this.reg.online(Date.now()), { headers: { "Cache-Control": "public, max-age=10" } });
    return new Response("Method not allowed", { status: 405 });
  }
}
