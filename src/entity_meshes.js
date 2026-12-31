// entity_meshes.js — Extra 9: grounded pickup resting poses and framed CRT
// terminal kiosks. Every mesh part of a pickup has its lowest vertex at local
// y = 0, which the spawner places exactly on the supporting surface (deck,
// desk, crate, pier or mudflat groundHeight); the detached white glint sphere
// is gone, replaced by grounded contrast and tiny surface-mounted status LEDs
// on tech pickups. The invisible pick volumes carry noAO/noShadow so
// GroundedGTAOPass never renders them into the depth/normal GBuffer.
import * as THREE from 'three';
import { rbox, sbox, makeLOD } from './lod.js';
import { buildTool } from './viewmodels.js';
import { labelTexture } from './papers.js';
import { realProp } from './real_props.js';

const basic = (color, mult = 1) => new THREE.MeshBasicMaterial({
  color: new THREE.Color(color).multiplyScalar(mult),
});

const AMMO_PAPER = { ammo_rivets: '#cbb98c', ammo_line: '#d9a3b6', ammo_survey: '#a6bfd8', ammo_flares: '#e59a5e' };

export function buildPickupMesh(def, item, mat, world) {
  const g = new THREE.Group();
  g.rotation.y = (def.pos[0] * 3.1 + def.pos[2] * 1.7) % (Math.PI * 2);
  let footW = 0.4, footD = 0.4;
  const put = (m, fw, fd) => {
    m.castShadow = true; m.receiveShadow = true; g.add(m);
    if (fw) { footW = Math.max(footW, fw); footD = Math.max(footD, fd); }
    return m;
  };
  const id = def.item;

  if (item.kind === 'key') {
    put(new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.022, 0.21),
      mat({ color: 0x2a6e8f, roughness: 0.4, metalness: 0.3, emissive: 0x0d2a38, emissiveIntensity: 0.8 })), 0.32, 0.21).position.y = 0.011;
    put(new THREE.Mesh(new THREE.BoxGeometry(0.30, 0.006, 0.05),
      mat({ color: 0xd8d2c0, roughness: 0.6 }))).position.set(0, 0.024, -0.06);
    put(new THREE.Mesh(new THREE.BoxGeometry(0.30, 0.006, 0.04),
      mat({ color: 0x14181d, roughness: 0.5 }))).position.set(0, 0.024, 0.05);
    const face = new THREE.Mesh(new THREE.PlaneGeometry(0.3, 0.19).rotateX(-Math.PI / 2), mat({ map: labelTexture(item.name, 'SALTGATE · KEEP ON PERSON', '#1f566f', '#eef2ee'), roughness: 0.6 }));
    face.position.y = 0.0285; face.receiveShadow = true; g.add(face);
    const led = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.010, 0.022), basic(0x7fe08a, 1.6));
    led.position.set(0.12, 0.026, 0.075); g.add(led);
  } else if (id === 'skill_chit') {
    put(new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.028, 0.16),
      mat({ color: 0xe9e4d6, roughness: 0.7, emissive: 0x2a2820, emissiveIntensity: 0.5 })), 0.24, 0.16).position.y = 0.014;
    put(new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.012, 0.10),
      mat({ color: 0xb89246, roughness: 0.4, metalness: 0.8 }))).position.set(-0.07, 0.024, 0);
    const face = new THREE.Mesh(new THREE.PlaneGeometry(0.236, 0.156).rotateX(-Math.PI / 2), mat({ map: labelTexture('SKILL CHIT', 'CALDER MUTUAL · GOOD FOR ONE LESSON', '#ddd6c2', '#2b2620'), roughness: 0.6 }));
    face.position.y = 0.0305; face.receiveShadow = true; g.add(face);
    const led = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.010, 0.02), basic(0xffb054, 1.6));
    led.position.set(0.08, 0.031, 0.05); g.add(led);
  } else if (id === 'med_kit' && realProp('medical_box')) {
    const kit = realProp('medical_box');
    kit.scale.setScalar(0.72); kit.position.y = 0.002; put(kit, 0.4, 0.27);
  } else if (id === 'med_kit') {
    put(new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.15, 0.22),
      mat({ color: 0x181b1f, roughness: 0.8 })), 0.32, 0.22).position.y = 0.075;
    put(new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.10, 0.18),
      mat({ color: 0xd8d2c0, roughness: 0.6 }))).position.y = 0.20;
    put(new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.03, 0.02),
      mat({ color: 0x9fb4c0, roughness: 0.35, metalness: 0.8 }))).position.set(0, 0.20, 0.095);
    const crossMat = mat({ color: 0xc8443c, roughness: 0.5, emissive: 0x3a0f0c, emissiveIntensity: 0.5 });
    put(new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.008, 0.05), crossMat)).position.y = 0.254;
    put(new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.008, 0.14), crossMat)).position.y = 0.254;
  } else if (id === 'charge_cell') {
    put(new THREE.Mesh(new THREE.CylinderGeometry(0.082, 0.086, 0.24, 12),
      mat({ color: 0x3a4a5a, roughness: 0.4, metalness: 0.6, emissive: 0x0e2a3a, emissiveIntensity: 0.9 })), 0.2, 0.2).position.y = 0.12;
    put(new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.095, 0.03, 12),
      mat({ color: 0x14181d, roughness: 0.6 }))).position.y = 0.015;
    put(new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.03, 12),
      mat({ color: 0x9fb4c0, roughness: 0.3, metalness: 0.85 }))).position.y = 0.235;
    const led = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.05, 0.012), basic(0x5ef0e0, 1.5));
    led.position.set(0, 0.19, 0.084); g.add(led);
  } else if (buildTool(id, world)) {
    // what is on the ground is what ends up in the hand, laid on its side
    const tool = buildTool(id, world), lay = new THREE.Group(), box = new THREE.Box3();
    if (item.kind === 'throw') tool.scale.setScalar(1.7); else tool.rotation.z = Math.PI / 2;
    lay.add(tool); lay.updateMatrixWorld(true); box.setFromObject(lay);
    lay.position.set(-(box.min.x + box.max.x) / 2, -box.min.y, -(box.min.z + box.max.z) / 2);
    lay.traverse((o) => {
      if (!o.isMesh) return;
      o.castShadow = true; o.receiveShadow = true;
      if (!o.material.isMeshStandardMaterial) return;   // a touch of its own light, or it is lost in the dark
      o.material = o.material.clone();
      o.material.emissive.copy(o.material.color); o.material.emissiveMap = o.material.map; o.material.emissiveIntensity = 0.11;
    });
    g.add(lay);
    footW = box.max.x - box.min.x; footD = box.max.z - box.min.z;
  } else if (item.kind === 'ammo') {
    put(new THREE.Mesh(new THREE.BoxGeometry(0.30, 0.14, 0.20),
      mat({ color: 0x4a4438, roughness: 0.6, metalness: 0.4 })), 0.32, 0.22).position.y = 0.07;
    put(new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.03, 0.22),
      mat({ color: 0x8a6a3a, roughness: 0.5, metalness: 0.5, emissive: 0x2a1c08, emissiveIntensity: 0.6 }))).position.y = 0.155;
    // four calibres, four labels: the boxes used to be impossible to tell apart
    const face = new THREE.Mesh(new THREE.PlaneGeometry(0.3, 0.195).rotateX(-Math.PI / 2), mat({ map: labelTexture(item.name, item.amount + ' ROUNDS', AMMO_PAPER[id] || '#d8d2c0', '#1c1a16'), roughness: 0.7 }));
    face.position.y = 0.1715; face.receiveShadow = true; g.add(face);
  } else {
    put(new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.045, 0.07),
      mat({ color: 0x8a4a2a, roughness: 0.5, metalness: 0.6 })), 0.46, 0.07).position.y = 0.0225;
  }
  const pick = new THREE.Mesh(new THREE.BoxGeometry(Math.max(0.48, footW), 0.30, Math.max(0.48, footD)),
    new THREE.MeshBasicMaterial({ visible: false }));
  pick.position.y = 0.15;
  pick.userData.noAO = true; pick.userData.noShadow = true;
  pick.castShadow = false; pick.receiveShadow = false;
  g.add(pick);
  return { group: g, pick };
}

