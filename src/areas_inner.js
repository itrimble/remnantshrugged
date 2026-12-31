// Areas 4-5: the Pilgrim Camp in the turbine hall (ribs, drums, votive racks,
// tarps, Brother Oake's dais) and the Gate-Control Hall (hull vaults, arcing
// conduits, slit windows, the server-part shrine with the Tally Final Ledger,
// and the observation balcony). Lower and upper routes match areas_outer.
import * as THREE from 'three';
import { wallSegments, ramp, frameRamp, frameLedge, addOpenRail, flushColumns, flushPosts } from './geom.js';
import { dressCamp, dressGate } from './props.js';
import { drum as drumLOD } from './lod.js';
import { buildCampTents } from './camp_tents.js';
import { setLayerTree } from './post.js';

const DECK = 3.2;

export function buildCamp(world) {
  const t = world.tex;
  const concrete = world._mat({ map: t.panel, roughness: 0.88, metalness: 0.05, color: 0xd2c2a8 });
  const floorMat = world._mat({ map: t.floor, roughness: 0.7, metalness: 0.08, color: 0xd2c2a8 });
  const ceilMat = world._mat({ map: t.ceil, roughness: 0.9, metalness: 0.05, color: 0xa8b8ca });
  const steel = world._mat({ map: t.girder, roughness: 0.65, metalness: 0.55 });
  const timber = world._mat({ map: t.timber, roughness: 0.95 });

  // --- floor: seven segments around the sluice-stair gap (x 88..94, z -57..-55.5,
  // open above the sluice ramp) and the cable-trench gap (x 128..132, z -60.75..-59.25)
  const floors = [
    [48, 0.6, 19.5, 110, 2.9, -45.75],
    [48, 0.6, 2.25, 110, 2.9, -58.125],
    [48, 0.6, 5.25, 110, 2.9, -63.375],
    [42, 0.6, 1.5, 107, 2.9, -60],
    [2, 0.6, 1.5, 133, 2.9, -60],
    [2, 0.6, 1.5, 87, 2.9, -56.25],
    [40, 0.6, 1.5, 114, 2.9, -56.25],
  ];
  for (const [w, h, d, x, y, z] of floors) {
    const m = world._mesh(new THREE.BoxGeometry(w, h, d), floorMat, x, y, z, { receive: true });
    world._collide(m);
  }

  // --- lower sluice room under the west floor + stairs up through the gap
  world._collide(world._mesh(new THREE.BoxGeometry(8, 0.4, 3.5), concrete, 90, 0.8, -56.25));
  world._collide(world._mesh(new THREE.BoxGeometry(8, 1.6, 0.3), concrete, 90, 1.8, -58.15));
  world._collide(world._mesh(new THREE.BoxGeometry(8, 1.6, 0.3), concrete, 90, 1.8, -54.35));
  // ramp up from the sluice room to the deck gap (0.55 m steps blocked the capsule)
  ramp(world, 88, 1.0, -56.25, 94, DECK, -56.25, 1.4, concrete);
  world._collide(world._mesh(new THREE.BoxGeometry(2.5, 1.6, 0.3), concrete, 93.25, 1.8, -57.15));
  world._collide(world._mesh(new THREE.BoxGeometry(2.5, 1.6, 0.3), concrete, 93.25, 1.8, -55.35));
  world._collide(world._mesh(new THREE.BoxGeometry(0.3, 1.6, 1.7), concrete, 94.3, 1.8, -56.25));

  // --- cable trench to the gate: floor y 1.4 under the north floor, crouch
  // height, running x 128..138 through the gate wall's opening
  world._collide(world._mesh(new THREE.BoxGeometry(10, 0.4, 1.5), concrete, 133, 1.2, -60));
  for (const wz of [-60.85, -59.15]) {
    world._collide(world._mesh(new THREE.BoxGeometry(11, 1.15, 0.3), concrete, 132.5, 1.975, wz));
  }
  // ramp down from the deck gap (0.45 m steps blocked the capsule)
  ramp(world, 128, DECK, -60, 132, 1.4, -60, 1.4, concrete);

  // --- walls: west (from pump), east (to gate), north, south; vault at 14.5
  wallSegments(world, 'x', 86, -66, -36, 0, 14.5, [
    { from: -57.2, to: -55.6, y0: 1.0, y1: 2.15 },
    { from: -52.3, to: -49.7, y0: DECK, y1: 5.8 },
    { from: -43.8, to: -42.2, y0: 6.6, y1: 7.8 },
  ], concrete);
  world._collide(world._mesh(new THREE.BoxGeometry(49, 14.5, 0.5), concrete, 110, 7.25, -66.25));
  world._collide(world._mesh(new THREE.BoxGeometry(49, 14.5, 0.5), concrete, 110, 7.25, -35.75));
  world._collide(world._mesh(new THREE.BoxGeometry(49, 0.5, 31), ceilMat, 110, 14.75, -51));
  // transverse ribbed vaults: wall piers, crown beams and purlins read as a
  // turbine hall from the west entrance instead of a flat ceiling slab
  const d = world._dummy;
  const vaultX = [92, 98, 104, 110, 116, 122, 128];
  const pier = new THREE.InstancedMesh(new THREE.BoxGeometry(0.7, 10.6, 0.8), steel, vaultX.length * 2);
  let vi = 0;
  for (const vx of vaultX) {
    for (const vz of [-65.5, -36.5]) {
      d.position.set(vx, 8.5, vz); d.rotation.set(0, 0, 0); d.updateMatrix();
      pier.setMatrixAt(vi++, d.matrix);
    }
  }
  world.scene.add(pier);
  const crown = new THREE.InstancedMesh(new THREE.BoxGeometry(0.7, 0.8, 29.8), steel, vaultX.length);
  vaultX.forEach((vx, i) => {
    d.position.set(vx, 13.6, -51); d.rotation.set(0, 0, 0); d.updateMatrix();
    crown.setMatrixAt(i, d.matrix);
  });
  world.scene.add(crown);
  for (const pz of [-60, -51, -42]) {
    world._mesh(new THREE.BoxGeometry(40, 0.4, 0.4), steel, 110, 13.9, pz);
  }

  // --- two silent turbine drums, detailed so they read from the entrance
  const ringMat = world._mat({ map: t.girder, roughness: 0.5, metalness: 0.7, color: 0x8a96a4 });
  const lampMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(0xffb040).multiplyScalar(2.2) });
  for (const dx of [99, 121]) {
    const drum = drumLOD(3.2, 8.4, steel, 30);
    drum.position.set(dx, 7.4, -59.5); world.scene.add(drum);
    world._proxy(new THREE.CylinderGeometry(3.2, 3.2, 8.4, 14), drum);
    world._mesh(new THREE.CylinderGeometry(3.5, 3.5, 0.5, 14), concrete, dx, 3.45, -59.5);
    for (const ry of [4.6, 7.4, 10.2]) {
      world._mesh(new THREE.TorusGeometry(3.25, 0.16, 8, 18), ringMat, dx, ry, -59.5).rotation.x = Math.PI / 2;
    }
    for (let k = 0; k < 8; k++) {
      const a = (k / 8) * Math.PI * 2;
      world._mesh(new THREE.BoxGeometry(0.16, 8.0, 0.16), ringMat, dx + Math.cos(a) * 3.2, 7.4, -59.5 + Math.sin(a) * 3.2);
    }
    const man = new THREE.QuadraticBezierCurve3(
      new THREE.Vector3(dx, 11.4, -59.5), new THREE.Vector3(dx, 13.4, -62.5), new THREE.Vector3(dx, 13.9, -66.0));
    world.scene.add(new THREE.Mesh(new THREE.TubeGeometry(man, 8, 0.34, 8), ringMat));
    world._mesh(new THREE.SphereGeometry(0.1, 8, 6), lampMat, dx - 2.1, 6.4, -57.0);
    world._mesh(new THREE.BoxGeometry(0.12, 0.12, 0.45), ringMat, dx - 2.09, 6.4, -57.01).rotation.y = -0.7;
    world.atmo.halo(dx - 2.1, 6.4, -57.0, 0xffb040, 1.3, 0.3);
  }
  // rotor bridge tying the two drums together overhead
  world._mesh(new THREE.CylinderGeometry(0.5, 0.5, 22, 10), ringMat, 110, 11.6, -59.5).rotation.z = Math.PI / 2;

  // --- votive racks along the south wall, crate shrines, tarps
  const votGeo = new THREE.SphereGeometry(0.09, 8, 6);
  const votMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(0xffa040).multiplyScalar(2.2) });
  const vot = new THREE.InstancedMesh(votGeo, votMat, 14);
  const southWax = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.045, 0.055, 0.14, 6),
    world._mat({ color: 0xd8d2c0, roughness: 0.6 }), 14);
  for (let i = 0; i < 14; i++) {
    d.rotation.set(0, 0, 0);
    d.position.set(92 + i * 2.9, 4.25, -37.1);
    d.updateMatrix();
    vot.setMatrixAt(i, d.matrix);
    d.position.set(92 + i * 2.9, 4.18, -37.1);
    d.updateMatrix();
    southWax.setMatrixAt(i, d.matrix);
    if (i % 7 === 0) world.atmo.halo(92 + i * 2.9, 4.25, -37.1, 0xffa040, 1.4, 0.3);
  }
  vot.layers.set(2);
  world.scene.add(vot, southWax);
  world._mesh(new THREE.BoxGeometry(40, 0.12, 0.3), steel, 112, 4.05, -37.1);
  const rackLeg = new THREE.InstancedMesh(new THREE.BoxGeometry(0.08, 0.85, 0.08), steel, 8);
  for (let i = 0; i < 8; i++) {
    d.position.set(93 + i * 5, 3.62, -37.1);
    d.rotation.set(0, 0, 0);
    d.updateMatrix();
    rackLeg.setMatrixAt(i, d.matrix);
  }
  world.scene.add(rackLeg);
  for (const [sx, sz] of [[116, -44], [104, -58], [126, -47]]) {
    const c1 = world._mesh(new THREE.BoxGeometry(1, 1, 1), timber, sx, DECK + 0.5, sz);
    const c2 = world._mesh(new THREE.BoxGeometry(0.8, 0.8, 0.8), timber, sx + 0.1, DECK + 1.4, sz - 0.1);
    world._collide(c1); world._collide(c2);
    const sv = world._mesh(votGeo, votMat, sx, DECK + 1.95, sz);
    sv.layers.set(2);
  }
  // Extra 24: enclosed, furnished A-frame tents (camp_tents.js)
  buildCampTents(world);

  // --- Brother Oake's dais (he stands here as a live NPC): cable-tray halo, candle ring
  const dais = world._mesh(new THREE.CylinderGeometry(2.2, 2.6, 0.5, 12), concrete, 110, 3.45, -51);
  world._collide(dais);
  const haloGeo = new THREE.BoxGeometry(0.4, 0.16, 0.16);
  const haloMat = world._mat({ map: t.sheet, roughness: 0.6, metalness: 0.6, emissive: 0x5e1a42, emissiveIntensity: 0.8 });
  const halo = new THREE.InstancedMesh(haloGeo, haloMat, 14);
  for (let i = 0; i < 14; i++) {
    const a = (i / 14) * Math.PI * 2;
    d.position.set(Math.cos(a) * 1.05, Math.sin(a) * 1.05, 0);
    d.rotation.set(0, 0, a + Math.PI / 2);
    d.updateMatrix();
    halo.setMatrixAt(i, d.matrix);
  }
  halo.position.set(111.0, 6.2, -51);
  halo.rotation.y = Math.PI / 2;
  world.scene.add(halo);
  const ring = new THREE.InstancedMesh(votGeo, votMat, 8);
  const waxCyl = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.045, 0.055, 0.62, 6),
    world._mat({ color: 0xd8d2c0, roughness: 0.6 }), 8);
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    d.position.set(110 + Math.cos(a) * 2.9, 3.85, -51 + Math.sin(a) * 2.9);
    d.rotation.set(0, 0, 0);
    d.updateMatrix();
    ring.setMatrixAt(i, d.matrix);
    d.position.y = 3.51;
    d.updateMatrix();
    waxCyl.setMatrixAt(i, d.matrix);
  }
  ring.layers.set(2);
  world.scene.add(ring, waxCyl);

  // --- upper catwalk to the gate service door, ramp up from the floor.
  // Extra 19: framed like the Causeway ramp; the west duct exit gets an upper
  // landing plus a stepped ledge so stealth drops take zero fall damage.
  const grateMat = world._mat({ map: t.grate, roughness: 0.8, metalness: 0.5 });
  const rampSteel = world._mat({ color: 0x262d36, roughness: 0.56, metalness: 0.62 });
  const campPosts = [], campCols = [];
  world._collide(world._mesh(new THREE.BoxGeometry(12, 0.2, 1.6), grateMat, 128, 6.6, -40));
  frameRamp(world, ramp(world, 113, DECK, -40, 122, 6.7, -40, 1.5, grateMat),
    113, DECK, -40, 122, 6.7, -40, 1.5, { mat: rampSteel, bents: [0.45, 0.85], posts: campPosts, columns: campCols });
  frameLedge(world, 122.0, 134.0, -40, 6.7, rampSteel, {
    railN: [122.0, 133.8], railS: [122.0, 133.8], posts: campPosts, columns: campCols, colZ: 0.75,
    colX: [{ x: 122.3, beamY: 6.45 }, { x: 125.6, beamY: 6.45 }, { x: 129.6, beamY: 6.45 }, { x: 133.4, beamY: 6.45 }] });
  world._collide(world._mesh(new THREE.BoxGeometry(2.6, 0.2, 1.6), grateMat, 87.5, 6.5, -43));
  frameLedge(world, 86.2, 88.8, -43, 6.6, rampSteel, {
    railN: [86.2, 88.8], railS: [86.2, 88.8], posts: campPosts, columns: campCols,
    colX: [{ x: 86.45, beamY: 6.35 }, { x: 88.65, beamY: 6.35 }],
    beams: [{ x: 88.65, y: 4.65 }] });
  world._collide(world._mesh(new THREE.BoxGeometry(2.4, 0.2, 1.6), grateMat, 90.0, 4.8, -43));
  frameLedge(world, 88.8, 91.2, -43, 4.9, rampSteel, {
    railS: [88.8, 91.2], posts: campPosts, columns: campCols,
    colX: [{ x: 91.05, topY: 4.7, beamY: 4.65 }] });
  flushColumns(world, campCols, rampSteel, DECK);
  flushPosts(world, campPosts, rampSteel);

  // two freestanding tiered votive candle racks flanking the approach to Oake
  const waxMat = world._mat({ color: 0xd8d2c0, roughness: 0.6 });
  const flameGeo = new THREE.SphereGeometry(0.06, 8, 6);
  const flameMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(0xffa040).multiplyScalar(2.2) });
  for (const [rx, rz] of [[100, -47.5], [100, -54.5]]) {
    for (const lx of [-0.2, 0.2]) for (const lz of [-0.42, 0.42]) {
      world._mesh(new THREE.BoxGeometry(0.06, 1.1, 0.06), steel, rx + lx, 3.75, rz + lz);
    }
    for (const [ty, tw, nc] of [[3.5, 1.0, 3], [3.8, 0.9, 2], [4.1, 0.84, 1]]) {
      world._mesh(new THREE.BoxGeometry(0.46, 0.05, tw), steel, rx, ty, rz);
      for (let c = 0; c < nc; c++) {
        const cz = rz + (c - (nc - 1) / 2) * 0.3;
        world._mesh(new THREE.CylinderGeometry(0.04, 0.045, 0.16, 6), waxMat, rx, ty + 0.1, cz);
        world._mesh(flameGeo, flameMat, rx, ty + 0.22, cz).layers.set(2);
      }
    }
    world.atmo.halo(rx, 4.0, rz, 0xffa040, 1.4, 0.3);
  }

  world.lightDefs.push(
    { x: 96, y: 10.5, z: -45, color: 0xffa050, intensity: 16, distance: 34, area: 'camp' },
    { x: 112, y: 11.0, z: -55, color: 0xffa858, intensity: 16, distance: 34, area: 'camp' },
    { x: 124, y: 9.0, z: -48, color: 0xffa04c, intensity: 15, distance: 30, area: 'camp' },
    { x: 99, y: 7.8, z: -52.5, color: 0x8cb4e6, intensity: 5.5, distance: 22, area: 'camp' },
    // Extra 13: tent lights lowered under the ridge (y ~3.8) and pushed toward
    // the open mouths so they wash floors, mats and pilgrims; R2 steps tent 1
    // further out (6.5 / 22 m) to clear the s=+1 liner entirely.
    { x: 95.0, y: 3.75, z: -45.4, color: 0xffa040, intensity: 6.5, distance: 22, area: 'camp' },
    { x: 104.2, y: 3.8, z: -43.1, color: 0xffb066, intensity: 7.5, distance: 22, area: 'camp' },
    { x: 108.5, y: 5.4, z: -51, color: 0xffaa4c, intensity: 20, distance: 24, area: 'camp' },
    { x: 111.0, y: 6.4, z: -51, color: 0xff6ab0, intensity: 12, distance: 18, area: 'camp' },
  );
  dressCamp(world);
}

