/**
 * Painted cut-outs standing in the 3D house (art: art/src/sprites_*.py).
 *
 * The camera always looks down at CAM_PITCH from the south, so a cut-out is an upright plane stretched by 1/cos(pitch):
 * on screen it shows undistorted, while depth against walls and other cut-outs stays exactly right.
 * Light is evaluated at the spot the paint stands for (`aLit`), not on the stretched plane, so a torch lights a whole
 * cut-out evenly whichever side it comes from.
 */
import * as THREE from "three";
import { PROP_BY_ID } from "../../shared/props";
import propsAtlas from "./props-atlas.json";
import furnitureAtlas from "./furniture-atlas.json";

export const CAM_PITCH = (58 * Math.PI) / 180;
/** world height of a cut-out per metre of drawn height */
export const STRETCH = 1 / Math.cos(CAM_PITCH);

interface Entry { x: number; y: number; w: number; h: number; ww: number; wh: number; ox: number; oy?: number }
const PROPS = propsAtlas as { size: number[]; sprites: Record<string, Entry> };
const FURN = furnitureAtlas as { size: number[]; sprites: Record<string, Entry> };

const loader = new THREE.TextureLoader();
const textures = new Map<string, THREE.Texture>();
export function spriteTexture(name: string): THREE.Texture {
  let t = textures.get(name);
  if (!t) {
    t = loader.load(`/art/${name}`);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 4;
    textures.set(name, t);
  }
  return t;
}

/** Lambert paint that ignores the surface direction and is lit at `aLit`. */
export function paintMaterial(map: THREE.Texture, opts: THREE.MeshLambertMaterialParameters = {}): THREE.MeshLambertMaterial {
  const m = new THREE.MeshLambertMaterial({ map, alphaTest: 0.5, alphaToCoverage: true, ...opts });
  m.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader
      .replace("void main() {", "attribute vec3 aLit;\nvoid main() {")
      .replace("vViewPosition = - mvPosition.xyz;", "vViewPosition = - ( modelViewMatrix * vec4( aLit, 1.0 ) ).xyz;")
      .replace("#include <worldpos_vertex>", "#include <worldpos_vertex>\n#if defined( USE_SHADOWMAP ) || NUM_SPOT_LIGHT_COORDS > 0\n\tworldPosition = modelMatrix * vec4( aLit, 1.0 );\n#endif");
    sh.fragmentShader = sh.fragmentShader.replace(
      "#include <lights_lambert_pars_fragment>",
      THREE.ShaderChunk.lights_lambert_pars_fragment.replace("saturate( dot( geometryNormal, directLight.direction ) )", "0.7"),
    );
  };
  m.customProgramCacheKey = () => "paint";
  return m;
}

interface Row { /** 0 bottom .. 1 top of the picture */ v: number; y: number; litY: number; litZ: number }

