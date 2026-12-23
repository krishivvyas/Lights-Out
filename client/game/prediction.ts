/**
 * Online and in Practice: move your own kid immediately with the shared collision code, then quietly pull it toward what the
 * server says. The server answer is compared with where we were one round trip ago, not with where we are now.
 */
import { moveBody, type Grid } from "../../shared/grid";
import { RULES } from "../../shared/rules";
import type { View } from "../../shared/types";

export class Predictor {
  /** where the game thinks you are (follows the server) */
  x = 0;
  y = 0;
  /** what is drawn = x,y + an offset that fades out, so a correction from the server glides instead of jerking */
  private ox = 0;
  private oy = 0;
  private on = false;
  private hist: { t: number; x: number; y: number }[] = [];

  private static can(v: View): boolean {
    const y = v.you;
    return (v.phase === "hide" || v.phase === "seek") && !y.frozen && !y.dis && y.stun <= 0 && y.caught <= 0 && y.role !== "spectator";
  }

  /** a snapshot arrived (time in seconds) */
  server(v: View, now: number, rtt: number) {
    const s = v.you;
    if (!Predictor.can(v)) { this.on = false; return; }
    if (!this.on) { this.reset(s.x, s.y, false); return; }
    const then = now - rtt - 0.5 / RULES.tickHz;
    // compare with where we were when the server made this snapshot; with no memory that old yet (just started,
    // or after a jump) there is nothing fair to compare with, so wait — comparing with "now" looked like a big
    // error on a slow connection and made the kid snap back over and over
    let past: { t: number; x: number; y: number } | null = null;
    for (const h of this.hist) { if (h.t > then) break; past = h; }
    if (!past) {
      if (Math.hypot(s.x - this.x, s.y - this.y) > 4) this.reset(s.x, s.y, false); // teleported, revived …
      return;
    }
    const ex = s.x - past.x, ey = s.y - past.y, e = Math.hypot(ex, ey);
    if (e > 4) { this.reset(s.x, s.y, false); return; }
    // big: take it all at once (drawn copy glides over); small differences are timing noise, barely touch them
    const k = e > 1.5 ? 1 : e > 0.5 ? 0.3 : e > 0.15 ? 0.12 : 0.04;
    this.x += ex * k;
    this.y += ey * k;
    for (const h of this.hist) { h.x += ex * k; h.y += ey * k; }
    // what is drawn stays put and catches up smoothly, but never trails by more than a metre
    this.ox -= ex * k;
    this.oy -= ey * k;
    const o = Math.hypot(this.ox, this.oy);
    if (o > 1) { this.ox /= o; this.oy /= o; }
  }

  /** start over at the server position (and forget the path so far) */
  private reset(x: number, y: number, glide: boolean) {
    if (glide) { this.ox += this.x - x; this.oy += this.y - y; } else { this.ox = this.oy = 0; }
    this.on = true; this.x = x; this.y = y; this.hist = [];
  }

  /** one frame; null = draw the server position */
  step(v: View, grid: Grid, mx: number, my: number, dt: number, now: number, sprint = false): { x: number; y: number } | null {
    if (!this.on || !Predictor.can(v)) return null;
    if (v.you.role === "ghost") {
      this.x = Math.max(0.5, Math.min(grid.w - 0.5, this.x + mx * RULES.ghostSpeed * dt));
      this.y = Math.max(0.5, Math.min(grid.h - 0.5, this.y + my * RULES.ghostSpeed * dt));
    } else {
      // sprinting: guess what the server will allow (already sprinting, or enough bar to start); it corrects us anyway
      const run = sprint && (v.you.sprinting ? v.you.stamina > 0 : v.you.stamina >= RULES.sprintMinStart);
      const sp = RULES.hiderSpeed * (v.you.role === "seeker" ? RULES.seekerSpeedMul : 1) * (run ? RULES.sprintMul : 1) * dt;
      const p = moveBody(grid, this, mx * sp, my * sp, v.modifier === "tiny" ? 0.18 : RULES.bodyRadius);
      this.x = p.x;
      this.y = p.y;
    }
    this.hist.push({ t: now, x: this.x, y: this.y });
    while (this.hist.length && now - this.hist[0].t > 1.2) this.hist.shift();
    const fade = Math.exp(-dt * 8); // a correction is mostly gone after ~0.3 s
    this.ox *= fade;
    this.oy *= fade;
    return { x: this.x + this.ox, y: this.y + this.oy };
  }
}
