/**
 * Juice: GPU point particles (puffs, sparkles, dust rings, confetti), pop-up sprites (BONK!, emotes),
 * flashlight dust motes, and shared sprite textures. All procedural; one draw call per particle system.
 */
import * as THREE from "three";
import { EMOTE_ART } from "../ui/art";

// ---------------------------------------------------------------- textures
const texCache = new Map<string, THREE.Texture>();
function canvasTex(key: string, w: number, h: number, draw: (g: CanvasRenderingContext2D) => void): THREE.Texture {
  let t = texCache.get(key);
  if (t) return t;
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  draw(c.getContext("2d")!);
  t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  texCache.set(key, t);
  return t;
}

/** soft round blob (dust, puffs, motes) */
export const softTex = () => canvasTex("soft", 64, 64, (g) => {
  const r = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  r.addColorStop(0, "rgba(255,255,255,1)");
  r.addColorStop(0.45, "rgba(255,255,255,0.55)");
  r.addColorStop(1, "rgba(255,255,255,0)");
  g.fillStyle = r;
  g.fillRect(0, 0, 64, 64);
});

/** four-point sparkle */
export const starTex = () => canvasTex("star", 64, 64, (g) => {
  g.translate(32, 32);
  const r = g.createRadialGradient(0, 0, 0, 0, 0, 30);
  r.addColorStop(0, "rgba(255,255,255,1)");
  r.addColorStop(1, "rgba(255,255,255,0)");
  g.fillStyle = r;
  g.beginPath();
  for (let i = 0; i < 8; i++) {
    const a = (i * Math.PI) / 4, rr = i % 2 ? 5 : 30;
    g.lineTo(Math.cos(a) * rr, Math.sin(a) * rr);
  }
  g.closePath();
  g.fill();
});

/** chunky cartoon star for dizzy rings */
export const dizzyStarTex = () => canvasTex("dizzy", 64, 64, (g) => {
  g.translate(32, 32);
  g.beginPath();
  for (let i = 0; i < 10; i++) {
    const a = -Math.PI / 2 + (i * Math.PI) / 5, rr = i % 2 ? 11 : 26;
    g.lineTo(Math.cos(a) * rr, Math.sin(a) * rr);
  }
  g.closePath();
  g.lineJoin = "round";
  g.lineWidth = 6;
  g.strokeStyle = "#3b2f3a";
  g.stroke();
  g.fillStyle = "#f6cf7a";
  g.fill();
});

/** stickery comic text ("!", "BONK!") with a paper rim, like the 2D art */
export function textTex(text: string, color = "#d9573f", size = 96): THREE.Texture {
  return canvasTex(`txt:${text}:${color}:${size}`, Math.ceil(size * (0.75 * text.length + 0.9)), Math.ceil(size * 1.5), (g) => {
    const W = g.canvas.width, H = g.canvas.height;
    g.font = `900 ${size}px "Comic Sans MS", "Chalkboard SE", "Comic Neue", system-ui, sans-serif`;
    g.textAlign = "center";
    g.textBaseline = "middle";
    g.lineJoin = "round";
    g.lineWidth = size * 0.28;
    g.strokeStyle = "#fbf8f1";
    g.strokeText(text, W / 2, H / 2);
    g.lineWidth = size * 0.1;
    g.strokeStyle = "#3b2f3a";
    g.strokeText(text, W / 2, H / 2);
    g.fillStyle = color;
    g.fillText(text, W / 2, H / 2);
  });
}

const loader = new THREE.TextureLoader();
const emoteTex: THREE.Texture[] = [];
function emoteTexture(i: number) {
  if (!emoteTex[i]) {
    emoteTex[i] = loader.load(EMOTE_ART[i] ?? EMOTE_ART[0]);
    emoteTex[i].colorSpace = THREE.SRGBColorSpace;
  }
  return emoteTex[i];
}

// ---------------------------------------------------------------- point particles
const VERT = /* glsl */ `
  attribute float aSize;
  attribute float aAlpha;
  attribute vec3 aColor;
  uniform float uScale;
  varying float vAlpha;
  varying vec3 vColor;
  void main() {
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    gl_Position = projectionMatrix * mv;
    gl_PointSize = aSize * uScale / -mv.z;
    vAlpha = aAlpha;
    vColor = aColor;
  }`;
const FRAG = /* glsl */ `
  uniform sampler2D uMap;
  varying float vAlpha;
  varying vec3 vColor;
  void main() {
    vec4 t = texture2D(uMap, gl_PointCoord);
    gl_FragColor = vec4(vColor * t.rgb, t.a * vAlpha);
    if (gl_FragColor.a < 0.01) discard;
  }`;

interface P { x: number; y: number; z: number; vx: number; vy: number; vz: number; life: number; max: number; size: number; grow: number; r: number; g: number; b: number; alpha: number; grav: number; drag: number }

