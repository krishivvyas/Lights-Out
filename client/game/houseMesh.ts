/** Builds Three.js meshes from a HouseLayout. Static geometry is merged; walls are instanced so they can cut away. */
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { T_FLOOR, T_WALL } from "../../shared/grid";
import { PROP_BY_ID, type RoomType } from "../../shared/props";
import { contactShadow, furnitureGeometry, furnitureMaterial } from "./sprites";
import type { HouseLayout } from "../../shared/housegen";

export const WALL_HEIGHT = 2.4;
export const WALL_LOW = 0.25;

const FLOOR_COLORS: Record<RoomType, number> = {
  living: 0xc79a6b,
  kitchen: 0xb9c2b0,
  bedroom: 0xb08870,
  bathroom: 0x9cc0c8,
  study: 0xa98463,
  store: 0x9a9286,
  hallway: 0xbfa383,
  balcony: 0x9fa89a,
};
const WALL_COLORS: Record<RoomType, number> = {
  living: 0xe9c9a3,
  kitchen: 0xd7e3c4,
  bedroom: 0xc9b8de,
  bathroom: 0xbfe0e6,
  study: 0xe6d3a8,
  store: 0xcfc6b8,
  hallway: 0xead7bd,
  balcony: 0xd4dccb,
};

export interface WallInstance {
  x: number;
  y: number;
  height: number;
  target: number;
}

const TILE_ROOMS = new Set<RoomType>(["kitchen", "bathroom", "balcony"]);
const DECOR_INDEX: Record<string, number> = { wall_clock: 0, calendar: 1, photo_frame: 2, poster: 3, mirror: 4 };

const texCache = new Map<string, THREE.Texture>();
const loader = new THREE.TextureLoader();
/** Painted watercolour textures from public/art (see art/STYLE.md). Cached for the page's lifetime. */
function tex(name: string, repeat = true): THREE.Texture {
  let t = texCache.get(name);
  if (!t) {
    t = loader.load(`/art/${name}`);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 4;
    if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
    texCache.set(name, t);
  }
  return t;
}

interface WallFeatureMesh { obj: THREE.Object3D; wall: number }

export interface HouseMeshes {
  group: THREE.Group;
  walls: THREE.InstancedMesh;
  wallInfo: WallInstance[];
  features: WallFeatureMesh[];
  /** animated bits (see animateHouse) */
  curtains: { pivot: THREE.Object3D; side: number; phase: number }[];
  fans: { blades: THREE.Object3D; mat: THREE.MeshStandardMaterial; x: number; z: number; speed: number }[];
  shaftMat: THREE.MeshBasicMaterial;
  dispose(): void;
}

function colorGeometry(geo: THREE.BufferGeometry, color: number, keepUv = false): THREE.BufferGeometry {
  const g = geo.index ? geo.toNonIndexed() : geo;
  const c = new THREE.Color(color);
  const n = g.attributes.position.count;
  const arr = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { arr[i * 3] = c.r; arr[i * 3 + 1] = c.g; arr[i * 3 + 2] = c.b; }
  g.setAttribute("color", new THREE.BufferAttribute(arr, 3));
  // strip uvs so all merged geometries share attributes (unless the mesh is textured)
  if (!keepUv) g.deleteAttribute("uv");
  return g;
}

