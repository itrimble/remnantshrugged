// clutter.js — G3: instanced area-appropriate clutter, reflective puddles and drip
// stains. Everything is hand-anchored to verified floor geometry (deck top 3.2
// everywhere past the barrier, pier deck 0.95, mudflat via groundHeight) and
// filtered through an explicit keepout validator: every LEVEL interactable plus
// the main route corridors. Batched into InstancedMeshes, scaled by quality
// tier. Zero new lights, zero colliders, zero focus-raycast interference — the
// player walks through clutter, never into it, and nothing blocks a route.
import * as THREE from 'three';
import { LEVEL } from './level_data.js';
import { rbox } from './lod.js';
import { placeRealProps } from './real_props.js';

const TIERS = { low: 0.3, medium: 0.6, high: 0.85, ultra: 1 };
const F = 3.2;                       // every built interior floor top sits here
const PIER = 0.95;                   // pier deck top

// Main walkable corridors (x1, z1, x2, z2, radius) — standing clutter never
// enters; flat decals (puddles, stains, cups) may cross them.
const ROUTES = [
  [2, 16, -4, 6, 2.2], [-4, 6, -8, 2, 2.0], [-8, 2, -2, -12, 2.0], [-2, -12, 8, -24, 2.0], [8, -24, 12, -34, 2.2],
  [12, -38, 16, -44, 2.0], [16, -44, 30, -50, 2.0], [30, -50, 37, -51, 1.8],
  [40, -41, 80, -41, 1.6], [40, -61, 80, -61, 1.6], [62, -41, 62, -61, 1.8],
  [88, -51, 130, -51, 2.0], [96, -44, 104, -42, 1.6],
  [136, -51, 158, -51, 2.2], [148, -60, 160, -46, 1.8],
];

