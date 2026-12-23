import { describe, expect, it } from "vitest";
import { CLOSE, ROOM, RoomCore, type Conn } from "../server/roomCore";
import { Registry } from "../server/registry";
import type { ServerMsg } from "../shared/types";

type Of<T extends ServerMsg["t"]> = Extract<ServerMsg, { t: T }>;
class Fake implements Conn {
  got: ServerMsg[] = [];
  closed = 0;
  send(d: string) { this.got.push(JSON.parse(d)); }
  close(code: number) { this.closed = code; }
  last<T extends ServerMsg["t"]>(t: T) { return this.got.filter((m) => m.t === t).at(-1) as Of<T> | undefined; }
  get id() { return this.last("welcome")!.you; }
  get me() { return this.last("roster")!.roster.find((r) => r.id === this.id)!; }
}
const key = (n: string) => `key-${n.replace(" ", "")}-12345678`;
function join(room: RoomCore, name: string, extra: object = {}) {
  const c = new Fake();
  room.connect(c);
  room.message(c, JSON.stringify({ t: "hello", name, key: key(name), ...extra }));
  return c;
}
const say = (room: RoomCore, c: Fake, m: object) => room.message(c, JSON.stringify(m));
const run = (room: RoomCore, sec: number) => { for (let i = 0; i < sec * 20; i++) room.tick(0.05); };
const create = () => { const room = new RoomCore("ABCD", { adminKey: "s3cret" }); return { room, a: join(room, "Asha", { create: true }) }; };

