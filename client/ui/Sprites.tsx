/** The painted game sprites as plain HTML, so menus can use the same animated kids, props and particles. */
import { useEffect, useState, useSyncExternalStore, type CSSProperties } from "react";
import { CELL_H, CELL_W, CLIPS, COLS, HAT_AX, HAT_AY, HAT_CELL, HAT_COLS, HAT_ROW, HAT_ROWS, ROWS, facingOf, frameInfo, hatColumn, type ClipName } from "../game/kid";
import propsAtlas from "../game/props-atlas.json";
import { prefs } from "../profile/prefs";
import { parseLook } from "../../shared/cosmetics";

export const useCalm = () => useSyncExternalStore(prefs.subscribe, prefs.get).calm;

/** An animated kid, `h` CSS pixels tall (the cell, a bit taller than the kid). Stands still when motion is reduced. */
export function KidSprite({ color, look, clip = "idle", h = 120, flip = false, className = "", style, offset = 0 }: { color: number; look?: string; clip?: ClipName; h?: number; flip?: boolean; className?: string; style?: CSSProperties; /** start later in the clip, so a row of kids isn't in step */ offset?: number }) {
  const calm = useCalm();
  const { fps, frames } = CLIPS[clip] as { fps: number; frames: string[] };
  const [n, setN] = useState(offset);
  useEffect(() => {
    if (calm) return;
    const t = setInterval(() => { if (!document.hidden) setN((v) => v + 1); }, 1000 / fps);
    return () => clearInterval(t);
  }, [fps, calm]);
  const name = frames[(calm ? 0 : n) % frames.length], f = frameInfo(name), k = h / CELL_H;
  const col = hatColumn(parseLook(look).hat, color);
  return (
    <div className={`kid ${className}`} style={{ width: CELL_W * k, height: h, ...style }} aria-hidden>
      <div style={{ position: "absolute", inset: 0, transform: flip ? "scaleX(-1)" : undefined }}>
        <div style={{ position: "absolute", inset: 0, backgroundImage: `url(/art/kid-${((color % 8) + 8) % 8}.webp)`, backgroundSize: `${COLS * 100}% ${ROWS * 100}%`, backgroundPosition: `${((f.i % COLS) / (COLS - 1)) * 100}% ${(Math.floor(f.i / COLS) / (ROWS - 1)) * 100}%` }} />
        <div style={{
          position: "absolute", width: HAT_CELL * k, height: HAT_CELL * k, left: (f.hatX - HAT_AX) * k, top: (f.hatY - HAT_AY) * k,
          transformOrigin: `${HAT_AX * k}px ${HAT_AY * k}px`, transform: `rotate(${f.rot}deg)`,
          backgroundImage: "url(/art/hats.webp)", backgroundSize: `${HAT_COLS * 100}% ${HAT_ROWS * 100}%`, backgroundPosition: `${(col / (HAT_COLS - 1)) * 100}% ${(HAT_ROW[facingOf(name)] / (HAT_ROWS - 1)) * 100}%`,
        }} />
      </div>
    </div>
  );
}

const ATLAS = propsAtlas as { size: number[]; sprites: Record<string, { x: number; y: number; w: number; h: number; wh: number }> };
/** One painted prop; `scale` = CSS pixels per metre. */
export function PropSprite({ kind, scale, className = "", style }: { kind: string; scale: number; className?: string; style?: CSSProperties }) {
  const e = ATLAS.sprites[kind];
  if (!e) return null;
  const k = (e.wh * scale) / e.h;
  return <div className={className} aria-hidden style={{ width: e.w * k, height: e.h * k, backgroundImage: "url(/art/props.webp)", backgroundSize: `${ATLAS.size[0] * k}px ${ATLAS.size[1] * k}px`, backgroundPosition: `${-e.x * k}px ${-e.y * k}px`, ...style }} />;
}

/** One cell of the particle sheet (same order as FX in art/src/icons.py). */
const CELL: Record<string, number> = { puffA: 0, puffB: 1, puffC: 2, star: 3, spark: 4, heart: 5, petal: 6, leaf: 7, bubble: 8, moon: 9, confetti: 10, note: 11, zzz: 12 };
export function Bit({ cell, size, className = "", style }: { cell: string; size: number; className?: string; style?: CSSProperties }) {
  const i = CELL[cell] ?? 0;
  return <i className={className} aria-hidden style={{ display: "block", width: size, height: size, backgroundImage: "url(/art/fx.webp)", backgroundSize: "800% 200%", backgroundPosition: `${((i % 8) / 7) * 100}% ${Math.floor(i / 8) * 100}%`, ...style }} />;
}
/** what each poof style and ghost trail is made of, for previews */
export const STYLE_BITS: Record<string, string[]> = { dust: ["spark", "star"], stars: ["star"], petals: ["petal"], bubbles: ["bubble"], leaves: ["leaf", "petal"], hearts: ["heart"], confetti: ["confetti"], wisp: ["puffC"], moons: ["moon"], notes: ["note"] };
const CONFETTI_HUE = [0, 45, 170, 210, 330];

/** A puff of paper smoke with the style's bits flying out. Remount (change `key`) to play it again. */
export function PoofBurst({ style = "dust", size = 120 }: { style?: string; size?: number }) {
  const [bits] = useState(() => Array.from({ length: 18 }, (_, i) => {
    const puff = i < 9, a = (i / 9) * Math.PI * 2 + Math.random() * 0.5, d = size * (puff ? 0.42 : 0.4 + Math.random() * 0.5);
    const cells = STYLE_BITS[style] ?? STYLE_BITS.dust;
    return { cell: puff ? (i % 2 ? "puffA" : "puffB") : cells[i % cells.length], x: Math.cos(a) * d, y: Math.sin(a) * d * 0.8 - (puff ? 0 : size * 0.25), s: size * (puff ? 0.42 : 0.24), r: (Math.random() - 0.5) * 500, hue: !puff && style === "confetti" ? CONFETTI_HUE[i % 5] : -1 };
  }));
  return (
    <div className="poof" aria-hidden>
      {bits.map((b, i) => (
        <Bit key={i} cell={b.cell} size={b.s} className={i < 9 ? "poof-puff" : "poof-bit"}
          style={{ left: -b.s / 2, top: -b.s / 2, ["--x" as string]: `${b.x}px`, ["--y" as string]: `${b.y}px`, ["--r" as string]: `${b.r}deg`, filter: b.hue >= 0 ? `sepia(1) saturate(6) hue-rotate(${b.hue - 40}deg)` : undefined }} />
      ))}
    </div>
  );
}

/** The wordmark: nine painted letters that tumble in, then take turns going dark. */
const WIDTHS = [0.74, 0.46, 0.92, 0.9, 0.84, 0.84, 0.98, 0.9, 0.84];
export function Wordmark({ label }: { label: string }) {
  const row = (from: number, to: number) => (
    <span className="wordmark-row">
      {WIDTHS.slice(from, to).map((w, j) => {
        const i = from + j;
        return <span key={i} className="wordmark-letter" style={{ marginInline: `calc(var(--l) * ${((w - 1) / 2).toFixed(3)})`, backgroundPosition: `${(i / 8) * 100}% 0`, ["--i" as string]: i }}><span style={{ backgroundPosition: `${(i / 8) * 100}% 0` }} /></span>;
      })}
    </span>
  );
  return <span className="wordmark" role="img" aria-label={label}>{row(0, 6)}{row(6, 9)}</span>;
}
