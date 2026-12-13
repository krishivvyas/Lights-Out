/**
 * Juice: painted particles (puffs, stars, petals, hearts … all cells of public/art/fx.webp, one draw call), pop-up
 * stickers (BONK!, emotes) and flashlight dust motes. Puffs are solid little shapes that shrink, like cut paper.
 */
import * as THREE from "three";
import { EMOTE_ART, WORD_ART } from "../ui/art";

// ---------------------------------------------------------------- textures
/** cells of fx.webp, same order as FX in art/src/icons.py */
const CELLS = ["puff-a", "puff-b", "puff-c", "star", "spark", "heart", "petal", "leaf", "bubble", "moon", "confetti", "note", "zzz", "bang", "dizzy", "print"] as const;
export type Cell = (typeof CELLS)[number];
const COLS = 8, ROWS = 2;

const loader = new THREE.TextureLoader();
const images = new Map<string, THREE.Texture>();
function image(url: string): THREE.Texture {
  let t = images.get(url);
  if (!t) {
    t = loader.load(url);
    t.colorSpace = THREE.SRGBColorSpace;
    images.set(url, t);
  }
  return t;
}
const atlas = () => image("/art/fx.webp");

/** one cell of the sheet as a free-standing sprite (dizzy stars, "!") */
export function atlasSprite(cell: Cell): THREE.Sprite {
  const i = CELLS.indexOf(cell), key = "cell:" + cell;
  let t = images.get(key);
  if (!t) {
    t = loader.load("/art/fx.webp");
    t.colorSpace = THREE.SRGBColorSpace;
    t.repeat.set(1 / COLS, 1 / ROWS);
    t.offset.set((i % COLS) / COLS, 1 - (Math.floor(i / COLS) + 1) / ROWS);
    images.set(key, t);
  }
  return new THREE.Sprite(new THREE.SpriteMaterial({ map: t, transparent: true, depthWrite: false }));
}

let soft: THREE.Texture | null = null;
/** soft round dot for the motes in the torch beam */
function softTex(): THREE.Texture {
  if (soft) return soft;
  const c = document.createElement("canvas");
  c.width = c.height = 64;
  const g = c.getContext("2d")!;
  const r = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  r.addColorStop(0, "rgba(255,255,255,1)");
  r.addColorStop(0.45, "rgba(255,255,255,0.55)");
  r.addColorStop(1, "rgba(255,255,255,0)");
  g.fillStyle = r;
  g.fillRect(0, 0, 64, 64);
  return (soft = new THREE.CanvasTexture(c));
}

// ---------------------------------------------------------------- point particles
const VERT = /* glsl */ `
  attribute float aSize;
  attribute float aAlpha;
  attribute vec3 aColor;
  attribute vec2 aCell; // index, turn
  uniform float uScale;
  varying float vAlpha;
  varying vec3 vColor;
  varying vec2 vCell;
  void main() {
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    gl_Position = projectionMatrix * mv;
    gl_PointSize = aSize * uScale / -mv.z;
    vAlpha = aAlpha;
    vColor = aColor;
    vCell = aCell;
  }`;
const FRAG = /* glsl */ `
  uniform sampler2D uMap;
  varying float vAlpha;
  varying vec3 vColor;
  void main() {
    vec4 t = texture2D(uMap, gl_PointCoord);
    gl_FragColor = vec4(vColor * t.rgb, t.a * vAlpha);
    if (gl_FragColor.a < 0.01) discard;
    #include <colorspace_fragment>
  }`;
const FRAG_ATLAS = /* glsl */ `
  uniform sampler2D uMap;
  varying float vAlpha;
  varying vec3 vColor;
  varying vec2 vCell;
  void main() {
    float c = cos(vCell.y), s = sin(vCell.y);
    vec2 p = mat2(c, -s, s, c) * (gl_PointCoord - 0.5) * 1.35 + 0.5; // a little room for the corners to turn in
    if (p.x < 0.0 || p.y < 0.0 || p.x > 1.0 || p.y > 1.0) discard;
    vec2 cell = vec2(mod(vCell.x, 8.0), floor(vCell.x / 8.0));
    vec4 t = texture2D(uMap, vec2((cell.x + p.x) / 8.0, 1.0 - (cell.y + p.y) / 2.0));
    gl_FragColor = vec4(vColor * t.rgb, t.a * vAlpha);
    if (gl_FragColor.a < 0.02) discard;
    #include <colorspace_fragment>
  }`;

