/**
 * The night-owl kid: a painted cut-out (art/src/sprites_kid.py) with three views (front / side / back, side mirrored
 * for left) and procedural puppet animation on top: breathing, bouncy waddle, blink, pop-in / squash-spin vanish,
 * the caught sequence ("!" → dizzy stars → floats up as a ghost) and stun stars.
 */
import * as THREE from "three";
import { dizzyStarTex, elastic, textTex } from "./fx";
import { STRETCH, contactShadow, paintMaterial, planeGeometry, spriteTexture } from "./sprites";

export interface CharState {
  moving: boolean;
  role: string;
  ghost: boolean;
  caught: number;
  stun: number;
  talk: number;
  dir: number;
}

/** caughtT the server starts from (shared/engine.ts catchHider) */
const CAUGHT_TOTAL = 1.6;

/** same order as FRAMES in art/src/sprites_kid.py */
const FRAMES = [
  "front-idle", "front-a", "front-b", "side-idle", "side-a", "side-b",
  "back-idle", "back-a", "back-b", "front-blink", "front-oh", "front-dizzy",
  "torch-front-idle", "torch-front-a", "torch-front-b", "torch-side-idle", "torch-side-a", "torch-side-b",
  "torch-back-idle", "torch-back-a", "torch-back-b", "ghost-front", "ghost-side", "ghost-back",
];
const COLS = 6, ROWS = 4;
/** sheet pixels per metre: a kid is 1.15 m tall, ears included */
const PPM = 262;
const W = 320 / PPM, H = 384 / PPM, FOOT = 14 / PPM;
/** drawn height of the head top, for things that float above it */
const HEAD = 1.15 * STRETCH;

type Facing = "front" | "side" | "back";

export class Character {
  /** positioned by the scene (never rotated: cut-outs always face the camera) */
  root = new THREE.Group();
  private body = new THREE.Group();
  private mesh: THREE.Mesh;
  private mat: THREE.MeshLambertMaterial;
  private shadow: THREE.Mesh;
  private dizzy = new THREE.Group();
  private bang: THREE.Sprite;
  private fxMats: THREE.SpriteMaterial[] = [];
  private t = Math.random() * 10;
  private blinkAt = 1 + Math.random() * 3;
  private walkPhase = 0;
  private walkAmt = 0;
  private ghostMix = 0;
  private facing: Facing = "front";
  private left = false;
  private frame = "";
  private popT = 1;
  private vanishT = -1;
  dir = 0;
  gone = false;
  /** increments every footfall (scene spawns dust) */
  steps = 0;
  reduceMotion = false;

  constructor(color: number) {
    const tex = spriteTexture(`kid-${((color % 8) + 8) % 8}.webp`);
    this.mat = paintMaterial(tex);
    const geo = planeGeometry(-W / 2, W / 2, [
      { v: 0, y: -FOOT * STRETCH, litY: 0.3, litZ: 0.15 },
      { v: 1, y: (H - FOOT) * STRETCH, litY: 0.8, litZ: 0.15 },
    ], { u0: 0, u1: 1, v0: 0, v1: 1 });
    this.mesh = new THREE.Mesh(geo, this.mat);
    this.mesh.position.z = 0.08;
    this.shadow = contactShadow(0.62);
    this.body.add(this.mesh);
    this.root.add(this.shadow, this.body);
    this.setFrame("front-idle", false);

    const starMat = new THREE.SpriteMaterial({ map: dizzyStarTex(), transparent: true, depthWrite: false });
    this.fxMats.push(starMat);
    for (let i = 0; i < 3; i++) {
      const s = new THREE.Sprite(starMat);
      s.scale.setScalar(0.34);
      this.dizzy.add(s);
    }
    this.dizzy.position.y = HEAD;
    this.dizzy.visible = false;
    const bangMat = new THREE.SpriteMaterial({ map: textTex("!", "#d9573f", 120), transparent: true, depthWrite: false, depthTest: false });
    this.fxMats.push(bangMat);
    this.bang = new THREE.Sprite(bangMat);
    this.bang.renderOrder = 10;
    this.bang.visible = false;
    this.root.add(this.dizzy, this.bang);
  }

  /** elastic pop-in (spawn, un-transform) */
  pop() { this.popT = 0; this.vanishT = -1; }
  /** squash + spin + shrink away (transform, leaving view); sets `gone` when done */
  vanish() { if (this.vanishT < 0) this.vanishT = 0; }
  get vanishing() { return this.vanishT >= 0; }

  private setFrame(name: string, flip: boolean) {
    const key = name + flip;
    if (key === this.frame) return;
    this.frame = key;
    const i = Math.max(0, FRAMES.indexOf(name));
    const inset = 0.0008;
    const u0 = (i % COLS) / COLS + inset, u1 = u0 + 1 / COLS - inset * 2;
    const v1 = 1 - Math.floor(i / COLS) / ROWS - inset, v0 = v1 - 1 / ROWS + inset * 2;
    const uv = this.mesh.geometry.attributes.uv as THREE.BufferAttribute;
    const [l, r] = flip ? [u1, u0] : [u0, u1];
    uv.setXY(0, l, v0); uv.setXY(1, r, v0); uv.setXY(2, l, v1); uv.setXY(3, r, v1);
    uv.needsUpdate = true;
  }