export function buildTerminalMesh(def, tex, mat) {
  const g = new THREE.Group();
  const dark = mat({ color: 0x1b2028, roughness: 0.6, metalness: 0.6 });
  const char = mat({ color: 0x12161c, roughness: 0.55, metalness: 0.5 });
  const cabMat = mat({ map: tex.girder, color: 0x6c7682, roughness: 0.6, metalness: 0.55 });
  const plinth = new THREE.Mesh(new THREE.BoxGeometry(0.78, 0.08, 0.56), dark);
  plinth.position.y = 0.04;
  const cabNear = new THREE.Group();
  const cabMesh = new THREE.Mesh(rbox(0.72, 0.72, 0.48, 0.04, 1), cabMat);
  cabMesh.castShadow = true; cabMesh.receiveShadow = true;
  cabNear.add(cabMesh);
  const cab = makeLOD(cabNear, new THREE.Mesh(sbox(0.72, 0.72, 0.48), cabMat), 16);
  cab.position.y = 0.44;
  const hood = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.50, 0.46), char);
  hood.position.set(0, 1.04, -0.08);
  const visor = new THREE.Mesh(new THREE.BoxGeometry(0.64, 0.06, 0.14), char);
  visor.position.set(0, 1.28, 0.17);
  const brow = new THREE.Mesh(new THREE.BoxGeometry(0.64, 0.055, 0.08), char);
  brow.position.set(0, 0.825, 0.18);
  for (const s of [-1, 1]) {
    const cheek = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.38, 0.10), char);
    cheek.position.set(s * 0.29, 1.055, 0.19);
    g.add(cheek);
  }
  const ledG = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.02, 0.012), basic(0x7fe08a, 1.5));
  ledG.position.set(0.24, 0.825, 0.225);
  const ledA = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.02, 0.012), basic(0xffb054, 1.5));
  ledA.position.set(0.28, 0.825, 0.225);
  const crtTex = tex.crt && tex.crt[def.id];
  const screenMat = new THREE.MeshStandardMaterial({ color: 0x162228, roughness: 0.22, metalness: 0.06 });
  if (crtTex) {
    screenMat.map = crtTex;
    screenMat.emissive = new THREE.Color(0xffffff);
    screenMat.emissiveMap = crtTex;
    screenMat.emissiveIntensity = 0.92;
  }
  const screen = new THREE.Mesh(new THREE.PlaneGeometry(0.52, 0.38), screenMat);
  screen.position.set(0, 1.055, 0.185);
  screen.rotation.x = -0.14;
  screen.userData.ent = null;
  // angled keyboard shelf with recessed keybed, keybank rows, numpad + returns
  const shelf = new THREE.Group();
  shelf.position.set(0, 0.77, 0.33);
  shelf.rotation.x = 0.28;
  shelf.add(new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.05, 0.26), dark));
  const bed = new THREE.Mesh(new THREE.BoxGeometry(0.60, 0.012, 0.20), mat({ color: 0x0c1014, roughness: 0.7 }));
  bed.position.y = 0.026; shelf.add(bed);
  const keyMat = mat({ color: 0x2a3138, roughness: 0.5, metalness: 0.4 });
  for (let r = 0; r < 3; r++) {
    const row = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.014, 0.04), keyMat);
    row.position.set(-0.06, 0.034, -0.06 + r * 0.055); shelf.add(row);
  }
  const numpad = new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.016, 0.10), keyMat);
  numpad.position.set(0.24, 0.035, 0.04); shelf.add(numpad);
  const retB = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.016, 0.04), mat({ color: 0xd8d2c0, roughness: 0.5 }));
  retB.position.set(0.24, 0.036, -0.075); shelf.add(retB);
  const retA = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.016, 0.04), mat({ color: 0xffb054, roughness: 0.5, emissive: 0x4a2c08, emissiveIntensity: 0.5 }));
  retA.position.set(0.24, 0.036, -0.03); shelf.add(retA);
  g.add(plinth, cab, hood, visor, brow, screen, shelf, ledG, ledA);
  for (const s of [-1, 1]) {
    const gusset = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.10, 0.20), dark);
    gusset.position.set(s * 0.30, 0.72, 0.22);
    g.add(gusset);
  }
  g.traverse((o) => { if (o.isMesh && o.material.visible !== false) { o.castShadow = true; o.receiveShadow = true; } });
  screen.castShadow = false;
  const pick = new THREE.Mesh(new THREE.BoxGeometry(0.84, 1.35, 0.76), new THREE.MeshBasicMaterial({ visible: false }));
  pick.position.set(0, 0.68, 0.08);
  pick.userData.noAO = true; pick.userData.noShadow = true;
  pick.castShadow = false; pick.receiveShadow = false;
  g.add(pick);
  return { group: g, pick, screenMat };
}