interface P { x: number; y: number; z: number; vx: number; vy: number; vz: number; life: number; max: number; size: number; grow: number; cell: number; rot: number; spin: number; sway: number; r: number; g: number; b: number; alpha: number; grav: number; drag: number; floor: boolean }

class PointSystem {
  points: THREE.Points;
  private ps: P[] = [];
  private geo = new THREE.BufferGeometry();
  private a: Record<"position" | "aColor" | "aSize" | "aAlpha" | "aCell", THREE.BufferAttribute>;
  mat: THREE.ShaderMaterial;

  constructor(private cap: number) {
    const at = (n: number) => new THREE.BufferAttribute(new Float32Array(cap * n), n).setUsage(THREE.DynamicDrawUsage);
    this.a = { position: at(3), aColor: at(3), aSize: at(1), aAlpha: at(1), aCell: at(2) };
    for (const [k, v] of Object.entries(this.a)) this.geo.setAttribute(k, v);
    this.geo.setDrawRange(0, 0);
    this.mat = new THREE.ShaderMaterial({ uniforms: { uMap: { value: atlas() }, uScale: { value: 400 } }, vertexShader: VERT, fragmentShader: FRAG_ATLAS, transparent: true, depthWrite: false });
    this.points = new THREE.Points(this.geo, this.mat);
    this.points.frustumCulled = false;
    this.points.renderOrder = 5;
  }

  add(cell: Cell, p: Partial<P> & { x: number; y: number; z: number }, color = WHITE) {
    if (this.ps.length >= this.cap) this.ps.shift();
    this.ps.push({ vx: 0, vy: 0, vz: 0, life: 0, max: 0.6, size: 0.3, grow: 0, alpha: 1, grav: 0, drag: 2, rot: Math.random() * 6.3, spin: (Math.random() - 0.5) * 4, sway: 0, floor: true, r: color.r, g: color.g, b: color.b, cell: CELLS.indexOf(cell), ...p });
  }

  update(dt: number) {
    let n = 0;
    const live: P[] = [], { position, aColor, aSize, aAlpha, aCell } = this.a;
    for (const p of this.ps) {
      p.life += dt;
      if (p.life >= p.max) continue;
      live.push(p);
      const d = Math.exp(-p.drag * dt);
      p.vx *= d; p.vz *= d; p.vy = p.vy * d - p.grav * dt;
      p.x += (p.vx + Math.sin(p.life * 5 + p.rot) * p.sway) * dt; p.y += p.vy * dt; p.z += p.vz * dt;
      p.rot += p.spin * dt;
      if (p.floor && p.y < 0.05) { p.y = 0.05; p.vy = Math.abs(p.vy) * 0.25; p.spin *= 0.9; }
      const t = p.life / p.max;
      // quick swell in, hold, then shrink away (no grey fading)
      const s = t < 0.14 ? 0.35 + 0.65 * (t / 0.14) : t > 0.55 ? 1 - ((t - 0.55) / 0.45) ** 2 : 1;
      position.setXYZ(n, p.x, p.y, p.z);
      aColor.setXYZ(n, p.r, p.g, p.b);
      aSize.setX(n, Math.max(0, (p.size + p.grow * t) * s) * 1.35);
      aAlpha.setX(n, p.alpha);
      aCell.setXY(n, p.cell, p.rot);
      n++;
    }
    this.ps = live;
    this.geo.setDrawRange(0, n);
    if (n) for (const v of Object.values(this.a)) v.needsUpdate = true;
  }

  dispose() { this.geo.dispose(); this.mat.dispose(); }
}

// ---------------------------------------------------------------- pop-up sprites
interface Pop { spr: THREE.Sprite; t: number; max: number; base: number; follow?: () => THREE.Vector3 | null; x: number; y: number; z: number; rise: number; spin: number; aspect: number }

const C = (hex: number) => new THREE.Color(hex);
const WHITE = C(0xffffff), DUST = C(0xf3e2c4), TEAL = C(0x9ff0e4), LILAC = C(0xd9ccff);
const CONFETTI = [0xec3f22, 0xf8cb50, 0x12b0a2, 0x2590ee, 0xef3f78, 0x8a5bd6].map(C);

