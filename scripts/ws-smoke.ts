/** Live smoke test against `npm run server:dev`. SERVER_HOST=127.0.0.1:1999 (default). */
import { DEFAULT_SETTINGS, type ServerMsg } from "../shared/types";
const HOST = process.env.SERVER_HOST ?? "127.0.0.1:1999";
const tls = !/^(127\.|localhost)/.test(HOST);
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
let failed = 0;
const check = (name: string, ok: boolean, info: unknown = "") => { console.log(ok ? "  ok  " : "  FAIL", name, ok ? "" : info); if (!ok) failed++; };

class Client {
  got: ServerMsg[] = [];
  closed = 0;
  ws: WebSocket;
  constructor(code: string, readonly key: string) {
    this.ws = new WebSocket(`${tls ? "wss" : "ws"}://${HOST}/parties/room/${code}`);
    this.ws.onmessage = (e) => this.got.push(JSON.parse(String(e.data)));
    this.ws.onclose = (e) => { this.closed = e.code; };
  }
  async hello(name: string, extra: object = {}) {
    for (let i = 0; i < 100 && this.ws.readyState === 0; i++) await sleep(50);
    this.say({ t: "hello", name, key: this.key, ...extra });
    for (let i = 0; i < 60 && !this.last("welcome") && !this.closed; i++) await sleep(50);
    return this;
  }
  say(m: object | string) { if (this.ws.readyState === 1) this.ws.send(typeof m === "string" ? m : JSON.stringify(m)); }
  last<T extends ServerMsg["t"]>(t: T) { return this.got.filter((m) => m.t === t).at(-1) as Extract<ServerMsg, { t: T }> | undefined; }
  get id() { return this.last("welcome")?.you ?? ""; }
  get view() { return this.last("view")?.v; }
}
const rand = () => Math.random().toString(36).slice(2, 10) + "abcdefgh";
const code = Array.from({ length: 4 }, () => String.fromCharCode(65 + Math.floor(Math.random() * 26))).join("");

console.log("room", code);
const a = await new Client(code, rand()).hello("Asha", { create: true });
check("create a room", !!a.id);
const b = await new Client(code, rand()).hello("Bela"), c = await new Client(code, rand()).hello("Chand");
check("three humans and bots", a.last("roster")?.roster.filter((r) => !r.bot).length === 3 && a.last("roster")?.roster.length === 6, a.last("roster")?.roster);
const lost = await new Client("QZQZ", rand()).hello("Lost");
check("unknown code is refused", lost.closed === 4005, lost.closed);
a.say({ t: "settings", s: { hideTime: 15 } });
a.say({ t: "start" });
await sleep(4500);
check("round is running", a.view?.phase === "hide", a.view?.phase);
const runners = [a, b, c].filter((x) => x.view?.you.role === "hider");
const from = runners.map((x) => ({ x: x.view!.you.x, y: x.view!.you.y }));
for (const [x, y] of [[1, 0], [0, 1], [-1, 0], [0, -1]]) { runners.forEach((r) => r.say({ t: "move", x, y })); await sleep(350); }
runners.forEach((r) => r.say({ t: "move", x: 0.7, y: 0.7 }));
await sleep(700);
check("inputs move players", runners.length >= 2 && runners.some((r, i) => Math.hypot(r.view!.you.x - from[i].x, r.view!.you.y - from[i].y) > 0.3));
const n0 = a.got.filter((m) => m.t === "view").length;
await sleep(2000);
const rate = (a.got.filter((m) => m.t === "view").length - n0) / 2;
check(`snapshots at ~20 Hz (${rate.toFixed(1)})`, rate > 14 && rate < 24);
const size = JSON.stringify(a.last("view")).length;
check(`snapshot size ${size} B`, size < 8000);

const bid = b.id;
b.ws.close();
await sleep(1500);
const gone = a.last("roster")?.roster.find((r) => r.id === bid);
check("a dropped player becomes a bot", !!gone?.bot && !gone.connected, gone);
const b2 = await new Client(code, b.key).hello("Bela");
await sleep(500);
check("rejoin takes the seat back", b2.id === bid && a.last("roster")?.roster.find((r) => r.id === bid)?.bot === false);

b2.say({ t: "admin", cmd: "reveal", key: "nope" });
await sleep(300);
check("no admin without a key", b2.last("admin")?.ok === false);
c.say("{garbage"); c.say({ t: "move", x: "up" }); c.say("x".repeat(9000));
await sleep(300);
check("garbage is ignored", c.closed === 0 && !!c.view);
for (let i = 0; i < 200; i++) c.say({ t: "move", x: 0, y: 0 });
await sleep(800);
check("floods are disconnected", c.closed === 4003, c.closed);

const base = `${tls ? "https" : "http"}://${HOST}/parties/matchmaker/main`;
const online = await (await fetch(base)).json() as { humans: number };
check("online counter", online.humans >= 2, online);
const q1 = await (await fetch(base, { method: "POST" })).json() as { roomCode: string; create: boolean };
const q2 = await (await fetch(base, { method: "POST" })).json() as { roomCode: string; create: boolean };
check("quick join skips private rooms and groups people", q1.roomCode !== code && q1.roomCode === q2.roomCode, [q1, q2]);
const [d, e] = await Promise.all([new Client(q1.roomCode, rand()).hello("Dev", { create: q1.create, pub: true }), new Client(q2.roomCode, rand()).hello("Esha", { create: q2.create, pub: true })]);
await sleep(300);
check("both land in one public room", !!d.id && !!e.id && d.last("roster")?.roster.filter((r) => !r.bot).length === 2 && d.last("roster")?.settings.isPublic === !DEFAULT_SETTINGS.isPublic);
const q3 = await (await fetch(base, { method: "POST" })).json() as { roomCode: string };
check("the next person joins them", q3.roomCode === q1.roomCode, q3);
check("bad paths make no rooms", (await fetch(base.replace("matchmaker/main", "room/nope1"))).status === 404);
for (const x of [a, b2, d, e]) x.ws.close();
console.log(failed ? `${failed} FAILED` : "ALL OK");
process.exit(failed ? 1 : 0);
