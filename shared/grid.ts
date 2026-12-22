/** Tile grid, collision, pathfinding and line-of-sight. 1 tile = 1 m; tile (i,j) covers [i,i+1)×[j,j+1). */

export const T_FLOOR = 0;
export const T_WALL = 1;
/** outside the house (garden around an L-shaped footprint): solid and opaque, but no wall is drawn */
export const T_VOID = 2;

export interface Grid {
  w: number;
  h: number;
  /** T_FLOOR / T_WALL / T_VOID */
  tiles: Uint8Array;
  /** 1 where movement is blocked (walls + big furniture) */
  solid: Uint8Array;
}

export interface Vec {
  x: number;
  y: number;
}

export function makeGrid(w: number, h: number): Grid {
  return { w, h, tiles: new Uint8Array(w * h).fill(T_WALL), solid: new Uint8Array(w * h).fill(1) };
}

export const idx = (g: Grid, x: number, y: number) => y * g.w + x;
export const inBounds = (g: Grid, x: number, y: number) => x >= 0 && y >= 0 && x < g.w && y < g.h;

export function isSolid(g: Grid, x: number, y: number): boolean {
  if (!inBounds(g, x, y)) return true;
  return g.solid[y * g.w + x] === 1;
}

export function isWall(g: Grid, x: number, y: number): boolean {
  if (!inBounds(g, x, y)) return true;
  return g.tiles[y * g.w + x] !== T_FLOOR;
}

const EPS = 1e-6;

/**
 * Move an axis-aligned square body (half-size r) by (dx, dy) with axis-separated collision.
 * Returns the new position. Never ends up overlapping a solid tile if it started outside one.
 * Corner help: pushing mostly along one axis into a wall corner with an opening right beside it (a doorway
 * entered a little off-centre) slides the body sideways toward the opening instead of stopping it dead.
 */
export function moveBody(g: Grid, p: Vec, dx: number, dy: number, r: number, solidFn = isSolid): Vec {
  let { x, y } = p;
  // sub-step so a fast move can't tunnel through a 1-tile wall
  const steps = Math.max(1, Math.ceil(Math.max(Math.abs(dx), Math.abs(dy)) / 0.4));
  const sx = dx / steps;
  const sy = dy / steps;
  for (let s = 0; s < steps; s++) {
    let bx = false, by = false;
    if (sx !== 0) { const nx = stepX(g, x, y, sx, r, solidFn); bx = nx !== x + sx; x = nx; }
    if (sy !== 0) { const ny = stepY(g, x, y, sy, r, solidFn); by = ny !== y + sy; y = ny; }
    // corner help, only when the push is mostly along the blocked axis
    if (bx && Math.abs(sy) < Math.abs(sx) * 0.5) y = stepY(g, x, y, nudge(g, x, y, sx, r, solidFn, true, Math.abs(sx)), r, solidFn);
    else if (by && Math.abs(sx) < Math.abs(sy) * 0.5) x = stepX(g, x, y, nudge(g, x, y, sy, r, solidFn, false, Math.abs(sy)), r, solidFn);
  }
  return { x, y };
}

/** how far to never get nudged: more than this off the opening's centre is a real wall, not a door frame */
const CORNER_REACH = 0.45;

function stepX(g: Grid, x: number, y: number, sx: number, r: number, solidFn: typeof isSolid): number {
  let nx = x + sx;
  const y0 = Math.floor(y - r + EPS);
  const y1 = Math.floor(y + r - EPS);
  if (sx > 0) {
    const tx = Math.floor(nx + r - EPS);
    for (let ty = y0; ty <= y1; ty++) if (solidFn(g, tx, ty)) { nx = Math.min(nx, tx - r); }
  } else {
    const tx = Math.floor(nx - r + EPS);
    for (let ty = y0; ty <= y1; ty++) if (solidFn(g, tx, ty)) { nx = Math.max(nx, tx + 1 + r); }
  }
  return nx;
}

