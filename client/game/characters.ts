/**
 * The night-owl kid: painted frames (art/src/kid.py, 67 poses) played as hand-drawn animation, with a little puppet
 * squash & stretch on top and a separate hat that lags behind on a spring.
 *
 *   walk      6 drawn frames per cycle, locked to the footfalls
 *   idle      breathing, blinking, glancing about, yawning when nothing has happened for a while
 *   acts      poke, jump (leaving a disguise), cheer (end of a round)
 *   transform crouch → spring up in a thin spin → gone in the puff
 *   caught    hidden while the prop jitters → jumps out with a "!" → dizzy → floats up as a ghost
 */
import * as THREE from "three";
import { atlasSprite, elastic } from "./fx";
import { STRETCH, contactShadow, paintMaterial, planeGeometry, spriteTexture } from "./sprites";
import { ART } from "../ui/art";
import { CELL_H, CELL_W, COLS, GROUND, HAT_AX, HAT_AY, HAT_CELL, HAT_COLS, HAT_ROW, HAT_ROWS, ROWS, facingOf, frameInfo, hatColumn, type Facing } from "./kid";

export interface CharState {
  moving: boolean;
  role: string;
  ghost: boolean;
  caught: number;
  stun: number;
  talk: number;
  dir: number;
  /** the round is over and this kid's side won */
  cheer?: boolean;
}
export type Act = "poke" | "boo";

/** caughtT the server starts from (shared/engine.ts catchHider) */
const CAUGHT_TOTAL = 1.6;
/** sheet pixels per metre: a kid is about 1.2 m tall */
const PPM = 131;
const W = CELL_W / PPM, H = CELL_H / PPM, FOOT = (CELL_H - GROUND) / PPM;
/** drawn height of the head top, for things that float above it */
const HEAD = 1.3 * STRETCH;
/** walk cycles per second, and footfalls (two per cycle) */
const CYCLE = 1.9;

export class Character {
  /** positioned by the scene (never rotated: cut-outs always face the camera) */
  root = new THREE.Group();
  private body = new THREE.Group();
  private mesh: THREE.Mesh;
  private mat: THREE.MeshLambertMaterial;
  private hat = new THREE.Group();
  private hatSpin = new THREE.Group();
  private hatMesh: THREE.Mesh;
  private hatMat: THREE.MeshLambertMaterial;
  private hatCol: number;
  private shadow: THREE.Mesh;
  private dizzy = new THREE.Group();
  private bang: THREE.Sprite;
  private fxMats: THREE.SpriteMaterial[] = [];
  private t = Math.random() * 10;
  private blinkAt = 1 + Math.random() * 3;
  private fidget: { frame: string; left: number } | null = null;
  private still = 0;
  private cycle = 0;
  private walkAmt = 0;
  private ghostMix = 0;
  private facing: Facing = "front";
  private left = false;
  private frame = "";
  private popT = 1;
  private vanishT = -1;
  private act: { k: Act; t: number } | null = null;
  // hat spring: lift and tilt lag behind the head
  private lift = 0; private liftV = 0; private tilt = 0; private tiltV = 0; private headY = 0; private lastX = 0;
  dir = 0;
  gone = false;
  /** increments every footfall (scene spawns dust) */
  steps = 0;
  reduceMotion = false;

  constructor(private color: number, hatId = "nightcap") {
    const tex = spriteTexture(ART.kid(color));
    this.mat = paintMaterial(tex);
    const geo = planeGeometry(-W / 2, W / 2, [
      { v: 0, y: -FOOT * STRETCH, litY: 0.3, litZ: 0.15 },
      { v: 1, y: (H - FOOT) * STRETCH, litY: 0.8, litZ: 0.15 },
    ], { u0: 0, u1: 1, v0: 0, v1: 1 });
    this.mesh = new THREE.Mesh(geo, this.mat);
    this.mesh.position.z = 0.08;

    // the hat turns in the picture plane, so its plane is stretched by a parent instead of in the geometry
    this.hatCol = hatColumn(hatId, color);
    this.hatMat = paintMaterial(spriteTexture("hats.webp"));
    const hg = planeGeometry(-HAT_AX / PPM, (HAT_CELL - HAT_AX) / PPM, [
      { v: 0, y: (HAT_AY - HAT_CELL) / PPM, litY: -0.7, litZ: 0.1 },
      { v: 1, y: HAT_AY / PPM, litY: -0.6, litZ: 0.1 },
    ], { u0: 0, u1: 1, v0: 0, v1: 1 });
    this.hatMesh = new THREE.Mesh(hg, this.hatMat);
    this.hatSpin.add(this.hatMesh);
    this.hat.add(this.hatSpin);
    this.hat.position.z = 0.1;

    this.shadow = contactShadow(0.62);
    this.body.add(this.mesh, this.hat);
    this.root.add(this.shadow, this.body);
    this.setFrame("front-idle", false);

    for (let i = 0; i < 3; i++) {
      const s = atlasSprite("dizzy");
      this.fxMats.push(s.material);
      s.scale.setScalar(0.36);
      this.dizzy.add(s);
    }
    this.dizzy.position.y = HEAD;
    this.dizzy.visible = false;
    this.bang = atlasSprite("bang");
    this.fxMats.push(this.bang.material);
    this.bang.material.depthTest = false;
    this.bang.renderOrder = 10;
    this.bang.visible = false;
    this.root.add(this.dizzy, this.bang);
  }

