/** The kid sprite sheets (art/src/sprites_kid.py) and hats (art/src/hats.py), shared by the game and the menus. */
import frames from "./kid-frames.json";
import { COSMETICS } from "../../shared/cosmetics";

const F = frames as unknown as { cell: [number, number]; cols: number; rows: number; ground: number; frames: Record<string, [number, number, number, number]> };
export const [CELL_W, CELL_H] = F.cell;
export const COLS = F.cols, ROWS = F.rows, GROUND = F.ground;

/** index in the sheet, and where the crown of the head is (sheet pixels) and how it leans (degrees) */
export function frameInfo(name: string) {
  const f = F.frames[name] ?? F.frames["front-idle"];
  return { i: f[0], hatX: f[1], hatY: f[2], rot: f[3] };
}
export type Facing = "front" | "side" | "back";
export const facingOf = (name: string): Facing => (name.includes("side") ? "side" : name.includes("back") ? "back" : "front");

// ---------------------------------------------------------------- hats: 128 px cells, rows front / side / back
export const HAT_CELL = 128, HAT_COLS = 18, HAT_ROWS = 3;
/** where the crown of the head sits inside a hat cell (a little lower than painted: snug) */
export const HAT_AX = 64, HAT_AY = 70;
const HAT_IDS = COSMETICS.filter((c) => c.kind === "hat" && c.id !== "nightcap").map((c) => c.id);
/** columns 0-7 are nightcaps in the pyjama colours, then one column per hat */
export function hatColumn(id: string, color: number) {
  const i = HAT_IDS.indexOf(id);
  return i < 0 ? ((color % 8) + 8) % 8 : 8 + i;
}
export const HAT_ROW: Record<Facing, number> = { front: 0, side: 1, back: 2 };

// ---------------------------------------------------------------- clips for the menus
const walk = (f: string) => [0, 1, 2, 3, 4, 5].map((i) => `${f}-${i}`);
const hold = (f: string, n: number) => Array<string>(n).fill(f);
export const CLIPS = {
  idle: { fps: 6, frames: [...hold("front-idle", 14), "front-blink", ...hold("front-idle", 10), ...hold("front-look", 8), ...hold("front-idle", 9), "front-blink", "front-idle", "front-blink"] },
  wave: { fps: 5, frames: [...hold("cheer-a", 2), ...hold("cheer-b", 2), ...hold("cheer-a", 2), ...hold("cheer-b", 2), ...hold("front-laugh", 8), ...hold("front-idle", 12), "front-blink"] },
  cheer: { fps: 6, frames: ["cheer-a", "cheer-a", "jump", "cheer-b", "cheer-b", "jump"] },
  sleepy: { fps: 4, frames: [...hold("front-blink", 6), ...hold("yawn", 6), ...hold("front-blink", 8), "front-idle", "front-blink", "front-idle"] },
  shush: { fps: 5, frames: [...hold("shush", 16), ...hold("front-look", 6), ...hold("front-idle", 5), "front-blink"] },
  walk: { fps: 10, frames: walk("side") },
  torch: { fps: 9, frames: walk("torch-side") },
  torchIdle: { fps: 5, frames: [...hold("torch-front-idle", 14), "torch-front-blink", ...hold("torch-front-idle", 8)] },
  ghost: { fps: 3, frames: ["ghost-front-a", "ghost-front-b"] },
  boo: { fps: 3, frames: ["ghost-front-a", "ghost-front-b", "ghost-front-a", "ghost-front-b", "ghost-boo", "ghost-boo"] },
  peek: { fps: 4, frames: [...hold("crouch", 8), ...hold("front-look", 6), ...hold("front-idle", 2), "front-blink"] },
  laugh: { fps: 7, frames: ["front-laugh", "front-talk", "front-laugh", "front-talk", "front-laugh", ...hold("front-idle", 10), "front-blink"] },
} satisfies Record<string, { fps: number; frames: string[] }>;
export type ClipName = keyof typeof CLIPS;
