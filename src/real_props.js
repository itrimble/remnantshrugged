// real_props.js: scanned and modelled props (Poly Haven CC0, Khronos CC0,
// NVIDIA SimReady CC BY 4.0) for Osmere's corners. They stand where clutter.js
// has checked nobody needs to walk, have no colliders, and instance each mesh
// primitive once. Multi-mesh GLBs preserve local transforms so glass cages,
// hoops and clock faces stay seated. Missing files are skipped gracefully.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { loadModel } from './models.js';

const NAMES = [
  'wooden_crate_02', 'plastic_crate_02', 'barrel_03', 'utility_box_01',
  'life_jacket', 'hand_truck', 'metal_stool_02', 'barrel_stove',
  'wooden_bucket_01', 'clipboard', 'crowbar_01', 'medical_box',
  // Level 1 art pipeline additions (ingested via art/ingest/ingest_assets.py)
  'Lantern_01', 'caged_hanging_light', 'industrial_wall_sconce',
  'metal_jerrycan', 'lifebuoy', 'industrial_storage_cart',
  'desk_lamp_arm_01', 'industrial_microscope', 'vintage_grandfather_clock_01',
  'khronos_lantern', 'alarm_siren', 'wall_phone', 'old_radio', 'iron_bucket',
];

const LOADED = Object.fromEntries(await Promise.all(NAMES.map(async (n) => {
  const scene = await loadModel('./models/props/' + n + '.glb');
  const parts = [];
  if (scene) {
    scene.updateMatrixWorld(true);
    scene.traverse((o) => {
      if (o.isMesh && o.geometry && o.material) {
        parts.push({ geometry: o.geometry, material: o.material, local: o.matrixWorld.clone() });
      }
    });
  }
  return [n, parts];
})));

// One prop as a mesh (or group for multi-mesh GLBs), for pickups or held items.
export function realProp(name) {
  const parts = LOADED[name];
  if (!parts || !parts.length) return null;
  if (parts.length === 1) return new THREE.Mesh(parts[0].geometry, parts[0].material);
  const g = new THREE.Group();
  for (const p of parts) {
    const m = new THREE.Mesh(p.geometry, p.material);
    p.local.decompose(m.position, m.quaternion, m.scale);
    g.add(m);
  }
  return g;
}

const F = 3.2, W = Math.PI / 2;   // floor height, and a quarter turn
// [x, z, turn, size, height, tilt]; no height means the floor or the mud below.
const SPOTS = {
  wooden_crate_02: [[-9.5, 12.5, 0.4], [9.8, 14.2, 2.1], [2.5, -61.5, W], [36.3, -59.5, 0.05], [42.5, -62.8, W + 0.06], [88.5, -64.5, W], [89.0, -64.4, W + 0.12, 0.82, F + 0.46], [132.5, -64.3, 0.1], [136.5, -66.3, W], [168.3, -36.6, 0], [155, -66.6, W - 0.05]],
  plastic_crate_02: [[-12.5, 6.5, 0.9], [16, -61.8, 0.1], [16.5, -61.9, 0.5, 1, F + 0.25], [83.2, -39.4, 0], [94, -64.2, 0.2], [94.1, -64.3, 0.05, 1, F + 0.25], [131.6, -64.4, 1.2], [44.1, -62.9, 0.2], [2.2, -11.2, 0.3, 0.9, 0.95]],
  barrel_03: [[84.9, -62.9, 0.4], [41.1, -62.8, 2], [131.8, -37.2, 1], [132.5, -37.6, 2.6], [137.2, -36.0, 0.8], [168.6, -65.6, 3], [167.7, -66.3, 1.4], [35.9, -62.4, 0.6]],
  utility_box_01: [[50, -38.95, Math.PI], [74, -38.95, Math.PI], [54, -63.1, 0], [148, -34.6, Math.PI], [140, -67.4, 0]],
  life_jacket: [[2.9, -3.4, 0.3, 0.85, 0.98, -W], [-11.4, 7.6, 1.2, 0.85, 0, -W], [35.6, -60.8, 0.9, 0.85, F, -W]],
  hand_truck: [[20.5, -62.4, 0], [90.4, -64.9, 0.1], [165.6, -66.9, 0]],
  metal_stool_02: [[7.9, -46.2, 0.4], [94.9, -38.2, 1], [126, -63.8, 0.2], [142.5, -36.4, 2]],
  barrel_stove: [[127.6, -64.4, 0.4], [92.6, -37.4, 2.4]],
  wooden_bucket_01: [[128.7, -64.6, 0.9], [93.6, -37.0, 0.2], [84.2, -61.8, 1], [-10.6, 12.1, 1.9]],
  clipboard: [[7.9, -46.2, 0.9, 1, F + 0.47], [142.5, -36.4, 0.6, 1, F + 0.47]],
  // New Osmere hero props across all 5 areas
  Lantern_01: [[3.3, 11.4, 0.2], [-10.1, 11.8, 1.1], [35.4, -60.0, 0.6, 1, F], [92.0, -37.8, 0.4, 1, F], [134.8, -65.0, 2.0, 1, F]],
  khronos_lantern: [[8.8, 13.6, 0.8, 1.05], [16.8, -61.2, 1.4, 1.05, F], [90.8, -64.0, 0.2, 1.05, F], [162.8, -65.8, 2.5, 1.05, F]],
  metal_jerrycan: [[-8.8, 12.8, 0.5], [18.5, -62.1, 1.2, 1, F], [43.2, -62.6, 0.4, 1, F], [83.8, -62.2, 2.1, 1, F], [136.0, -66.0, 0.9, 1, F]],
  lifebuoy: [[2.4, -10.8, 0.3, 0.95, 0.85, -W], [-12.2, 7.2, 1.7, 0.95, 0.02, -W], [34.8, -62.0, 0.6, 0.95, F, -W]],
  industrial_storage_cart: [[22.0, -62.2, W, 0.95, F], [46.5, -62.4, W, 0.95, F], [166.5, -64.5, 0, 0.95, F]],
  desk_lamp_arm_01: [[8.4, -46.2, 0.7, 1, F + 0.47], [142.8, -36.4, -0.8, 1, F + 0.47]],
  industrial_microscope: [[143.2, -36.2, 0.5, 1, F + 0.47]],
  vintage_grandfather_clock_01: [[124.2, -65.2, 0, 0.95, F], [133.2, -35.8, Math.PI, 0.95, F]],
  caged_hanging_light: [[15.0, -45.0, 0, 1.1, F + 3.2], [58.0, -52.0, 0, 1.1, F + 3.2], [110.0, -50.0, 0, 1.1, F + 3.2], [150.0, -50.0, 0, 1.1, F + 3.4]],
  industrial_wall_sconce: [[42.2, -39.1, Math.PI, 1, F + 2.2], [72.5, -39.1, Math.PI, 1, F + 2.2], [146.2, -34.7, Math.PI, 1, F + 2.3]],
  alarm_siren: [[49.2, -39.0, Math.PI, 1, F + 2.9], [149.2, -34.7, Math.PI, 1, F + 2.9]],
  wall_phone: [[51.2, -39.0, Math.PI, 1, F + 1.45], [144.8, -34.7, Math.PI, 1, F + 1.45]],
  old_radio: [[94.6, -38.1, 0.8, 1, F + 0.47], [126.2, -63.6, -0.5, 1, F + 0.47]],
  iron_bucket: [[-9.8, 11.4, 0.6], [42.0, -61.8, 1.5, 1, F], [84.6, -61.2, 0.2, 1, F], [129.4, -64.2, 2.2, 1, F]],
};