export function buildClutter(world) {
  const T = world.tex, mats = world.mats, scene = world.scene, gh = world.groundHeight;
  const keep = LEVEL.map((it) => [it.pos[0], it.pos[2], 1.3]);
  const batches = [];
  const dummy = new THREE.Object3D();
  let seed = 987654321;
  const rnd = () => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed / 4294967296; };

  const segDist = (px, pz, x1, z1, x2, z2) => {
    const dx = x2 - x1, dz = z2 - z1;
    const t = Math.max(0, Math.min(1, ((px - x1) * dx + (pz - z1) * dz) / (dx * dx + dz * dz || 1)));
    return Math.hypot(px - (x1 + dx * t), pz - (z1 + dz * t));
  };
  // Flat decals may cross routes; standing clutter may not.
  const blocked = (x, z, r = 0.45, flat = false) => {
    for (const [kx, kz, kr] of keep) if (Math.hypot(x - kx, z - kz) < kr + r) return true;
    if (flat) return false;
    for (const [x1, z1, x2, z2, rr] of ROUTES) if (segDist(x, z, x1, z1, x2, z2) < rr + r * 0.5) return true;
    return false;
  };

  const batch = (geo, mat, list, opts = {}) => {
    if (!list.length) return null;
    const mesh = new THREE.InstancedMesh(geo, mat, list.length);
    mesh.frustumCulled = false;
    mesh.castShadow = false;
    mesh.receiveShadow = opts.receive !== false;
    list.forEach(([x, y, z, rx, ry, rz, s], i) => {
      dummy.position.set(x, y, z);
      dummy.rotation.set(rx || 0, ry || 0, rz || 0);
      if (Array.isArray(s)) dummy.scale.set(s[0], s[1], s[2]); else dummy.scale.setScalar(s || 1);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
    });
    mesh.instanceMatrix.needsUpdate = true;
    scene.add(mesh);
    batches.push({ mesh, base: list.length });
    return mesh;
  };
  // Wall-hugging runs and corner tucks survive the keepout; route-crossers drop.
  const anchor = (list, flat) => list.filter(([x, z]) => !blocked(x, z, 0.4, flat));

  const woodMat = world._mat({ map: T.timber, roughness: 0.95 });
  const paperMat = world._mat({ color: 0xd8d2c0, roughness: 0.95 });
  const enamelMat = world._mat({ color: 0xd8d2c0, roughness: 0.35, metalness: 0.05 });
  const sc = document.createElement('canvas'); sc.width = 128; sc.height = 84;
  const sg = sc.getContext('2d');
  sg.fillStyle = '#39424c'; sg.fillRect(0, 0, 128, 84);
  sg.strokeStyle = '#12161b'; sg.lineWidth = 6; sg.strokeRect(3, 3, 122, 78);
  sg.fillStyle = '#d8d2c0';
  for (let i = 0; i < 3; i++) sg.fillRect(14, 16 + i * 20, 56 + ((i * 37) % 44), 8);
  sg.fillStyle = '#e03c92'; sg.fillRect(14, 72, 24, 6);
  const signTex = new THREE.CanvasTexture(sc);
  signTex.colorSpace = THREE.SRGBColorSpace;
  const plaqueMat = world._mat({ map: signTex, roughness: 0.7, metalness: 0.3 });
  const hempMat = world._mat({ color: 0x8a7a5a, roughness: 0.95 });

  // ---------- reflective puddles: envScale 2.1, ripple normals, alpha mask ----------
  T.puddleN.repeat.set(4, 3);
  const pudMat = world._mat({
    color: 0x0b0f16, roughness: 0.07, metalness: 0.28,
    alphaMap: T.puddleA, transparent: true, depthWrite: false,
    normalMap: T.puddleN, normalScale: new THREE.Vector2(0.5, 0.5),
    polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
  });
  pudMat.userData.envScale = 2.1;
  const puddleGeo = new THREE.PlaneGeometry(1, 1);
  puddleGeo.rotateX(-Math.PI / 2);
  const puddleMesh = new THREE.InstancedMesh(puddleGeo, pudMat, 30);
  puddleMesh.frustumCulled = false;
  puddleMesh.castShadow = false;
  puddleMesh.receiveShadow = true;
  {
    // y 0 -> follow the mudflat, PIER -> pier deck, F -> interior floors.
    const spots = [
      [-0.4, PIER, -4.5, 1.8], [1.9, PIER, -8.5, 1.4], [0.6, PIER, -11, 1.1],
      [-1, 0, 14, 1.7], [3.5, 0, 15.5, 1.4], [0, 0, 17.5, 1.3], [5.5, 0, 13, 1.2], [8, 0, 10, 1.3], [-4.5, 0, 17, 1.4],
      [8, F, -46, 1.7], [20, F, -55, 1.5],
      [45, F, -41, 1.6], [58, F, -42.2, 2.0], [72, F, -40.5, 1.5],
      [48, F, -61, 1.7], [66, F, -60, 1.3], [80, F, -62, 1.5],
      [92, F, -48, 1.9], [100, F, -55, 1.6], [112, F, -45, 2.0], [124, F, -57, 1.4], [130, F, -48, 1.3], [98, F, -62, 1.4],
      [140, F, -45, 1.7], [150, F, -58, 2.0], [158, F, -42, 1.5], [164, F, -55, 1.6], [137, F, -62, 1.3], [146, F, -38, 1.3],
    ];
    const up = new THREE.Vector3(0, 1, 0), nrm = new THREE.Vector3();
    const qYaw = new THREE.Quaternion(), qTilt = new THREE.Quaternion();
    let n = 0;
    for (const [x, y, z, s] of spots) {
      if (blocked(x, z, 0.3, true)) continue;
      if (y === 0 && gh(x, z) < 0.24) continue;   // low wet ground reads as a shard
      let py = y + 0.010;
      qYaw.setFromAxisAngle(up, rnd() * Math.PI * 2);
      dummy.quaternion.copy(qYaw);
      if (y === 0) {
        // lie on the local terrain normal from compact finite differences
        // instead of slicing horizontally through the sloped mound
        const e = Math.max(0.3, s * 0.35);
        const gx = (gh(x + e, z) - gh(x - e, z)) / (2 * e);
        const gz = (gh(x, z + e) - gh(x, z - e)) / (2 * e);
        py = gh(x, z) + 0.012;
        nrm.set(-gx, 1, -gz).normalize();
        qTilt.setFromUnitVectors(up, nrm);
        dummy.quaternion.premultiply(qTilt);
      }
      dummy.position.set(x, py, z);
      dummy.scale.set(s, 1, s * (0.7 + rnd() * 0.5));
      dummy.updateMatrix();
      puddleMesh.setMatrixAt(n++, dummy.matrix);
    }
    puddleMesh.count = n;
    puddleMesh.instanceMatrix.needsUpdate = true;
    scene.add(puddleMesh);
    batches.push({ mesh: puddleMesh, base: n });
  }

  // ---------- drip stains: floor pools under pipe runs and wall seams ----------
  const stainMat = world._mat({
    color: 0x120e0a, roughness: 0.95, metalness: 0,
    alphaMap: T.stainA, transparent: true, depthWrite: false,
    polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
  });
  const stainGeo = new THREE.PlaneGeometry(1, 1);
  const stainList = anchor([
    [57.5, -41.0], [71.5, -41.0], [64, -42.5], [41, -61.5], [83, -40.5],
    [90, -63], [130, -44], [146, -64], [162, -38],
  ], true).map(([x, z]) => [x, F + 0.014, z, -Math.PI / 2, 0, 0, [0.8, 0.8, 1]]);
  // vertical drips running down wall faces under pipes, lights and vents
  stainList.push(...anchor([
    [46, -38.52, Math.PI], [62, -38.52, Math.PI], [78, -38.52, Math.PI],
    [110, -65.98, 0], [140, -34.02, Math.PI], [160, -67.98, 0],
  ], true).map(([x, z, ry]) => [x, 4.3, z, 0, ry, 0, [0.55, 2.2, 1]]));
  batch(stainGeo, stainMat, stainList, { receive: false });

  // ---------- the nine clutter categories ----------
  // cables: unit-height cylinders stretched to length along local Y
  const cables = anchor([
    [43, -38.9, 5, 'x'], [51, -38.9, 5, 'x'], [67, -38.9, 5, 'x'], [75, -38.9, 5, 'x'],
    [45, -63.1, 5, 'x'], [59, -63.1, 5, 'x'], [77, -63.1, 5, 'x'],
    [86.5, -47, 5, 'z'], [86.5, -57, 5, 'z'],
    [99.5, -45.8, 3, 'x'], [102.5, -44.6, 3, 'x'],
    [152, -56, 6, 'z'], [144, -64, 5, 'x'],
    [-0.95, -7, 4, 'z', PIER + 0.04], [2.95, -7, 4, 'z', PIER + 0.04],
    [5.5, -49.6, 3, 'x'],
  ]).map(([x, z, len, ax, y]) => [x, y || F + 0.06, z,
    ax === 'x' ? 0 : Math.PI / 2, 0, ax === 'x' ? Math.PI / 2 : 0, [1, len, 1]]);
  batch(new THREE.CylinderGeometry(0.035, 0.035, 1, 6), mats.rubber, cables);

  // valve wheels: brass rim on a rust stem, hugging walls and pipe runs
  const valveSpots = anchor([
    [8.6, -38.4], [15.4, -38.4], [29.2, -60.3], [29.8, -60.9],
    [55.2, -43.0], [56.8, -43.0], [69.2, -43.0], [70.8, -43.0],
    [57.5, -43.0], [71.5, -43.0], [99, -55.5], [121, -55.5], [143, -35.4], [167, -66.6],
  ]);
  batch(new THREE.TorusGeometry(0.16, 0.045, 6, 12), mats.brass,
    valveSpots.map(([x, z]) => [x, F + 0.42, z, 0, 0, 0, 1]));
  batch(new THREE.CylinderGeometry(0.03, 0.03, 0.42, 6), mats.rust,
    valveSpots.map(([x, z]) => [x, F + 0.21, z, 0, 0, 0, 1]));

  // crates, drums and the rest: real props, or plain crates without them
  const real = placeRealProps(world, blocked, gh);
  batches.push(...real);
  const crateSpots = anchor([
    [-9.5, 12.5], [9.8, 14.2], [-12.5, 6.5], [2.5, -61.5], [16, -61.8], [36.3, -59.5],
    [42.5, -62.8], [83.2, -39.4], [88.5, -64.5], [132.5, -64.3], [94, -64.2],
    [136.5, -66.3], [168.3, -36.6], [155, -66.6],
  ]);
  if (!real.length) batch(rbox(0.55, 0.45, 0.55, 0.05, 1), woodMat, crateSpots.map(([x, z]) => {
    const onMud = x < 20 && z > -30;
    return [x, (onMud ? gh(x, z) : F) + 0.225, z, 0, rnd() * Math.PI, 0, 0.85 + rnd() * 0.4];
  }));

  // sandbags: three-bag stacks flanking the barrier approach, channel edge,
  // camp-gate passage and the gate east side
  const bagGeo = new THREE.SphereGeometry(0.3, 8, 6);
  bagGeo.scale(1, 0.55, 0.7);
  const bagSpots = [];
  for (const [sx, sz] of anchor([[24, -56], [83, -43.6], [133, -55], [165, -40]])) {
    for (let i = 0; i < 3; i++) {
      bagSpots.push([sx + (rnd() - 0.5) * 0.12, F + 0.15 + i * 0.21, sz + (rnd() - 0.5) * 0.12, 0, rnd() * Math.PI, 0, 1]);
    }
  }
  batch(bagGeo, mats.canvas, bagSpots);

  // litter: paper and grit scattered off the main lines
  const litterSpots = anchor([
    [4.2, -47.5], [6.1, -48.8], [5.5, -46.9], [24, -53.5], [10, -57], [33, -45],
    [50, -59.5], [76, -43.5], [44, -44], [98, -46.5], [108, -58.5], [126, -44.5], [92, -60],
    [144, -52.5], [160, -57.5], [139, -42], [-3, 11.5], [6.5, 9.5],
  ]);
  batch(new THREE.IcosahedronGeometry(0.06, 0), paperMat, litterSpots.map(([x, z]) => {
    const onMud = z > -30 && x < 20;
    return [x, (onMud ? gh(x, z) : F) + 0.05, z, rnd() * 3, rnd() * 3, rnd() * 3, 0.7 + rnd() * 0.9];
  }));

  // cups: enamel on desks, console tops, tent floors and the pier rail
  const cupSpots = [
    [5.2, 3.99, -48.2], [-4, gh(-4, 8) + 1.0, 8], [96.3, F + 0.05, -43.2], [104.2, F + 0.05, -41.8],
    [134.75, 7.65, -50.8], [134.75, 7.65, -58.2], [1.5, PIER + 0.045, -5.5],
  ];
  batch(new THREE.CylinderGeometry(0.05, 0.045, 0.09, 8), enamelMat,
    cupSpots.filter(([x, , z]) => !blocked(x, z, 0.3, true)).map(([x, y, z]) => [x, y, z, 0, rnd() * Math.PI, 0, 1]));

  // coats: hung on wall hooks, never inside a tent or on a route
  const coatSpots = anchor([[8.7, -47.2, 4.1], [50, -63.35, 3.85], [86.35, -45, 3.85], [133.6, -54, 3.85]]);
  batch(new THREE.CylinderGeometry(0.13, 0.19, 0.62, 7), mats.rubber,
    coatSpots.map(([x, z, y]) => [x, y, z, 0, rnd() * Math.PI, 0.06, 1]));

  // signs: small plaques mounted on verified wall planes
  const signSpots = [
    [9.75, 4.6, -34.42, 0], [5, 4.4, -49.8, 0], [58.5, 4.5, -38.53, Math.PI], [67.5, 4.5, -38.53, Math.PI],
    [86.3, 4.2, -53.5, Math.PI / 2], [133.7, 4.2, -46, -Math.PI / 2],
    [158, 4.8, -67.9, 0], [146, 4.8, -34.05, Math.PI], [104, 4.6, -65.7, 0],
  ];
  batch(new THREE.PlaneGeometry(0.34, 0.22), plaqueMat,
    signSpots.filter(([x, , z]) => !blocked(x, z, 0.3, true)).map(([x, y, z, ry]) => [x, y, z, 0, ry, 0, 1]));

  // mooring rope: coils on pier deck, piling tops and dry bank ground
  const ropeSpots = [
    [-0.8, PIER + 0.05, -3], [2.6, PIER + 0.05, -10.5], [-6.5, 1.09, 2.5], [-8.5, 1.09, 0.8],
    [9.4, gh(9.4, 8.2) + 0.94, 8.2], [-5.5, gh(-5.5, 13.5) + 0.05, 13.5],
    [84.6, F + 0.05, -62.6], [132.6, F + 0.05, -65.6], [167.6, F + 0.05, -35.4],
  ];
  batch(new THREE.TorusGeometry(0.26, 0.05, 6, 12), hempMat, ropeSpots.map(([x, y, z]) => [x, y, z, -Math.PI / 2, 0, 0, 0.8 + rnd() * 0.4]));

  return {
    setTier(tier) {
      const f = TIERS[tier] ?? 1;
      for (const b of batches) b.mesh.count = Math.max(1, Math.round(b.base * f));
    },
  };
}