class PointSystem {
  points: THREE.Points;
  private ps: P[] = [];
  private geo = new THREE.BufferGeometry();
  private pos: Float32Array;
  private col: Float32Array;
  private size: Float32Array;
  private alpha: Float32Array;
  mat: THREE.ShaderMaterial;

  constructor(private cap: number, map: THREE.Texture, additive: boolean) {
    this.pos = new Float32Array(cap * 3);
    this.col = new Float32Array(cap * 3);
    this.size = new Float32Array(cap);
    this.alpha = new Float32Array(cap);
    this.geo.setAttribute("position", new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    this.geo.setAttribute("aColor", new THREE.BufferAttribute(this.col, 3).setUsage(THREE.DynamicDrawUsage));
    this.geo.setAttribute("aSize", new THREE.BufferAttribute(this.size, 1).setUsage(THREE.DynamicDrawUsage));
    this.geo.setAttribute("aAlpha", new THREE.BufferAttribute(this.alpha, 1).setUsage(THREE.DynamicDrawUsage));
    this.mat = new THREE.ShaderMaterial({
      uniforms: { uMap: { value: map }, uScale: { value: 400 } },
      vertexShader: VERT,
      fragmentShader: FRAG,
      transparent: true,
      depthWrite: false,
      blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
    });
    this.points = new THREE.Points(this.geo, this.mat);
    this.points.frustumCulled = false;
    this.points.renderOrder = 5;
  }

  add(p: Partial<P> & { x: number; y: number; z: number }, color: THREE.Color) {
    if (this.ps.length >= this.cap) this.ps.shift();
    this.ps.push({ vx: 0, vy: 0, vz: 0, life: 0, max: 0.6, size: 0.3, grow: 0, alpha: 1, grav: 0, drag: 2, r: color.r, g: color.g, b: color.b, ...p });
  }

  update(dt: number) {
    let n = 0;
    const live: P[] = [];
    for (const p of this.ps) {
      p.life += dt;
      if (p.life >= p.max) continue;
      live.push(p);
      const d = Math.exp(-p.drag * dt);
      p.vx *= d; p.vz *= d; p.vy = p.vy * d - p.grav * dt;
      p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
      if (p.y < 0.02) { p.y = 0.02; p.vy = Math.abs(p.vy) * 0.3; }
      const t = p.life / p.max;
      this.pos[n * 3] = p.x; this.pos[n * 3 + 1] = p.y; this.pos[n * 3 + 2] = p.z;
      this.col[n * 3] = p.r; this.col[n * 3 + 1] = p.g; this.col[n * 3 + 2] = p.b;
      this.size[n] = Math.max(0, p.size + p.grow * t);
      this.alpha[n] = p.alpha * (t < 0.15 ? t / 0.15 : 1 - (t - 0.15) / 0.85);
      n++;
    }
    this.ps = live;
    this.geo.setDrawRange(0, n);
    for (const a of ["position", "aColor", "aSize", "aAlpha"]) (this.geo.attributes[a] as THREE.BufferAttribute).needsUpdate = true;
  }

  dispose() { this.geo.dispose(); this.mat.dispose(); }
}

// ---------------------------------------------------------------- pop-up sprites
interface Pop { spr: THREE.Sprite; t: number; max: number; base: number; follow?: () => THREE.Vector3 | null; x: number; y: number; z: number; rise: number; spin: number; aspect: number }

const C = (hex: number) => new THREE.Color(hex);
const DUST = C(0xd9d2c3), CREAM = C(0xf6ecd2), HONEY = C(0xf6cf7a), TEAL = C(0x7fd1c7), WHITE = C(0xffffff);
const CONFETTI = [0xd9573f, 0xf6cf7a, 0x86a883, 0x8b9bd6, 0xe07a9a, 0x7fd1c7].map(C);

export class Fx {
  group = new THREE.Group();
  private dust = new PointSystem(500, softTex(), false);
  private glow = new PointSystem(400, starTex(), true);
  private pops: Pop[] = [];
  private motes: Motes;
  reduceMotion = false;

  constructor(scene: THREE.Scene) {
    this.motes = new Motes();
    this.group.add(this.dust.points, this.glow.points, this.motes.points);
    scene.add(this.group);
  }

  setScale(s: number) {
    this.dust.mat.uniforms.uScale.value = s;
    this.glow.mat.uniforms.uScale.value = s;
    this.motes.mat.uniforms.uScale.value = s;
  }