/** what flies out of a transformation, per poof style (shared/cosmetics.ts) */
const POOFS: Record<string, { cells: Cell[]; tint?: THREE.Color[]; grav?: number; sway?: number; size?: number }> = {
  dust: { cells: ["spark", "star"], size: 0.28 },
  stars: { cells: ["star", "star", "spark"], size: 0.42 },
  petals: { cells: ["petal"], grav: 1.6, sway: 1.2, size: 0.4 },
  bubbles: { cells: ["bubble"], grav: -0.9, sway: 0.8, size: 0.4 },
  leaves: { cells: ["leaf", "leaf", "petal"], grav: 1.6, sway: 1.4, size: 0.42 },
  hearts: { cells: ["heart"], grav: -0.5, sway: 0.5, size: 0.4 },
  confetti: { cells: ["confetti"], tint: CONFETTI, grav: 5, size: 0.22 },
};
/** what a drifting ghost leaves behind */
const TRAILS: Record<string, Cell> = { wisp: "puff-c", stars: "star", bubbles: "bubble", moons: "moon", notes: "note", hearts: "heart" };

const rnd = (a: number, b: number) => a + Math.random() * (b - a);

export class Fx {
  group = new THREE.Group();
  private bits = new PointSystem(600);
  private pops: Pop[] = [];
  private motes: Motes;
  reduceMotion = false;

  constructor(scene: THREE.Scene) {
    this.motes = new Motes();
    this.group.add(this.bits.points, this.motes.points);
    scene.add(this.group);
  }

  setScale(s: number) {
    this.bits.mat.uniforms.uScale.value = s;
    this.motes.mat.uniforms.uScale.value = s;
  }

  /** transform / un-transform: a ring of fat paper puffs, then the style's own bits thrown up through it */
  poof(x: number, z: number, big = 1, style = "dust") {
    const n = this.reduceMotion ? 6 : 11, turn = Math.random() * 6;
    for (let i = 0; i < n; i++) {
      const a = turn + (i / n) * Math.PI * 2, sp = rnd(1.9, 2.5) * big;
      this.bits.add(i % 2 ? "puff-a" : "puff-b", { x: x + Math.cos(a) * 0.15, y: rnd(0.25, 0.9), z: z + 0.25 + Math.sin(a) * 0.15, vx: Math.cos(a) * sp, vy: rnd(0.3, 1), vz: Math.sin(a) * sp * 0.8, max: rnd(0.5, 0.72), size: rnd(0.5, 0.75) * big, grow: 0.25 * big, drag: 4.5, spin: rnd(-2, 2) }, i % 3 ? WHITE : DUST);
    }
    const st = POOFS[style] ?? POOFS.dust, m = this.reduceMotion ? 5 : 13;
    for (let i = 0; i < m; i++) {
      const a = Math.random() * Math.PI * 2, sp = rnd(0.7, 2.6) * big;
      this.bits.add(st.cells[i % st.cells.length], { x, y: rnd(0.5, 1.2), z: z + 0.3, vx: Math.cos(a) * sp, vy: rnd(1.6, 3.6), vz: Math.sin(a) * sp * 0.7, max: rnd(0.8, 1.3), size: (st.size ?? 0.35) * rnd(0.75, 1.25), grav: st.grav ?? 3.5, sway: st.sway ?? 0, drag: 2.2, spin: rnd(-7, 7) }, st.tint?.[i % st.tint.length]);
    }
  }

