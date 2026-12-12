/** Darkness, flashlights, moonlight, night-lights, thunder, and the quality manager. */
import * as THREE from "three";
import type { HouseLayout } from "../../shared/housegen";
import { RULES } from "../../shared/rules";

export type Quality = "low" | "medium" | "high";
export const QUALITY: Record<Quality, { dpr: number; shadow: number; shadows: boolean }> = {
  low: { dpr: 1, shadow: 0, shadows: false },
  medium: { dpr: 1.5, shadow: 512, shadows: true },
  high: { dpr: 2, shadow: 1024, shadows: true },
};

/** Ambient "mood" per viewer situation. */
export type Mood = "seek" | "hide" | "ghost" | "closet" | "bright";
/** Only the seeker plays in the dark: hiders and ghosts see the whole house in warm evening light. */

const NIGHT = new THREE.Color(0x8fa6ff), EVENING = new THREE.Color(0xfff0da);
const NIGHT_FLOOR = new THREE.Color(0x2a2140), EVENING_FLOOR = new THREE.Color(0xcdb8b0);
/** warm: 0 = moonlit night, 1 = cosy lamp-lit evening */
const MOODS: Record<Mood, { hemi: number; moon: number; glow: number; warm: number }> = {
  seek: { hemi: 0.16, moon: 0.22, glow: 1.0, warm: 0 },
  hide: { hemi: 2.5, moon: 0.7, glow: 0.4, warm: 1 },
  ghost: { hemi: 2.1, moon: 0.9, glow: 0.2, warm: 0.6 },
  closet: { hemi: 0.0, moon: 0.0, glow: 0, warm: 0 },
  bright: { hemi: 2.5, moon: 0.7, glow: 0.3, warm: 1 },
};

export class Lighting {
  hemi = new THREE.HemisphereLight(0x8fa6ff, 0x2a2140, 0.2);
  moon = new THREE.DirectionalLight(0x9fb8ff, 0.25);
  /** small personal light around the local player (matches the server's 2.2-tile near sight) */
  glow = new THREE.PointLight(0xffd9a8, 1, 3.2, 1.4);
  private nightLights: THREE.PointLight[] = [];
  private nlBase: number[] = [];
  private flashlights = new Map<string, { light: THREE.SpotLight; target: THREE.Object3D; flicker: number; walk: number; dip: number }>();
  private moodNow = { hemi: 0.2, moon: 0.25, glow: 1, warm: 0 };
  private thunderT = 0;
  private group = new THREE.Group();
  quality: Quality = "high";
  /** the id whose flashlight casts shadows (the local seeker) */
  shadowOwner = "";

  constructor(private scene: THREE.Scene, private renderer: THREE.WebGLRenderer) {
    this.moon.position.set(-6, 14, -8);
    this.group.add(this.hemi, this.moon, this.moon.target, this.glow);
    scene.add(this.group);
  }

  setHouse(L: HouseLayout) {
    for (const l of this.nightLights) { this.group.remove(l); l.dispose(); }
    this.nightLights = [];
    this.nlBase = [];
    for (const n of L.nightLights) {
      const l = new THREE.PointLight(0xffb066, 2.2, 3.6, 1.5);
      l.position.set(n.x + 0.5 + n.nx * 0.65, 0.5, n.y + 0.5 + n.ny * 0.65);
      this.group.add(l);
      this.nightLights.push(l);
      this.nlBase.push(1.4 + Math.random() * 0.4);
    }
    this.moon.target.position.set(L.w / 2, 0, L.h / 2);
    this.moon.position.set(L.w / 2 - 8, 16, L.h / 2 - 10);
  }

