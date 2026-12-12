/**
 * Procedural house generator (deterministic per seed).
 * Output is split in two:
 *  - HouseLayout: static structure every client may know (walls, doors, furniture, windows, decor). Carries NO seed,
 *    so a client cannot regenerate the secret part.
 *  - HouseSecret: disguisable prop placements and battery spawns. Only the server/engine knows the originals;
 *    clients learn props through (redacted) snapshots.
 */
import { makeGrid, floodFill, T_FLOOR, T_WALL, T_VOID, type Grid, type Vec } from "./grid";
import { mulberry32, randInt, pick, shuffle, weighted, type Rng } from "./rng";
import { PROP_BY_ID, DISGUISABLE, ROOM_FURNITURE, DECOR_KINDS, type RoomType, type DecorKind } from "./props";
import { RULES } from "./rules";

export interface Room {
  id: number;
  type: RoomType;
  /** floor rect (inclusive x..x+w-1, y..y+h-1) */
  x: number;
  y: number;
  w: number;
  h: number;
}
export interface Door { x: number; y: number; /** true if the door is in a vertical wall (connects left/right) */ vertical: boolean }
export interface FurniturePlacement { kind: string; x: number; y: number; w: number; h: number; /** facing 0=+y 1=-x 2=-y 3=+x */ rot: number }
export interface WallFeature { x: number; y: number; /** inward normal */ nx: number; ny: number }
export interface DecorPlacement extends WallFeature { kind: DecorKind; variant: number }
export interface PropPlacement { kind: string; x: number; y: number; rot: number }

export interface HouseLayout {
  w: number;
  h: number;
  tiles: number[];
  /** room id per tile, -1 for walls */
  roomOf: number[];
  rooms: Room[];
  doors: Door[];
  furniture: FurniturePlacement[];
  windows: WallFeature[];
  nightLights: WallFeature[];
  decor: DecorPlacement[];
  fans: Vec[];
  closet: { x: number; y: number; nx: number; ny: number };
  hiderSpawns: Vec[];
}
export interface HouseSecret {
  props: PropPlacement[];
  batteries: Vec[];
}
export interface HouseOptions {
  hiders: number;
  decoyParty?: boolean;
  deadBatteries?: boolean;
}

const MIN_ROOM = 4;
/** House footprints by player count: small games get cosier houses, full lobbies get room to roam. */
const SIZES: { maxHiders: number; dims: [number, number][]; rooms: [number, number]; loops: [number, number] }[] = [
  { maxHiders: 3, dims: [[22, 16], [24, 16], [22, 18]], rooms: [8, 8], loops: [1, 2] },
  { maxHiders: 5, dims: [[26, 18], [24, 18], [28, 18], [26, 20], [24, 20]], rooms: [8, 9], loops: [1, 3] },
  { maxHiders: 99, dims: [[30, 20], [28, 22], [32, 20], [30, 22]], rooms: [10, 11], loops: [2, 4] },
];

interface Region { x: number; y: number; w: number; h: number }
interface Split { vertical: boolean; line: number; from: number; to: number }

/** Build a collision grid (walls + furniture solid) from a layout. */
export function buildGrid(L: HouseLayout): Grid {
  const g = makeGrid(L.w, L.h);
  for (let i = 0; i < L.tiles.length; i++) {
    g.tiles[i] = L.tiles[i];
    g.solid[i] = L.tiles[i] !== T_FLOOR ? 1 : 0;
  }
  for (const f of L.furniture)
    for (let y = f.y; y < f.y + f.h; y++) for (let x = f.x; x < f.x + f.w; x++) g.solid[y * L.w + x] = 1;
  return g;
}

export function generateHouse(seed: number, opts: HouseOptions): { layout: HouseLayout; secret: HouseSecret } {
  for (let attempt = 0; attempt < 30; attempt++) {
    const res = tryGenerate(mixSeed(seed, attempt), opts);
    if (res && validateHouse(res.layout, res.secret, opts.hiders).length === 0) return res;
  }
  throw new Error("house generation failed for seed " + seed);
}