  setHat(id: string) {
    const c = hatColumn(id, this.color);
    if (c !== this.hatCol) { this.hatCol = c; this.frame = ""; }
  }
  /** spring out (spawn, un-transform) */
  pop() { this.popT = 0; this.vanishT = -1; }
  /** crouch, spin and shrink away (transform, leaving view); sets `gone` when done */
  vanish() { if (this.vanishT < 0) this.vanishT = 0; }
  get vanishing() { return this.vanishT >= 0; }
  play(k: Act) { this.act = { k, t: 0 }; }

  private setFrame(name: string, flip: boolean) {
    const key = name + flip;
    if (key === this.frame) return;
    this.frame = key;
    const f = frameInfo(name), inset = 0.0004;
    quadUv(this.mesh.geometry, (f.i % COLS) / COLS + inset, 1 / COLS - inset * 2, 1 - (Math.floor(f.i / COLS) + 1) / ROWS + inset, 1 / ROWS - inset * 2, flip);
    const s = flip ? -1 : 1;
    this.hat.position.x = (s * (f.hatX - CELL_W / 2)) / PPM;
    this.headY = ((GROUND - f.hatY) / PPM) * STRETCH;
    this.hat.scale.set(1, STRETCH, 1);
    this.hat.userData.rot = (-s * f.rot * Math.PI) / 180;
    quadUv(this.hatMesh.geometry, this.hatCol / HAT_COLS + inset, 1 / HAT_COLS - inset * 2, 1 - (HAT_ROW[facingOf(name)] + 1) / HAT_ROWS + inset, 1 / HAT_ROWS - inset * 2, flip);
  }

