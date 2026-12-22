import { describe, expect, it } from "vitest";
import { Predictor } from "../client/game/prediction";
import { makeGrid, moveBody, T_FLOOR } from "../shared/grid";
import { RULES } from "../shared/rules";
import type { View } from "../shared/types";

function open(w: number, h: number) {
  const g = makeGrid(w, h);
  for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) { g.tiles[y * w + x] = T_FLOOR; g.solid[y * w + x] = 0; }
  return g;
}
const view = (x: number, y: number) => ({ phase: "seek", modifier: "", you: { role: "hider", x, y, frozen: false, dis: null, stun: 0, caught: 0 } }) as unknown as View;

/** walk right for 4 s on a bad connection: snapshots arrive `delay`–`delay + jitter` s late, bunched up and out of step
 *  with the frames. Returns the biggest jerk in a frame and how many frames the kid went backwards (rubber-banding). */
function run(jitter: number, delay = 0.1) {
  const g = open(40, 6), pred = new Predictor();
  let seed = 3;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const server = { x: 3.5, y: 3.5 };
  const inbox: { at: number; x: number; y: number }[] = [];
  pred.server(view(server.x, server.y), 0, 0.15);
  let worst = 0, back = 0, last: { x: number; y: number } | null = null, tickAt = 0;
  for (let t = 0; t < 4; t += 1 / 60) {
    while (tickAt <= t) { // the server moves 20 times a second, the answer reaches us 100–(100+jitter) ms later
      const sp = RULES.hiderSpeed / RULES.tickHz, np = moveBody(g, server, sp, 0, RULES.bodyRadius);
      server.x = np.x; server.y = np.y;
      inbox.push({ at: tickAt + delay + rnd() * jitter, x: server.x, y: server.y });
      tickAt += 1 / RULES.tickHz;
    }
    for (const m of inbox.filter((m) => m.at <= t)) pred.server(view(m.x, m.y), t, delay + jitter / 2);
    inbox.splice(0, inbox.length, ...inbox.filter((m) => m.at > t));
    const p = pred.step(view(server.x, server.y), g, 1, 0, 1 / 60, t)!;
    if (last) { worst = Math.max(worst, Math.abs(p.x - last.x - RULES.hiderSpeed / 60)); if (p.x < last.x - 0.002) back++; }
    last = { ...p };
  }
  return { worst, back };
}

describe("prediction", () => {
  it("your kid glides on a jittery connection instead of jerking", () => {
    // a normal frame moves 0.053 m; a visible jerk would be several times that
    expect(run(0.05).worst).toBeLessThan(0.03);
    expect(run(0.4).worst).toBeLessThan(0.05);
  });
  it("no rubber-banding when the server is far away (0.45–0.75 s round trips)", () => {
    const r = run(0.3, 0.45);
    expect(r.back).toBe(0);
    expect(r.worst).toBeLessThan(0.05);
  });
});