  /** Create/update/remove spotlights for visible seekers. */
  syncFlashlights(list: { id: string; obj: THREE.Object3D; dir: number; range: number; battery: number; moving?: boolean }[], time: number) {
    const seen = new Set<string>();
    for (const f of list) {
      seen.add(f.id);
      let fl = this.flashlights.get(f.id);
      if (!fl) {
        const light = new THREE.SpotLight(0xfff1c9, 40, RULES.flashlightRange + 1, (RULES.flashlightAngleDeg / 2) * (Math.PI / 180), 0.35, 1.2);
        const target = new THREE.Object3D();
        light.target = target;
        this.group.add(light, target);
        fl = { light, target, flicker: 0, walk: 0, dip: 0 };
        this.flashlights.set(f.id, fl);
      }
      const ownShadow = f.id === this.shadowOwner && QUALITY[this.quality].shadows;
      if (fl.light.castShadow !== ownShadow) {
        fl.light.castShadow = ownShadow;
        fl.light.shadow.mapSize.set(QUALITY[this.quality].shadow || 512, QUALITY[this.quality].shadow || 512);
        fl.light.shadow.camera.near = 0.3;
        fl.light.shadow.bias = -0.002;
        fl.light.shadow.map?.dispose();
        fl.light.shadow.map = null as unknown as THREE.WebGLRenderTarget;
      }
      const p = f.obj.position;
      // the torch bobs with the walk and breathes a little when standing
      fl.walk += ((f.moving ? 1 : 0) - fl.walk) * 0.15;
      const sway = Math.sin(time * 10) * 0.07 * fl.walk + Math.sin(time * 1.7) * 0.015;
      const dir = f.dir + sway;
      fl.light.position.set(p.x + Math.cos(dir) * 0.25, 1.05 + Math.abs(Math.sin(time * 10)) * 0.04 * fl.walk, p.z + Math.sin(dir) * 0.25);
      fl.target.position.set(p.x + Math.cos(dir) * f.range, 0, p.z + Math.sin(dir) * f.range);
      fl.light.distance = f.range + 1;
      // flicker grows as the battery drains: none above 50 %, occasional dips below, sputtering when dead
      const dead = f.battery <= 0;
      const worn = Math.max(0, 1 - f.battery / 50);
      fl.light.angle = (RULES.flashlightAngleDeg / 2) * (Math.PI / 180) * (dead ? 0.8 : 1);
      if (fl.dip > 0) fl.dip -= 1 / 60;
      else if (Math.random() < 0.012 * worn * worn + (dead ? 0.1 : 0)) fl.dip = 0.04 + Math.random() * 0.12 * (0.5 + worn);
      let flick = 1 - worn * 0.15 + Math.sin(time * 37) * 0.04 * worn;
      if (fl.dip > 0) flick = dead ? 0.12 : 0.35 + (1 - worn) * 0.4;
      else if (dead) flick = 0.7 + Math.random() * 0.25;
      fl.light.intensity = 40 * flick;
    }
    for (const [id, fl] of this.flashlights) {
      if (seen.has(id)) continue;
      this.group.remove(fl.light, fl.target);
      fl.light.dispose();
      this.flashlights.delete(id);
    }
  }

  thunder() {
    this.thunderT = 0.4;
  }

  /** brief warm-white flash (a catch) */
  flash(strength = 1) {
    this.flashT = 0.22;
    this.flashK = strength;
  }
  private flashT = 0;
  private flashK = 1;

  update(dt: number, mood: Mood, focus: THREE.Vector3, time: number) {
    const m = MOODS[mood];
    const k = Math.min(1, dt * 3);
    this.moodNow.hemi += (m.hemi - this.moodNow.hemi) * k;
    this.moodNow.moon += (m.moon - this.moodNow.moon) * k;
    this.moodNow.glow += (m.glow - this.moodNow.glow) * k;
    this.moodNow.warm += (m.warm - this.moodNow.warm) * k;
    this.hemi.color.lerpColors(NIGHT, EVENING, this.moodNow.warm);
    this.hemi.groundColor.lerpColors(NIGHT_FLOOR, EVENING_FLOOR, this.moodNow.warm);
    let flash = 0;
    if (this.thunderT > 0) {
      this.thunderT -= dt;
      flash = this.thunderT > 0.25 ? 2.6 : this.thunderT > 0.15 ? 0.6 : this.thunderT > 0 ? 1.8 : 0;
    }
    if (this.flashT > 0) {
      this.flashT -= dt;
      flash += Math.max(0, this.flashT / 0.22) * 2.2 * this.flashK;
    }
    this.hemi.intensity = this.moodNow.hemi + flash;
    this.moon.intensity = this.moodNow.moon + flash * 0.6;
    this.glow.intensity = this.moodNow.glow;
    this.glow.position.set(focus.x, 1.4, focus.z);
    this.nightLights.forEach((l, i) => { l.intensity = this.nlBase[i] * (0.85 + 0.15 * Math.sin(time * 1.3 + i * 2)) * (mood === "closet" ? 0 : 1); });
    for (const fl of this.flashlights.values()) fl.light.visible = mood !== "closet";
  }

  setQuality(q: Quality) {
    this.quality = q;
    this.renderer.shadowMap.enabled = QUALITY[q].shadows;
    this.renderer.setPixelRatio(Math.min(QUALITY[q].dpr, window.devicePixelRatio || 1));
    // force shadow re-config
    for (const fl of this.flashlights.values()) { fl.light.castShadow = !fl.light.castShadow; }
  }

  dispose() {
    for (const l of this.nightLights) l.dispose();
    for (const fl of this.flashlights.values()) fl.light.dispose();
    this.hemi.dispose();
    this.moon.dispose();
    this.glow.dispose();
    this.scene.remove(this.group);
  }
}

/** Steps quality down when FPS stays under 45 for 3 s (Auto mode). */
export class QualityManager {
  private frames = 0;
  private acc = 0;
  fps = 60;
  constructor(private lighting: Lighting, public auto: boolean, private onChange: (q: Quality) => void) {}
  tick(dt: number) {
    this.frames++;
    this.acc += dt;
    if (this.acc < 3) return;
    this.fps = this.frames / this.acc;
    this.frames = 0;
    this.acc = 0;
    if (!this.auto || this.fps >= 45) return;
    const q = this.lighting.quality;
    const next: Quality | null = q === "high" ? "medium" : q === "medium" ? "low" : null;
    if (next) { this.lighting.setQuality(next); this.onChange(next); }
  }
}