  update(dt: number, s: CharState) {
    this.t += dt;
    this.dir = s.dir;
    const seeker = s.role === "seeker" && !s.ghost;
    const caughtEl = s.caught > 0 ? CAUGHT_TOTAL - s.caught : -1; // seconds into the caught sequence
    const calm = this.reduceMotion;

    // which way is the kid looking? (a little hysteresis so diagonals don't flicker)
    const c = Math.cos(s.dir), z = Math.sin(s.dir);
    if (Math.abs(c) > (this.facing === "side" ? 0.5 : 0.72)) { this.facing = "side"; this.left = c < 0; }
    else this.facing = z >= 0 ? "front" : "back";

    // ---- walk cycle: frames 1-2 and 4-5 are the lifted steps, 0 and 3 the contacts ----
    this.walkAmt += ((s.moving ? 1 : 0) - this.walkAmt) * Math.min(1, dt * 12);
    const before = Math.floor(this.cycle * 2);
    if (s.moving) this.cycle += dt * CYCLE;
    else this.cycle = Math.round(this.cycle * 2) / 2;
    if (Math.floor(this.cycle * 2) !== before && s.moving) this.steps++;
    const w = this.walkAmt, half = (this.cycle * 2) % 1;
    this.still = s.moving || s.talk > 0.08 ? 0 : this.still + dt;

    // ---- shape: breathing, a springy step, pops ----
    let sx = 1, sy = 1, y = 0, rock = 0, force = "";
    const land = w * Math.max(0, 1 - half * 5);
    const squash = calm ? 0 : (1 - w) * Math.sin(this.t * 2.3) * 0.014 - land * 0.07 + w * Math.sin(half * Math.PI) * 0.03;
    sy += squash; sx -= squash * 0.7;
    rock = Math.sin(this.cycle * Math.PI * 2) * 0.035 * w;

    if (this.vanishT >= 0) {
      this.vanishT += dt / 0.36;
      const v = Math.min(1, this.vanishT);
      if (v < 0.4) { const q = Math.sin((v / 0.4) * Math.PI * 0.5); force = "crouch"; sx = 1 + q * 0.2; sy = 1 - q * 0.22; }
      else {
        const u = (v - 0.4) / 0.6, k = 1 - u * u;
        force = "jump";
        sx = k * (calm ? 1 : Math.cos(u * Math.PI * 3)); // paper-thin spin
        sy = k * (1 + (1 - u) * 0.15);
        y = calm ? 0 : Math.sin(u * Math.PI * 0.7) * 0.6;
      }
      if (this.vanishT >= 1) { this.gone = true; this.root.visible = false; }
    } else if (caughtEl >= 0 && caughtEl < 0.3) {
      sx = sy = 0; // hidden while the prop jitters, then bursts
    } else if (caughtEl >= 0.3 && caughtEl < 0.75) {
      const u = (caughtEl - 0.3) / 0.45;
      if (!calm) { const e = elastic(u); sx = 2 - e; sy = e; y = Math.sin(Math.min(1, u * 1.3) * Math.PI) * 0.55; }
    } else if (this.popT < 1) {
      this.popT = Math.min(1, this.popT + dt / 0.5);
      const p = this.popT;
      if (calm) sx = sy = p;
      else {
        if (p < 0.5) { force = "jump"; y = Math.sin((p / 0.5) * Math.PI) * 0.55; }
        else if (p < 0.68) force = "crouch";
        const e = elastic(p);
        sy *= e; sx *= 2 - Math.max(0.6, Math.min(1.4, e));
        sx *= Math.min(1, p * 6);
      }
    }

    // ---- acts ----
    let act = "";
    if (this.act) {
      this.act.t += dt;
      const { k, t } = this.act, long = k === "poke" ? 0.34 : 0.7;
      if (t > long) this.act = null;
      else {
        act = k === "poke" ? `poke-${this.facing}` : "ghost-boo";
        const u = Math.sin(Math.min(1, t / (long * 0.6)) * Math.PI);
        if (!calm) {
          sx *= 1 + u * 0.12;
          rock += (this.facing === "side" ? (this.left ? 1 : -1) * 0.12 : 0) * u;
        }
      }
    }

    const dizzy = s.stun > 0 || (caughtEl >= 0.75 && caughtEl < 1.25);
    if (dizzy && !calm) rock = Math.sin(this.t * 9) * 0.1;
    const cheer = !!s.cheer && !s.moving && !dizzy && caughtEl < 0;
    if (cheer && !calm) y += Math.abs(Math.sin(this.t * 6)) * 0.28;

    // ---- ghost: float up after the caught beat ----
    const ghostNow = s.ghost && (caughtEl < 0 || caughtEl >= 1.0);
    this.ghostMix += ((ghostNow ? 1 : 0) - this.ghostMix) * Math.min(1, dt * 3.5);
    const g = this.ghostMix;
    y = y * (1 - g) + g * (0.5 + Math.sin(this.t * 2) * (calm ? 0.04 : 0.15));
    if (g > 0.3) rock = Math.sin(this.t * 1.6) * 0.07 - (s.moving && this.facing === "side" ? (this.left ? -1 : 1) * 0.1 : 0);
    this.body.position.y = y;
    this.body.scale.set(keep(sx), Math.max(1e-3, sy), 1);
    this.body.rotation.z = rock;
    const see = g > 0.02;
    if (this.mat.transparent !== see) {
      for (const m of [this.mat, this.hatMat]) {
        m.transparent = see;
        m.alphaToCoverage = !see;
        m.alphaTest = see ? 0.05 : 0.5;
        m.depthWrite = !see;
        m.needsUpdate = true;
      }
    }
    for (const m of [this.mat, this.hatMat]) { m.opacity = 1 - g * 0.28; m.emissive.setHex(0x2f8f86).multiplyScalar(g * 0.45); }
    this.shadow.visible = g < 0.5 && sx !== 0;
    this.shadow.scale.x = 0.84 * Math.min(1, Math.abs(sx)) * (1 - Math.min(0.5, y * 0.5));

    // ---- which drawing ----
    this.blinkAt -= dt;
    if (this.blinkAt < -0.13) this.blinkAt = 1.8 + Math.random() * 3.5;
    if (this.fidget && (this.fidget.left -= dt) <= 0) this.fidget = null;
    if (!this.fidget && this.still > 2.5 && Math.random() < dt * 0.35) this.fidget = this.still > 12 && Math.random() < 0.4 ? { frame: "yawn", left: 1.3 } : { frame: "front-look", left: 0.8 + Math.random() };
    if (!this.still) this.fidget = null;
    const step = Math.floor((this.cycle % 1) * 6) % 6, beat = Math.sin(this.t * 16) > 0, blink = this.blinkAt < 0;
    let name: string;
    if (g > 0.5) name = act === "ghost-boo" ? act : `ghost-${this.facing}-${Math.sin(this.t * 5) > 0 ? "a" : "b"}`;
    else if (force) name = force;
    else if (dizzy) name = Math.sin(this.t * 9) > 0 ? "dizzy-a" : "dizzy-b";
    else if (caughtEl >= 0.3) name = "oh";
    else if (cheer) name = Math.sin(this.t * 6) > 0 ? "cheer-a" : "cheer-b";
    else if (act) name = act;
    else if (s.moving) name = `${seeker ? "torch-" : ""}${this.facing}-${step}`;
    else if (seeker) name = this.facing === "front" && blink ? "torch-front-blink" : `torch-${this.facing}-idle`;
    else if (this.facing === "front") name = s.talk > 0.45 ? (beat ? "front-laugh" : "front-talk") : s.talk > 0.08 ? (beat ? "front-talk" : "front-idle") : blink ? "front-blink" : this.fidget?.frame ?? "front-idle";
    else name = this.facing === "side" && blink ? "side-blink" : `${this.facing}-idle`;
    this.setFrame(name, this.left && name.includes("side"));

    this.springHat(dt, y, sy);

    // ---- overhead fx ----
    this.dizzy.visible = dizzy;
    if (dizzy) this.dizzy.children.forEach((st, i) => {
      const a = this.t * 5 + (i * Math.PI * 2) / 3;
      st.position.set(Math.cos(a) * 0.46, 0.25 + Math.sin(a) * 0.18, 0.25 + Math.sin(a) * 0.1);
      (st as THREE.Sprite).material.rotation = Math.sin(a) * 0.5;
    });
    const bangOn = caughtEl >= 0.3 && caughtEl < 1.0;
    this.bang.visible = bangOn;
    if (bangOn) {
      const k = calm ? 1 : elastic(Math.min(1, (caughtEl - 0.3) / 0.35));
      this.bang.scale.setScalar(0.85 * k + 1e-3);
      this.bang.position.y = HEAD + 0.75 + (caughtEl - 0.3) * 0.3;
      this.bang.material.rotation = Math.sin(this.t * 30) * 0.12 * Math.max(0, 1 - (caughtEl - 0.3) * 2);
    }
  }