  /** hop landing: a flat ring of puffs */
  dustRing(x: number, z: number, r = 1) {
    const n = 10;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + Math.random() * 0.3, sp = 2 * r;
      this.bits.add("puff-a", { x: x + Math.cos(a) * 0.25, y: 0.08, z: z + Math.sin(a) * 0.25, vx: Math.cos(a) * sp, vy: 0.35, vz: Math.sin(a) * sp, max: 0.42, size: 0.28, grow: 0.12, drag: 5 }, DUST);
    }
  }

  /** a puff kicked up by a running foot */
  footDust(x: number, z: number) {
    this.bits.add("puff-a", { x, y: 0.08, z: z + 0.1, vx: rnd(-0.3, 0.3), vy: 0.5, vz: rnd(-0.2, 0.2), max: 0.36, size: 0.17, grow: 0.08, drag: 4 }, DUST);
  }

  /** little stars and sparks */
  sparkles(x: number, y: number, z: number, color = WHITE, n = 10) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2, sp = rnd(0.7, 2.2);
      this.bits.add(i % 3 ? "spark" : "star", { x, y, z: z + 0.3, vx: Math.cos(a) * sp, vy: rnd(1, 2.8), vz: Math.sin(a) * sp, max: rnd(0.6, 1), size: rnd(0.2, 0.42), grav: 3, drag: 2, spin: rnd(-6, 6) }, color);
    }
  }

  /** a hider is caught: puffs, stars and ghostly wisps going up */
  burst(x: number, z: number) {
    this.poof(x, z, 1.3, "stars");
    for (let i = 0; i < 8; i++) this.bits.add("puff-c", { x: x + rnd(-0.4, 0.4), y: rnd(0.5, 1.2), z: z + 0.3, vy: rnd(1.4, 2.6), max: rnd(0.9, 1.4), size: rnd(0.25, 0.45), sway: 0.8, drag: 0.8, grav: -0.2 }, TEAL);
  }

  /** a drifting ghost's trail (called every tenth of a second or so) */
  trail(x: number, y: number, z: number, style: string) {
    const cell = TRAILS[style] ?? "puff-c";
    this.bits.add(cell, { x: x + rnd(-0.2, 0.2), y: y + rnd(0.1, 0.7), z: z - 0.05, vy: rnd(-0.1, 0.35), max: rnd(0.9, 1.3), size: rnd(0.2, 0.32), sway: 0.4, drag: 0.5, spin: rnd(-2, 2), alpha: 0.9 }, cell === "puff-c" ? TEAL : cell === "note" ? LILAC : undefined);
  }

  /** a sleepy or singing kid */
  float(cell: Cell, x: number, y: number, z: number, color?: THREE.Color) {
    this.bits.add(cell, { x, y, z, vx: 0.25, vy: 0.7, max: 1.4, size: 0.3, sway: 0.5, drag: 0.4, rot: rnd(-0.3, 0.3), spin: rnd(-0.4, 0.4), floor: false }, color);
  }

  confetti(x: number, z: number, n = 40) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2, sp = rnd(1, 3.5);
      this.bits.add(i % 9 ? "confetti" : "star", { x, y: 0.8, z, vx: Math.cos(a) * sp, vy: rnd(3.5, 7), vz: Math.sin(a) * sp, max: rnd(1.4, 2), size: 0.2, grav: 6, sway: 1, drag: 1.2, spin: rnd(-9, 9) }, i % 9 ? CONFETTI[i % CONFETTI.length] : undefined);
    }
  }

  /** floating comic word / emote; `follow` keeps it above a moving thing */
  pop(map: THREE.Texture, x: number, y: number, z: number, opts: { size?: number; max?: number; rise?: number; spin?: number; follow?: () => THREE.Vector3 | null; aspect?: number } = {}) {
    const mat = new THREE.SpriteMaterial({ map, transparent: true, depthWrite: false, depthTest: false });
    const spr = new THREE.Sprite(mat);
    spr.renderOrder = 10;
    this.group.add(spr);
    this.pops.push({ spr, t: 0, max: opts.max ?? 1, base: opts.size ?? 0.8, follow: opts.follow, x, y, z, rise: opts.rise ?? 0.6, spin: opts.spin ?? 0, aspect: opts.aspect ?? 1 });
    return spr;
  }

  /** a painted comic word */
  word(w: keyof typeof WORD_ART, x: number, z: number) {
    const a = WORD_ART[w];
    this.pop(image(a.src), x, 2.7, z, { size: 0.85, max: 1, rise: 0.8, spin: (Math.random() - 0.5) * 0.5, aspect: a.aspect });
  }

  emote(index: number, follow: () => THREE.Vector3 | null) {
    const p = follow();
    if (!p) return;
    this.pop(image(EMOTE_ART[index] ?? EMOTE_ART[0]), p.x, 2.6, p.z, { size: 0.75, max: 2.2, rise: 0.25, follow, aspect: 1 });
  }

  beam(on: boolean, x: number, z: number, dir: number, range: number, halfAngle: number) {
    this.motes.update(on, x, z, dir, range, halfAngle);
  }

  update(dt: number) {
    this.bits.update(dt);
    this.motes.tick(dt);
    const live: Pop[] = [];
    for (const p of this.pops) {
      p.t += dt;
      if (p.t >= p.max) {
        this.group.remove(p.spr);
        p.spr.material.dispose();
        continue;
      }
      live.push(p);
      const t = p.t / p.max;
      // elastic pop-in, gentle hold, quick shrink-out
      const s = this.reduceMotion ? 1 : t < 0.25 ? elastic(t / 0.25) : t > 0.85 ? 1 - (t - 0.85) / 0.15 : 1;
      p.spr.scale.set(p.base * s * p.aspect, p.base * s, 1);
      const f = p.follow?.();
      if (f) { p.x = f.x; p.z = f.z; }
      p.spr.position.set(p.x, p.y + p.rise * (1 - (1 - t) ** 3), p.z + 0.2);
      p.spr.material.rotation = p.spin * (1 - t) * Math.sin(p.t * 14);
      p.spr.material.opacity = t > 0.85 ? 1 - (t - 0.85) / 0.15 : 1;
    }
    this.pops = live;
  }

  dispose() {
    this.bits.dispose();
    this.motes.dispose();
    for (const p of this.pops) p.spr.material.dispose();
    this.group.removeFromParent();
  }
}

