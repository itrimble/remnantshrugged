// shore_works.js — Extra 22: ground the floating Mudflat service pier and the
// causeway ramp / sluice platform, and dress the bare eastern perimeter and
// shoreline. Split out of world.js and props.js so every touched file stays
// under the 600-line cap. Build-time only: zero per-frame allocations, zero
// new PointLights (sconces are emissive meshes + atmo.halo sprites).
// Repeated boxes/pilings are batched into shared-material InstancedMeshes
// (unit geometry scaled per instance) to keep the mudflat draw-call count low.
import * as THREE from 'three';
import { groundHeight } from './world.js';
import { makeLOD, rbox, drum } from './lod.js';
import { crateStack } from './real_props.js';

const gh = groundHeight;
const _v = new THREE.Vector3();
const _Z = new THREE.Vector3(0, 0, 1);

// Matrix for a unit-length +Z strut (0.09 section) spanning two points.
function setStrut(d, ax, ay, az, bx, by, bz) {
  d.position.set((ax + bx) / 2, (ay + by) / 2, (az + bz) / 2);
  _v.set(bx - ax, by - ay, bz - az);
  const L = _v.length();
  d.quaternion.setFromUnitVectors(_Z, _v.divideScalar(L));
  d.scale.set(0.09, 0.09, L);
  d.updateMatrix();
  return d.matrix;
}

// Instance matrix for a scaled unit box at a build-time point.
function setBox(d, x, y, z, w, h, dp) {
  d.position.set(x, y, z);
  d.rotation.set(0, 0, 0);
  d.scale.set(w, h, dp);
  d.updateMatrix();
  return d.matrix;
}

export function groundPier(world) {
  const d = world._dummy;
  const timber = world._mat({ map: world.tex.timber, roughness: 0.95, color: 0x8a8177 });
  const bentZ = [-2.15, -5.35, -8.65, -11.85];
  // 8 weathered pilings in 4 bents: buried to y -0.55, tucked into the deck
  // underside (top 0.67), with compact collider proxies
  const pil = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.16, 0.19, 1.22, 10), timber, 8);
  let pi = 0;
  for (const px of [-0.82, 2.82]) {
    for (const pz of bentZ) {
      pil.setMatrixAt(pi, setBox(d, px, 0.06, pz, 1, 1, 1));
      const proxy = new THREE.Mesh(new THREE.BoxGeometry(0.36, 1.22, 0.36));
      proxy.position.set(px, 0.06, pz);
      proxy.userData.surface = 'timber'; world.colliders.push(proxy);
      pi++;
    }
  }
  pil.castShadow = true;
  world.scene.add(pil);
  // batched pile-cap bearers + edge stringers + diagonal cross-bracing in
  // one timber InstancedMesh (no shadow pass: they sit under the deck)
  const braces = [];
  for (const bz of [-2.15, -11.85]) {
    braces.push([-0.82, -0.42, bz, 2.82, 0.42, bz], [2.82, -0.42, bz, -0.82, 0.42, bz]);
  }
  for (const px of [-0.82, 2.82]) {
    for (let i = 0; i < bentZ.length - 1; i++) {
      const z0 = bentZ[i], z1 = bentZ[i + 1];
      if (i % 2) braces.push([px, -0.42, z0, px, 0.42, z1]);
      else braces.push([px, 0.42, z0, px, -0.42, z1]);
    }
  }
  const beams = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), timber, 6 + braces.length);
  let bi = 0;
  for (const pz of bentZ) beams.setMatrixAt(bi++, setBox(d, 1, 0.58, pz, 4.0, 0.18, 0.24));
  for (const px of [-0.82, 2.82]) beams.setMatrixAt(bi++, setBox(d, px, 0.6, -7, 0.18, 0.16, 10.2));
  for (const b of braces) beams.setMatrixAt(bi++, setStrut(d, ...b));
  world.scene.add(beams);
  d.scale.set(1, 1, 1); d.rotation.set(0, 0, 0);
  // solid concrete wedge strictly beneath the sloped access ramp (same
  // transform as the ramp group): fills the floating gap under the slope
  // without touching the top surface or the z -7 gantry crouch clearance
  const wedge = new THREE.Group();
  wedge.position.set(1, 0.369, -0.475);
  wedge.rotation.x = 0.3605;
  world.scene.add(wedge);
  const wedgeMesh = world._mesh(new THREE.BoxGeometry(2.36, 1.5, 2.73), world._seawallMat(), 0, -0.845, 0, { parent: wedge });
  wedgeMesh.userData.noShadow = true;
  world._proxy(new THREE.BoxGeometry(2.36, 1.5, 2.73), wedgeMesh);
}

