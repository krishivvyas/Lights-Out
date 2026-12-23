/** Are the 3D pictures (house textures, kid sheets, props) still downloading? Every TextureLoader in the game uses
 *  three.js's default loading manager, so its counters cover them all. Used to keep the loading screen up until the
 *  house is fully painted, instead of showing a black house that fills in piece by piece. */
import * as THREE from "three";

let loaded = 0, total = 0;
const m = THREE.DefaultLoadingManager;
m.onStart = (_url, l, t) => { loaded = l; total = t; };
m.onProgress = (_url, l, t) => { loaded = l; total = t; };
m.onLoad = () => { loaded = total; };
// a picture that fails still counts as finished (the manager ends the item after the error)
m.onError = () => {};

export const picturesLoading = () => loaded < total;