/** Dust motes drifting inside the local seeker's flashlight cone. */
class Motes {
  private n = 90;
  private local: Float32Array; // per mote: d (0..1), lateral (-1..1), height, phase
  private geo = new THREE.BufferGeometry();
  private pos: Float32Array;
  private alpha: Float32Array;
  mat: THREE.ShaderMaterial;
  points: THREE.Points;
  private fade = 0;
  private on = false;
  private time = 0;

  constructor() {
    this.local = new Float32Array(this.n * 4);
    for (let i = 0; i < this.n; i++) {
      this.local[i * 4] = Math.sqrt(Math.random());
      this.local[i * 4 + 1] = Math.random() * 2 - 1;
      this.local[i * 4 + 2] = 0.15 + Math.random() * 1.0;
      this.local[i * 4 + 3] = Math.random() * 100;
    }
    this.pos = new Float32Array(this.n * 3);
    this.alpha = new Float32Array(this.n);
    const col = new Float32Array(this.n * 3).fill(1);
    for (let i = 0; i < this.n; i++) { col[i * 3 + 1] = 0.95; col[i * 3 + 2] = 0.8; }
    const size = new Float32Array(this.n).map(() => 0.035 + Math.random() * 0.04);
    this.geo.setAttribute("position", new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    this.geo.setAttribute("aAlpha", new THREE.BufferAttribute(this.alpha, 1).setUsage(THREE.DynamicDrawUsage));
    this.geo.setAttribute("aColor", new THREE.BufferAttribute(col, 3));
    this.geo.setAttribute("aSize", new THREE.BufferAttribute(size, 1));
    this.mat = new THREE.ShaderMaterial({ uniforms: { uMap: { value: softTex() }, uScale: { value: 400 } }, vertexShader: VERT, fragmentShader: FRAG, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
    this.points = new THREE.Points(this.geo, this.mat);
    this.points.frustumCulled = false;
  }

  private beam = { x: 0, z: 0, dir: 0, range: 6, half: 0.4 };
  update(on: boolean, x: number, z: number, dir: number, range: number, half: number) {
    this.on = on;
    Object.assign(this.beam, { x, z, dir, range, half });
  }

  tick(dt: number) {
    this.time += dt;
    this.fade += ((this.on ? 1 : 0) - this.fade) * Math.min(1, dt * 4);
    this.points.visible = this.fade > 0.01;
    if (!this.points.visible) return;
    const { x, z, dir, range, half } = this.beam;
    const c = Math.cos(dir), s = Math.sin(dir);
    for (let i = 0; i < this.n; i++) {
      const L = this.local;
      const ph = L[i * 4 + 3] + this.time * 0.35;
      // slow drift; motes wrap along the beam
      L[i * 4] += dt * 0.012 * Math.sin(ph * 0.7);
      if (L[i * 4] > 1) L[i * 4] = 0.05; else if (L[i * 4] < 0.05) L[i * 4] = 1;
      const d = 0.4 + L[i * 4] * (range - 0.4);
      const lat = (L[i * 4 + 1] + 0.15 * Math.sin(ph)) * Math.tan(half) * d * 0.9;
      const h = L[i * 4 + 2] + 0.08 * Math.sin(ph * 1.3);
      this.pos[i * 3] = x + c * d - s * lat;
      this.pos[i * 3 + 1] = h;
      this.pos[i * 3 + 2] = z + s * d + c * lat;
      const twinkle = 0.5 + 0.5 * Math.sin(ph * 3.1);
      this.alpha[i] = this.fade * (1 - L[i * 4] * 0.7) * (0.25 + 0.6 * twinkle);
    }
    (this.geo.attributes.position as THREE.BufferAttribute).needsUpdate = true;
    (this.geo.attributes.aAlpha as THREE.BufferAttribute).needsUpdate = true;
  }

  dispose() { this.geo.dispose(); this.mat.dispose(); }
}

// ---------------------------------------------------------------- easing
export function elastic(t: number) {
  if (t <= 0) return 0;
  if (t >= 1) return 1;
  return Math.pow(2, -10 * t) * Math.sin(((t - 0.075) * (2 * Math.PI)) / 0.3) + 1;
}
