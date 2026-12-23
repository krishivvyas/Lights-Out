import { describe, it, expect } from "vitest";
import { generateHouse, validateHouse, buildGrid } from "../shared/housegen";
import { findPath, T_VOID } from "../shared/grid";
import { PROP_BY_ID } from "../shared/props";

describe("house generator", () => {
  it("is deterministic per seed", () => {
    const a = generateHouse(42, { hiders: 7 });
    const b = generateHouse(42, { hiders: 7 });
    expect(JSON.stringify(a)).toBe(JSON.stringify(b));
  });
  it("produces 1000 valid, reachable houses with enough props", () => {
    let minProps = Infinity;
    for (let seed = 1; seed <= 1000; seed++) {
      const { layout, secret } = generateHouse(seed * 2654435761, { hiders: 7, decoyParty: seed % 5 === 0, deadBatteries: seed % 7 === 0 });
      expect(validateHouse(layout, secret, 7)).toEqual([]);
      expect(layout.rooms.length).toBeGreaterThanOrEqual(8);
      expect(secret.batteries.length).toBeGreaterThanOrEqual(6);
      expect(layout.nightLights.length).toBeGreaterThanOrEqual(2);
      const disg = secret.props.filter((p) => PROP_BY_ID[p.kind].disguisable).length;
      minProps = Math.min(minProps, disg);
      // layout must not leak the seed or props
      expect(Object.keys(layout)).not.toContain("seed");
      expect(JSON.stringify(layout)).not.toContain("pressure_cooker");
      if (seed % 100 === 0) {
        const g = buildGrid(layout);
        for (const b of secret.batteries) expect(findPath(g, { x: layout.closet.x + 0.5, y: layout.closet.y + 0.5 }, b)).not.toBeNull();
      }
    }
    expect(minProps).toBeGreaterThanOrEqual(21);
  }, 20000); // 1000 houses: give it room when the machine is busy

  it("scales with players, varies its footprint, and always has loops to run around", () => {
    for (const hiders of [3, 5, 7]) {
      let lShaped = 0, withLoops = 0;
      const shapes = new Set<string>();
      const N = 300;
      for (let seed = 1; seed <= N; seed++) {
        const { layout, secret } = generateHouse(seed * 7919 + hiders, { hiders });
        expect(validateHouse(layout, secret, hiders)).toEqual([]);
        if (hiders <= 3) expect(layout.w * layout.h).toBeLessThanOrEqual(24 * 18);
        if (hiders >= 6) expect(layout.w * layout.h).toBeGreaterThanOrEqual(28 * 20);
        if (layout.tiles.some((t) => t === T_VOID)) lShaped++;
        // room graph: doors - rooms + 1 independent cycles
        if (layout.doors.length - layout.rooms.length + 1 >= 1) withLoops++;
        shapes.add(layout.tiles.join(""));
        // windows only on walls that face outside
        for (const w of layout.windows) {
          const ox = w.x - w.nx, oy = w.y - w.ny;
          const out = ox < 0 || oy < 0 || ox >= layout.w || oy >= layout.h || layout.tiles[oy * layout.w + ox] === T_VOID;
          expect(out).toBe(true);
        }
      }
      expect(lShaped / N).toBeGreaterThan(0.2);
      expect(lShaped / N).toBeLessThan(0.75);
      expect(withLoops / N).toBeGreaterThan(0.95);
      expect(shapes.size).toBeGreaterThan(N * 0.95);
    }
  });
});
