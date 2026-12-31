// security_meshes.js — Extra 21: device mesh construction for the three
// security cameras, the Gate barrier drone and the Gate turret. Split out of
// security.js so every touched file stays well under the 600-line cap.
// Emissive meshes only (no PointLights); small emissive parts carry noAO so
// GTAO never darkens them, and solid structural parts cast/receive shadows.
// Build time only — zero per-frame allocations.
import * as THREE from 'three';
import { rbox } from './lod.js';
import { createCameraCone, glowSprite } from './security_fx.js';

const _v = new THREE.Vector3();
const _Y = new THREE.Vector3(0, 1, 0);
const _Z = new THREE.Vector3(0, 0, 1);

// Orient a strut whose geometry runs along +Z between two build-time points.
function spanZ(mesh, ax, ay, az, bx, by, bz) {
  _v.set(bx - ax, by - ay, bz - az);
  const L = _v.length();
  mesh.position.set((ax + bx) / 2, (ay + by) / 2, (az + bz) / 2);
  mesh.quaternion.setFromUnitVectors(_Z, _v.divideScalar(L));
}

// Same, for a cylinder whose geometry runs along +Y.
function spanY(mesh, ax, ay, az, bx, by, bz) {
  _v.set(bx - ax, by - ay, bz - az);
  const L = _v.length();
  mesh.position.set((ax + bx) / 2, (ay + by) / 2, (az + bz) / 2);
  mesh.quaternion.setFromUnitVectors(_Y, _v.divideScalar(L));
}

export function buildCameraMesh(world, { x, y, z, color, syncSweep, baseYaw }) {
  const mount = new THREE.Group();
  mount.position.set(x, y, z);
  mount.rotation.y = baseYaw;   // fixed: only the head ever pans
  world.scene.add(mount);

  const steel = world._mat({ color: 0x2a2e34, roughness: 0.6, metalness: 0.6 });
  const bodyMat = world._mat({ color: 0x3a4048, roughness: 0.5, metalness: 0.6 });

  if (syncSweep) {
    // cam_causeway hangs off the checkpoint stanchion (the steel housing box
    // is already built by areas_outer.js at y 6.1): a fixed cantilever arm
    // runs forward along +Z from the housing face to a vertical swivel
    // collar, and the head hangs below it, so panning never clips post,
    // housing or bracket.
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.08, 0.34), steel);
    arm.position.set(0, 0.06, 0.17);
    arm.castShadow = true;
    const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.06, 0.18, 8), steel);
    collar.position.set(0, -0.02, 0.34);
    collar.castShadow = true;
    mount.add(arm, collar);
  } else {
    // Free-standing pole cameras: the pole stops 0.16 m below the head, then
    // a pole-top collar, a directional rear junction box and a forward
    // swivel bracket, all fixed to the mount.
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.07, y - 3.36, 8), steel);
    pole.position.set(0, (3.04 - y) / 2, 0);
    pole.castShadow = true;
    pole.receiveShadow = true;
    const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.09, 0.08, 8), steel);
    cap.position.set(0, -0.14, 0);
    cap.castShadow = true;
    const jbox = new THREE.Mesh(rbox(0.16, 0.2, 0.1, 0.02, 1), steel);
    jbox.position.set(0, -0.32, -0.09);
    jbox.castShadow = true;
    const bracket = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.1, 0.12), steel);
    bracket.position.set(0, -0.14, 0.06);
    bracket.castShadow = true;
    // Extra 28: bolted steel baseplate grounding the free-standing pole —
    // recessed 0.005 m into the deck so no rim corner shows a gap.
    const deckY = 3.2 - y;
    const plate = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.05, 0.32), steel);
    plate.position.set(0, deckY + 0.02, 0);
    const sleeve = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.12, 0.22, 8), steel);
    sleeve.position.set(0, deckY + 0.15, 0);
    const finA = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.14, 0.025), steel);
    finA.position.set(0, deckY + 0.11, 0);
    const finB = new THREE.Mesh(new THREE.BoxGeometry(0.025, 0.14, 0.24), steel);
    finB.position.set(0, deckY + 0.11, 0);
    const bolts = [];
    for (const bx of [-0.11, 0.11]) for (const bz of [-0.11, 0.11]) {
      const bo = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 0.035, 6), steel);
      bo.position.set(bx, deckY + 0.055, bz);
      bolts.push(bo);
    }
    for (const m of [plate, sleeve, finA, finB, ...bolts]) { m.castShadow = true; m.receiveShadow = true; }
    mount.add(pole, cap, jbox, bracket, plate, sleeve, finA, finB, ...bolts);
  }

  const head = new THREE.Group();
  head.position.set(0, syncSweep ? -0.12 : 0, syncSweep ? 0.34 : 0.12);
  mount.add(head);

  const shell = new THREE.Mesh(rbox(0.34, 0.24, 0.34, 0.03, 1), bodyMat);
  shell.castShadow = true;
  shell.receiveShadow = true;
  head.add(shell);
  const hood = new THREE.Mesh(new THREE.BoxGeometry(0.40, 0.05, 0.34), steel);
  hood.position.set(0, 0.14, 0.06);
  hood.castShadow = true;
  head.add(hood);
  const bezel = new THREE.Mesh(new THREE.TorusGeometry(0.085, 0.02, 6, 12), steel);
  bezel.position.set(0, 0, 0.17);
  head.add(bezel);

  const lensMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(0x35e0e0).multiplyScalar(2) });
  const lens = new THREE.Mesh(new THREE.SphereGeometry(0.065, 8, 6), lensMat);
  lens.position.set(0, 0, 0.19);
  lens.userData.noAO = true;
  head.add(lens);

  const ledMat = new THREE.MeshBasicMaterial({ color: 0x35e0e0 });
  const led = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.04, 0.04), ledMat);
  led.position.set(0.14, 0.05, 0.15);
  led.userData.noAO = true;
  head.add(led);

  const lensHalo = glowSprite(world, 0x35e0e0, 0.5);
  lensHalo.position.set(0, 0, 0.26);
  lensHalo.layers.set(2);
  head.add(lensHalo);

  const cone = createCameraCone(color);
  head.add(cone);

  return { mount, head, cone, lensMat, ledMat, lensHalo };
}