describe("online room", () => {
  it("needs create for a new code, refuses a taken one; a friends' lobby shows only people", () => {
    const room = new RoomCore("ABCD");
    expect(join(room, "Lost").closed).toBe(CLOSE.noRoom);
    const a = join(room, "Asha", { create: true });
    expect(a.last("welcome")!.host).toBe(a.id);
    expect(a.last("roster")!.roster).toHaveLength(1);
    expect(join(room, "Other", { create: true }).closed).toBe(CLOSE.taken);
    const b = join(room, "Bela");
    expect(b.last("roster")!.roster.map((r) => r.bot)).toEqual([false, false]);
  });

  it("the host chooses on Start: bots fill the empty seats, or only as many as the game needs", () => {
    for (const [bots, humans, total] of [[true, 2, ROOM.seats], [false, 2, ROOM.minPlayers], [false, 4, 4]] as const) {
      const { room, a } = create();
      for (let i = 1; i < humans; i++) join(room, "Kid " + i);
      say(room, a, bots ? { t: "start" } : { t: "start", bots: false });
      expect(room.engine!.phase, `bots ${bots}, ${humans} people`).not.toBe("lobby");
      expect(room.engine!.players.size, `bots ${bots}, ${humans} people`).toBe(total);
    }
  });

  it("public rooms keep their lobby topped up with bots, and lose them when made private", () => {
    const { room, a } = create();
    say(room, a, { t: "settings", s: { isPublic: true } });
    expect(room.engine!.players.size).toBe(ROOM.seats);
    say(room, a, { t: "settings", s: { isPublic: false } });
    expect(room.engine!.bots()).toHaveLength(0);
  });

  it("holds 8 humans and turns the 9th away", () => {
    const { room } = create();
    for (let i = 0; i < 7; i++) expect(join(room, "Kid " + i).closed).toBe(0);
    expect(join(room, "Ninth").closed).toBe(CLOSE.full);
    expect(room.engine!.bots()).toHaveLength(0);
  });

  it("only the host starts, changes settings and kicks; a kicked browser stays out", () => {
    const { room, a } = create();
    const b = join(room, "Bela");
    say(room, b, { t: "start" });
    say(room, b, { t: "settings", s: { seekTime: 120 } });
    say(room, b, { t: "kick", id: a.id });
    expect([room.engine!.phase, room.engine!.settings.seekTime, a.closed]).toEqual(["lobby", 150, 0]);
    say(room, a, { t: "settings", s: { seekTime: 120 } });
    expect(room.engine!.settings.seekTime).toBe(120);
    say(room, a, { t: "kick", id: b.id });
    expect(b.closed).toBe(CLOSE.kicked);
    expect(join(room, "Bela").closed).toBe(CLOSE.kicked);
    say(room, a, { t: "start" });
    expect(room.engine!.phase).toBe("reveal");
  });

  it("a dropped player becomes a bot at once, keeps the role, and can take the seat back; host moves on", () => {
    const { room, a } = create();
    const b = join(room, "Bela");
    say(room, a, { t: "start" });
    run(room, 5);
    const role = room.engine!.players.get(a.id)!.role, id = a.id;
    room.disconnect(a);
    const seat = room.engine!.players.get(id)!;
    expect([seat.bot, seat.role, seat.connected, room.host]).toEqual([true, role, false, b.id]);
    run(room, 2);
    const a2 = join(room, "Asha");
    expect(a2.id).toBe(id);
    expect(room.engine!.players.get(id)!.bot).toBe(false);
    // a stranger can't claim the seat with another key
    expect(join(room, "Asha2", {}).id).not.toBe(id);
  });

  it("a late joiner takes over a bot's body mid-round, never a dropped human's", () => {
    const { room, a } = create();
    const b = join(room, "Bela");
    say(room, a, { t: "start" });
    run(room, 5);
    const bid = b.id;
    room.disconnect(b);
    const late = join(room, "Late");
    expect(late.id).not.toBe(bid);
    expect(late.me.bot).toBe(false);
    expect(["hider", "seeker"]).toContain(late.me.role);
    expect(late.last("notice")!.msg).toMatch(/took over/);
    expect(room.engine!.players.size).toBe(ROOM.seats);
  });

  it("freezes while nobody is there, and lobby seats are freed after the grace time", () => {
    const { room, a } = create();
    const b = join(room, "Bela"), bid = b.id;
    room.disconnect(b);
    run(room, ROOM.lobbyGrace + 1);
    expect(room.engine!.players.has(bid)).toBe(false);
    say(room, a, { t: "start" });
    run(room, 1);
    room.disconnect(a);
    const t = room.engine!.time;
    run(room, 5);
    expect(room.engine!.time).toBe(t);
  });

  it("drops floods and garbage", () => {
    const { room, a } = create();
    for (let i = 0; i < ROOM.msgsPerSecond + 5; i++) say(room, a, { t: "move", x: 0, y: 1 });
    expect(a.closed).toBe(CLOSE.rate);
    const b = join(room, "Bela");
    for (let i = 0; i <= ROOM.maxBad; i++) room.message(b, i % 2 ? "{nope" : "x".repeat(9000));
    expect(b.closed).toBe(CLOSE.rate);
  });

  it("admin needs the key and locks after five wrong tries", () => {
    const { room, a } = create();
    const b = join(room, "Bela");
    for (let i = 0; i < 5; i++) say(room, b, { t: "admin", cmd: "login", key: "guess" + i });
    say(room, b, { t: "admin", cmd: "login", key: "s3cret" });
    expect(b.last("admin")).toMatchObject({ ok: false });
    say(room, a, { t: "admin", cmd: "login", key: "s3cret" });
    expect(a.last("admin")).toMatchObject({ ok: true });
    const off = new RoomCore("WXYZ"), c = join(off, "Cara", { create: true });
    say(off, c, { t: "admin", cmd: "reveal" });
    expect(c.last("admin")).toMatchObject({ ok: false });
  });

  it("relays signals to one player and never shares private keys", () => {
    const { room, a } = create();
    const b = join(room, "Bela"), c = join(room, "Cara");
    say(room, a, { t: "signal", to: b.id, data: { sdp: "x" } });
    expect(b.last("signal")).toMatchObject({ from: a.id, data: { sdp: "x" } });
    expect(c.last("signal")).toBeUndefined();
    expect(JSON.stringify(b.got)).not.toContain(key("Asha"));
  });

  it("a whole online match ends, shows results, and returns to the lobby; seekers never get disguise info", () => {
    const { room, a } = create();
    const b = join(room, "Bela");
    say(room, a, { t: "settings", s: { rounds: 2, hideTime: 15, seekTime: 120, modifiers: false } });
    say(room, a, { t: "start" });
    let leaks = 0;
    for (let i = 0; i < 20 * 400 && room.engine!.phase !== "matchEnd"; i++) {
      room.tick(0.05);
      for (const c of [a, b]) {
        const v = c.last("view")?.v;
        if (v && v.you.role === "seeker" && (v.phase === "seek" || v.phase === "hide") && v.players.some((p) => p.id !== c.id && (p.dis || p.pid))) leaks++;
        c.got = c.got.filter((m) => m.t !== "view");
      }
    }
    expect(leaks).toBe(0);
    expect(a.last("match")!.final).toHaveLength(ROOM.seats);
    say(room, b, { t: "playAgain" });
    expect(room.engine!.phase).toBe("matchEnd");
    say(room, a, { t: "playAgain" });
    expect(room.engine!.phase).toBe("lobby");
  });

  it("voice: the seeker hears only people who make sound, ghosts stay inaudible to the living", () => {
    const { room, a } = create();
    const b = join(room, "Bela"), c = join(room, "Cara");
    const e = room.engine!;
    say(room, a, { t: "settings", s: { modifiers: false } });
    e.forcedSeeker = a.id;
    say(room, a, { t: "start" });
    const ear = (x: Fake) => new Map((x.last("view")!.v.voice ?? []).map((h) => [h[0], h]));
    room.tick(0.05);
    expect(ear(a).get(b.id)![1]).toBe(1); // between rounds everybody hears everybody
    e.phaseT = 0.01; run(room, 0.2);
    say(room, b, { t: "mic", v: 0.6 }); run(room, 0.1);
    expect(ear(a).get(b.id)).toEqual([b.id, 0.5, 9, 0, 1]); // through the closet door: no direction
    say(room, b, { t: "mic", v: 0 });
    e.phaseT = 0.01; run(room, 1);
    const [pa, pb, pc] = [a, b, c].map((x) => e.players.get(x.id)!);
    pb.x = pa.x; pb.y = pa.y; pc.x = pa.x; pc.y = pa.y;
    pa.role = "seeker"; pb.role = pc.role = "hider";
    room.tick(0.05);
    expect(ear(a).size).toBe(0); // both stand right there, silent: nothing is revealed
    expect(a.last("view")!.v.voiceTo).toBe("*");
    expect(ear(b).get(c.id)![1]).toBe(1);
    say(room, b, { t: "mic", v: 0.6 }); room.tick(0.05);
    expect([...ear(a).keys()]).toEqual([b.id]);
    pc.role = "ghost";
    say(room, c, { t: "mic", v: 0.9 }); room.tick(0.05);
    expect(ear(a).has(c.id) || ear(b).has(c.id)).toBe(false);
    expect(c.last("view")!.v.voiceTo).toEqual([]);
    expect(ear(c).get(b.id)![1]).toBe(0.4);
  });

  it("public rooms start by themselves", () => {
    const room = new RoomCore("PUBL"), a = join(room, "Asha", { create: true, pub: true });
    expect(a.last("roster")!.startsIn).toBe(ROOM.publicCountdown);
    expect(join(room, "Bela", { create: true, pub: true }).closed).toBe(0); // two people quick-joined together
    run(room, ROOM.publicCountdown + 0.5);
    expect(room.engine!.phase).toBe("reveal");
  });
});

describe("quick join registry", () => {
  const st = (code: string, o: object) => ({ code, humans: 1, bots: 5, phase: "lobby" as const, isPublic: true, free: 7, ...o });
  it("prefers waiting rooms with the most people, then running ones, then a new room", () => {
    const r = new Registry();
    const first = r.quickJoin(0);
    expect(first).toMatchObject({ create: true });
    expect(r.quickJoin(10).roomCode).toBe(first.roomCode); // tapped together → same room
    const t = 60_000;
    r.update(st("PRIV", { isPublic: false, humans: 5 }), t);
    r.update(st("FULL", { free: 0, humans: 8 }), t);
    r.update(st("PLAY", { phase: "seek", humans: 6 }), t);
    expect(r.quickJoin(t).roomCode).toBe("PLAY");
    r.update(st("WAIT", { humans: 2 }), t);
    r.update(st("MORE", { humans: 3, free: 1 }), t);
    expect(r.quickJoin(t).roomCode).toBe("MORE");
    expect(r.quickJoin(t).roomCode).toBe("WAIT"); // MORE's last seat is reserved
    expect(r.online(t).humans).toBe(24);
    expect(r.online(t + 50_000).rooms).toBe(0); // stale
  });
});
