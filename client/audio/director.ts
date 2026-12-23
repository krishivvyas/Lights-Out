/** Turns views + events into sound: who hears what, stingers, countdown ticks, music mood and intensity. */
import { audio } from "./audio";
import type { SfxName } from "./sfx";
import type { View, ViewEvent } from "../../shared/types";
import type { HouseLayout } from "../../shared/housegen";
import type { Grid } from "../../shared/grid";
import { RULES } from "../../shared/rules";

/** how far each positional sound carries (the server already only sends what is in range) */
const RANGE: Partial<Record<ViewEvent["k"], number>> = {
  poof: RULES.poofHearRange, unpoof: RULES.poofHearRange, hop: RULES.hopHearRange, scrape: RULES.scrapeHearRange,
  patter: RULES.patterHearRange,
  bonk: 6, whiff: 3, pickup: 4, giggle: RULES.voiceRange, boo_thump: 9, boo_giggle: 9, boo_pan: 9,
  toy: RULES.toyHearRange, revive: 7, teleport: 60,
};
const GLOBAL = new Set<ViewEvent["k"]>(["listen", "thunder", "last30", "seekStart", "denied", "caughtYou", "roundStart"]);
const HARD_FLOOR = new Set(["kitchen", "bathroom", "balcony"]);

export class SoundDirector {
  layout: HouseLayout | null = null;
  grid: Grid | null = null;
  private prev: View | null = null;
  private lowBeep = 0;

  event(ev: ViewEvent, v: View) {
    const mine = ev.a === v.you.id;
    if (GLOBAL.has(ev.k)) { audio.play(ev.k as SfxName, ev.k === "denied" ? 0.6 : 1); return; }
    if (ev.k === "catch") { if (v.you.caught <= 0) audio.play("catch", mine ? 1 : 0.6); return; } // the victim gets "caughtYou"
    if (ev.k === "emote") { audio.play("emote", mine ? 0.8 : 0.4); return; }
    const r = RANGE[ev.k];
    if (r !== undefined && ev.x !== undefined && ev.y !== undefined) audio.playAt(ev.k as SfxName, ev.x, ev.y, r, mine ? 0.8 : 1);
  }

  /** a visible kid's footfall */
  step(x: number, y: number, mine: boolean) {
    const L = this.layout;
    if (!L) return;
    const room = L.rooms[L.roomOf[Math.floor(y) * L.w + Math.floor(x)]];
    if (!room) return;
    const rug = (room.type === "living" || room.type === "bedroom") && Math.hypot(x - room.x - room.w / 2, y - room.y - room.h / 2) < Math.min(room.w, room.h) * 0.27;
    audio.playAt(rug ? "stepRug" : HARD_FLOOR.has(room.type) ? "stepTile" : "stepWood", x, y, 7, mine ? 0.35 : 0.6);
  }

  view(v: View) {
    const p = this.prev, you = v.you;
    this.prev = v;
    audio.setListener(you.x, you.y, this.grid, you.role === "ghost" || you.role === "spectator");
    if (p && p.phase === v.phase) {
      const s = Math.ceil(v.timeLeft);
      if ((v.phase === "hide" || v.phase === "seek") && s <= 5 && s >= 1 && s !== Math.ceil(p.timeLeft)) audio.play("tick");
      if (p.you.caught > 0 && you.caught <= 0 && you.role === "ghost") audio.play("woo");
    } else if (p) {
      if (v.phase === "roundEnd") {
        const seekerWon = v.hidersLeft === 0;
        audio.play(seekerWon === (you.role === "seeker") ? "win" : "lose", 0.8);
      }
      if (v.phase === "matchEnd") { audio.play("fanfare"); audio.play("confetti", 0.7); }
    }
    if (you.role === "seeker" && v.phase === "seek" && you.battery > 0 && you.battery < RULES.batterySeconds * 0.2) {
      const now = performance.now();
      if (now - this.lowBeep > 4000) { this.lowBeep = now; audio.play("batteryLow"); }
    }
    this.music(v);
  }

  private music(v: View) {
    if (v.phase === "reveal") audio.setMusic("hide", 0);
    else if (v.phase === "hide") audio.setMusic("hide", 1 - v.timeLeft / 20);
    else if (v.phase === "seek") {
      let k: number;
      if (v.you.role === "hider") {
        let d = 99;
        for (const q of v.players) if (q.role === "seeker") d = Math.min(d, Math.hypot(q.x - v.you.x, q.y - v.you.y));
        k = 1 - Math.max(0, Math.min(1, (d - 1.5) / 9));
      } else {
        // fewer hiders and less time left → more tension
        k = Math.max(1 - v.timeLeft / 150, 0.6 - v.hidersLeft * 0.1);
      }
      if (v.timeLeft < RULES.lastCallTime) k = Math.max(k, 0.7);
      audio.setMusic("seek", k);
    } else audio.setMusic("home", 0.3);
  }
}