export function buildDroneMesh(world, x, z, initialYaw) {
  const mesh = new THREE.Group();
  mesh.position.set(x, 3.2, z);
  mesh.rotation.y = initialYaw;
  world.scene.add(mesh);

  const armor = world._mat({ color: 0x3a4048, roughness: 0.5, metalness: 0.6 });
  const dark = world._mat({ color: 0x22262c, roughness: 0.6, metalness: 0.5 });
  const brass = world._mat({ color: 0x8a6d3b, roughness: 0.45, metalness: 0.75 });

  const bodyGroup = new THREE.Group();
  mesh.add(bodyGroup);

  // ---- beveled armored body ----
  const chassis = new THREE.Mesh(rbox(0.68, 0.24, 0.78, 0.04, 2), dark);
  chassis.position.y = 0.78;
  chassis.castShadow = true;
  chassis.receiveShadow = true;
  const carapace = new THREE.Mesh(rbox(0.78, 0.34, 0.84, 0.07, 2), armor);
  carapace.position.y = 0.98;
  carapace.castShadow = true;
  carapace.receiveShadow = true;
  const dorsal = new THREE.Mesh(rbox(0.64, 0.14, 0.68, 0.05, 2), armor);
  dorsal.position.set(0, 1.16, -0.04);
  dorsal.rotation.x = 0.10;
  dorsal.castShadow = true;
  const vent = new THREE.Mesh(rbox(0.5, 0.2, 0.1, 0.02, 1), dark);
  vent.position.set(0, 0.98, -0.44);
  const slatA = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.03, 0.02), armor);
  slatA.position.set(0, 0.94, -0.50);
  const slatB = slatA.clone();
  slatB.position.y = 1.02;
  bodyGroup.add(chassis, carapace, dorsal, vent, slatA, slatB);

  // ---- recessed visor brow ----
  const recess = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.16, 0.06), dark);
  recess.position.set(0, 0.97, 0.39);
  const brow = new THREE.Mesh(rbox(0.68, 0.08, 0.22, 0.025, 2), armor);
  brow.position.set(0, 1.08, 0.40);
  brow.rotation.x = 0.12;
  brow.castShadow = true;
  const visorMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(0x6fa8e8).multiplyScalar(2) });
  const visor = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.075, 0.03), visorMat);
  visor.position.set(0, 0.97, 0.425);
  visor.userData.noAO = true;
  bodyGroup.add(recess, brow, visor);
  for (const sx of [-1, 1]) {
    const cheek = new THREE.Mesh(rbox(0.1, 0.2, 0.12, 0.02, 1), armor);
    cheek.position.set(sx * 0.31, 0.96, 0.40);
    bodyGroup.add(cheek);
  }
  const chin = new THREE.Mesh(rbox(0.4, 0.08, 0.1, 0.02, 1), dark);
  chin.position.set(0, 0.86, 0.42);
  bodyGroup.add(chin);

  // ---- side stun pods ----
  for (const sx of [-1, 1]) {
    const pylon = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.18, 0.26), dark);
    pylon.position.set(sx * 0.44, 0.92, 0.06);
    const pod = new THREE.Mesh(rbox(0.18, 0.20, 0.46, 0.035, 2), armor);
    pod.position.set(sx * 0.48, 0.92, 0.06);
    pod.castShadow = true;
    bodyGroup.add(pylon, pod);
    for (const sy of [-0.045, 0.045]) {
      const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.16, 8), dark);
      barrel.rotation.x = Math.PI / 2;
      barrel.position.set(sx * 0.48, 0.92 + sy, 0.35);
      const collarM = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.04, 8), brass);
      collarM.rotation.x = Math.PI / 2;
      collarM.position.set(sx * 0.48, 0.92 + sy, 0.30);
      const tip = new THREE.Mesh(new THREE.SphereGeometry(0.018, 6, 5), visorMat);
      tip.position.set(sx * 0.48, 0.92 + sy, 0.435);
      tip.userData.noAO = true;
      bodyGroup.add(barrel, collarM, tip);
    }
  }

  // ---- hooded beacon (no tall stick, no naked sphere) ----
  const riser = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.09, 0.1, 8), dark);
  riser.position.set(0, 1.27, -0.08);
  riser.castShadow = true;
  const mastMat = new THREE.MeshBasicMaterial({ color: 0x6fa8e8 });
  const beaconLens = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.09, 10), mastMat);
  beaconLens.position.set(0, 1.37, -0.08);
  beaconLens.userData.noAO = true;
  const capHood = new THREE.Mesh(new THREE.ConeGeometry(0.09, 0.06, 10), armor);
  capHood.position.set(0, 1.43, -0.08);
  capHood.castShadow = true;
  const shroud = new THREE.Mesh(
    new THREE.CylinderGeometry(0.07, 0.07, 0.12, 10, 1, false, Math.PI, Math.PI), dark);
  shroud.position.set(0, 1.37, -0.08);
  bodyGroup.add(riser, beaconLens, capHood, shroud);
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2;
    const rib = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.11, 0.012), dark);
    rib.position.set(Math.sin(a) * 0.055, 1.37, -0.08 + Math.cos(a) * 0.055);
    bodyGroup.add(rib);
  }

  // ---- articulated knee-jointed walker legs ----
  const legJoints = [];
  const femurL = Math.hypot(0.18, 0.14, 0.12);
  const shinL = Math.hypot(0.04, 0.585);
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      const hip = new THREE.Group();
      hip.position.set(sx * 0.34, 0.76, sz * 0.28);
      mesh.add(hip);
      const servo = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.1, 10), dark);
      servo.rotation.z = Math.PI / 2;
      hip.add(servo);
      const femur = new THREE.Mesh(rbox(0.09, 0.09, femurL, 0.02, 1), armor);
      spanZ(femur, 0, 0, 0, sx * 0.18, -0.14, sz * 0.12);
      femur.castShadow = true;
      hip.add(femur);

      const knee = new THREE.Group();
      knee.position.set(sx * 0.18, -0.14, sz * 0.12);
      hip.add(knee);
      const hinge = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.09, 10), dark);
      hinge.rotation.z = Math.PI / 2;
      knee.add(hinge);
      const kneeguard = new THREE.Mesh(rbox(0.1, 0.12, 0.08, 0.02, 1), armor);
      kneeguard.position.set(sx * 0.03, 0.02, sz * 0.05);
      knee.add(kneeguard);
      const shin = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.045, shinL, 8), armor);
      spanY(shin, 0, 0, 0, sx * 0.04, -0.585, 0);
      shin.castShadow = true;
      const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.46, 6), dark);
      spanY(rod, sx * 0.005, -0.05, 0.048, sx * 0.038, -0.5, 0.042);
      const pad = new THREE.Mesh(rbox(0.18, 0.07, 0.22, 0.02, 1), dark);
      pad.position.set(sx * 0.04, -0.585, 0);
      pad.castShadow = true;
      pad.receiveShadow = true;
      knee.add(shin, rod, pad);

      // diagonal trot pairing: FL+RR share phase 0, FR+RL share Math.PI
      legJoints.push({ hip, knee, sx, sz, phase: sx * sz > 0 ? 0 : Math.PI });
    }
  }

  return { mesh, bodyGroup, legJoints, visorMat, mastMat };
}

