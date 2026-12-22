/** Three.js scene: renderer, fixed 2.5D camera with follow + look-ahead, house, props, characters, lights, juice. */
import * as THREE from "three";
import { animateHouse, buildHouse, updateCutaway, type HouseMeshes } from "./houseMesh";
import { CAM_PITCH, STRETCH, contactShadow, makeProp, propWidth, spriteTexture, warmupMeshes } from "./sprites";
import { Character, type Act } from "./characters";
import { Lighting, QualityManager, type Mood, type Quality } from "./lighting";
import { Fx, elastic } from "./fx";
import { SMALL_SCREEN } from "../ui/art";
import type { HouseLayout } from "../../shared/housegen";
import { BEAM_COLORS, type Look } from "../../shared/cosmetics";
import { RULES } from "../../shared/rules";

/** a long lens from far away: nearly orthographic, so upright cut-outs never lean at the screen edges */
export const CAM_DIST = 52;

export interface EntityDraw {
  id: string;
  x: number;
  y: number;
  /** already smooth (your own predicted kid): draw exactly here instead of easing toward it */
  exact?: boolean;
  dir: number;
  color: number;
  /** outfit, see shared/cosmetics.ts */
  look: Look;
  role: string;
  moving: boolean;
  caught: number;
  stun: number;
  talk: number;
  /** their side just won */
  cheer?: boolean;
  /** flashlight for seekers */
  battery?: number;
  range?: number;
}
export interface PropDraw {
  id: string;
  kind: string;
  x: number;
  y: number;
  rot: number;
  wobble: number;
  /** 0 none, 1 "you'd become this", 2 "this is you", 3 "a fellow hider" */
  mark: number;
}

/** A visual event the scene reacts to (world units; the controller has already filtered what this viewer may see). */
export type FxKind = "poof" | "unpoof" | "hop" | "catch" | "bonk" | "whiff" | "pickup" | "boo" | "scrape" | "teleport" | "toy" | "revive";

interface PropObj {
  obj: THREE.Object3D; inner: THREE.Object3D; kind: string; x: number; y: number;
  hop: number; fromX: number; fromY: number; wob: number; ring: THREE.Mesh | null; shadow: THREE.Mesh;
  /** drawn position (glides after x/y while a disguise creeps) and waddle */
  vx: number; vy: number; walk: number; phase: number;
  /** pop-in progress (1 = done) and settle-wobble time left */
  pop: number; settle: number;
  /** seconds since it started dying: "jitter" then burst (caught) or "shrink" (un-transform) */
  die: number; dieKind: "jitter" | "shrink" | null;
}
interface Recent { k: FxKind; x: number; z: number; t: number }

