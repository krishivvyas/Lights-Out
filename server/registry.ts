/** Which rooms exist right now, and which one a Quick Join should go to. Plain logic, unit-tested. */
import type { RoomStatus } from "./roomCore";

export interface QuickJoin { roomCode: string; create: boolean }

const STALE = 45_000;
/** how long a room we just handed out counts as "someone is on the way" */
const RESERVE = 8_000;

export class Registry {
  private rooms = new Map<string, RoomStatus & { at: number; held: number[] }>();

  update(s: RoomStatus, now: number) {
    if (s.humans <= 0) { this.rooms.delete(s.code); return; }
    this.rooms.set(s.code, { ...s, at: now, held: this.rooms.get(s.code)?.held ?? [] });
  }

  private prune(now: number) {
    for (const [c, r] of this.rooms) {
      r.held = r.held.filter((t) => now - t < RESERVE);
      if (now - r.at > STALE) this.rooms.delete(c);
    }
  }

  online(now: number) {
    this.prune(now);
    let humans = 0;
    for (const r of this.rooms.values()) humans += r.humans;
    return { humans, rooms: this.rooms.size };
  }

  quickJoin(now: number, rand: () => number = Math.random): QuickJoin {
    this.prune(now);
    const open = [...this.rooms.values()].filter((r) => r.isPublic && r.free - r.held.length > 0);
    const waiting = (r: RoomStatus) => r.phase === "lobby" || r.phase === "roundEnd" || r.phase === "matchEnd";
    const busiest = (a: RoomStatus, b: RoomStatus) => b.humans - a.humans;
    const best = open.filter(waiting).sort(busiest)[0] ?? open.filter((r) => !waiting(r)).sort(busiest)[0];
    if (best) { best.held.push(now); return { roomCode: best.code, create: best.humans === 0 }; }
    let code: string;
    do code = Array.from({ length: 4 }, () => String.fromCharCode(65 + Math.floor(rand() * 26))).join(""); while (this.rooms.has(code));
    // list it right away, so two people tapping at the same moment meet
    this.rooms.set(code, { code, humans: 0, bots: 0, phase: "lobby", isPublic: true, free: 8, at: now - STALE + RESERVE, held: [now] });
    return { roomCode: code, create: true };
  }
}