/** Independent sub-seed per retry (a plain `seed + k` would let nearby seeds share houses). */
function mixSeed(seed: number, attempt: number): number {
  let h = (seed ^ Math.imul(attempt + 1, 0x9e3779b9)) >>> 0;
  h = Math.imul(h ^ (h >>> 16), 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
  return (h ^ (h >>> 16)) >>> 0;
}

function tryGenerate(seed: number, opts: HouseOptions): { layout: HouseLayout; secret: HouseSecret } | null {
  const rng = mulberry32(seed);
  const size = SIZES.find((s) => opts.hiders <= s.maxHiders)!;
  const [W, H] = pick(rng, size.dims);
  const tiles = new Array<number>(W * H).fill(T_WALL);
  const roomOf = new Array<number>(W * H).fill(-1);
  const at = (x: number, y: number) => y * W + x;
  // footprint: plain rectangle, or an L / notch where one corner region becomes garden
  const cutCorner = rng() < 0.5;

  // ---- 1-2. BSP split ----
  const minRooms = size.rooms[0];
  const target = randInt(rng, size.rooms[0], size.rooms[1]) + (cutCorner ? 1 : 0);
  let regions: Region[] = [{ x: 1, y: 1, w: W - 2, h: H - 2 }];
  const splits: Split[] = [];
  while (regions.length < target) {
    const cands = regions
      .map((r, i) => ({ r, i, canV: r.w >= MIN_ROOM * 2 + 1, canH: r.h >= MIN_ROOM * 2 + 1 }))
      .filter((c) => c.canV || c.canH)
      .sort((a, b) => b.r.w * b.r.h - a.r.w * a.r.h);
    if (!cands.length) break;
    // pick among the largest two for variety
    const c = cands[Math.min(cands.length - 1, rng() < 0.75 ? 0 : 1)];
    const r = c.r;
    const vertical = c.canV && c.canH ? (r.w === r.h ? rng() < 0.5 : r.w > r.h) : c.canV;
    const len = vertical ? r.w : r.h;
    const lo = MIN_ROOM, hi = len - 1 - MIN_ROOM;
    const mid = Math.round(len * (0.35 + rng() * 0.3));
    const off = Math.max(lo, Math.min(hi, mid));
    let a: Region, b: Region;
    if (vertical) {
      const line = r.x + off;
      a = { x: r.x, y: r.y, w: off, h: r.h };
      b = { x: line + 1, y: r.y, w: r.w - off - 1, h: r.h };
      splits.push({ vertical, line, from: r.y, to: r.y + r.h - 1 });
    } else {
      const line = r.y + off;
      a = { x: r.x, y: r.y, w: r.w, h: off };
      b = { x: r.x, y: line + 1, w: r.w, h: r.h - off - 1 };
      splits.push({ vertical, line, from: r.x, to: r.x + r.w - 1 });
    }
    regions.splice(c.i, 1, a, b);
  }
  if (regions.length < minRooms) return null;
  regions = regions.slice();
  // cut a corner region away (garden), keeping enough rooms
  let cut: Region | null = null;
  if (cutCorner && regions.length > minRooms) {
    const total = (W - 2) * (H - 2);
    const corners = regions.filter((r) => (r.x === 1 || r.x + r.w === W - 1) && (r.y === 1 || r.y + r.h === H - 1) && r.w * r.h <= total * 0.2);
    if (corners.length) {
      cut = pick(rng, corners);
      regions = regions.filter((r) => r !== cut);
    }
  }

  // ---- 3. room types ----
  const n = regions.length;
  const remaining = regions.map((r, i) => ({ r, i }));
  const types: RoomType[] = new Array(n);
  const takeBy = (score: (r: Region) => number, type: RoomType) => {
    remaining.sort((p, q) => score(q.r) - score(p.r));
    const it = remaining.shift()!;
    types[it.i] = type;
  };
  const area = (r: Region) => r.w * r.h;
  const edge = (r: Region) => (r.x === 1 ? r.h : 0) + (r.y === 1 ? r.w : 0) + (r.x + r.w === W - 1 ? r.h : 0) + (r.y + r.h === H - 1 ? r.w : 0) + (cut ? gardenEdge(r, cut) : 0);
  takeBy((r) => -area(r), "bathroom");
  takeBy((r) => -area(r), "store");
  takeBy(area, "living");
  takeBy((r) => edge(r) / area(r) - area(r) / 400 + rng() * 0.05, "balcony");
  if (n >= 9) takeBy((r) => Math.max(r.w / r.h, r.h / r.w) + rng() * 0.1, "hallway");
  takeBy(area, "kitchen");
  const rest: RoomType[] = shuffle(rng, n >= 10 ? ["bedroom", "bedroom", "bedroom", "study", "hallway"] : ["bedroom", "bedroom", "study"]);
  while (remaining.length) takeBy(() => rng(), rest.shift() ?? "bedroom");

  const rooms: Room[] = regions.map((r, i) => ({ id: i, type: types[i], ...r }));
  for (const room of rooms)
    for (let y = room.y; y < room.y + room.h; y++)
      for (let x = room.x; x < room.x + room.w; x++) { tiles[at(x, y)] = T_FLOOR; roomOf[at(x, y)] = room.id; }
  if (cut) for (let y = cut.y; y < cut.y + cut.h; y++) for (let x = cut.x; x < cut.x + cut.w; x++) tiles[at(x, y)] = T_VOID;

  // ---- 4. doors ----
  const isFloor = (x: number, y: number) => x >= 0 && y >= 0 && x < W && y < H && tiles[at(x, y)] === T_FLOOR;
  const doors: Door[] = [];
  for (const s of splits) {
    const cands: number[] = [];
    for (let t = s.from; t <= s.to; t++) {
      const ok = s.vertical ? isFloor(s.line - 1, t) && isFloor(s.line + 1, t) : isFloor(t, s.line - 1) && isFloor(t, s.line + 1);
      if (ok) cands.push(t);
    }
    if (!cands.length) {
      if (cut) continue; // this split only bordered the garden
      return null;
    }
    shuffle(rng, cands);
    const count = cands.length >= 10 && rng() < 0.4 ? 2 : 1;
    const chosen: number[] = [];
    for (const t of cands) {
      if (chosen.length >= count) break;
      if (chosen.some((c) => Math.abs(c - t) < 4)) continue;
      chosen.push(t);
    }
    for (const t of chosen) {
      const [x, y] = s.vertical ? [s.line, t] : [t, s.line];
      tiles[at(x, y)] = T_FLOOR;
      doors.push({ x, y, vertical: s.vertical });
    }
  }
  // ---- 4b. loops: extra doors between neighbouring rooms that aren't directly connected yet ----
  // (a BSP tree alone gives dead ends; loops let hiders circle away from the seeker)
  {
    const linked = new Set<string>();
    const pairKey = (a: number, b: number) => (a < b ? a + ":" + b : b + ":" + a);
    const sideRooms = (x: number, y: number, vertical: boolean): [number, number] =>
      vertical ? [roomOf[at(x - 1, y)], roomOf[at(x + 1, y)]] : [roomOf[at(x, y - 1)], roomOf[at(x, y + 1)]];
    for (const d of doors) linked.add(pairKey(...sideRooms(d.x, d.y, d.vertical)));
    const cands = new Map<string, { x: number; y: number; vertical: boolean }[]>();
    for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) {
      if (tiles[at(x, y)] !== T_WALL) continue;
      for (const vertical of [true, false]) {
        const ok = vertical ? isFloor(x - 1, y) && isFloor(x + 1, y) : isFloor(x, y - 1) && isFloor(x, y + 1);
        if (!ok) continue;
        const [a, b] = sideRooms(x, y, vertical);
        if (a < 0 || b < 0 || a === b) continue;
        const ta = rooms[a].type, tb = rooms[b].type;
        if (ta === "bathroom" || tb === "bathroom") continue; // one way in and out of the bathroom
        const k = pairKey(a, b);
        if (linked.has(k)) continue;
        // not in a room corner (keeps door fronts clear)
        const [p, q] = vertical ? [[x, y - 1], [x, y + 1]] : [[x - 1, y], [x + 1, y]];
        if (tiles[at(p[0], p[1])] !== T_WALL || tiles[at(q[0], q[1])] !== T_WALL) continue;
        const along = vertical ? [[x - 1, y - 1], [x - 1, y + 1], [x + 1, y - 1], [x + 1, y + 1]] : [[x - 1, y - 1], [x + 1, y - 1], [x - 1, y + 1], [x + 1, y + 1]];
        if (along.some(([ax, ay]) => !isFloor(ax, ay))) continue;
        if (!cands.has(k)) cands.set(k, []);
        cands.get(k)!.push({ x, y, vertical });
      }
    }
    const want = randInt(rng, size.loops[0], size.loops[1]);
    const pairs = shuffle(rng, [...cands.keys()]);
    for (const k of pairs.slice(0, want)) {
      const c = pick(rng, cands.get(k)!);
      tiles[at(c.x, c.y)] = T_FLOOR;
      doors.push(c);
    }
  }

  // door tiles belong to the room on one side (for room lookups)
  for (const d of doors) roomOf[at(d.x, d.y)] = d.vertical ? roomOf[at(d.x - 1, d.y)] : roomOf[at(d.x, d.y - 1)];

  // tiles that must stay clear: door + tiles in front of doors
  const keepClear = new Uint8Array(W * H);
  for (const d of doors) {
    keepClear[at(d.x, d.y)] = 1;
    const nb = d.vertical ? [[-1, 0], [1, 0], [-1, -1], [-1, 1], [1, -1], [1, 1]] : [[0, -1], [0, 1], [-1, -1], [1, -1], [-1, 1], [1, 1]];
    for (const [dx, dy] of nb) if (isFloor(d.x + dx, d.y + dy)) keepClear[at(d.x + dx, d.y + dy)] = 1;
  }

  // ---- seeker closet: a corner of the hallway/store/bedroom ----
  const closetRoomOrder: RoomType[] = ["hallway", "store", "study", "bedroom", "living"];
  let closet: HouseLayout["closet"] | null = null;
  for (const type of closetRoomOrder) {
    const room = rooms.find((r) => r.type === type);
    if (!room) continue;
    const corners = shuffle(rng, [
      { x: room.x, y: room.y, nx: 0, ny: 1 },
      { x: room.x + room.w - 1, y: room.y, nx: 0, ny: 1 },
      { x: room.x, y: room.y + room.h - 1, nx: 0, ny: -1 },
      { x: room.x + room.w - 1, y: room.y + room.h - 1, nx: 0, ny: -1 },
    ]);
    const c = corners.find((c) => !keepClear[at(c.x, c.y)]);
    if (c) { closet = c; break; }
  }
  if (!closet) return null;
  keepClear[at(closet.x, closet.y)] = 1;
  // keep a 1-tile exit in front of the closet
  if (isFloor(closet.x, closet.y + closet.ny)) keepClear[at(closet.x, closet.y + closet.ny)] = 1;

  // ---- 5a. big furniture against walls ----
  const solid = new Uint8Array(W * H);
  // walls that only touch the garden/outside become garden too (no wall drawn there)
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    if (tiles[at(x, y)] !== T_WALL) continue;
    let touches = false;
    for (let dy = -1; dy <= 1 && !touches; dy++) for (let dx = -1; dx <= 1; dx++) if (isFloor(x + dx, y + dy)) { touches = true; break; }
    if (!touches) tiles[at(x, y)] = T_VOID;
  }
  for (let i = 0; i < W * H; i++) solid[i] = tiles[i] !== T_FLOOR ? 1 : 0;
  const totalFloor = () => { let c = 0; for (let i = 0; i < W * H; i++) if (!solid[i]) c++; return c; };
  const connected = () => {
    const g: Grid = { w: W, h: H, tiles: Uint8Array.from(tiles), solid };
    const seen = floodFill(g, closet!.x, closet!.y);
    let c = 0; for (let i = 0; i < W * H; i++) if (seen[i]) c++;
    return c === totalFloor();
  };
  const furniture: FurniturePlacement[] = [];
  for (const room of rooms) {
    const budget = Math.floor(room.w * room.h * 0.3);
    let used = 0;
    for (const kind of ROOM_FURNITURE[room.type]) {
      const def = PROP_BY_ID[kind];
      if (used + def.w * def.h > budget) continue;
      if (rng() < 0.15 && furniture.some((f) => roomOf[at(f.x, f.y)] === room.id)) continue;
      for (let tries = 0; tries < 40; tries++) {
        const side = randInt(rng, 0, 3); // which wall: 0 top,1 right,2 bottom,3 left
        const horizontalAlong = side === 0 || side === 2;
        const fw = horizontalAlong ? Math.max(def.w, def.h) : Math.min(def.w, def.h);
        const fh = horizontalAlong ? Math.min(def.w, def.h) : Math.max(def.w, def.h);
        if (fw > room.w - 1 || fh > room.h - 1) continue;
        let fx: number, fy: number;
        if (side === 0) { fx = randInt(rng, room.x, room.x + room.w - fw); fy = room.y; }
        else if (side === 2) { fx = randInt(rng, room.x, room.x + room.w - fw); fy = room.y + room.h - fh; }
        else if (side === 3) { fx = room.x; fy = randInt(rng, room.y, room.y + room.h - fh); }
        else { fx = room.x + room.w - fw; fy = randInt(rng, room.y, room.y + room.h - fh); }
        let ok = true;
        for (let y = fy; y < fy + fh && ok; y++) for (let x = fx; x < fx + fw && ok; x++) if (solid[at(x, y)] || keepClear[at(x, y)]) ok = false;
        if (!ok) continue;
        for (let y = fy; y < fy + fh; y++) for (let x = fx; x < fx + fw; x++) solid[at(x, y)] = 1;
        if (!connected()) {
          for (let y = fy; y < fy + fh; y++) for (let x = fx; x < fx + fw; x++) solid[at(x, y)] = 0;
          continue;
        }
        // facing away from the wall it's against
        const rot = side === 0 ? 0 : side === 1 ? 1 : side === 2 ? 2 : 3;
        furniture.push({ kind, x: fx, y: fy, w: fw, h: fh, rot });
        used += fw * fh;
        break;
      }
    }
  }

  // ---- windows (outer walls), night-lights, decor, fans ----
  const windows: WallFeature[] = [];
  const wallSlotUsed = new Set<string>();
  for (const room of rooms) {
    const spacing = room.type === "balcony" ? 2 : 4;
    // a wall cell is "outer" if beyond it is the map edge or the garden
    const outside = (x: number, y: number) => x < 0 || y < 0 || x >= W || y >= H || tiles[at(x, y)] === T_VOID;
    const outerRun = (cells: WallFeature[]) => cells.filter((c) => tiles[at(c.x, c.y)] === T_WALL && outside(c.x - c.nx, c.y - c.ny));
    const sides: { cells: WallFeature[] }[] = [
      { cells: outerRun(range(room.x, room.w).map((x) => ({ x, y: room.y - 1, nx: 0, ny: 1 }))) },
      { cells: outerRun(range(room.x, room.w).map((x) => ({ x, y: room.y + room.h, nx: 0, ny: -1 }))) },
      { cells: outerRun(range(room.y, room.h).map((y) => ({ x: room.x - 1, y, nx: 1, ny: 0 }))) },
      { cells: outerRun(range(room.y, room.h).map((y) => ({ x: room.x + room.w, y, nx: -1, ny: 0 }))) },
    ].filter((s) => s.cells.length >= 2);
    for (const s of sides) {
      const start = randInt(rng, 1, Math.min(2, s.cells.length - 1));
      for (let i = start; i < s.cells.length - 1; i += spacing) { windows.push(s.cells[i]); wallSlotUsed.add(s.cells[i].x + "," + s.cells[i].y + "," + s.cells[i].nx + "," + s.cells[i].ny); }
    }
  }

  // interior wall faces usable for wall features
  const wallFaces = (room: Room): WallFeature[] => {
    const out: WallFeature[] = [];
    for (let x = room.x; x < room.x + room.w; x++) {
      out.push({ x, y: room.y - 1, nx: 0, ny: 1 });
      out.push({ x, y: room.y + room.h, nx: 0, ny: -1 });
    }
    for (let y = room.y; y < room.y + room.h; y++) {
      out.push({ x: room.x - 1, y, nx: 1, ny: 0 });
      out.push({ x: room.x + room.w, y, nx: -1, ny: 0 });
    }
    return out.filter((f) => tiles[at(f.x, f.y)] === T_WALL && !wallSlotUsed.has(f.x + "," + f.y + "," + f.nx + "," + f.ny));
  };

  const nightLights: WallFeature[] = [];
  const nlRooms = shuffle(rng, rooms.filter((r) => r.type !== "balcony").slice());
  const nlCount = randInt(rng, 2, 4);
  for (const room of nlRooms.slice(0, nlCount)) {
    const f = pick(rng, wallFaces(room));
    nightLights.push(f);
    wallSlotUsed.add(f.x + "," + f.y + "," + f.nx + "," + f.ny);
  }

  const decor: DecorPlacement[] = [];
  for (const room of rooms) {
    if (room.type === "balcony") continue;
    const faces = shuffle(rng, wallFaces(room));
    const count = room.type === "bathroom" ? 1 : randInt(rng, 1, 3);
    for (const f of faces.slice(0, count)) {
      const kind: DecorKind = room.type === "bathroom" ? "mirror" : pick(rng, DECOR_KINDS.filter((k) => k !== "mirror"));
      decor.push({ ...f, kind, variant: randInt(rng, 0, 3) });
      wallSlotUsed.add(f.x + "," + f.y + "," + f.nx + "," + f.ny);
    }
  }
  const fans: Vec[] = rooms
    .filter((r) => r.type === "living" || r.type === "bedroom" || r.type === "study" || r.type === "kitchen")
    .map((r) => ({ x: r.x + r.w / 2, y: r.y + r.h / 2 }));

  const living = rooms.find((r) => r.type === "living")!;
  const hiderSpawns: Vec[] = [];
  for (let y = living.y; y < living.y + living.h; y++)
    for (let x = living.x; x < living.x + living.w; x++)
      if (!solid[at(x, y)] && !keepClear[at(x, y)]) hiderSpawns.push({ x: x + 0.5, y: y + 0.5 });
  shuffle(rng, hiderSpawns);
  if (hiderSpawns.length < 8) return null;

  const layout: HouseLayout = {
    w: W, h: H, tiles, roomOf, rooms, doors, furniture, windows, nightLights, decor, fans, closet, hiderSpawns: hiderSpawns.slice(0, 8),
  };

  // ---- 5b. disguisable props (secret) ----
  const secret = furnishSecret(rng, layout, solid, keepClear, opts);
  return { layout, secret };
}