function planeGeometry(x0: number, x1: number, rows: Row[], uv: { u0: number; u1: number; v0: number; v1: number }): THREE.BufferGeometry {
  const pos: number[] = [], lit: number[] = [], uvs: number[] = [], nor: number[] = [], idx: number[] = [];
  rows.forEach((r, i) => {
    for (const [x, u] of [[x0, uv.u0], [x1, uv.u1]]) {
      pos.push(x, r.y, 0);
      lit.push(x, r.litY, r.litZ);
      uvs.push(u, uv.v0 + (uv.v1 - uv.v0) * r.v);
      nor.push(0, 1, 0);
    }
    if (i) { const a = (i - 1) * 2; idx.push(a, a + 1, a + 2, a + 2, a + 1, a + 3); }
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("aLit", new THREE.Float32BufferAttribute(lit, 3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
  g.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3));
  g.setIndex(idx);
  return g;
}

function atlasUv(e: Entry, size: number[], flip: boolean) {
  const u0 = e.x / size[0], u1 = (e.x + e.w) / size[0];
  return { u0: flip ? u1 : u0, u1: flip ? u0 : u1, v0: 1 - (e.y + e.h) / size[1], v1: 1 - e.y / size[1] };
}

// ---------------------------------------------------------------- props
const propGeos = new Map<string, THREE.BufferGeometry>();
let propMat: THREE.MeshLambertMaterial | null = null;

/** One painted prop, standing on y = 0. Real props and disguised hiders use exactly the same picture. */
export function makeProp(kind: string, rot: number): THREE.Mesh {
  const flip = rot % 2 === 1;
  const key = kind + (flip ? "|f" : "");
  let g = propGeos.get(key);
  if (!g) {
    const e = PROPS.sprites[kind] ?? PROPS.sprites.cushion;
    const x = flip ? -e.ox : e.ox;
    g = planeGeometry(x - e.ww / 2, x + e.ww / 2, [
      { v: 0, y: 0, litY: 0.3, litZ: 0.15 },
      { v: 1, y: e.wh * STRETCH, litY: 0.75, litZ: 0.15 },
    ], atlasUv(e, PROPS.size, flip));
    propGeos.set(key, g);
  }
  propMat ??= paintMaterial(spriteTexture("props.webp"));
  return new THREE.Mesh(g, propMat);
}

export function propWidth(kind: string): number {
  return PROPS.sprites[kind]?.ww ?? 0.6;
}

// ---------------------------------------------------------------- furniture
let furnMat: THREE.MeshLambertMaterial | null = null;
export function furnitureMaterial() {
  return (furnMat ??= paintMaterial(spriteTexture("furniture.webp")));
}

/** Geometry in world space for one piece: the picture covers the footprint's tiles, hinged at its front edge. */
export function furnitureGeometry(f: { kind: string; x: number; y: number; w: number; h: number; rot: number }): THREE.BufferGeometry {
  let side: boolean, flip: boolean;
  if (f.kind === "bed") { side = f.rot === 0 || f.rot === 2; flip = f.rot === 1; }
  else { side = f.h > f.w && `${f.kind}:side` in FURN.sprites; flip = f.rot === 1; }
  const e = FURN.sprites[side ? f.kind + ":side" : f.kind];
  const H = PROP_BY_ID[f.kind]?.height ?? 1;
  const cx = f.x + f.w / 2 + (flip ? -e.ox : e.ox), z = f.y + f.h - 0.03;
  const below = e.oy ?? 0, sin = Math.sin(CAM_PITCH), cos = Math.cos(CAM_PITCH);
  const fold = Math.min(0.95, (H * cos + below) / e.wh);
  const top = e.wh - below;
  const g = planeGeometry(cx - e.ww / 2, cx + e.ww / 2, [
    { v: 0, y: -below * STRETCH, litY: 0.1, litZ: z + 0.15 },
    { v: fold, y: (fold * e.wh - below) * STRETCH, litY: H + 0.08, litZ: z + 0.15 },
    { v: 1, y: top * STRETCH, litY: H + 0.08, litZ: z - (top - H * cos) / sin },
  ], atlasUv(e, FURN.size, flip));
  const pos = g.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) pos.setZ(i, z);
  return g;
}

// ---------------------------------------------------------------- contact shadows
let blobTex: THREE.Texture | null = null;
let blobMat: THREE.MeshBasicMaterial | null = null;
const blobGeo = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
/** Soft painted shadow on the floor under a cut-out (cut-outs don't use the shadow map). */
/** One tiny copy of each shared material that is not in the house itself, so its shader can be built ahead of time. */
export function warmupMeshes(): THREE.Object3D[] {
  return [makeProp(Object.keys(PROPS.sprites)[0], 0), contactShadow(0.5), new THREE.Mesh(new THREE.PlaneGeometry(0.1, 0.1), paintMaterial(spriteTexture("hats.webp")))];
}

export function contactShadow(width: number): THREE.Mesh {
  if (!blobTex) {
    const c = document.createElement("canvas");
    c.width = c.height = 64;
    const g = c.getContext("2d")!;
    const r = g.createRadialGradient(32, 32, 4, 32, 32, 32);
    r.addColorStop(0, "rgba(0,0,0,.62)");
    r.addColorStop(0.6, "rgba(0,0,0,.36)");
    r.addColorStop(1, "rgba(0,0,0,0)");
    g.fillStyle = r;
    g.fillRect(0, 0, 64, 64);
    blobTex = new THREE.CanvasTexture(c);
  }
  blobMat ??= new THREE.MeshBasicMaterial({ map: blobTex, transparent: true, depthWrite: false });
  const m = new THREE.Mesh(blobGeo, blobMat);
  m.scale.set(width * 1.35, 1, width * 0.75);
  m.position.y = 0.015;
  m.renderOrder = 1;
  return m;
}

export { planeGeometry };
