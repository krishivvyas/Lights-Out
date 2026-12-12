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
});