/** How much of a room's outline faces the cut-away garden corner. */
function gardenEdge(r: Region, cut: Region): number {
  let e = 0;
  if (r.x + r.w + 1 === cut.x || cut.x + cut.w + 1 === r.x) e += Math.max(0, Math.min(r.y + r.h, cut.y + cut.h) - Math.max(r.y, cut.y));
  if (r.y + r.h + 1 === cut.y || cut.y + cut.h + 1 === r.y) e += Math.max(0, Math.min(r.x + r.w, cut.x + cut.w) - Math.max(r.x, cut.x));
  return e;
}

function range(start: number, count: number): number[] {
  return Array.from({ length: count }, (_, i) => start + i);
}

function furnishSecret(rng: Rng, L: HouseLayout, solid: Uint8Array, keepClear: Uint8Array, opts: HouseOptions): HouseSecret {
  const W = L.w;
  const at = (x: number, y: number) => y * W + x;
  const occupied = new Uint8Array(L.w * L.h);
  const props: PropPlacement[] = [];
  const free = (x: number, y: number) => !solid[at(x, y)] && !keepClear[at(x, y)] && !occupied[at(x, y)];
  const nearWall = (x: number, y: number) =>
    solid[at(x + 1, y)] || solid[at(x - 1, y)] || solid[at(x, y + 1)] || solid[at(x, y - 1)];

  const placeIn = (room: Room, kind: string): boolean => {
    const cells: { x: number; y: number }[] = [];
    for (let y = room.y; y < room.y + room.h; y++) for (let x = room.x; x < room.x + room.w; x++) if (free(x, y)) cells.push({ x, y });
    if (!cells.length) return false;
    const c = weighted(rng, cells, (c) => (nearWall(c.x, c.y) ? 4 : 1));
    occupied[at(c.x, c.y)] = 1;
    props.push({ kind, x: c.x, y: c.y, rot: randInt(rng, 0, 3) });
    return true;
  };

  const counts = new Map<string, number>(); // `${room}:${kind}` → count
  const addFromTable = (room: Room): boolean => {
    const table = DISGUISABLE.filter((p) => (p.rooms[room.type] ?? 0) > 0 && (counts.get(room.id + ":" + p.id) ?? 0) < p.maxPerRoom);
    if (!table.length) return false;
    const def = weighted(rng, table, (p) => p.rooms[room.type]!);
    if (!placeIn(room, def.id)) return false;
    counts.set(room.id + ":" + def.id, (counts.get(room.id + ":" + def.id) ?? 0) + 1);
    return true;
  };

  for (const room of L.rooms) {
    const n = Math.max(2, Math.round((room.w * room.h) / 6.5) + randInt(rng, 0, 1));
    for (let i = 0; i < n; i++) if (!addFromTable(room)) break;
  }
  // guarantee >= 3x hiders (+ a margin) disguisable props
  const need = Math.max(3 * opts.hiders, 24);
  const bySize = L.rooms.slice().sort((a, b) => b.w * b.h - a.w * a.h);
  for (let k = 0; props.length < need && k < 200; k++) addFromTable(bySize[k % bySize.length]);

  if (opts.decoyParty) {
    const extra = Math.round(props.length * 0.3);
    for (let i = 0; i < extra; i++) {
      const src = pick(rng, props);
      const room = L.rooms[L.roomOf[at(src.x, src.y)]];
      if (room) placeIn(room, src.kind);
    }
  }

  // batteries: spread one per room, round robin
  const batteries: Vec[] = [];
  const bCount = randInt(rng, RULES.batteryMin, RULES.batteryMax) + (opts.deadBatteries ? 4 : 0);
  const roomsShuffled = shuffle(rng, L.rooms.slice());
  for (let i = 0, guard = 0; batteries.length < bCount && guard < 200; i++, guard++) {
    const room = roomsShuffled[i % roomsShuffled.length];
    const cells: { x: number; y: number }[] = [];
    for (let y = room.y; y < room.y + room.h; y++) for (let x = room.x; x < room.x + room.w; x++) if (free(x, y)) cells.push({ x, y });
    if (!cells.length) continue;
    const c = pick(rng, cells);
    occupied[at(c.x, c.y)] = 1;
    batteries.push({ x: c.x + 0.5, y: c.y + 0.5 });
  }
  return { props, batteries };
}

