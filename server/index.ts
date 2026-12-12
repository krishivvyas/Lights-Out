import { routePartykitRequest } from "partyserver";
import { ROOM_CODE_RE } from "../shared/types";
import type { Matchmaker } from "./matchmaker";
import type { Room } from "./room";
export { Matchmaker } from "./matchmaker";
export { Room } from "./room";

export interface Env {
  Room: DurableObjectNamespace<Room>;
  Matchmaker: DurableObjectNamespace<Matchmaker>;
  ADMIN_KEY?: string;
  TURN_KEY_ID?: string;
  TURN_KEY_API_TOKEN?: string;
}

export default {
  async fetch(req: Request, env: Env): Promise<Response> {
    // only real room codes and the one matchmaker may create Durable Objects
    const [, parties, party, name] = new URL(req.url).pathname.split("/");
    const ok = parties === "parties" && ((party === "room" && ROOM_CODE_RE.test(name ?? "")) || (party === "matchmaker" && name === "main"));
    if (!ok) return new Response("LIGHTS OUT game server", { status: parties ? 404 : 200 });
    return (await routePartykitRequest(req, env as unknown as Record<string, never>, { cors: true })) ?? new Response("Not found", { status: 404 });
  },
};