  /** transform / un-transform: a puff of dust plus sparkles */
  poof(x: number, z: number, big = 1) {
    const n = this.reduceMotion ? 8 : 16;
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2, sp = (1.2 + Math.random() * 1.6) * big;
      this.dust.add({ x: x + Math.cos(a) * 0.2, y: 0.25 + Math.random() * 0.5, z: z + Math.sin(a) * 0.2, vx: Math.cos(a) * sp, vy: 0.6 + Math.random() * 1.2, vz: Math.sin(a) * sp, max: 0.55 + Math.random() * 0.35, size: 0.35 * big, grow: 0.5 * big, alpha: 0.85, drag: 4 }, i % 3 ? DUST : CREAM);
    }
    for (let i = 0; i < n * 0.6; i++) {
      const a = Math.random() * Math.PI * 2, sp = 0.8 + Math.random() * 2;
      this.glow.add({ x, y: 0.4 + Math.random() * 0.6, z, vx: Math.cos(a) * sp, vy: 1 + Math.random() * 2, vz: Math.sin(a) * sp, max: 0.5 + Math.random() * 0.4, size: 0.22 + Math.random() * 0.15, grav: 2.5, drag: 2.5 }, i % 2 ? HONEY : WHITE);
    }
  }

  /** hop landing / footfall: a flat ring of dust */
  dustRing(x: number, z: number, r = 1) {
    const n = 14;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + Math.random() * 0.3, sp = 1.6 * r;
      this.dust.add({ x: x + Math.cos(a) * 0.25, y: 0.06, z: z + Math.sin(a) * 0.25, vx: Math.cos(a) * sp, vy: 0.25, vz: Math.sin(a) * sp, max: 0.45, size: 0.22, grow: 0.25, alpha: 0.7, drag: 5 }, DUST);
    }
  }

  /** tiny dust kick under a running foot */
  footDust(x: number, z: number) {
    this.dust.add({ x, y: 0.05, z, vx: (Math.random() - 0.5) * 0.6, vy: 0.3, vz: (Math.random() - 0.5) * 0.6, max: 0.4, size: 0.12, grow: 0.18, alpha: 0.45, drag: 4 }, DUST);
  }

  sparkles(x: number, y: number, z: number, color = HONEY, n = 10) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2, sp = 0.6 + Math.random() * 1.6;
      this.glow.add({ x, y, z, vx: Math.cos(a) * sp, vy: 0.8 + Math.random() * 1.8, vz: Math.sin(a) * sp, max: 0.6 + Math.random() * 0.4, size: 0.18 + Math.random() * 0.18, grav: 2, drag: 2 }, color);
    }
  }

  /** ghost-teal wisps when a hider is caught */
  burst(x: number, z: number) {
    this.poof(x, z, 1.25);
    this.sparkles(x, 0.7, z, TEAL, 14);
  }

  confetti(x: number, z: number, n = 40) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2, sp = 1 + Math.random() * 2.5;
      this.dust.add({ x, y: 0.8, z, vx: Math.cos(a) * sp, vy: 3 + Math.random() * 3, vz: Math.sin(a) * sp, max: 1.4 + Math.random() * 0.6, size: 0.14, alpha: 1, grav: 6, drag: 1.2 }, CONFETTI[i % CONFETTI.length]);
    }
  }

  /** floating comic word / emote; `follow` keeps it above a moving thing */
  pop(map: THREE.Texture, x: number, y: number, z: number, opts: { size?: number; max?: number; rise?: number; spin?: number; follow?: () => THREE.Vector3 | null; aspect?: number } = {}) {
    const mat = new THREE.SpriteMaterial({ map, transparent: true, depthWrite: false, depthTest: false });
    const spr = new THREE.Sprite(mat);
    spr.renderOrder = 10;
    const aspect = opts.aspect ?? (map.image ? (map.image as HTMLCanvasElement).width / (map.image as HTMLCanvasElement).height : 1);
    this.group.add(spr);
    this.pops.push({ spr, t: 0, max: opts.max ?? 1, base: opts.size ?? 0.8, follow: opts.follow, x, y, z, rise: opts.rise ?? 0.6, spin: opts.spin ?? 0, aspect });
    return spr;
  }

  text(text: string, x: number, z: number, color?: string) {
    this.pop(textTex(text, color), x, 2.3, z, { size: 0.7, max: 0.95, rise: 0.7, spin: (Math.random() - 0.5) * 0.4 });
  }

  emote(index: number, follow: () => THREE.Vector3 | null) {
    const p = follow();
    if (!p) return;
    this.pop(emoteTexture(index), p.x, 2.6, p.z, { size: 0.75, max: 2.2, rise: 0.25, follow, aspect: 1 });
  }

  beam(on: boolean, x: number, z: number, dir: number, range: number, halfAngle: number) {
    this.motes.update(on, x, z, dir, range, halfAngle);
  }

  update(dt: number) {
    this.dust.update(dt);
    this.glow.update(dt);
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
      p.spr.position.set(p.x, p.y + p.rise * t, p.z);
      p.spr.material.rotation = p.spin * (1 - t) * Math.sin(p.t * 14);
      p.spr.material.opacity = t > 0.85 ? 1 - (t - 0.85) / 0.15 : 1;
    }
    this.pops = live;
  }

  dispose() {
    this.dust.dispose();
    this.glow.dispose();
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
export const easeOutBack = (t: number) => 1 + 2.7 * Math.pow(t - 1, 3) + 1.7 * Math.pow(t - 1, 2);