function stepY(g: Grid, x: number, y: number, sy: number, r: number, solidFn: typeof isSolid): number {
  let ny = y + sy;
  const x0 = Math.floor(x - r + EPS);
  const x1 = Math.floor(x + r - EPS);
  if (sy > 0) {
    const ty = Math.floor(ny + r - EPS);
    for (let tx = x0; tx <= x1; tx++) if (solidFn(g, tx, ty)) { ny = Math.min(ny, ty - r); }
  } else {
    const ty = Math.floor(ny - r + EPS);
    for (let tx = x0; tx <= x1; tx++) if (solidFn(g, tx, ty)) { ny = Math.max(ny, ty + 1 + r); }
  }
  return ny;
}

/**
 * Blocked while moving `s` along one axis (alongX: moving in x): if the tile row/column the body overlaps
 * next to the blocking one is open (and open where the body stands), return a sideways step toward its centre,
 * at most `max` long. 0 when there's nothing to slide into.
 */
function nudge(g: Grid, x: number, y: number, s: number, r: number, solidFn: typeof isSolid, alongX: boolean, max: number): number {
  const along = alongX ? x : y, across = alongX ? y : x;
  // the tile line just past the body's leading edge
  const ahead = s > 0 ? Math.floor(along + r + 0.02) : Math.floor(along - r - 0.02);
  const here = Math.floor(along);
  const open = (a: number, c: number) => !(alongX ? solidFn(g, a, c) : solidFn(g, c, a));
  const c0 = Math.floor(across - r + EPS), c1 = Math.floor(across + r - EPS);
  let best = 0, bestD = Infinity;
  for (let c = c0 - 1; c <= c1 + 1; c++) {
    if (!open(ahead, c) || !open(here, c)) continue;
    const d = c + 0.5 - across;
    if (Math.abs(d) > CORNER_REACH + r) continue;
    if (Math.abs(d) < Math.abs(bestD)) { bestD = d; best = d; }
  }
  if (!Number.isFinite(bestD) || Math.abs(best) < 1e-4) return 0;
  return Math.sign(best) * Math.min(max, Math.abs(best));
}

/** True if a square body at p overlaps any solid tile. */
export function bodyOverlapsSolid(g: Grid, p: Vec, r: number): boolean {
  const x0 = Math.floor(p.x - r + EPS), x1 = Math.floor(p.x + r - EPS);
  const y0 = Math.floor(p.y - r + EPS), y1 = Math.floor(p.y + r - EPS);
  for (let ty = y0; ty <= y1; ty++) for (let tx = x0; tx <= x1; tx++) if (isSolid(g, tx, ty)) return true;
  return false;
}

/** Number of wall tiles crossed by the segment a→b (Amanatides–Woo DDA). Doors are floor, so they're clear. */
export function wallsBetween(g: Grid, a: Vec, b: Vec, max = 99): number {
  let x = Math.floor(a.x), y = Math.floor(a.y);
  const ex = Math.floor(b.x), ey = Math.floor(b.y);
  const dx = b.x - a.x, dy = b.y - a.y;
  const stepX = dx > 0 ? 1 : -1, stepY = dy > 0 ? 1 : -1;
  const tDx = dx !== 0 ? Math.abs(1 / dx) : Infinity;
  const tDy = dy !== 0 ? Math.abs(1 / dy) : Infinity;
  let tMx = dx !== 0 ? (dx > 0 ? x + 1 - a.x : a.x - x) * tDx : Infinity;
  let tMy = dy !== 0 ? (dy > 0 ? y + 1 - a.y : a.y - y) * tDy : Infinity;
  let count = 0;
  let inWall = isWall(g, x, y);
  let guard = 0;
  while ((x !== ex || y !== ey) && guard++ < 400) {
    if (tMx < tMy) { tMx += tDx; x += stepX; } else { tMy += tDy; y += stepY; }
    const w = isWall(g, x, y);
    if (w && !inWall) { count++; if (count >= max) return count; }
    inWall = w;
  }
  return count;
}

export function hasLineOfSight(g: Grid, a: Vec, b: Vec): boolean {
  return wallsBetween(g, a, b, 1) === 0;
}