export function groundCauseway(world, rampG) {
  const d = world._dummy;
  const concrete = world._seawallMat();
  const topY = (z) => 0.138 + ((-3.5 - z) / 24.5) * 3.062;
  const botY = (z) => topY(z) - 0.504;
  // two longitudinal concrete bridge girders tucked under the sloped slab,
  // instanced in the ramp group's tilted frame
  const gird = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), concrete, 2);
  let gi = 0;
  for (const gx of [-2.0, 2.0]) gird.setMatrixAt(gi++, setBox(d, gx, -0.36, 0, 0.42, 0.34, 24.4));
  rampG.add(gird);
  // five grounded concrete pier bents: paired columns from y -0.60 up into
  // the cap, waterline plinth footings (tops 0.275, just above WATER_LEVEL
  // 0.16), tie-beams on the taller bents, collider proxies per column
  const cols = new THREE.InstancedMesh(new THREE.BoxGeometry(0.62, 1, 0.62), concrete, 10);
  const trim = [];
  let ci = 0;
  for (const z of [-9.0, -13.5, -18.0, -22.5, -27.0]) {
    const by = botY(z);
    trim.push([12, by - 0.12, z, 5.6, 0.34, 0.55]);
    const capBot = by - 0.29;
    const h = capBot + 0.7;
    for (const cx of [10.0, 14.0]) {
      cols.setMatrixAt(ci, setBox(d, cx, -0.60 + h / 2, z, 1, h, 1));
      const proxy = new THREE.Mesh(new THREE.BoxGeometry(0.62, h, 0.62));
      proxy.position.set(cx, -0.60 + h / 2, z);
      proxy.userData.surface = 'timber'; world.colliders.push(proxy);
      trim.push([cx, 0.05, z, 0.92, 0.45, 0.92]);
      ci++;
    }
    if (z <= -18.0) trim.push([12, (capBot - 0.5) / 2, z, 3.6, 0.24, 0.34]);
  }
  cols.castShadow = true;
  world.scene.add(cols);
  // cap beams, footings, tie-beams + the abutment skirt, corbel collar and
  // buttress ribs, all batched into one concrete InstancedMesh (no shadow
  // pass: trim sits in the ramp/abutment shadow)
  trim.push([12, -0.05, -31.45, 9.2, 0.65, 7.2]);
  trim.push([12, 2.52, -31.5, 9.05, 0.22, 7.05]);
  for (const rz of [-30.0, -33.0]) {
    trim.push([7.52, 1.0, rz, 0.34, 3.1, 0.55]);
    trim.push([16.48, 1.0, rz, 0.34, 3.1, 0.55]);
  }
  for (const rx of [8.3, 15.7]) trim.push([rx, 1.0, -28.0, 0.55, 3.1, 0.34]);
  const boxes = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), concrete, trim.length);
  trim.forEach((t, i) => boxes.setMatrixAt(i, setBox(d, ...t)));
  world.scene.add(boxes);
  d.scale.set(1, 1, 1); d.rotation.set(0, 0, 0);
  // solid abutment core under the raised top sluice platform: top capped at
  // y 2.6 and front face inset to z -28.08 so it never sits coplanar with
  // the platform front face (no z-fighting), flush against the Saltgate wall
  world._collide(world._mesh(new THREE.BoxGeometry(8.8, 3.15, 6.8), concrete, 12, 1.025, -31.48, { cast: true, receive: true }));
}