export function buildTurretMesh(world, x, z, baseYaw) {
  const mesh = new THREE.Group();
  mesh.position.set(x, 3.2, z);
  world.scene.add(mesh);

  const armor = world._mat({ color: 0x3a4048, roughness: 0.5, metalness: 0.6 });
  const dark = world._mat({ color: 0x22262c, roughness: 0.4, metalness: 0.7 });
  const steel = world._mat({ color: 0x2a2e34, roughness: 0.6, metalness: 0.6 });

  // ---- grounded tripod with foot pads & stabilizer hub ----
  const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.26, 0.22, 12), armor);
  hub.position.y = 0.92;
  hub.castShadow = true;
  mesh.add(hub);
  const stab = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.14, 0.1, 10), steel);
  stab.position.y = 0.34;
  mesh.add(stab);
  const legL = Math.hypot(0.36, 0.865, 0.36);
  const tieL = Math.hypot(0.231, 0.04, 0.231);
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2;
    const sx = Math.sin(a), cz = Math.cos(a);
    const leg = new THREE.Mesh(rbox(0.09, 0.09, legL, 0.02, 1), armor);
    spanZ(leg, sx * 0.14, 0.90, cz * 0.14, sx * 0.50, 0.035, cz * 0.50);
    leg.castShadow = true;
    const pad = new THREE.Mesh(rbox(0.18, 0.07, 0.18, 0.02, 1), dark);
    pad.position.set(sx * 0.50, 0.035, cz * 0.50);
    pad.castShadow = true;
    pad.receiveShadow = true;
    const tie = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, tieL, 6), steel);
    spanY(tie, sx * 0.356, 0.38, cz * 0.356, sx * 0.125, 0.34, cz * 0.125);
    mesh.add(leg, pad, tie);
  }

  // ---- collared pedestal & traverse ring ----
  const column = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.13, 0.44, 12), armor);
  column.position.y = 1.14;
  column.castShadow = true;
  const azRing = new THREE.Mesh(new THREE.TorusGeometry(0.15, 0.03, 8, 16), dark);
  azRing.rotation.x = Math.PI / 2;
  azRing.position.y = 1.24;
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.11, 0.1, 10), steel);
  neck.position.y = 1.32;
  const back = baseYaw + Math.PI;
  const kbox = new THREE.Mesh(rbox(0.14, 0.16, 0.08, 0.02, 1), dark);
  kbox.position.set(Math.sin(back) * 0.14, 1.1, Math.cos(back) * 0.14);
  mesh.add(column, azRing, neck, kbox);

  // ---- collared turret head ----
  const head = new THREE.Group();
  head.position.y = 1.4;
  head.rotation.y = baseYaw;
  mesh.add(head);

  const receiver = new THREE.Mesh(rbox(0.46, 0.30, 0.46, 0.045, 2), armor);
  receiver.castShadow = true;
  receiver.receiveShadow = true;
  head.add(receiver);
  const cradle = new THREE.Mesh(rbox(0.54, 0.16, 0.30, 0.025, 1), dark);
  cradle.position.y = -0.06;
  cradle.castShadow = true;
  head.add(cradle);
  const shroud = new THREE.Mesh(rbox(0.3, 0.1, 0.34, 0.03, 1), armor);
  shroud.position.set(0, 0.19, -0.02);
  head.add(shroud);
  for (const sx of [-1, 1]) {
    const cap = new THREE.Mesh(rbox(0.05, 0.18, 0.2, 0.015, 1), dark);
    cap.position.set(sx * 0.24, 0, -0.05);
    head.add(cap);
  }
  const muzzlePlate = new THREE.Mesh(rbox(0.34, 0.22, 0.06, 0.02, 1), steel);
  muzzlePlate.position.set(0, 0, 0.24);
  head.add(muzzlePlate);

  // twin shrouded barrels — the group preserves recoil via position.z
  const barrels = new THREE.Group();
  head.add(barrels);
  for (const sx of [-0.095, 0.095]) {
    const jacket = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.3, 10), dark);
    jacket.rotation.x = Math.PI / 2;
    jacket.position.set(sx, 0, 0.34);
    const tube = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.028, 0.34, 8), steel);
    tube.rotation.x = Math.PI / 2;
    tube.position.set(sx, 0, 0.5);
    const brake = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.035, 0.06, 8), dark);
    brake.rotation.x = Math.PI / 2;
    brake.position.set(sx, 0, 0.66);
    barrels.add(jacket, tube, brake);
  }
  const bridge = new THREE.Mesh(rbox(0.26, 0.05, 0.06, 0.015, 1), steel);
  bridge.position.set(0, 0, 0.48);
  barrels.add(bridge);

  // front optic, recessed into a dark hood
  const opticHood = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.1, 0.06), dark);
  opticHood.position.set(0, 0.11, 0.22);
  const opticMat = new THREE.MeshBasicMaterial({ color: 0xff3050 });
  const optic = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.06, 0.03), opticMat);
  optic.position.set(0, 0.11, 0.26);
  optic.userData.noAO = true;
  head.add(opticHood, optic);

  // rear weak-spot core, framed and recessed (1.5x from behind stays clear)
  const rearFrame = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.24, 0.04), dark);
  rearFrame.position.set(0, 0, -0.22);
  const rearMat = new THREE.MeshBasicMaterial({ color: 0xff3050 });
  const rear = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.18, 0.03), rearMat);
  rear.position.set(0, 0, -0.24);
  rear.userData.noAO = true;
  head.add(rearFrame, rear);

  const laserMat = new THREE.MeshBasicMaterial({
    color: new THREE.Color(0xff3050).multiplyScalar(2), transparent: true, opacity: 0,
  });
  const laser = new THREE.Mesh(new THREE.BoxGeometry(0.015, 0.015, 6), laserMat);
  laser.position.set(0, 0.08, 3.24);
  laser.layers.set(2);
  head.add(laser);

  return { mesh, head, barrels, laserMat, opticMat, rearMat };
}