export function buildGate(world) {
  const t = world.tex;
  const concrete = world._mat({ map: t.panel, roughness: 0.88, metalness: 0.05, color: 0xb8c8da });
  const floorMat = world._mat({ map: t.floor, roughness: 0.7, metalness: 0.08, color: 0xb8c8da });
  const ceilMat = world._mat({ map: t.ceil, roughness: 0.9, metalness: 0.05, color: 0xa8b8ca });
  const steel = world._mat({ map: t.girder, roughness: 0.6, metalness: 0.6 });

  // --- floor: three segments around the trench gap (x 134..138, z -60.75..-59.25)
  const floors = [
    [44, 0.6, 25.25, 156, 2.9, -46.625],
    [44, 0.6, 7.25, 156, 2.9, -64.375],
    [40, 0.6, 1.5, 158, 2.9, -60],
  ];
  for (const [w, h, d, x, y, z] of floors) {
    const m = world._mesh(new THREE.BoxGeometry(w, h, d), floorMat, x, y, z, { receive: true });
    world._collide(m);
  }
  // ramp up from the trench floor to the deck gap (0.45 m steps blocked the capsule)
  ramp(world, 134.4, 1.4, -60, 138, DECK, -60, 1.4, concrete);

  // --- walls: west (blast door, trench, balcony door), east slit windows
  wallSegments(world, 'x', 134, -68, -34, 0, 18, [
    { from: -60.75, to: -59.25, y0: 1.4, y1: 2.55 },
    { from: -52.3, to: -49.7, y0: DECK, y1: 5.8 },
    { from: -40.8, to: -39.2, y0: 6.7, y1: 7.9 },
  ], concrete);
  wallSegments(world, 'x', 178, -68, -34, 0, 18, [
    { from: -58, to: -57.2, y0: 6, y1: 12 },
    { from: -50, to: -49.2, y0: 6, y1: 12 },
    { from: -42, to: -41.2, y0: 6, y1: 12 },
  ], concrete);
  world._collide(world._mesh(new THREE.BoxGeometry(44.5, 18, 0.5), concrete, 156, 9, -68.25));
  world._collide(world._mesh(new THREE.BoxGeometry(44.5, 18, 0.5), concrete, 156, 9, -33.75));
  world._collide(world._mesh(new THREE.BoxGeometry(45, 0.5, 35), ceilMat, 156, 18.25, -51));
  // Extra 15: vertical night-harbour horizon vista behind the slits (was a flat
  // orange plane); noAO/noShadow so GTAO and shadows never darken it.
  const slitMat = new THREE.MeshBasicMaterial({ map: t.slitSky, fog: false });
  for (const gz of [-57.6, -49.6, -41.6]) {
    const p = world._mesh(new THREE.PlaneGeometry(1.6, 7), slitMat, 178.4, 9, gz, { });
    p.rotation.y = -Math.PI / 2;
    p.userData.noAO = true;
    p.userData.noShadow = true;
  }
  // S2: Gate Three — heavy shutters ride behind the slits (raised y 15.2,
  // shut y 9.0, slid by story_world) and a status bar reads amber/green
  const shutMat = world._mat({ map: t.sheet, roughness: 0.5, metalness: 0.75, color: 0x9aa4b2 });
  world._g3Shutters = [];
  for (const gz of [-57.6, -49.6, -41.6]) {
    world._g3Shutters.push(world._mesh(new THREE.BoxGeometry(0.3, 6.4, 1.75), shutMat, 178.15, 15.2, gz));
  }
  world._g3LampMat = new THREE.MeshBasicMaterial({ color: 0xffb054 });
  world._mesh(new THREE.BoxGeometry(0.14, 0.6, 0.14), world._g3LampMat, 177.7, 4.4, -51).layers.set(2);
  // soaring transverse machine-hull vaults: wall pilasters, cross-vault ribs
  // and cold-blue emissive accents read as cathedral scale from the entrance
  const d = world._dummy;
  const vaultX = [141, 146, 151, 156, 161, 166, 171, 176];
  const pil = new THREE.InstancedMesh(new THREE.BoxGeometry(0.9, 14.2, 0.9), steel, vaultX.length * 2);
  let pi = 0;
  for (const vx of vaultX) {
    for (const vz of [-67.4, -34.6]) {
      d.position.set(vx, 10.3, vz); d.rotation.set(0, 0, 0); d.updateMatrix();
      pil.setMatrixAt(pi++, d.matrix);
    }
  }
  world.scene.add(pil);
  const channelMat = world._mat({ color: 0x1e242c, roughness: 0.58, metalness: 0.65 });
  // Extra 15: recessed dark-steel surrounds + mullions framing the three east
  // slits. Everything stays at x <= 177.96, clear of the Gate Three shutters
  // (x 178.00..178.30) sliding behind them; non-colliding.
  const jamb = new THREE.InstancedMesh(new THREE.BoxGeometry(0.28, 6.24, 0.14), channelMat, 6);
  const head = new THREE.InstancedMesh(new THREE.BoxGeometry(0.32, 0.22, 1.14), channelMat, 6);
  const mull = new THREE.InstancedMesh(new THREE.BoxGeometry(0.06, 6.0, 0.055), channelMat, 3);
  const trans = new THREE.InstancedMesh(new THREE.BoxGeometry(0.05, 0.055, 0.82), channelMat, 9);
  let ji = 0, hi = 0, mi = 0, ti = 0;
  for (const gz of [-57.6, -49.6, -41.6]) {
    for (const s of [-0.45, 0.45]) {
      d.position.set(177.82, 9.0, gz + s); d.rotation.set(0, 0, 0); d.updateMatrix();
      jamb.setMatrixAt(ji++, d.matrix);
    }
    for (const sy of [12.11, 5.89]) {
      d.position.set(177.80, sy, gz); d.updateMatrix();
      head.setMatrixAt(hi++, d.matrix);
    }
    d.position.set(177.92, 9.0, gz); d.updateMatrix();
    mull.setMatrixAt(mi++, d.matrix);
    for (const ty of [7.5, 9.0, 10.5]) {
      d.position.set(177.92, ty, gz); d.updateMatrix();
      trans.setMatrixAt(ti++, d.matrix);
    }
  }
  world.scene.add(jamb, head, mull, trans);
  const rib = new THREE.InstancedMesh(new THREE.BoxGeometry(0.9, 0.9, 33.6), steel, vaultX.length);
  const chan = new THREE.InstancedMesh(new THREE.BoxGeometry(0.28, 0.06, 33.6), channelMat, vaultX.length);
  const lip = new THREE.InstancedMesh(new THREE.BoxGeometry(0.05, 0.22, 33.6), channelMat, vaultX.length * 2);
  const accent = new THREE.InstancedMesh(new THREE.BoxGeometry(0.08, 0.06, 33.4),
    new THREE.MeshBasicMaterial({ color: new THREE.Color(0x6fa8e8).multiplyScalar(1.05) }), vaultX.length);
  let li = 0;
  vaultX.forEach((vx, i) => {
    d.position.set(vx, 17.4, -51); d.rotation.set(0, 0, 0); d.updateMatrix();
    rib.setMatrixAt(i, d.matrix);
    d.position.set(vx, 16.93, -51); d.updateMatrix();
    chan.setMatrixAt(i, d.matrix);
    for (const s of [-0.12, 0.12]) {
      d.position.set(vx + s, 16.83, -51); d.updateMatrix();
      lip.setMatrixAt(li++, d.matrix);
    }
    d.position.set(vx, 16.85, -51); d.updateMatrix();
    accent.setMatrixAt(i, d.matrix);
  });
  world.scene.add(rib, chan, lip, accent);
  for (const pz of [-60, -51, -42]) {
    world._mesh(new THREE.BoxGeometry(44, 0.5, 0.5), steel, 156, 17.75, pz);
  }

  // --- arcing light conduits: blue risers, magenta ceiling runs
  // Extra 15: risers softened from a bloom-blinding 0x4c7eb5 @ arc 9 to a deep
  // steel-blue pulse; clamp straps break the 11.8 m lines into conduit segments.
  const blue = new THREE.MeshBasicMaterial({ color: 0x224a78 });
  world.atmo.pulse(blue, 0x224a78, 1.6, 0.5);
  for (const [cx, cz] of [[136, -45], [136, -57], [176, -45], [176, -57]]) {
    const s = cx < 156 ? 1 : -1;   // U-channel opens toward the hall center
    world._mesh(new THREE.BoxGeometry(0.05, 12, 0.26), channelMat, cx - s * 0.07, 9, cz);
    world._mesh(new THREE.BoxGeometry(0.12, 12, 0.04), channelMat, cx + s * 0.02, 9, cz - 0.11);
    world._mesh(new THREE.BoxGeometry(0.12, 12, 0.04), channelMat, cx + s * 0.02, 9, cz + 0.11);
    world._mesh(new THREE.BoxGeometry(0.07, 11.8, 0.07), blue, cx, 9, cz).layers.set(2);
    for (const cy of [4.6, 7.5, 10.4, 13.3]) {
      world._mesh(new THREE.BoxGeometry(0.14, 0.09, 0.28), channelMat, cx, cy, cz);
    }
  }
  const mag = new THREE.MeshBasicMaterial({ color: 0x8c245a });
  world.atmo.pulse(mag, 0x8c245a, 1.2, 0.4);
  for (const mz of [-40, -62]) {
    world._mesh(new THREE.BoxGeometry(40.2, 0.10, 0.30), channelMat, 156, 16.90, mz);
    for (const s of [-0.125, 0.125]) {
      world._mesh(new THREE.BoxGeometry(40.2, 0.24, 0.05), channelMat, 156, 16.78, mz + s);
    }
    for (const vx of vaultX) {
      world._mesh(new THREE.BoxGeometry(0.24, 0.10, 0.34), channelMat, vx, 16.94, mz);
    }
    world._mesh(new THREE.BoxGeometry(39.8, 0.06, 0.08), mag, 156, 16.78, mz).layers.set(2);
  }
  // crackling arc coils moved wide of the shrine sightline (z +/-9.0 from the
  // centerline), high and clear of every floor route; grounded base flange and
  // dark steel collar beneath the top sphere
  const coilMat = new THREE.MeshBasicMaterial({ color: 0x9fd8ff });
  world.atmo.arc(coilMat, 0x9fd8ff, 17);
  for (const [ax, az] of [[161.0, -42.0], [161.0, -60.0]]) {
    world._mesh(new THREE.CylinderGeometry(0.14, 0.18, 10.8, 8), steel, ax, 8.6, az);
    world._mesh(new THREE.CylinderGeometry(0.30, 0.34, 0.12, 10), channelMat, ax, 3.32, az);
    world._mesh(new THREE.CylinderGeometry(0.20, 0.24, 0.16, 10), channelMat, ax, 13.7, az);
    world._mesh(new THREE.SphereGeometry(0.16, 8, 6), coilMat, ax, 14.0, az).layers.set(2);
    world.atmo.halo(ax, 14.0, az, 0x9fd8ff, 1.6, 0.35);
  }
  // Extra 15: real jagged 3D arcs bridging each high coil to the overhead
  // conduits — deterministic bolt pairs strobed by atmo.arc on layer 2, the
  // same pattern as the Pump Gallery channel arcs.
  const gateArcGroup = new THREE.Group();
  let gSeed = 311;
  const grnd = () => (gSeed = (gSeed * 16807) % 2147483647) / 2147483647;
  const boltGeo = (x0, y0, z0, x1, y1, z1, n, amp, lift, rad) => {
    const pts = [new THREE.Vector3(x0, y0, z0)];
    for (let i = 1; i < n; i++) {
      const t = i / n;
      pts.push(new THREE.Vector3(
        x0 + (x1 - x0) * t + (grnd() - 0.5) * amp,
        y0 + (y1 - y0) * t + Math.sin(t * Math.PI) * lift + (grnd() - 0.5) * amp * 0.55,
        z0 + (z1 - z0) * t + (grnd() - 0.5) * amp));
    }
    pts.push(new THREE.Vector3(x1, y1, z1));
    const path = new THREE.CurvePath();
    for (let i = 0; i < pts.length - 1; i++) path.add(new THREE.LineCurve3(pts[i], pts[i + 1]));
    return new THREE.TubeGeometry(path, 22, rad, 4, false);
  };
  const arcStations = [
    [161.0, 14.0, -60.0, 158.5, 16.78, -62.0],
    [161.0, 14.0, -42.0, 158.5, 16.78, -40.0],
    [161.0, 14.0, -60.0, 161.0, 16.85, -55.8],
    [161.0, 14.0, -42.0, 161.0, 16.85, -46.2],
  ];
  arcStations.forEach(([x0, y0, z0, x1, y1, z1], i) => {
    const mat = new THREE.MeshBasicMaterial({ color: 0x7cc8ff });
    const variant = (j) => {
      const g = new THREE.Group();
      g.add(new THREE.Mesh(boltGeo(x0, y0, z0, x1, y1, z1, 10 + (i & 1) * 2, 0.42 + grnd() * 0.1, 0.25, 0.034), mat));
      const fx = (x0 + x1) / 2, fy = (y0 + y1) / 2 + 0.12, fz = (z0 + z1) / 2;
      g.add(new THREE.Mesh(boltGeo(fx, fy, fz,
        fx + (grnd() - 0.5) * 1.6, fy + (grnd() - 0.5) * 1.2, fz + (grnd() - 0.5) * 1.6, 5, 0.3, 0, 0.020), mat));
      g.visible = j === 0;
      return g;
    };
    const a = variant(0), b = variant(1);
    gateArcGroup.add(a, b);
    const glow = new THREE.Sprite(new THREE.SpriteMaterial({
      map: t.glow, color: 0x8cd4ff, transparent: true, opacity: 0.26,
      blending: THREE.AdditiveBlending, depthWrite: false,
    }));
    glow.position.set(x1, y1, z1);
    glow.scale.set(1.35, 1.35, 1);
    gateArcGroup.add(glow);
    world.atmo.arc(mat, 0x7cc8ff, [12.7, 14.3, 16.1, 17.9][i], [a, b], glow);
  });
  world.scene.add(gateArcGroup);
  setLayerTree(gateArcGroup, 2);

  // --- west-facing server-part shrine on the raised plinth
  world._collide(world._mesh(new THREE.BoxGeometry(6, 0.8, 4), concrete, 160, 3.6, -51));
  const rackMat = world._mat({
    map: t.server, emissiveMap: t.serverEm, emissive: 0xffffff,
    emissiveIntensity: 1.9, roughness: 0.6, metalness: 0.4,
  });
  // central server spire + stepped wing racks, all facing West toward the entrance
  const monolith = world._mesh(new THREE.BoxGeometry(0.5, 5.4, 2.0), rackMat, 162.3, 6.7, -51);
  world._collide(monolith);
  for (const [rz, ang] of [[-52.35, 0.35], [-49.65, -0.35]]) {
    const wing = world._mesh(new THREE.BoxGeometry(0.6, 3.6, 1.0), rackMat, 162.0, 5.8, rz);
    wing.rotation.y = ang;
    world._collide(wing);
  }
  // cable-tray halo in the YZ plane (facing West): outer + inner rings, an
  // emissive trim ring and a focal glow draw the eye straight down the hall
  const haloMat = world._mat({ map: t.sheet, roughness: 0.6, metalness: 0.6, emissive: 0x5e1a42, emissiveIntensity: 1.1 });
  const mkRing = (n, r) => {
    const m = new THREE.InstancedMesh(new THREE.BoxGeometry(0.5, 0.2, 0.2), haloMat, n);
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2;
      d.position.set(Math.cos(a) * r, Math.sin(a) * r, 0);
      d.rotation.set(0, 0, a + Math.PI / 2);
      d.updateMatrix();
      m.setMatrixAt(i, d.matrix);
    }
    m.position.set(163.5, 9.6, -51);
    m.rotation.y = Math.PI / 2;
    world.scene.add(m);
  };
  mkRing(20, 3.4);
  mkRing(14, 2.3);
  const trim = world._mesh(new THREE.TorusGeometry(2.3, 0.06, 8, 24),
    new THREE.MeshBasicMaterial({ color: new THREE.Color(0xe03c92).multiplyScalar(1.6) }), 163.5, 9.6, -51);
  trim.rotation.y = Math.PI / 2;
  trim.layers.set(2);
  world.atmo.halo(163.5, 9.6, -51, 0xe03c92, 4.5, 0.25);
  // grounded votive candles lining the west plinth edge (non-colliding, approach clear)
  const votGeo = new THREE.SphereGeometry(0.09, 8, 6);
  const votMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(0xffa040).multiplyScalar(2.4) });
  const vot = new THREE.InstancedMesh(votGeo, votMat, 8);
  const votWax = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.05, 0.06, 0.3, 6),
    world._mat({ color: 0xd8d2c0, roughness: 0.6 }), 8);
  for (let i = 0; i < 8; i++) {
    const vz = -52.5 + i * 0.43;
    d.position.set(158.4, 4.36, vz);
    d.rotation.set(0, 0, 0);
    d.updateMatrix();
    vot.setMatrixAt(i, d.matrix);
    d.position.set(158.4, 4.15, vz);
    d.updateMatrix();
    votWax.setMatrixAt(i, d.matrix);
  }
  vot.layers.set(2);
  world.scene.add(vot, votWax);
  world._collide(world._mesh(new THREE.BoxGeometry(0.9, 0.8, 0.6), steel, 160, 4.4, -50));

  // --- observation balcony (top y 6.7) along the west wall + stair down.
  // Extra 19: the solid parapet becomes a dark-steel edge stringer with open
  // handrails split around the ramp arrival; the stub brackets become
  // floor-to-deck columns; the ramp gets Causeway-style framing.
  const grateMat = world._mat({ map: t.grate, roughness: 0.8, metalness: 0.5 });
  const rampSteel = world._mat({ color: 0x262d36, roughness: 0.56, metalness: 0.62 });
  const gatePosts = [], gateCols = [];
  world._collide(world._mesh(new THREE.BoxGeometry(3.1, 0.25, 30), grateMat, 135.65, 6.575, -51));
  world._mesh(new THREE.BoxGeometry(0.10, 0.28, 30), rampSteel, 137.18, 6.575, -51);
  addOpenRail(world, 'z', 137.15, -66.0, -41.35, 6.7, rampSteel, gatePosts);
  addOpenRail(world, 'z', 137.15, -39.40, -36.0, 6.7, rampSteel, gatePosts);
  addOpenRail(world, 'x', -65.95, 134.2, 137.15, 6.7, rampSteel, gatePosts);
  addOpenRail(world, 'x', -36.05, 134.2, 137.15, 6.7, rampSteel, gatePosts);
  for (const gz of [-65.5, -62.0, -57.8, -54.2, -45.2, -42.2, -36.5]) {
    gateCols.push({ x: 137.05, z: gz, topY: 6.45 });
    world._mesh(new THREE.BoxGeometry(3.0, 0.14, 0.14), rampSteel, 135.65, 6.38, gz);
  }
  frameRamp(world, ramp(world, 143, DECK, -37, 137, 6.7, -40.5, 1.5, grateMat),
    143, DECK, -37, 137, 6.7, -40.5, 1.5,
    { mat: rampSteel, bents: [0.45, 0.88], posts: gatePosts, columns: gateCols, trimTopPos: 0.78 });
  flushColumns(world, gateCols, rampSteel, DECK);
  flushPosts(world, gatePosts, rampSteel);

  world.lightDefs.push(
    { x: 142, y: 9, z: -45, color: 0x6fa8e8, intensity: 15, distance: 30, area: 'gate' },
    { x: 150, y: 11, z: -55, color: 0x6fa8e8, intensity: 15, distance: 32, area: 'gate' },
    { x: 165, y: 11, z: -45, color: 0x6fa8e8, intensity: 15, distance: 32, area: 'gate' },
    { x: 172, y: 9, z: -55, color: 0x6fa8e8, intensity: 16, distance: 32, area: 'gate' },
    { x: 136, y: 8, z: -51, color: 0x9fc4ff, intensity: 10, distance: 22, area: 'gate' },
    { x: 160, y: 6.5, z: -51, color: 0xff6ab0, intensity: 18, distance: 22, area: 'gate' },
    { x: 163, y: 9.5, z: -51, color: 0xe03c92, intensity: 14, distance: 20, area: 'gate' },
    { x: 156, y: 5.0, z: -40, color: 0xffb066, intensity: 12, distance: 16, area: 'gate' },
  );
  dressGate(world);
}