/** Returns a list of problems (empty = valid). */
export function validateHouse(L: HouseLayout, S: HouseSecret, hiders: number): string[] {
  const errs: string[] = [];
  const g = buildGrid(L);
  const seen = floodFill(g, L.closet.x, L.closet.y);
  for (let i = 0; i < L.w * L.h; i++) if (!g.solid[i] && !seen[i]) { errs.push("unreachable tile " + (i % L.w) + "," + ((i / L.w) | 0)); break; }
  for (const d of L.doors) {
    if (g.solid[d.y * L.w + d.x]) errs.push("door blocked");
    const [a, b] = d.vertical ? [[d.x - 1, d.y], [d.x + 1, d.y]] : [[d.x, d.y - 1], [d.x, d.y + 1]];
    if (g.solid[a[1] * L.w + a[0]] || g.solid[b[1] * L.w + b[0]]) errs.push("door front blocked");
  }
  const disg = S.props.filter((p) => PROP_BY_ID[p.kind]?.disguisable).length;
  if (disg < 3 * hiders) errs.push(`too few disguisable props: ${disg} < ${3 * hiders}`);
  for (const p of S.props) if (g.solid[p.y * L.w + p.x]) errs.push("prop on solid tile");
  for (const b of S.batteries) if (g.solid[Math.floor(b.y) * L.w + Math.floor(b.x)]) errs.push("battery on solid tile");
  for (const r of L.rooms) if (r.w < MIN_ROOM || r.h < MIN_ROOM) errs.push("room too small");
  if (L.windows.length < 4) errs.push("too few windows");
  const types = new Set(L.rooms.map((r) => r.type));
  for (const t of ["living", "kitchen", "bedroom", "bathroom", "study", "store", "balcony"] as RoomType[]) if (!types.has(t)) errs.push("missing room " + t);
  return errs;
}
