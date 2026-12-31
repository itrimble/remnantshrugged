// lod.js — G3: rounded near silhouettes and simpler distant levels. Geometry is
// cached and shared, near and far levels match bounding box, pivot, material and
// shadow flags, and the far level carries hysteresis so crossing the threshold
// never pops or flickers. Collision always stays on the plain proxy geometry.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

const cache = new Map();
function cached(key, make) {
  let g = cache.get(key);
  if (!g) { g = make(); cache.set(key, g); }
  return g;
}

const n3 = (v) => v.toFixed(3);

// Rounded near box: the silhouette that reads up close.
export function rbox(w, h, d, r = 0.055, seg = 1) {
  return cached('r' + n3(w) + n3(h) + n3(d) + n3(r) + seg, () => new RoundedBoxGeometry(w, h, d, seg, r));
}

// Plain far box: identical bounds, a fraction of the triangles.
export function sbox(w, h, d) {
  return cached('b' + n3(w) + n3(h) + n3(d), () => new THREE.BoxGeometry(w, h, d));
}

// Cylinders: high-segment near with the same height and radius as the far one.
export function rcyl(r, h, seg = 16) {
  return cached('rc' + n3(r) + n3(h) + seg, () => new THREE.CylinderGeometry(r, r, h, seg));
}
export function scyl(r, h, seg = 8) {
  return cached('sc' + n3(r) + n3(h) + seg, () => new THREE.CylinderGeometry(r, r, h, seg));
}

// A drum: chamfered rims up close, a plain 8-segment cylinder far away.
// The collar torus is cached per (radius, height) so repeated drums share it.
const collars = new Map();
export function drum(r, h, mat, dist = 24) {
  const near = new THREE.Group();
  near.add(new THREE.Mesh(rcyl(r, h, 18), mat));
  const ck = 'c' + n3(r) + n3(h);
  let tg = collars.get(ck);
  if (!tg) { tg = new THREE.TorusGeometry(r, 0.035, 6, 18); collars.set(ck, tg); }
  for (const sy of [-1, 1]) {
    const collar = new THREE.Mesh(tg, mat);
    collar.rotation.x = Math.PI / 2;
    collar.position.y = sy * (h / 2 - 0.04);
    near.add(collar);
  }
  const far = new THREE.Mesh(scyl(r, h, 8), mat);
  return makeLOD(near, far, dist);
}

// nearObj/farObj may be Meshes or Groups; distances are camera-space metres.
export function makeLOD(nearObj, farObj, dist = 20, hysteresis = 0.15) {
  const lod = new THREE.LOD();
  lod.addLevel(nearObj, 0);
  lod.addLevel(farObj, dist, hysteresis);
  return lod;
}