  /** the hat stays behind when the head drops, squashes down when it stops, and leans against the walk */
  private springHat(dt: number, y: number, sy: number) {
    const rot = this.hat.userData.rot as number;
    const vx = dt > 0 ? (this.root.position.x - this.lastX) / dt : 0;
    this.lastX = this.root.position.x;
    if (this.reduceMotion) this.lift = this.tilt = 0;
    else {
      const d = Math.min(0.033, dt), head = this.headY * sy + y;
      this.liftV += ((head - this.lift) * 420 - this.liftV * 22) * d;
      this.lift += this.liftV * d;
      if (Math.abs(head - this.lift) > 1.2 || this.lift === 0) { this.lift = head; this.liftV = 0; }
      const lean = Math.max(-0.22, Math.min(0.22, vx * 0.06));
      this.tiltV += ((lean - this.tilt) * 170 - this.tiltV * 9) * d;
      this.tilt += this.tiltV * d;
    }
    const gap = this.reduceMotion ? 0 : Math.max(-0.05, Math.min(0.4, this.lift - (this.headY * sy + y)));
    this.hat.position.y = this.headY + gap;
    this.hatSpin.rotation.z = rot + Math.max(-0.35, Math.min(0.35, this.tilt));
  }

  dispose() {
    this.mesh.geometry.dispose();
    this.hatMesh.geometry.dispose();
    this.mat.dispose();
    this.hatMat.dispose();
    for (const m of this.fxMats) m.dispose();
  }
}

/** a scale that may be mirrored but never exactly zero */
const keep = (v: number) => (Math.abs(v) < 1e-3 ? 1e-3 : v);

function quadUv(geo: THREE.BufferGeometry, u: number, du: number, v: number, dv: number, flip: boolean) {
  const uv = geo.attributes.uv as THREE.BufferAttribute;
  const [l, r] = flip ? [u + du, u] : [u, u + du];
  uv.setXY(0, l, v); uv.setXY(1, r, v); uv.setXY(2, l, v + dv); uv.setXY(3, r, v + dv);
  uv.needsUpdate = true;
}