export function buildHouse(L: HouseLayout): HouseMeshes {
  const group = new THREE.Group();
  const disposables: { dispose(): void }[] = [];
  const vcMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, metalness: 0 });
  disposables.push(vcMat);

  // ---- floors: one quad per tile, coloured by room, painted wood or tile texture multiplied on top ----
  const floorGeos: Record<"wood" | "tile", THREE.BufferGeometry[]> = { wood: [], tile: [] };
  for (let y = 0; y < L.h; y++) {
    for (let x = 0; x < L.w; x++) {
      const i = y * L.w + x;
      if (L.tiles[i] !== T_FLOOR) continue;
      const type = L.rooms[L.roomOf[i]]?.type ?? "hallway";
      const g = new THREE.PlaneGeometry(1, 1);
      g.rotateX(-Math.PI / 2);
      g.translate(x + 0.5, 0, y + 0.5);
      const uv = g.attributes.uv as THREE.BufferAttribute;
      const pos = g.attributes.position as THREE.BufferAttribute;
      for (let k = 0; k < uv.count; k++) uv.setXY(k, pos.getX(k) / 2, -pos.getZ(k) / 2);
      floorGeos[TILE_ROOMS.has(type) ? "tile" : "wood"].push(colorGeometry(g, FLOOR_COLORS[type], true));
    }
  }
  for (const kind of ["wood", "tile"] as const) {
    if (!floorGeos[kind].length) continue;
    const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, metalness: 0, map: tex(kind === "wood" ? "tex-floor-wood.webp" : "tex-floor-tile.webp") });
    const floor = new THREE.Mesh(mergeGeometries(floorGeos[kind]), mat);
    floor.receiveShadow = true;
    floor.name = "floor";
    group.add(floor);
    disposables.push(floor.geometry, mat);
  }

  // ---- moonlit garden all around the house (shows through an L-shaped footprint's cut corner) ----
  {
    const pad = 14;
    const g = new THREE.PlaneGeometry(L.w + pad * 2, L.h + pad * 2);
    g.rotateX(-Math.PI / 2);
    const uv = g.attributes.uv as THREE.BufferAttribute;
    for (let k = 0; k < uv.count; k++) uv.setXY(k, uv.getX(k) * (L.w + pad * 2) / 3, uv.getY(k) * (L.h + pad * 2) / 3);
    const mat = new THREE.MeshStandardMaterial({ color: 0x3f5a4a, roughness: 1, map: tex("tex-grass.webp") });
    const ground = new THREE.Mesh(g, mat);
    ground.position.set(L.w / 2, -0.02, L.h / 2);
    ground.receiveShadow = true;
    ground.name = "garden";
    group.add(ground);
    disposables.push(g, mat);
  }

  // ---- rugs: a round painted rug in the middle of living rooms and bedrooms ----
  const rugMat = new THREE.MeshStandardMaterial({ map: tex("rug-round.webp", false), transparent: true, roughness: 1, depthWrite: false });
  const rugGeo = new THREE.PlaneGeometry(1, 1);
  rugGeo.rotateX(-Math.PI / 2);
  disposables.push(rugMat, rugGeo);
  for (const r of L.rooms) {
    if (r.type !== "living" && r.type !== "bedroom") continue;
    const rug = new THREE.Mesh(rugGeo, rugMat);
    const size = Math.min(r.w, r.h) * 0.55;
    rug.scale.set(size, 1, size);
    rug.position.set(r.x + r.w / 2, 0.008, r.y + r.h / 2);
    rug.receiveShadow = true;
    group.add(rug);
  }

  // ---- walls (instanced unit boxes, scaled in Y for cut-away) ----
  const wallInfo: WallInstance[] = [];
  const wallColors: number[] = [];
  for (let y = 0; y < L.h; y++) {
    for (let x = 0; x < L.w; x++) {
      if (L.tiles[y * L.w + x] !== T_WALL) continue;
      // colour from an adjacent room
      let color = 0xd9c7ae;
      for (const [dx, dy] of [[0, -1], [0, 1], [-1, 0], [1, 0]]) {
        const nx = x + dx, ny = y + dy;
        if (nx < 0 || ny < 0 || nx >= L.w || ny >= L.h) continue;
        const r = L.roomOf[ny * L.w + nx];
        if (r >= 0 && L.tiles[ny * L.w + nx] === T_FLOOR) { color = WALL_COLORS[L.rooms[r].type]; break; }
      }
      wallInfo.push({ x, y, height: WALL_HEIGHT, target: WALL_HEIGHT });
      wallColors.push(color);
    }
  }
  const wallGeo = new THREE.BoxGeometry(1, 1, 1);
  wallGeo.translate(0, 0.5, 0);
  const wallMat = new THREE.MeshStandardMaterial({ roughness: 0.95, map: tex("tex-wall.webp") });
  const walls = new THREE.InstancedMesh(wallGeo, wallMat, wallInfo.length);
  const m = new THREE.Matrix4();
  wallInfo.forEach((w, i) => {
    m.makeScale(1, w.height, 1).setPosition(w.x + 0.5, 0, w.y + 0.5);
    walls.setMatrixAt(i, m);
    walls.setColorAt(i, new THREE.Color(wallColors[i]));
  });
  walls.castShadow = true;
  walls.receiveShadow = true;
  group.add(walls);
  disposables.push(wallGeo, wallMat);

  // ---- furniture: painted cut-outs (sprites.ts), plus invisible boxes that cast their torch shadows ----
  const furnGeos: THREE.BufferGeometry[] = [];
  const casters: THREE.BufferGeometry[] = [];
  for (const f of L.furniture) {
    furnGeos.push(furnitureGeometry(f));
    const H = PROP_BY_ID[f.kind]?.height ?? 1;
    const g = new THREE.BoxGeometry(f.w - 0.2, H, f.h - 0.2);
    g.translate(f.x + f.w / 2, H / 2, f.y + f.h / 2);
    casters.push(g);
    const sh = contactShadow(1);
    sh.scale.set(f.w * 1.12, 1, f.h * 1.15);
    sh.position.set(f.x + f.w / 2, 0.012, f.y + f.h / 2 + 0.08);
    group.add(sh);
  }
  if (furnGeos.length) {
    const furn = new THREE.Mesh(mergeGeometries(furnGeos), furnitureMaterial());
    furn.receiveShadow = true;
    group.add(furn);
    const ghostMat = new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false });
    const cast = new THREE.Mesh(mergeGeometries(casters), ghostMat);
    cast.castShadow = true;
    group.add(cast);
    disposables.push(furn.geometry, cast.geometry, ghostMat);
    for (const g of [...furnGeos, ...casters]) g.dispose();
  }
  // the seeker's closet: a rug-sized painted mark in front of the door they start behind
  {
    const c = L.closet;
    const g = colorGeometry(new THREE.BoxGeometry(0.94, 0.04, 0.94), 0x6b4a33);
    g.translate(c.x + 0.5, 0.02, c.y + 0.5);
    const mat = new THREE.Mesh(g, vcMat);
    mat.receiveShadow = true;
    group.add(mat);
    disposables.push(g);
  }

  // ---- wall features (windows, decor): one mesh each so they hide when their wall is cut away ----
  const wallIndex = new Map<string, number>();
  wallInfo.forEach((w, i) => wallIndex.set(w.x + "," + w.y, i));
  const features: WallFeatureMesh[] = [];
  const place = (obj: THREE.Object3D, f: { x: number; y: number; nx: number; ny: number }, h: number) => {
    if (f.nx !== 0) obj.rotation.y = f.nx > 0 ? Math.PI / 2 : -Math.PI / 2;
    else if (f.ny < 0) obj.rotation.y = Math.PI;
    obj.position.set(f.x + 0.5 + f.nx * 0.51, h, f.y + 0.5 + f.ny * 0.51);
    group.add(obj);
    features.push({ obj, wall: wallIndex.get(f.x + "," + f.y) ?? -1 });
  };
  const winMat = new THREE.MeshBasicMaterial({ color: 0x9fc4ff, transparent: true, opacity: 0.85 });
  const winGeo = new THREE.PlaneGeometry(0.7, 0.9);
  const frameGeo = new THREE.PlaneGeometry(0.82, 1.02);
  const frameMat = new THREE.MeshStandardMaterial({ color: 0xf3ead6, roughness: 0.9 });
  disposables.push(winMat, winGeo, frameGeo, frameMat);
  // curtains (hinged at the rail, sway in the draught) + a soft moonlight shaft falling into the room
  const curtainGeo = new THREE.PlaneGeometry(0.3, 1.08, 1, 4);
  curtainGeo.translate(0, -0.54, 0);
  {
    // gentle folds
    const pos = curtainGeo.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < pos.count; i++) pos.setZ(i, Math.sin(pos.getX(i) * 30) * 0.015);
    curtainGeo.computeVertexNormals();
  }
  const curtainMats = [0xd9573f, 0x86a883, 0xf6cf7a, 0x8b9bd6, 0xe07a9a].map((c) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.95, side: THREE.DoubleSide }));
  const shaftGeo = new THREE.BufferGeometry();
  shaftGeo.setAttribute("position", new THREE.Float32BufferAttribute([-0.34, 0.4, 0.06, 0.34, 0.4, 0.06, -0.55, -1.38, 2.1, 0.55, -1.38, 2.1], 3));
  shaftGeo.setAttribute("uv", new THREE.Float32BufferAttribute([0, 0, 1, 0, 0, 1, 1, 1], 2));
  shaftGeo.setIndex([0, 2, 1, 1, 2, 3]);
  const shaftMat = new THREE.MeshBasicMaterial({ map: shaftTexture(), color: 0xaec4ff, transparent: true, opacity: 0.35, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
  disposables.push(curtainGeo, shaftGeo, shaftMat, ...curtainMats);
  const curtains: HouseMeshes["curtains"] = [];
  L.windows.forEach((w, wi) => {
    const g = new THREE.Group();
    const frame = new THREE.Mesh(frameGeo, frameMat);
    const pane = new THREE.Mesh(winGeo, winMat);
    pane.position.z = 0.005;
    g.add(frame, pane);
    const cm = curtainMats[(w.x * 7 + w.y * 3) % curtainMats.length];
    for (const side of [-1, 1]) {
      const pivot = new THREE.Group();
      pivot.position.set(side * 0.38, 0.56, 0.04);
      const c = new THREE.Mesh(curtainGeo, cm);
      pivot.add(c);
      g.add(pivot);
      curtains.push({ pivot, side, phase: wi * 1.7 + side });
    }
    const shaft = new THREE.Mesh(shaftGeo, shaftMat);
    shaft.renderOrder = 2;
    g.add(shaft);
    g.name = "window";
    place(g, w, 1.4);
  });

  // ceiling fans: hub + three blades, see-through so they never hide players
  const fans: HouseMeshes["fans"] = [];
  const hubGeo = new THREE.CylinderGeometry(0.09, 0.12, 0.1, 10);
  const rodGeo = new THREE.CylinderGeometry(0.02, 0.02, 0.3, 6);
  const bladeGeo = new THREE.BoxGeometry(0.55, 0.015, 0.13);
  bladeGeo.translate(0.33, 0, 0);
  disposables.push(hubGeo, rodGeo, bladeGeo);
  L.fans.forEach((f, i) => {
    const mat = new THREE.MeshStandardMaterial({ color: 0xe9e2d0, roughness: 0.8, transparent: true, opacity: 0.6, depthWrite: false });
    disposables.push(mat);
    const g = new THREE.Group();
    g.position.set(f.x + 0.5, WALL_HEIGHT - 0.05, f.y + 0.5);
    const rod = new THREE.Mesh(rodGeo, mat);
    rod.position.y = -0.15;
    const blades = new THREE.Group();
    blades.position.y = -0.33;
    blades.add(new THREE.Mesh(hubGeo, mat));
    for (let b = 0; b < 3; b++) {
      const bl = new THREE.Mesh(bladeGeo, mat);
      bl.rotation.y = (b * Math.PI * 2) / 3;
      bl.rotation.x = 0.12;
      blades.add(bl);
    }
    g.add(rod, blades);
    group.add(g);
    fans.push({ blades, mat, x: f.x + 0.5, z: f.y + 0.5, speed: 5 + (i % 3) * 1.5 });
  });
  const decorMat = new THREE.MeshStandardMaterial({ map: tex("decor-atlas.webp", false), transparent: true, alphaTest: 0.3, roughness: 0.9 });
  disposables.push(decorMat);
  for (const d of L.decor) {
    const k = DECOR_INDEX[d.kind] ?? 0;
    const g = new THREE.PlaneGeometry(0.62, 0.62);
    const uv = g.attributes.uv as THREE.BufferAttribute;
    for (let i = 0; i < uv.count; i++) uv.setX(i, (k + uv.getX(i)) / 5);
    disposables.push(g);
    place(new THREE.Mesh(g, decorMat), d, d.kind === "mirror" ? 1.45 : 1.55);
  }

  return {
    group,
    walls,
    wallInfo,
    features,
    curtains,
    fans,
    shaftMat,
    dispose() {
      for (const d of disposables) d.dispose();
    },
  };
}

/** Lower walls that sit between the camera (south, +Z) and the focus point. */
export function updateCutaway(h: HouseMeshes, fx: number, fy: number, dt: number) {
  const m = new THREE.Matrix4();
  let dirty = false;
  const k = Math.min(1, dt * 10);
  for (let i = 0; i < h.wallInfo.length; i++) {
    const w = h.wallInfo[i];
    const dy = w.y + 0.5 - fy;
    const dx = Math.abs(w.x + 0.5 - fx);
    w.target = dy > 0.2 && dy < 7 && dx < 4.5 + dy * 0.4 ? WALL_LOW : WALL_HEIGHT;
    if (Math.abs(w.height - w.target) > 0.002) {
      w.height += (w.target - w.height) * k;
      m.makeScale(1, w.height, 1).setPosition(w.x + 0.5, 0, w.y + 0.5);
      h.walls.setMatrixAt(i, m);
      dirty = true;
    }
  }
  if (dirty) {
    h.walls.instanceMatrix.needsUpdate = true;
    for (const f of h.features) if (f.wall >= 0) f.obj.visible = h.wallInfo[f.wall].height > 1.8;
  }
}

/** Sway curtains, spin fans (fading near the focus so they never hide you), set moonlight shaft strength. */
export function animateHouse(h: HouseMeshes, time: number, dt: number, fx: number, fy: number, moon: number, reduceMotion: boolean) {
  const amp = reduceMotion ? 0.3 : 1;
  for (const c of h.curtains) {
    const gust = Math.max(0, Math.sin(time * 0.37 + c.phase * 0.3)) ** 3;
    c.pivot.rotation.x = -(0.08 + 0.05 * Math.sin(time * 1.3 + c.phase) + gust * 0.22) * amp;
    c.pivot.rotation.z = c.side * (0.03 + 0.03 * Math.sin(time * 0.9 + c.phase)) * amp;
  }
  for (const f of h.fans) {
    f.blades.rotation.y += dt * f.speed;
    const d = Math.hypot(f.x - fx, f.z - fy);
    f.mat.opacity = d < 1.5 ? 0.12 : d < 3 ? 0.12 + (d - 1.5) / 1.5 * 0.48 : 0.6;
  }
  h.shaftMat.opacity = moon;
}

let shaftTex: THREE.Texture | null = null;
/** Soft vertical gradient for the moonlight shafts (bright at the window, fading toward the floor and edges). */
function shaftTexture(): THREE.Texture {
  if (shaftTex) return shaftTex;
  const c = document.createElement("canvas");
  c.width = 64;
  c.height = 128;
  const g = c.getContext("2d")!;
  const img = g.createImageData(64, 128);
  for (let y = 0; y < 128; y++) {
    for (let x = 0; x < 64; x++) {
      const u = x / 63, v = y / 127;
      const edge = Math.sin(u * Math.PI) ** 1.5;
      const along = (1 - v) ** 1.3 * 0.85 + 0.15 * Math.max(0, 1 - Math.abs(v - 0.95) * 12);
      const a = edge * along;
      const i = (y * 64 + x) * 4;
      img.data[i] = img.data[i + 1] = img.data[i + 2] = 255;
      img.data[i + 3] = Math.round(a * 255);
    }
  }
  g.putImageData(img, 0, 0);
  shaftTex = new THREE.CanvasTexture(c);
  return shaftTex;
}
