import { describe, it, expect } from "vitest";
import { makeGrid, moveBody, wallsBetween, findPath, floodFill, bodyOverlapsSolid, T_FLOOR } from "../shared/grid";

function open(w: number, h: number) {
  const g = makeGrid(w, h);
  for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) { g.tiles[y * w + x] = T_FLOOR; g.solid[y * w + x] = 0; }
  return g;
}

describe("grid", () => {
  it("blocks movement into walls", () => {
    const g = open(6, 6);
    const p = moveBody(g, { x: 2, y: 2 }, -5, 0, 0.3);
    expect(p.x).toBeCloseTo(1.3);
    expect(bodyOverlapsSolid(g, p, 0.3)).toBe(false);
  });
  it("slides along walls", () => {
    const g = open(6, 6);
    const p = moveBody(g, { x: 1.3, y: 2 }, -1, 1, 0.3);
    expect(p.x).toBeCloseTo(1.3);
    expect(p.y).toBeCloseTo(3);
  });
  it("does not tunnel at high speed", () => {
    const g = open(10, 5);
    g.tiles[2 * 10 + 5] = 1; g.solid[2 * 10 + 5] = 1;
    g.tiles[1 * 10 + 5] = 1; g.solid[1 * 10 + 5] = 1;
    g.tiles[3 * 10 + 5] = 1; g.solid[3 * 10 + 5] = 1;
    const p = moveBody(g, { x: 3, y: 2.5 }, 6, 0, 0.3);
    expect(p.x).toBeLessThan(5);
  });
  it("counts walls between points", () => {
    const g = open(10, 5);
    for (let y = 0; y < 5; y++) { g.tiles[y * 10 + 5] = 1; g.solid[y * 10 + 5] = 1; }
    expect(wallsBetween(g, { x: 2.5, y: 2.5 }, { x: 8.5, y: 2.5 })).toBe(1);
    expect(wallsBetween(g, { x: 2.5, y: 2.5 }, { x: 3.5, y: 3.5 })).toBe(0);
  });
  it("finds paths around obstacles and fails when blocked", () => {
    const g = open(10, 7);
    for (let y = 0; y < 5; y++) { g.tiles[y * 10 + 5] = 1; g.solid[y * 10 + 5] = 1; }
    const path = findPath(g, { x: 2.5, y: 2.5 }, { x: 8.5, y: 2.5 });
    expect(path).not.toBeNull();
    expect(path![path!.length - 1]).toEqual({ x: 8.5, y: 2.5 });
    g.solid[5 * 10 + 5] = 1; g.tiles[5 * 10 + 5] = 1;
    expect(findPath(g, { x: 2.5, y: 2.5 }, { x: 8.5, y: 2.5 })).toBeNull();
    const seen = floodFill(g, 2, 2);
    expect(seen[2 * 10 + 8]).toBe(0);
  });
  /** a wall across x = 5 with a one-tile doorway at row `door` */
  function doorway(door: number) {
    const g = open(10, 9);
    for (let y = 0; y < 9; y++) if (y !== door) { g.tiles[y * 10 + 5] = 1; g.solid[y * 10 + 5] = 1; }
    return g;
  }
  const walk = (g: ReturnType<typeof open>, p: { x: number; y: number }, mx: number, my: number, frames = 90) => {
    for (let i = 0; i < frames; i++) p = moveBody(g, p, mx * 3.2 / 60, my * 3.2 / 60, 0.3);
    return p;
  };
  it("slides into a doorway entered off-centre", () => {
    for (const off of [-0.6, -0.4, -0.25, 0.25, 0.4, 0.6]) {
      const p = walk(doorway(4), { x: 2.5, y: 4.5 + off }, 1, 0);
      expect(p.x, `offset ${off}`).toBeGreaterThan(6);
    }
  });
  it("same for doors in horizontal walls", () => {
    const g = open(9, 10);
    for (let x = 0; x < 9; x++) if (x !== 4) { g.tiles[5 * 9 + x] = 1; g.solid[5 * 9 + x] = 1; }
    const p = walk(g as ReturnType<typeof open>, { x: 4.5 + 0.45, y: 2.5 }, 0, 1);
    expect(p.y).toBeGreaterThan(6);
  });
  it("a plain wall still stops you (no sliding along it by itself)", () => {
    const p = walk(doorway(1), { x: 2.5, y: 6.5 }, 1, 0);
    expect(p.x).toBeCloseTo(4.7);
    expect(p.y).toBeCloseTo(6.5);
  });
  it("never ends inside a wall, whatever the input", () => {
    let seed = 7;
    const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    const g = open(14, 14);
    for (let i = 0; i < 40; i++) { const x = 1 + Math.floor(rnd() * 12), y = 1 + Math.floor(rnd() * 12); g.solid[y * 14 + x] = 1; }
    g.solid[6 * 14 + 6] = 0;
    let p = { x: 6.5, y: 6.5 };
    for (let i = 0; i < 4000; i++) {
      const a = rnd() * Math.PI * 2, sp = rnd() * 0.2;
      p = moveBody(g, p, Math.cos(a) * sp, Math.sin(a) * sp, 0.3);
      expect(bodyOverlapsSolid(g, p, 0.3)).toBe(false);
    }
  });
});