  update(dt: number, s: CharState) {
    this.t += dt;
    this.dir = s.dir;
    const seeker = s.role === "seeker" && !s.ghost;
    const caughtEl = s.caught > 0 ? CAUGHT_TOTAL - s.caught : -1; // seconds into the caught sequence

    // which way is the kid looking? (a little hysteresis so diagonals don't flicker)
    const c = Math.cos(s.dir), z = Math.sin(s.dir);
    if (Math.abs(c) > (this.facing === "side" ? 0.5 : 0.72)) { this.facing = "side"; this.left = c < 0; }
    else this.facing = z >= 0 ? "front" : "back";

    // ---- pop / vanish / caught-burst scale ----
    let sx = 1, sy = 1;
    if (this.vanishT >= 0) {
      this.vanishT += dt / 0.3;
      const v = Math.min(1, this.vanishT);
      const sq = v < 0.35 ? v / 0.35 : 1;
      const shrink = v < 0.35 ? 1 : 1 - (v - 0.35) / 0.65;
      sx = (1 + sq * 0.35) * shrink * (v > 0.35 ? Math.cos((v - 0.35) * 14) : 1); // paper-thin spin
      sy = (1 - sq * 0.4) * shrink;
      if (this.vanishT >= 1) { this.gone = true; this.root.visible = false; }
    } else if (caughtEl >= 0 && caughtEl < 0.3) {
      sx = sy = 0; // hidden while the prop jitters, then bursts
    } else if (this.popT < 1) {
      this.popT = Math.min(1, this.popT + dt / 0.5);
      sx = sy = this.reduceMotion ? this.popT : elastic(this.popT);
    }
    if (caughtEl >= 0.3 && caughtEl < 0.8 && !this.reduceMotion) sx = sy = elastic((caughtEl - 0.3) / 0.5);

    // ---- walk: bouncy waddle, squash & stretch ----
    this.walkAmt += ((s.moving ? 1 : 0) - this.walkAmt) * Math.min(1, dt * 10);
    const prev = this.walkPhase;
    if (s.moving) this.walkPhase += dt * 11;
    if (Math.floor(prev / Math.PI) !== Math.floor(this.walkPhase / Math.PI)) this.steps++;
    const w = this.walkAmt;
    const bounce = Math.abs(Math.sin(this.walkPhase));
    const breathe = Math.sin(this.t * 2.2);
    const squash = w * (bounce - 0.5) * 0.09 + (1 - w) * breathe * 0.018;
    sx *= 1 - squash * 0.5;
    sy *= 1 + squash;
    const dizzy = s.stun > 0 || (caughtEl >= 0.45 && caughtEl < 1.25);
    let rock = Math.sin(this.walkPhase) * 0.07 * w;
    if (dizzy) rock = Math.sin(this.t * 14) * 0.1;

    // ---- ghost: float up after the caught beat ----
    const ghostNow = s.ghost && (caughtEl < 0 || caughtEl >= 1.0);
    this.ghostMix += ((ghostNow ? 1 : 0) - this.ghostMix) * Math.min(1, dt * 3.5);
    const g = this.ghostMix;
    this.body.position.y = w * bounce * 0.12 * (1 - g) + g * (0.5 + Math.sin(this.t * 2) * 0.14);
    if (g > 0.3) rock = Math.sin(this.t * 1.6) * 0.06;
    this.body.scale.set(Math.max(1e-3, Math.abs(sx)) * (sx < 0 ? -1 : 1), Math.max(1e-3, sy), 1);
    this.body.rotation.z = rock;
    const see = g > 0.02;
    if (this.mat.transparent !== see) {
      this.mat.transparent = see;
      this.mat.alphaToCoverage = !see;
      this.mat.alphaTest = see ? 0.05 : 0.5;
      this.mat.depthWrite = !see;
      this.mat.needsUpdate = true;
    }
    this.mat.opacity = 1 - g * 0.38;
    this.mat.emissive.setHex(0x2f7f78).multiplyScalar(g * 0.5);
    this.shadow.visible = g < 0.5 && sx !== 0;
    this.shadow.scale.x = 0.84 * Math.min(1, Math.abs(sx));

    // ---- which picture ----
    this.blinkAt -= dt;
    if (this.blinkAt < -0.12) this.blinkAt = 2 + Math.random() * 3.5;
    const step = s.moving ? (Math.sin(this.walkPhase) > 0 ? "a" : "b") : "idle";
    const talking = s.talk > 0.08 && Math.sin(this.t * 18) > 0;
    let name: string;
    if (g > 0.5) name = `ghost-${this.facing}`;
    else if (dizzy) name = "front-dizzy";
    else if (caughtEl >= 0.3) name = "front-oh";
    else if (seeker) name = `torch-${this.facing}-${step}`;
    else if (this.facing === "front" && step === "idle" && talking) name = "front-oh";
    else if (this.facing === "front" && step === "idle" && this.blinkAt < 0) name = "front-blink";
    else name = `${this.facing}-${step}`;
    this.setFrame(name, this.left && name.includes("side"));

    // ---- overhead fx ----
    this.dizzy.visible = dizzy;
    if (dizzy) this.dizzy.children.forEach((st, i) => {
      const a = this.t * 5 + (i * Math.PI * 2) / 3;
      st.position.set(Math.cos(a) * 0.42, Math.sin(a) * 0.16, 0.2 + Math.sin(a) * 0.1);
    });
    const bangOn = caughtEl >= 0.3 && caughtEl < 1.0;
    this.bang.visible = bangOn;
    if (bangOn) {
      const k = this.reduceMotion ? 1 : elastic(Math.min(1, (caughtEl - 0.3) / 0.35));
      this.bang.scale.set(0.55 * k, 0.82 * k, 1);
      this.bang.position.y = HEAD + 0.45 + (caughtEl - 0.3) * 0.2;
    }
  }

  dispose() {
    this.mesh.geometry.dispose();
    this.mat.dispose();
    for (const m of this.fxMats) m.dispose();
  }
}