/** Breadth-first flood fill over non-solid tiles; returns visited mask. */
export function floodFill(g: Grid, sx: number, sy: number, blocked = (x: number, y: number) => isSolid(g, x, y)): Uint8Array {
  const seen = new Uint8Array(g.w * g.h);
  if (blocked(sx, sy)) return seen;
  const q: number[] = [sy * g.w + sx];
  seen[q[0]] = 1;
  for (let h = 0; h < q.length; h++) {
    const i = q[h];
    const x = i % g.w, y = (i / g.w) | 0;
    const nb = [[x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]];
    for (const [nx, ny] of nb) {
      if (!inBounds(g, nx, ny) || blocked(nx, ny)) continue;
      const j = ny * g.w + nx;
      if (!seen[j]) { seen[j] = 1; q.push(j); }
    }
  }
  return seen;
}

/** A* over tiles, 8-directional, no corner cutting. Returns tile centers from start (exclusive) to goal (inclusive), or null. */
export function findPath(g: Grid, from: Vec, to: Vec, blocked = (x: number, y: number) => isSolid(g, x, y)): Vec[] | null {
  const sx = Math.floor(from.x), sy = Math.floor(from.y);
  const gx = Math.floor(to.x), gy = Math.floor(to.y);
  if (!inBounds(g, gx, gy) || blocked(gx, gy)) return null;
  if (sx === gx && sy === gy) return [{ x: gx + 0.5, y: gy + 0.5 }];
  const N = g.w * g.h;
  const gScore = new Float32Array(N).fill(Infinity);
  const came = new Int32Array(N).fill(-1);
  const closed = new Uint8Array(N);
  const start = sy * g.w + sx, goal = gy * g.w + gx;
  gScore[start] = 0;
  // binary heap of [f, idx]
  const heap: number[] = [];
  const hf = (i: number) => {
    const x = i % g.w, y = (i / g.w) | 0;
    const ax = Math.abs(x - gx), ay = Math.abs(y - gy);
    return Math.max(ax, ay) + 0.4142 * Math.min(ax, ay);
  };
  const fOf = new Float32Array(N);
  const push = (i: number) => {
    heap.push(i);
    let c = heap.length - 1;
    while (c > 0) {
      const p = (c - 1) >> 1;
      if (fOf[heap[p]] <= fOf[heap[c]]) break;
      [heap[p], heap[c]] = [heap[c], heap[p]];
      c = p;
    }
  };
  const pop = (): number => {
    const top = heap[0];
    const last = heap.pop()!;
    if (heap.length) {
      heap[0] = last;
      let c = 0;
      for (;;) {
        const l = c * 2 + 1, r = l + 1;
        let m = c;
        if (l < heap.length && fOf[heap[l]] < fOf[heap[m]]) m = l;
        if (r < heap.length && fOf[heap[r]] < fOf[heap[m]]) m = r;
        if (m === c) break;
        [heap[m], heap[c]] = [heap[c], heap[m]];
        c = m;
      }
    }
    return top;
  };
  fOf[start] = hf(start);
  push(start);
  while (heap.length) {
    const cur = pop();
    if (cur === goal) break;
    if (closed[cur]) continue;
    closed[cur] = 1;
    const cx = cur % g.w, cy = (cur / g.w) | 0;
    for (let dy = -1; dy <= 1; dy++) {
      for (let dx = -1; dx <= 1; dx++) {
        if (!dx && !dy) continue;
        const nx = cx + dx, ny = cy + dy;
        if (!inBounds(g, nx, ny) || blocked(nx, ny)) continue;
        if (dx && dy && (blocked(cx + dx, cy) || blocked(cx, cy + dy))) continue;
        const ni = ny * g.w + nx;
        if (closed[ni]) continue;
        const ng = gScore[cur] + (dx && dy ? 1.4142 : 1);
        if (ng < gScore[ni]) {
          gScore[ni] = ng;
          came[ni] = cur;
          fOf[ni] = ng + hf(ni);
          push(ni);
        }
      }
    }
  }
  if (came[goal] === -1) return null;
  const out: Vec[] = [];
  for (let i = goal; i !== start; i = came[i]) out.push({ x: (i % g.w) + 0.5, y: ((i / g.w) | 0) + 0.5 });
  return out.reverse();
}

export const dist = (a: Vec, b: Vec) => Math.hypot(a.x - b.x, a.y - b.y);