const BIG_SHADOW = new Set([
  'wooden_crate_02', 'plastic_crate_02', 'barrel_03', 'barrel_stove',
  'hand_truck', 'industrial_storage_cart', 'vintage_grandfather_clock_01',
]);

// blocked(x, z, r) is clutter.js's keep-out test, gh the height of the mud.
export function placeRealProps(world, blocked, gh) {
  const out = [], at = new THREE.Object3D(), instMat = new THREE.Matrix4();
  for (const [name, spots] of Object.entries(SPOTS)) {
    const parts = LOADED[name];
    if (!parts || !parts.length) continue;
    const free = spots.filter(([x, z, , , y]) => (y && y > F + 0.1) || !blocked(x, z, 0.4));
    if (!free.length) continue;
    const casts = BIG_SHADOW.has(name);
    for (let pi = 0; pi < parts.length; pi++) {
      const part = parts[pi];
      const mesh = new THREE.InstancedMesh(part.geometry, part.material, free.length);
      free.forEach(([x, z, turn, size = 1, y, tilt = 0], i) => {
        at.position.set(x, (y !== undefined ? y : (x < 20 && z > -30 ? gh(x, z) - 0.03 : F)) + (tilt ? 0.09 : 0), z);
        at.rotation.set(tilt, turn, 0, 'YXZ');
        at.scale.setScalar(size);
        at.updateMatrix();
        instMat.multiplyMatrices(at.matrix, part.local);
        mesh.setMatrixAt(i, instMat);
      });
      mesh.computeBoundingSphere();
      mesh.name = 'real_' + name + (parts.length > 1 ? '_' + pi : '');
      mesh.frustumCulled = true;
      mesh.castShadow = casts;
      mesh.receiveShadow = true;
      world.scene.add(mesh);
      out.push({ mesh, base: free.length });
    }
  }
  return out;
}

// Four crates packed into a cube of this size around its middle, as one mesh, or
// null without the model. It stands in for the plain wooden blocks, whose
// colliders stay as they were.
let packed = null;
export function crateStack(size) {
  const parts = LOADED.wooden_crate_02;
  if (!parts || !parts.length) return null;
  const one = parts[0];
  packed = packed || mergeGeometries([0, 1, 2, 3].map((i) => {
    const g = one.geometry.clone();
    if (i === 1 || i === 2) g.rotateY(Math.PI);
    return g.scale(0.5 / 0.53, 0.5 / 0.46, 1 / 1.17).translate(i % 2 ? 0.25 : -0.25, i < 2 ? -0.5 : 0, 0);
  }));
  const m = new THREE.Mesh(packed, one.material);
  m.scale.setScalar(size);
  m.castShadow = m.receiveShadow = true;
  return m;
}