export function dressEastShore(world) {
  const d = world._dummy;
  const seaRib = world._mat({ map: world.tex.seawall, roughnessMap: world.tex.seawallRough, color: 0xb8c2cc, roughness: 0.92, metalness: 0.06 });
  const darkMat = world._mat({ color: 0x22262c, roughness: 0.6, metalness: 0.5 });
  const timber = world._mat({ map: world.tex.timber, roughness: 0.95, color: 0x8a8177 });
  const timberDark = world._mat({ map: world.tex.timber, roughness: 0.95, color: 0x6b6459 });

  // ---- eastern perimeter seawall (inner face x = 32.0): ribs, coping and
  // toe plinth batched into one seaRib mesh (inside the wall's own shadow)
  const wall = [];
  for (let i = 0; i < 14; i++) wall.push([31.68, 2.65, -32 + i * 4, 0.75, 5.8, 0.85]);
  wall.push([31.9, 5.55, -6, 1.35, 0.34, 58]);
  wall.push([31.55, 0.05, -6, 1.1, 0.75, 58]);
  const ribMesh = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), seaRib, wall.length);
  wall.forEach((t, i) => ribMesh.setMatrixAt(i, setBox(d, ...t)));
  world.scene.add(ribMesh);
  // belt rub-rail + sconce backs/hoods in one darkMat mesh; the three glows
  // in one emissive mesh (noAO); sconces stay halo sprites, zero PointLights
  const dark = [[31.86, 2.35, -6, 0.32, 0.24, 58]];
  const scGlow = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1),
    new THREE.MeshBasicMaterial({ color: new THREE.Color(0xffb066).multiplyScalar(1.15) }), 3);
  scGlow.userData.noAO = true;
  let si = 0;
  for (const sz of [-22, -6, 10]) {
    dark.push([31.97, 3.8, sz, 0.08, 0.46, 0.5]);
    dark.push([31.9, 3.92, sz, 0.24, 0.14, 0.5]);
    scGlow.setMatrixAt(si++, setBox(d, 31.86, 3.8, sz, 0.05, 0.05, 0.4));
    world.atmo.halo(31.8, 3.8, sz, 0xffb066, 1.2, 0.18);
  }
  const darkMesh = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), darkMat, dark.length);
  dark.forEach((t, i) => darkMesh.setMatrixAt(i, setBox(d, ...t)));
  world.scene.add(darkMesh, scGlow);

  // ---- weathered dock pilings, all east of x 16.5 ----
  // broken old jetty line in the eastern shallows + fender row at the toe
  const pilSpots = [];
  const pilTops = [];
  for (const jx of [19.0, 22.0]) {
    for (let k = 0; k < 7; k++) {
      if ((jx === 19.0 && k === 3) || (jx === 22.0 && k === 5)) continue;
      pilSpots.push([jx, -18 + k * 3]);
    }
  }
  for (let k = 0; k < 7; k++) pilSpots.push([30.3, -28 + k * 6]);
  const dockPil = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.13, 0.17, 1, 9), timberDark, pilSpots.length);
  pilSpots.forEach(([px, pz], i) => {
    const top = gh(px, pz) + 0.55 + ((i * 7919) % 9) * 0.07;
    pilTops[i] = top;
    const h = top + 0.55;
    d.position.set(px, (-0.55 + top) / 2, pz);
    d.rotation.set((((i * 15485863) % 5) - 2) * 0.01, 0, (((i * 104729) % 7) - 3) * 0.01);
    d.scale.set(1, h, 1);
    d.updateMatrix();
    dockPil.setMatrixAt(i, d.matrix);
    const proxy = new THREE.Mesh(new THREE.BoxGeometry(0.38, h, 0.38));
    proxy.position.set(px, (-0.55 + top) / 2, pz);
    proxy.userData.surface = 'timber'; world.colliders.push(proxy);
  });
  world.scene.add(dockPil);
  d.scale.set(1, 1, 1); d.rotation.set(0, 0, 0);
  // weathered tie-rails: strictly between surviving piling centers (z -15..-12
  // on both rows + a cross-rail at z -12), with Y strictly below the lowest
  // connected piling top so nothing floats over a short piling
  const railTop = (x, z) => pilTops[pilSpots.findIndex(([px, pz]) => px === x && pz === z)];
  const railY = Math.min(railTop(19, -15), railTop(19, -12), railTop(22, -15), railTop(22, -12)) - 0.15;
  const rails = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), timberDark, 3);
  rails.setMatrixAt(0, setBox(d, 19.0, railY, -13.5, 0.12, 0.14, 3.0));
  rails.setMatrixAt(1, setBox(d, 22.0, railY, -13.5, 0.12, 0.14, 3.0));
  rails.setMatrixAt(2, setBox(d, 20.5, railY, -12, 3.0, 0.12, 0.12));
  world.scene.add(rails);

  // ---- grounded foreground-right shore prop cluster ----
  // 3-piling mooring dolphin with dark iron collar bands: pilings cast,
  // collars and collider proxies do not
  const dolPil = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.14, 0.18, 1, 10), timber, 3);
  const dolCol = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.165, 0.165, 0.12, 10), darkMat, 3);
  [[10.6, 5.7, 1.05], [11.6, 5.7, 1.45], [11.1, 6.8, 1.2]].forEach(([px, pz, top], i) => {
    const h = top + 0.55;
    dolPil.setMatrixAt(i, setBox(d, px, (-0.55 + top) / 2, pz, 1, h, 1));
    dolCol.setMatrixAt(i, setBox(d, px, top - 0.3, pz, 1, 1, 1));
    const proxy = new THREE.Mesh(new THREE.BoxGeometry(0.34, h, 0.34));
    proxy.position.set(px, (-0.55 + top) / 2, pz);
    proxy.userData.surface = 'timber'; world.colliders.push(proxy);
  });
  dolPil.castShadow = true;
  world.scene.add(dolPil, dolCol);
  // two grounded weathered crates + rusted maintenance drum
  const crateMat = world._mat({ map: world.tex.timber, roughness: 0.95 });
  const g1 = gh(9.4, 8.2);
  const c1 = makeLOD(crateStack(0.9) || new THREE.Mesh(rbox(0.9, 0.9, 0.9, 0.055, 1), crateMat),
    new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.9, 0.9), crateMat), 45);
  c1.position.set(9.4, g1 + 0.45, 8.2);
  c1.rotation.y = 0.3;
  world.scene.add(c1);
  world._proxy(new THREE.BoxGeometry(0.9, 0.9, 0.9), c1);
  const g2 = gh(10.45, 8.65);
  const c2 = makeLOD(crateStack(0.7) || new THREE.Mesh(rbox(0.7, 0.7, 0.7, 0.05, 1), crateMat),
    new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.7, 0.7), crateMat), 45);
  c2.position.set(10.45, g2 + 0.35, 8.65);
  c2.rotation.y = -0.5;
  world.scene.add(c2);
  world._proxy(new THREE.BoxGeometry(0.7, 0.7, 0.7), c2);
  const g3 = gh(12.0, 6.3);
  const dr = drum(0.3, 0.9, world.mats.rust, 18);
  dr.position.set(12.0, g3 + 0.45, 6.3);
  world.scene.add(dr);
  world._proxy(new THREE.BoxGeometry(0.62, 0.9, 0.62), dr);
}