export class GameScene {
  renderer: THREE.WebGLRenderer;
  scene = new THREE.Scene();
  camera: THREE.PerspectiveCamera;
  lighting: Lighting;
  qualityMgr: QualityManager;
  fx: Fx;
  /** the local player's id (beam motes follow their torch) */
  localId = "";
  /** a kid put a foot down (sound) */
  onStep: ((id: string, x: number, y: number) => void) | null = null;
  private house: HouseMeshes | null = null;
  private camTarget = new THREE.Vector3();
  private camInit = false;
  private lookAhead = new THREE.Vector2();
  private shake = 0;
  private punch = 0;
  private slowT = 0;
  private entities = new Map<string, Character>();
  private entityRole = new Map<string, string>();
  private entitySteps = new Map<string, number>();
  private trailAt = new Map<string, number>();
  private leaving = new Map<string, Character>();
  private props = new Map<string, PropObj>();
  private dying: PropObj[] = [];
  private recent: Recent[] = [];
  private batteryMesh: THREE.InstancedMesh;
  private batteryCount = 0;
  private batteryPos: [number, number][] = [];
  // class powers: thrown toys (painted duck stickers), the Teleporter's landing light, the Saint's halo
  private toyMesh: THREE.InstancedMesh;
  private toyList: [number, number][] = [];
  private beaconGroup = new THREE.Group();
  private beaconGeo = new THREE.CylinderGeometry(0.42, 0.6, 7, 20, 1, true);
  private beaconList: [number, number, number][] = [];
  private haloGeo = new THREE.TorusGeometry(0.3, 0.06, 8, 28);
  private haloMat = new THREE.MeshBasicMaterial({ color: 0xffd166, transparent: true, opacity: 0.95, depthWrite: false, depthTest: false });
  private halos = new Map<string, THREE.Mesh>();
  private rippleGroup = new THREE.Group();
  private rippleGeo = new THREE.RingGeometry(0.35, 0.5, 32);
  private rippleMat = new THREE.MeshBasicMaterial({ color: 0x8fd8ff, transparent: true, opacity: 0.8, side: THREE.DoubleSide, depthWrite: false });
  private ringGeo = new THREE.RingGeometry(0.42, 0.52, 32);
  private ringMats = [0xffd166, 0x7ee8ff, 0xb48cff].map((c) => new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: 0.9, side: THREE.DoubleSide, depthWrite: false }));
  private time = 0;
  private disposed = false;
  private moodNow: Mood = "hide";
  private _reduceMotion = false;

  constructor(private container: HTMLElement, quality: Quality | "auto" = "auto") {
    // phone screens are sharp enough without antialiasing, and it costs a lot of their GPU time
    this.renderer = new THREE.WebGLRenderer({ antialias: !SMALL_SCREEN, powerPreference: "high-performance" });
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap; // PCFSoft is gone from three.js (it fell back to this anyway)
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.NeutralToneMapping // keeps the painted colours;
    this.renderer.toneMappingExposure = 1.1;
    // reading shader logs after every compile makes the CPU wait for the GPU; only worth it while developing
    this.renderer.debug.checkShaderErrors = import.meta.env.DEV;
    const cv = this.renderer.domElement;
    cv.style.touchAction = "none";
    cv.style.display = "block";
    container.appendChild(cv);

    this.camera = new THREE.PerspectiveCamera(12, 1, 10, 110);
    this.scene.background = new THREE.Color(0x0a1a3c);
    this.lighting = new Lighting(this.scene, this.renderer);
    this.lighting.setQuality(quality === "auto" ? (SMALL_SCREEN ? "medium" : "high") : quality);
    this.qualityMgr = new QualityManager(this.lighting, quality === "auto", () => this.resize());
    this.fx = new Fx(this.scene);

    // batteries are painted stickers that flip like a coin, bright enough to spot in the dark
    const bGeo = new THREE.PlaneGeometry(0.5, 0.5 * STRETCH);
    bGeo.translate(0, 0.36 * STRETCH, 0);
    this.batteryMesh = new THREE.InstancedMesh(bGeo, new THREE.MeshBasicMaterial({ map: spriteTexture("icon-battery.webp"), alphaTest: 0.5, side: THREE.DoubleSide }), 32);
    this.batteryMesh.frustumCulled = false;
    this.batteryMesh.count = 0;
    const tGeo = new THREE.PlaneGeometry(0.46, 0.46 * STRETCH);
    tGeo.translate(0, 0.25 * STRETCH, 0);
    this.toyMesh = new THREE.InstancedMesh(tGeo, new THREE.MeshBasicMaterial({ map: spriteTexture("icon-toy.webp"), alphaTest: 0.5, side: THREE.DoubleSide }), 16);
    this.toyMesh.frustumCulled = false;
    this.toyMesh.count = 0;
    this.beaconGeo.translate(0, 3.5, 0);
    this.scene.add(this.batteryMesh, this.rippleGroup, this.toyMesh, this.beaconGroup);

    cv.addEventListener("webglcontextlost", (e) => { e.preventDefault(); this.lighting.setQuality("low"); });
    this.reduceMotion = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;
    this.resize();
  }

  /** Reduce motion: no camera shake / punch-in / slow-mo, smaller tweens. */
  applyPrefs(quality: Quality | "auto", calm: boolean, safeColors: boolean) {
    this.qualityMgr.auto = quality === "auto";
    if (quality !== "auto" && quality !== this.lighting.quality) { this.lighting.setQuality(quality); this.resize(); }
    this.reduceMotion = calm;
    const c = safeColors ? [0xffffff, 0xf0e442, 0x0072b2] : [0xffd166, 0x7ee8ff, 0xb48cff];
    this.ringMats.forEach((m, i) => m.color.setHex(c[i]));
  }

  get reduceMotion() { return this._reduceMotion; }
  set reduceMotion(v: boolean) {
    this._reduceMotion = v;
    this.fx.reduceMotion = v;
    for (const ch of this.entities.values()) ch.reduceMotion = v;
    if (v) { this.shake = 0; this.punch = 0; this.slowT = 0; }
  }

  get torchShadows() { return this.lighting.quality !== "low"; }

  private oldHouses: ReturnType<typeof buildHouse>[] = [];
  setHouse(L: HouseLayout) {
    if (this.house) {
      // free the old house only after the new one has been drawn: disposing first also throws away the compiled
      // shaders both share, and recompiling them freezes weak GPUs
      const old = this.house;
      this.scene.remove(old.group);
      this.oldHouses.push(old);
      setTimeout(() => { if (this.oldHouses.includes(old)) { this.oldHouses.splice(this.oldHouses.indexOf(old), 1); old.dispose(); } }, 3000);
    }
    this.house = buildHouse(L);
    this.scene.add(this.house.group);
    this.lighting.setHouse(L);
    this.recent = [];
    this.setProps([]);
    for (const d of this.dying) this.scene.remove(d.obj);
    this.dying = [];
    this.camInit = false;
    this.warmUp();
  }

  /**
   * Build every shader the round will need now, while the role card covers the screen. Otherwise each one is built
   * the first time its object comes into view (most of them right as hiding starts), which freezes weak phones.
   * compileAsync covers objects outside the camera too, and uses the GPU's background compiling where it exists.
   */
  private warmUp() {
    const extra = new THREE.Group();
    extra.add(...warmupMeshes());
    extra.scale.setScalar(0.001);
    this.scene.add(extra);
    const done = () => {
      this.scene.remove(extra);
      extra.traverse((o) => { if (o instanceof THREE.Mesh && o.geometry.type === "PlaneGeometry") o.geometry.dispose(); });
    };
    this.renderer.compileAsync(this.scene, this.camera).then(done, done);
  }

  // ------------------------------------------------------------------ events
  /** React to a game event the viewer is allowed to see. `mine` = the local player did it. */
  event(k: FxKind, x: number, z: number, mine = false, style?: string) {
    this.recent.push({ k, x, z, t: this.time });
    switch (k) {
      case "poof": this.fx.poof(x, z, 1, style); break;
      case "unpoof": this.fx.poof(x, z, 0.85, style); break;
      case "catch":
        // the burst fires when the caught prop finishes jittering (see animateProps / setEntities)
        this.lighting.flash(mine ? 1 : 0.5);
        if (mine) this.catchMoment();
        break;
      case "bonk": this.fx.word("bonk", x, z); this.fx.sparkles(x, 0.8, z, undefined, 8); this.addShake(0.12); break;
      case "whiff": this.fx.dustRing(x, z, 0.5); break;
      case "pickup": this.fx.sparkles(x, 0.4, z, undefined, 14); break;
      case "boo": this.fx.word("boo", x, z); break;
      case "scrape": this.fx.footDust(x - 0.12, z + 0.1); this.fx.footDust(x + 0.12, z + 0.1); break;
      case "hop": break; // drawn by the prop's own hop arc
      case "teleport": this.fx.poof(x, z, 1.2, "stars"); this.fx.sparkles(x, 0.6, z, new THREE.Color(0xd9ccff), 18); if (mine) this.addShake(0.15); break;
      case "toy": this.fx.float("note", x, 0.7, z); this.fx.sparkles(x, 0.3, z, new THREE.Color(0xffd166), 4); break;
      case "revive": this.fx.sparkles(x, 0.8, z, new THREE.Color(0xffd166), 24); this.fx.poof(x, z, 1, "stars"); this.lighting.flash(0.35); break;
    }
  }

  /** the catching seeker's moment: 0.25 s slow-mo + camera punch-in */
  catchMoment() {
    if (this._reduceMotion) return;
    this.slowT = 0.25;
    this.punch = 1;
    this.addShake(0.25);
  }

  private near(k: FxKind | FxKind[], x: number, z: number, r: number, age: number) {
    const ks = Array.isArray(k) ? k : [k];
    return this.recent.find((e) => ks.includes(e.k) && this.time - e.t <= age && Math.hypot(e.x - x, e.z - z) <= r) ?? null;
  }

  /** one kid does something quick (a poke, a boo) */
  act(id: string, k: Act) { this.entities.get(id)?.play(k); }
  confetti(x: number, z: number) { if (!this._reduceMotion) this.fx.confetti(x, z); }

  emote(index: number, follow: () => THREE.Vector3 | null) {
    this.fx.emote(index, follow);
  }

  // ------------------------------------------------------------------ props
  setProps(list: PropDraw[]) {
    const seen = new Set<string>();
    for (const p of list) {
      seen.add(p.id);
      let po = this.props.get(p.id);
      if (po && po.kind !== p.kind) { this.removeProp(p.id, true); po = undefined; }
      if (!po) {
        const inner = makeProp(p.kind, p.rot);
        const shadow = contactShadow(propWidth(p.kind));
        const obj = new THREE.Group();
        obj.add(shadow, inner);
        obj.position.set(p.x + 0.5, 0, p.y + 0.5);
        this.scene.add(obj);
        // a fresh disguise pops in with an elastic overshoot, then settles
        const transformed = !!this.near("poof", p.x + 0.5, p.y + 0.5, 1.8, 0.8);
        po = { obj, inner, kind: p.kind, x: p.x, y: p.y, hop: 0, fromX: p.x, fromY: p.y, wob: 0, ring: null, shadow, vx: p.x, vy: p.y, walk: 0, phase: 0, pop: transformed ? 0 : 1, settle: 0, die: -1, dieKind: null };
        this.props.set(p.id, po);
      }
      if (po.x !== p.x || po.y !== p.y) {
        const jump = Math.abs(po.x - p.x) + Math.abs(po.y - p.y);
        const toTile = Number.isInteger(p.x) && Number.isInteger(p.y);
        // a hop lands on a tile with a "hop" event (or, if that wasn't heard, as a clean one-tile step); the rest is creeping
        const hopped = toTile && jump < 1.6 && (!!this.near("hop", p.x + 0.5, p.y + 0.5, 0.3, 0.4) || Math.abs(jump - 1) < 1e-6);
        if (hopped) { po.fromX = po.vx; po.fromY = po.vy; po.hop = RULES.hopDuration; po.vx = p.x; po.vy = p.y; }
        else if (jump > 1.6) { po.vx = p.x; po.vy = p.y; po.hop = 0; }
        po.x = p.x;
        po.y = p.y;
      }
      po.wob = p.wobble;
      // marker ring
      if (p.mark && !po.ring) {
        po.ring = new THREE.Mesh(this.ringGeo, this.ringMats[p.mark - 1]);
        po.ring.rotation.x = -Math.PI / 2;
        po.ring.position.y = 0.03;
        po.obj.add(po.ring);
      } else if (!p.mark && po.ring) {
        po.obj.remove(po.ring);
        po.ring = null;
      }
      if (po.ring) po.ring.material = this.ringMats[p.mark - 1];
    }
    for (const id of [...this.props.keys()]) if (!seen.has(id)) this.removeProp(id);
  }

  private removeProp(id: string, instant = false) {
    const po = this.props.get(id);
    if (!po) return;
    this.props.delete(id);
    const cx = po.vx + 0.5, cz = po.vy + 0.5;
    if (!instant && this.near("catch", cx, cz, 1.3, 0.6)) { po.die = 0; po.dieKind = "jitter"; }
    else if (!instant && this.near("unpoof", cx, cz, 1.3, 0.6)) { po.die = 0; po.dieKind = "shrink"; }
    if (po.dieKind) {
      if (po.ring) { po.obj.remove(po.ring); po.ring = null; }
      this.dying.push(po);
    } else {
      this.scene.remove(po.obj);
    }
  }

  propWorld(id: string): THREE.Vector3 | null {
    return this.props.get(id)?.obj.position ?? null;
  }

  // ------------------------------------------------------------------ characters
  setEntities(list: EntityDraw[], realDt: number) {
    const dt = realDt * (this.slowT > 0 ? 0.3 : 1);
    const seen = new Set<string>();
    const k = Math.min(1, dt * 14);
    const lights: { id: string; obj: THREE.Object3D; dir: number; range: number; battery: number; moving: boolean; tint: number }[] = [];
    let localBeam: { x: number; z: number; dir: number; range: number; battery: number } | null = null;
    for (const e of list) {
      seen.add(e.id);
      let ch = this.entities.get(e.id);
      if (!ch) {
        ch = this.leaving.get(e.id);
        if (ch) { this.leaving.delete(e.id); ch.pop(); ch.root.visible = true; ch.gone = false; }
        else {
          ch = new Character(e.color, e.look.hat);
          ch.reduceMotion = this._reduceMotion;
          ch.root.position.set(e.x, 0, e.y);
          this.scene.add(ch.root);
          if (this.near(["unpoof", "poof"], e.x, e.y, 1.5, 0.6)) ch.pop();
        }
        this.entities.set(e.id, ch);
      }
      ch.setHat(e.look.hat);
      const pos = ch.root.position;
      const dx = e.x - pos.x, dz = e.y - pos.z;
      if (e.exact || dx * dx + dz * dz > 4) pos.set(e.x, 0, e.y);
      else { pos.x += dx * k; pos.z += dz * k; }
      ch.update(dt, { moving: e.moving, role: e.role, ghost: e.role === "ghost", caught: e.caught, stun: e.stun, talk: e.talk, dir: e.dir, cheer: e.cheer });
      // caught: when the kid bursts out with a "!", throw ghostly sparkles once (unless a jittering prop will)
      if (e.caught > 0 && e.caught <= 1.3 && this.entityRole.get(e.id) !== "ghost-burst") {
        this.entityRole.set(e.id, "ghost-burst");
        if (!this.dying.some((d) => d.dieKind === "jitter" && Math.hypot(d.x + 0.5 - e.x, d.y + 0.5 - e.y) < 1.3)) this.fx.burst(e.x, e.y);
      } else if (e.caught <= 0) this.entityRole.set(e.id, e.role);
      if (e.role === "ghost" && e.moving && e.caught <= 0 && !this._reduceMotion && this.time - (this.trailAt.get(e.id) ?? 0) > 0.11) {
        this.trailAt.set(e.id, this.time);
        this.fx.trail(pos.x - Math.cos(e.dir) * 0.3, 0.6, pos.z - Math.sin(e.dir) * 0.3, e.look.trail);
      }
      // footfall dust
      const st = this.entitySteps.get(e.id) ?? ch.steps;
      if (ch.steps !== st && e.moving && e.role !== "ghost") {
        this.fx.footDust(pos.x - Math.cos(e.dir) * 0.1, pos.z - Math.sin(e.dir) * 0.1);
        this.onStep?.(e.id, pos.x, pos.z);
      }
      this.entitySteps.set(e.id, ch.steps);
      if (e.role === "seeker" && e.range !== undefined) {
        lights.push({ id: e.id, obj: ch.root, dir: e.dir, range: e.range, battery: e.battery ?? 100, moving: e.moving, tint: BEAM_COLORS[e.look.beam] ?? BEAM_COLORS.warm });
        if (e.id === this.localId) localBeam = { x: pos.x, z: pos.z, dir: e.dir, range: e.range, battery: e.battery ?? 100 };
      }
    }
    for (const [id, ch] of this.entities) {
      if (seen.has(id)) continue;
      this.entities.delete(id);
      this.entitySteps.delete(id);
      const role = this.entityRole.get(id);
      this.entityRole.delete(id);
      const p = ch.root.position;
      // transforming (poof nearby) or a ghost drifting out of sight: squash/spin away; otherwise just remove
      if (this.near("poof", p.x, p.z, 1.6, 0.6) || role === "ghost" || role === "ghost-burst") { ch.vanish(); this.leaving.set(id, ch); }
      else { this.scene.remove(ch.root); ch.dispose(); }
    }
    for (const [id, ch] of this.leaving) {
      ch.update(dt, { moving: false, role: "hider", ghost: this.entityRole.get(id) === "ghost", caught: 0, stun: 0, talk: 0, dir: ch.dir });
      if (!ch.gone) continue;
      this.leaving.delete(id);
      this.scene.remove(ch.root);
      ch.dispose();
    }
    this.lighting.syncFlashlights(lights, this.time);
    const beamOn = !!localBeam && localBeam.battery > 0 && this.moodNow === "seek";
    if (localBeam) this.fx.beam(beamOn, localBeam.x, localBeam.z, localBeam.dir, localBeam.range, (RULES.flashlightAngleDeg / 2) * (Math.PI / 180));
    else this.fx.beam(false, 0, 0, 0, 1, 0.4);
  }

  entityPos(id: string): THREE.Vector3 | null {
    return this.entities.get(id)?.root.position ?? null;
  }

  setBatteries(list: [number, number][]) {
    this.batteryPos = list;
    this.batteryCount = Math.min(32, list.length);
  }

  setToys(list: [number, number][]) { this.toyList = list; }

  setBeacons(list: [number, number, number][]) {
    this.beaconList = list;
    while (this.beaconGroup.children.length < list.length) {
      const m = new THREE.Mesh(this.beaconGeo, new THREE.MeshBasicMaterial({ color: 0xc9b6ff, transparent: true, opacity: 0.5, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
      this.beaconGroup.add(m);
    }
  }

  /** gold rings over these kids (the Saint, for teammates and ghosts) */
  setHalos(ids: string[]) {
    for (const [id, h] of this.halos) if (!ids.includes(id)) { this.scene.remove(h); this.halos.delete(id); }
    for (const id of ids) {
      if (!this.halos.has(id)) { const h = new THREE.Mesh(this.haloGeo, this.haloMat); h.rotation.x = -Math.PI / 2 + 0.35; h.renderOrder = 9; this.scene.add(h); this.halos.set(id, h); }
    }
  }

  setRipples(list: [number, number, number][]) {
    while (this.rippleGroup.children.length < list.length) {
      const m = new THREE.Mesh(this.rippleGeo, this.rippleMat.clone());
      m.rotation.x = -Math.PI / 2;
      this.rippleGroup.add(m);
    }
    this.rippleGroup.children.forEach((c, i) => {
      const r = list[i];
      c.visible = !!r;
      if (!r) return;
      const age = (r[2] + this.time * 1.5) % 1.2;
      c.position.set(r[0], 0.05, r[1]);
      const s = 0.6 + age * 2.2;
      c.scale.set(s, s, s);
      ((c as THREE.Mesh).material as THREE.MeshBasicMaterial).opacity = 0.9 * (1 - age / 1.2);
    });
  }

  addShake(amount: number) {
    if (!this._reduceMotion) this.shake = Math.max(this.shake, amount);
  }

  thunder() {
    this.lighting.thunder();
    this.addShake(0.15);
  }

  // ------------------------------------------------------------------ frame
  /** Follow a focus point with smoothing and a slight look-ahead in the movement direction. */
  frame(realDt: number, fx: number, fy: number, vx: number, vy: number, mood: Mood) {
    if (this.disposed) return;
    const dt = realDt * (this.slowT > 0 ? 0.3 : 1);
    if (this.slowT > 0) this.slowT -= realDt;
    this.time += dt;
    this.moodNow = mood;
    this.qualityMgr.tick(realDt);
    this.recent = this.recent.filter((e) => this.time - e.t < 1.5);

    this.animateProps(dt);
    this.fx.update(dt);

    // batteries
    const m = new THREE.Matrix4();
    for (let i = 0; i < this.batteryCount; i++) {
      const [bx, by] = this.batteryPos[i];
      const flip = this._reduceMotion ? 1 : Math.cos(Math.max(0, (this.time * 0.6 + i * 0.3) % 2.4 - 1.4) * Math.PI * 2);
      m.makeScale(Math.abs(flip) < 0.05 ? 0.05 : flip, 1, 1).setPosition(bx, Math.abs(Math.sin(this.time * 2.4 + i)) * 0.14, by);
      this.batteryMesh.setMatrixAt(i, m);
    }
    this.batteryMesh.count = this.batteryCount;
    this.batteryMesh.instanceMatrix.needsUpdate = true;

    // toys wobble where they landed; beacons fade over their few seconds; halos bob over the Saint
    const nt = Math.min(16, this.toyList.length);
    for (let i = 0; i < nt; i++) {
      const [tx, ty] = this.toyList[i];
      m.makeRotationZ(this._reduceMotion ? 0 : Math.sin(this.time * 9 + i) * 0.12).setPosition(tx, 0.02, ty);
      this.toyMesh.setMatrixAt(i, m);
    }
    this.toyMesh.count = nt;
    this.toyMesh.instanceMatrix.needsUpdate = true;
    this.beaconGroup.children.forEach((c, i) => {
      const b = this.beaconList[i];
      c.visible = !!b;
      if (!b) return;
      c.position.set(b[0], 0, b[1]);
      const k = Math.max(0, 1 - b[2] / RULES.beaconTime);
      ((c as THREE.Mesh).material as THREE.MeshBasicMaterial).opacity = 0.55 * k * (0.8 + 0.2 * Math.sin(this.time * 8));
      c.scale.set(0.8 + 0.4 * k, 1, 0.8 + 0.4 * k);
    });
    for (const [id, h] of this.halos) {
      const p = this.entities.get(id)?.root.position;
      h.visible = !!p;
      if (p) h.position.set(p.x, 1.3 * STRETCH + 0.75 + Math.sin(this.time * 3) * 0.06, p.z); // above the head and hat
    }

    // camera: follow + look-ahead + shake + catch punch-in
    if (!this.camInit) { this.camTarget.set(fx, 0, fy); this.camInit = true; }
    this.lookAhead.lerp(new THREE.Vector2(vx * 1.4, vy * 1.4), Math.min(1, realDt * 3));
    const tx = fx + this.lookAhead.x, tz = fy + this.lookAhead.y;
    const k = Math.min(1, realDt * 6);
    this.camTarget.x += (tx - this.camTarget.x) * k;
    this.camTarget.z += (tz - this.camTarget.z) * k;
    let sx = 0, sz = 0;
    if (this.shake > 0) {
      this.shake = Math.max(0, this.shake - realDt * 1.5);
      sx = (Math.random() - 0.5) * this.shake;
      sz = (Math.random() - 0.5) * this.shake;
    }
    if (this.punch > 0) this.punch = Math.max(0, this.punch - realDt * 1.6);
    const pk = this.punch > 0.75 ? (1 - this.punch) / 0.25 : this.punch / 0.75; // fast in, eased out
    const dist = CAM_DIST * (1 - 0.22 * Math.sin((pk * Math.PI) / 2));
    this.camera.position.set(this.camTarget.x + sx, Math.sin(CAM_PITCH) * dist, this.camTarget.z + Math.cos(CAM_PITCH) * dist + sz);
    this.camera.lookAt(this.camTarget.x + sx, 0, this.camTarget.z + sz);
    if (this.house) {
      updateCutaway(this.house, fx, fy, realDt);
      const moon = mood === "closet" ? 0 : mood === "bright" ? 0.12 : mood === "seek" ? 0.28 : 0.4;
      animateHouse(this.house, this.time, dt, fx, fy, moon, this._reduceMotion);
    }
    this.lighting.update(dt, mood, new THREE.Vector3(fx, 0, fy), this.time);
    const h = this.renderer.getDrawingBufferSize(new THREE.Vector2()).y;
    this.fx.setScale(h / (2 * Math.tan((this.camera.fov * Math.PI) / 360)));
    this.renderer.render(this.scene, this.camera);
  }

  private animateProps(dt: number) {
    const rm = this._reduceMotion;
    for (const po of this.props.values()) {
      const k = Math.min(1, dt * 16);
      const mx = po.x - po.vx, my = po.y - po.vy;
      po.vx += mx * k;
      po.vy += my * k;
      const gliding = Math.hypot(mx, my) > 0.02;
      po.walk += ((gliding ? 1 : 0) - po.walk) * Math.min(1, dt * 8);
      if (po.walk > 0.02) po.phase += dt * 13;
      let x = po.vx + 0.5, z = po.vy + 0.5, y = 0;
      let sx = 1, sy = 1;
      // hop: anticipation squash → stretched arc → landing squash + dust ring
      if (po.hop > 0) {
        po.hop = Math.max(0, po.hop - dt);
        const t = 1 - po.hop / RULES.hopDuration;
        const a = 0.2; // anticipation share
        if (t < a) {
          const q = Math.sin((t / a) * Math.PI);
          sy = 1 - 0.25 * q; sx = 1 + 0.15 * q;
          x = po.fromX + 0.5; z = po.fromY + 0.5;
        } else {
          const u = (t - a) / (1 - a);
          x = po.fromX + 0.5 + (po.x - po.fromX) * u;
          z = po.fromY + 0.5 + (po.y - po.fromY) * u;
          y = Math.sin(u * Math.PI) * 0.5;
          const st = Math.sin(u * Math.PI) * 0.18;
          sy = 1 + st; sx = 1 - st * 0.5;
        }
        if (po.hop === 0) { po.settle = 0.35; this.fx.dustRing(x, z); }
      }
      // transform pop-in: elastic overshoot
      if (po.pop < 1) {
        po.pop = Math.min(1, po.pop + dt / 0.6);
        // the object springs up out of the puff: tall and thin first, then it plops into shape
        const late = Math.max(0, (po.pop - 0.18) / 0.82), e = rm ? po.pop : elastic(late);
        sx *= rm ? e : e * (1 - 0.35 * Math.sin(Math.min(1, late * 3) * Math.PI)); sy *= rm ? e : e * (1 + 0.3 * Math.sin(Math.min(1, late * 3) * Math.PI));
        if (!rm) y += Math.sin(Math.min(1, late * 2) * Math.PI) * 0.25;
        if (po.pop >= 1) po.settle = 0.45;
      }
      // landing / settle wobble
      if (po.settle > 0) {
        po.settle = Math.max(0, po.settle - dt);
        const w = Math.sin(po.settle * 40) * po.settle * (rm ? 0.1 : 0.35);
        sy *= 1 - w; sx *= 1 + w * 0.5;
      }
      // "Don't laugh!" wobble while the hider is loud
      const lw = po.wob ? Math.sin(this.time * 9) * 0.035 : 0;
      // creeping props shuffle along: a little rock and a little bounce
      const wk = po.walk * (rm ? 0.4 : 1);
      y += Math.abs(Math.sin(po.phase)) * 0.09 * wk;
      po.inner.rotation.z = Math.sin(po.phase) * 0.07 * wk;
      po.obj.position.set(x, y, z);
      po.shadow.position.y = 0.015 - y;
      if (po.ring) po.ring.position.y = 0.03 - y;
      po.inner.scale.set(sx * (1 - lw * 0.5), sy * (1 + lw), 1);
    }
    // dying props: caught → jitter then burst; un-transform → quick shrink
    this.dying = this.dying.filter((po) => {
      po.die += dt;
      const cx = po.vx + 0.5, cz = po.vy + 0.5;
      if (po.dieKind === "jitter") {
        const j = rm ? 0 : 0.06;
        po.obj.position.set(cx + (Math.random() - 0.5) * j, Math.random() * j * 0.5, cz + (Math.random() - 0.5) * j);
        const sw = 1 + po.die * 0.5;
        po.inner.scale.set(sw, sw, sw);
        if (po.die >= 0.3) { this.fx.burst(cx, cz); this.scene.remove(po.obj); return false; }
      } else {
        const s = Math.max(0, 1 - po.die / 0.2);
        po.inner.scale.set(s, s * (1 + (1 - s) * 0.5), s);
        if (po.die >= 0.2) { this.scene.remove(po.obj); return false; }
      }
      return true;
    });
  }

  resize() {
    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;
    this.renderer.setSize(w, h, false);
    this.renderer.domElement.style.width = "100%";
    this.renderer.domElement.style.height = "100%";
    this.camera.aspect = w / h;
    this.camera.fov = w / h < 1 ? 18 : w / h < 1.6 ? 13.4 : 12;
    this.camera.updateProjectionMatrix();
  }

  stats() {
    return { fps: Math.round(this.qualityMgr.fps), calls: this.renderer.info.render.calls, quality: this.lighting.quality };
  }

  dispose() {
    this.disposed = true;
    for (const id of [...this.props.keys()]) this.removeProp(id, true);
    for (const ch of [...this.entities.values(), ...this.leaving.values()]) ch.dispose();
    this.entities.clear();
    this.leaving.clear();
    for (const h of this.oldHouses) h.dispose();
    this.oldHouses = [];
    if (this.house) this.house.dispose();
    this.lighting.dispose();
    this.fx.dispose();
    this.batteryMesh.geometry.dispose();
    (this.batteryMesh.material as THREE.Material).dispose();
    this.rippleGeo.dispose();
    this.rippleMat.dispose();
    this.ringGeo.dispose();
    for (const mm of this.ringMats) mm.dispose();
    this.renderer.dispose();
    this.renderer.forceContextLoss();
    this.renderer.domElement.remove();
  }
}
