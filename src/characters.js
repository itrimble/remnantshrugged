// characters.js — articulated Deus-Ex-style low-poly character rigs, built
// from cached primitives: angular trenchcoats and greatcoats, upturned high
// collars, pauldrons, glowing visors and ocular augments, cyber-limbs with
// circuit seams, and the props each archetype carries. Zero external assets,
// zero PointLights — every accent is emissive or MeshBasicMaterial.
// animateCharacter() drives breathing, weight shift, walk/flee cycles, aim
// posture, head-tracking and talk gestures from the NPC's state; dead and
// unconscious bodies are left to ai.js, which owns their fallen poses.

import * as THREE from 'three';
import { FLINCH } from './hit_react.js';
import { dressGuard, holdRifle } from './guard_model.js';
import { dressPerson, animatePerson } from './people.js';

// Extra 20: the camp's hydraulic pump rhythm — lever shafts, gauge pulses and
// the kneeling rows all phase off this shared clock (rad/s).
export const PUMP_FREQ = 2.1;

const GEO = new Map();
const MAT = new Map();

function boxG(w, h, d) {
  const k = 'b' + w + '_' + h + '_' + d;
  let g = GEO.get(k);
  if (!g) { g = new THREE.BoxGeometry(w, h, d); GEO.set(k, g); }
  return g;
}

function cylG(rt, rb, h, s) {
  const k = 'c' + rt + '_' + rb + '_' + h + '_' + s;
  let g = GEO.get(k);
  if (!g) { g = new THREE.CylinderGeometry(rt, rb, h, s); GEO.set(k, g); }
  return g;
}

function coneG(r, h, s) {
  const k = 'o' + r + '_' + h + '_' + s;
  let g = GEO.get(k);
  if (!g) { g = new THREE.ConeGeometry(r, h, s); GEO.set(k, g); }
  return g;
}

function std(world, color, rough, metal) {
  const k = 's' + color + '_' + rough + '_' + metal;
  let m = MAT.get(k);
  if (!m) { m = world._mat({ color, roughness: rough, metalness: metal }); MAT.set(k, m); }
  return m;
}

function basic(world, color) {
  const k = 'bs' + color;
  let m = MAT.get(k);
  if (!m) { m = new THREE.MeshBasicMaterial({ color }); MAT.set(k, m); }
  return m;
}

function part(parent, g, m, x, y, z, rx, ry, rz) {
  const mesh = new THREE.Mesh(g, m);
  mesh.position.set(x || 0, y || 0, z || 0);
  if (rx || ry || rz) mesh.rotation.set(rx || 0, ry || 0, rz || 0);
  mesh.castShadow = true;
  parent.add(mesh);
  return mesh;
}

// Archetype palettes: matte trenchcoat blacks, slate-navy officer armour,
// dark-slate guard plate, weathered engineer charcoal, ascetic cassock ink.
const PALETTES = {
  operative: { coat: 0x1a1d24, trim: 0x262a33, skin: 0x8a7a62, metal: 0x4a5058, visor: 0x35d8e0 },
  officer: { coat: 0x2c3442, trim: 0x3a4350, skin: 0x8a7a62, metal: 0x565e68, visor: 0xd9a441 },
  guard: { coat: 0x3e4754, trim: 0x4a545f, skin: 0x373e4b, metal: 0x4a5058, visor: 0xe03c92 },
  engineer: { coat: 0x403d36, trim: 0x4e4a42, skin: 0x8a7a62, metal: 0x5a5f66, visor: 0x59e0ff },
  ascetic: { coat: 0x2a303b, trim: 0x353c49, skin: 0x8a7a62, metal: 0x4a5058, visor: 0xe03c92 },
  pilgrim: { coat: 0x474134, trim: 0x544e3a, skin: 0x8a7a62, metal: 0x4a5058, visor: 0xd9a441 },
};

// Build one articulated character. spec: { archetype, kneel, armed }.
// Returns { root, torso, head, armL/armR, elbowL/elbowR, legL/legR,
// kneeL/kneeR, visorMat, visorBase, pick, ... } — root is the group ai.js
// moves; the pick box is the invisible raycast target for conversation.
export function buildCharacterRig(world, spec) {
  const pal = PALETTES[spec.archetype] || PALETTES.guard;
  const kneel = !!spec.kneel;
  const hipY = kneel ? 0.44 : 0.92;
  const coat = std(world, pal.coat, 0.92, 0.12);
  const trim = std(world, pal.trim, 0.85, 0.22);
  const skin = std(world, pal.skin, 0.9, 0.05);
  const metal = std(world, pal.metal, 0.4, 0.75);
  const dark = std(world, 0x14171c, 0.7, 0.3);
  const visorMat = new THREE.MeshBasicMaterial({ color: pal.visor });
  const seamMat = new THREE.MeshBasicMaterial({ color: pal.visor });
  const root = new THREE.Group();

  // ---- legs: hip-pivot groups with a knee child pivot ----
  const legs = [];
  for (const side of [-1, 1]) {
    const leg = new THREE.Group();
    leg.position.set(side * 0.11, hipY, 0);
    part(leg, boxG(0.15, 0.42, 0.17), coat, 0, -0.21, 0);
    const knee = new THREE.Group();
    knee.position.y = -0.42;
    part(knee, boxG(0.12, 0.4, 0.14), trim, 0, -0.2, 0);
    part(knee, boxG(0.14, 0.09, 0.25), dark, 0, -0.44, 0.045);
    leg.add(knee);
    root.add(leg);
    legs.push({ leg, knee });
  }
  if (kneel) {
    // folded underneath the cassock pile: thighs forward, shins down
    legs[0].leg.rotation.x = -1.45; legs[0].knee.rotation.x = 1.5;
    legs[1].leg.rotation.x = -1.35; legs[1].knee.rotation.x = 1.55;
  }

  // ---- torso group (breathing moves this) ----
  const torso = new THREE.Group();
  torso.position.y = hipY;
  root.add(torso);
  part(torso, boxG(0.34, 0.16, 0.22), trim, 0, 0.02, 0);
  part(torso, boxG(0.4, 0.44, 0.24), coat, 0, 0.3, 0);
  part(torso, boxG(0.42, 0.07, 0.26), dark, 0, 0.09, 0);
  part(torso, boxG(0.06, 0.05, 0.02), metal, 0, 0.09, 0.14);

  // ---- arms: shoulder-pivot groups with an elbow child ----
  const cyberFore = spec.archetype === 'operative';
  const cyberArm = spec.archetype === 'engineer';
  const arms = [];
  let i = 0;
  for (const side of [-1, 1]) {
    const isRight = i === 1;
    const upperMat = cyberArm && isRight ? metal : coat;
    const foreMat = (cyberFore || cyberArm) && isRight ? metal : coat;
    const arm = new THREE.Group();
    arm.position.set(side * 0.26, 0.5, 0);
    part(arm, boxG(0.11, 0.3, 0.13), upperMat, 0, -0.15, 0);
    const elbow = new THREE.Group();
    elbow.position.y = -0.3;
    elbow.rotation.x = -0.15;
    part(elbow, boxG(0.09, 0.28, 0.11), foreMat, 0, -0.14, 0);
    part(elbow, boxG(0.08, 0.09, 0.09), skin, 0, -0.31, 0);
    if ((cyberFore || cyberArm) && isRight) {
      part(elbow, boxG(0.014, 0.22, 0.014), seamMat, 0.048, -0.14, 0.04);
    }
    arm.add(elbow);
    torso.add(arm);
    arms.push({ arm, elbow });
    i++;
  }

  // ---- head group ----
  const head = new THREE.Group();
  head.position.y = kneel ? 0.52 : 0.58;
  torso.add(head);
  part(head, boxG(0.09, 0.08, 0.09), skin, 0, -0.02, 0);
  part(head, boxG(0.21, 0.25, 0.23), skin, 0, 0.14, 0);

  // ---- archetype silhouette: headgear, coat, augments, props ----
  switch (spec.archetype) {
    case 'operative': {
      part(head, boxG(0.22, 0.07, 0.24), dark, 0, 0.27, -0.01);            // slicked hair
      part(head, boxG(0.23, 0.07, 0.05), std(world, 0x0a0c10, 0.15, 0.9), 0, 0.16, 0.1); // mirrored shades
      part(head, boxG(0.035, 0.03, 0.012), visorMat, 0.07, 0.16, 0.128);   // optic glint
      part(torso, boxG(0.09, 0.22, 0.16), coat, -0.15, 0.56, 0.02, 0.15, 0, 0.4);   // upturned collar
      part(torso, boxG(0.09, 0.22, 0.16), coat, 0.15, 0.56, 0.02, 0.15, 0, -0.4);
      part(torso, boxG(0.3, 0.18, 0.06), coat, 0, 0.56, -0.12, -0.2);      // collar rise
      part(torso, boxG(0.3, 0.3, 0.05), trim, 0, 0.3, 0.13);               // paneled vest
      part(torso, boxG(0.09, 0.08, 0.05), dark, -0.14, 0.09, 0.14);        // belt pouches
      part(torso, boxG(0.09, 0.08, 0.05), dark, 0.14, 0.09, 0.14);
      part(torso, boxG(0.44, 0.2, 0.3), coat, 0, 0.02, 0);                 // waist band
      part(torso, boxG(0.19, 0.66, 0.03), coat, -0.1, -0.3, -0.14, 0.08, 0, 0.06);   // split tails
      part(torso, boxG(0.19, 0.66, 0.03), coat, 0.1, -0.3, -0.14, 0.08, 0, -0.06);
      const pad = part(arms[0].elbow, boxG(0.1, 0.14, 0.02), dark, -0.02, -0.3, 0.09, 0.5);
      part(pad, boxG(0.08, 0.11, 0.005), seamMat, 0, 0.005, 0.012);        // datapad screen
      break;
    }
    case 'officer': {
      part(head, boxG(0.23, 0.09, 0.25), trim, 0, 0.28, -0.01);            // angular cap
      part(head, boxG(0.24, 0.03, 0.11), dark, 0, 0.24, 0.16);             // cap brim
      part(head, boxG(0.22, 0.06, 0.04), visorMat, 0, 0.16, 0.115);        // amber tac visor
      part(torso, boxG(0.05, 0.05, 0.05), dark, 0.16, 0.52, 0.08);         // collar mic
      part(torso, boxG(0.1, 0.2, 0.18), coat, -0.16, 0.54, 0, 0, 0, 0.3);  // greatcoat collar
      part(torso, boxG(0.1, 0.2, 0.18), coat, 0.16, 0.54, 0, 0, 0, -0.3);
      const paul = std(world, 0xd9a441, 0.5, 0.6);
      part(torso, boxG(0.16, 0.09, 0.2), paul, -0.27, 0.52, 0);            // amber pauldrons
      part(torso, boxG(0.16, 0.09, 0.2), paul, 0.27, 0.52, 0);
      part(torso, boxG(0.34, 0.03, 0.03), dark, 0, 0.4, 0.13);             // ribbed chest rig
      part(torso, boxG(0.34, 0.03, 0.03), dark, 0, 0.32, 0.13);
      part(torso, boxG(0.34, 0.03, 0.03), dark, 0, 0.24, 0.13);
      part(torso, boxG(0.46, 0.24, 0.32), coat, 0, 0.0, 0);
      part(torso, boxG(0.2, 0.7, 0.03), coat, -0.11, -0.32, -0.15, 0.06, 0, 0.05);
      part(torso, boxG(0.2, 0.7, 0.03), coat, 0.11, -0.32, -0.15, 0.06, 0, -0.05);
      part(torso, boxG(0.07, 0.16, 0.09), dark, 0.2, 0.0, 0.1);            // holstered sidearm
      break;
    }
    case 'guard': {
      part(head, boxG(0.25, 0.21, 0.27), trim, 0, 0.19, 0);                // angular helmet
      part(head, boxG(0.26, 0.06, 0.28), coat, 0, 0.28, 0);
      part(head, boxG(0.21, 0.05, 0.03), visorMat, 0, 0.15, 0.125);        // magenta visor strip
      part(torso, boxG(0.15, 0.1, 0.21), trim, -0.27, 0.52, 0);            // shoulder pads
      part(torso, boxG(0.15, 0.1, 0.21), trim, 0.27, 0.52, 0);
      part(torso, boxG(0.3, 0.26, 0.04), metal, 0, 0.34, 0.13);            // chest plate
      part(torso, boxG(0.44, 0.22, 0.3), coat, 0, 0.01, 0);
      part(torso, boxG(0.15, 0.36, 0.03), coat, -0.09, -0.18, 0.14);       // short front flaps
      part(torso, boxG(0.15, 0.36, 0.03), coat, 0.09, -0.18, 0.14);
      const rifle = new THREE.Group();
      rifle.position.set(0.15, 0.2, 0.18);
      rifle.rotation.set(0.25, 0, 0);
      part(rifle, boxG(0.05, 0.07, 0.6), dark, 0, 0, 0);
      part(rifle, boxG(0.04, 0.04, 0.24), metal, 0, 0.01, 0.4);
      part(rifle, boxG(0.06, 0.11, 0.14), std(world, 0x4a3b28, 0.9, 0.1), 0, -0.03, -0.32);
      torso.add(rifle);
      break;
    }
    case 'engineer': {
      part(head, boxG(0.22, 0.07, 0.24), dark, 0, 0.27, -0.01);
      part(head, cylG(0.045, 0.045, 0.02, 8), visorMat, 0.07, 0.16, 0.115, Math.PI / 2); // monocle
      part(head, boxG(0.03, 0.05, 0.06), metal, -0.11, 0.16, 0.02);        // temple datajack
      part(torso, boxG(0.44, 0.04, 0.05), trim, 0, 0.48, 0.1);             // ribbed harness
      part(torso, boxG(0.05, 0.4, 0.05), trim, -0.15, 0.3, 0.12);
      part(torso, boxG(0.05, 0.4, 0.05), trim, 0.15, 0.3, 0.12);
      part(torso, boxG(0.44, 0.22, 0.3), coat, 0, 0.01, 0);
      part(torso, boxG(0.18, 0.6, 0.03), coat, -0.1, -0.28, -0.14, 0.07, 0, 0.05);
      part(torso, boxG(0.18, 0.6, 0.03), coat, 0.1, -0.28, -0.14, 0.07, 0, -0.05);
      part(torso, boxG(0.09, 0.18, 0.15), coat, -0.15, 0.55, 0.01, 0.12, 0, 0.35);
      part(torso, boxG(0.09, 0.18, 0.15), coat, 0.15, 0.55, 0.01, 0.12, 0, -0.35);
      const slate = part(arms[0].elbow, boxG(0.11, 0.15, 0.02), dark, -0.02, -0.3, 0.09, 0.5);
      part(slate, boxG(0.09, 0.12, 0.005), seamMat, 0, 0, 0.012);          // diagnostic slate
      break;
    }
    case 'ascetic': {
      if (kneel) part(root, coneG(0.42, 0.62, 8), coat, 0, 0.31, 0);       // cassock pile
      else part(torso, boxG(0.48, 0.6, 0.38), coat, 0, -0.28, 0);          // cassock skirt
      part(head, coneG(0.2, 0.3, 4), coat, 0, 0.24, -0.03);                // angular hood
      part(head, boxG(0.24, 0.16, 0.1), coat, 0, 0.14, -0.12);
      part(head, boxG(0.05, 0.04, 0.02), visorMat, 0.06, 0.16, 0.115);     // ocular implant lens
      part(head, cylG(0.02, 0.025, 0.05, 6), metal, -0.06, 0.0, -0.08);   // neural neck jacks
      part(head, cylG(0.02, 0.025, 0.05, 6), metal, 0.06, 0.0, -0.08);
      part(torso, boxG(0.14, 0.05, 0.18), metal, -0.26, 0.53, 0);          // cable-ribbed shoulders
      part(torso, boxG(0.14, 0.05, 0.18), metal, 0.26, 0.53, 0);
      part(torso, boxG(0.15, 0.02, 0.19), trim, -0.26, 0.48, 0);
      part(torso, boxG(0.15, 0.02, 0.19), trim, 0.26, 0.48, 0);
      part(torso, boxG(0.06, 0.56, 0.02), std(world, 0xb08d3e, 0.6, 0.4), 0.02, 0.3, 0.13, 0, 0, 0.55);
      part(torso, boxG(0.05, 0.05, 0.03), basic(world, 0xd9a441), -0.08, 0.42, 0.14); // votive cell
      break;
    }
    default: { // pilgrim — head wrap, amber ocular band, coarse robe, rifle if armed
      part(head, boxG(0.23, 0.1, 0.25), trim, 0, 0.26, 0);
      part(head, boxG(0.17, 0.04, 0.03), visorMat, 0, 0.16, 0.115);
      part(torso, boxG(0.46, 0.55, 0.36), coat, 0, -0.25, 0);
      part(torso, boxG(0.44, 0.05, 0.34), std(world, 0x6a5c42, 0.95, 0), 0, 0.06, 0);
      if (spec.armed) {
        const rifle = new THREE.Group();
        rifle.position.set(0.16, 0.16, 0.16);
        rifle.rotation.set(0.35, 0, 0);
        part(rifle, boxG(0.05, 0.07, 0.55), dark, 0, 0, 0);
        part(rifle, boxG(0.04, 0.04, 0.2), metal, 0, 0.01, 0.35);
        part(rifle, boxG(0.05, 0.1, 0.12), std(world, 0x4a3b28, 0.9, 0.1), 0, -0.02, -0.3);
        torso.add(rifle);
      }
      break;
    }
  }

  // ---- invisible conversation pick volume ----
  const pick = new THREE.Mesh(boxG(0.78, kneel ? 1.1 : 1.85, 0.78),
    new THREE.MeshBasicMaterial({ visible: false }));
  pick.position.y = kneel ? 0.55 : 0.92;
  root.add(pick);

  const rig = {
    root, torso, head,
    armL: arms[0].arm, armR: arms[1].arm,
    elbowL: arms[0].elbow, elbowR: arms[1].elbow,
    legL: legs[0].leg, legR: legs[1].leg,
    kneeL: legs[0].knee, kneeR: legs[1].knee,
    visorMat, visorBase: pal.visor, seamMat, pick,
    phase: Math.random() * Math.PI * 2,
    walk: 0, _lx: null, _lz: null, hipY, kneel,
  };
  // a real person if their files are there, else the sculpted guard or the box figure
  if (!dressPerson(world, rig, spec) && spec.archetype === 'guard' && !kneel) dressGuard(world, rig, spec.faction);
  return rig;
}

// Procedural animation: breathing, weight shift, walk/flee cycles, aim
// posture, head-tracking within ~7 m while non-hostile, and talk gestures.
// Dead/unconscious rigs are skipped — ai.js owns their fallen poses, and on
// revive/load the next call settles every limb back to the rest pose.
export function animateCharacter(rig, npc, dt, t, playerPos) {
  if (!rig || !npc) return;
  if (npc.state === 'dead' || npc.state === 'unconscious') return;
  dt = Math.min(0.05, dt || 0.016);
  t = t || 0;
  const ph = rig.phase;

  // breathing + weight shift
  rig.torso.position.y = rig.hipY + Math.sin(t * 1.6 + ph) * 0.012;
  rig.torso.rotation.z = Math.sin(t * 0.5 + ph) * 0.02;
  let lean = Math.sin(t * 0.9 + ph) * 0.02;
  // Extra 20: kneeling pilgrims rock on the turbine pump levers in the shared
  // hydraulic rhythm; pumpPhase lets rows drift a hair without breaking sync.
  const pumping = npc.kneel && npc.state !== 'flee';
  let rock = 0;
  if (pumping) {
    rock = Math.sin(t * PUMP_FREQ + (npc.pumpPhase || 0));
    lean = 0.26 + rock * 0.22;
    rig.torso.position.y = rig.hipY - Math.max(0, rock) * 0.035;
    rig.armL.rotation.x = rig.armR.rotation.x = -0.78 - rock * 0.22;
    rig.armL.rotation.z = -0.06;
    rig.armR.rotation.z = 0.06;
    rig.elbowL.rotation.x = rig.elbowR.rotation.x = -0.35 + rock * 0.18;
    // folded-pose resets (Round 2 review): the walk branch never runs for a
    // kneeling kneeler, so a pilgrim who fled mid-walk would keep the stride
    // legs forever — snap back to the rig's kneel pose and a squared torso
    rig.torso.rotation.y = 0;
    rig.legL.rotation.x = -1.45; rig.kneeL.rotation.x = 1.5;
    rig.legR.rotation.x = -1.35; rig.kneeR.rotation.x = 1.55;
  }
  const fl = npc.flinchT > 0 ? npc.flinchT / FLINCH : 0;
  if (fl > 0) { lean -= 0.55 * fl; rig.torso.rotation.z += 0.22 * fl; }

  // speed read from the position delta (ai.js owns movement)
  const dx = rig._lx == null ? 0 : npc.pos.x - rig._lx;
  const dz = rig._lz == null ? 0 : npc.pos.z - rig._lz;
  const speed = Math.hypot(dx, dz) / Math.max(0.004, dt);
  rig._lx = npc.pos.x;
  rig._lz = npc.pos.z;

  const aiming = npc.state === 'alert' || npc.telegraph > 0;
  const walking = !npc.kneel || npc.state === 'flee';
  if (walking && speed > 0.25) {
    rig.walk += dt * (2.6 + speed * 1.5);
    const amp = Math.min(0.6, 0.2 + speed * 0.12);
    const s = Math.sin(rig.walk);
    rig.legL.rotation.x = s * amp;
    rig.legR.rotation.x = -s * amp;
    rig.kneeL.rotation.x = Math.max(0, -s) * amp * 1.2;
    rig.kneeR.rotation.x = Math.max(0, s) * amp * 1.2;
    rig.torso.rotation.y = s * 0.06;
    if (!aiming) {
      rig.armL.rotation.x = -s * amp * 0.7;
      rig.armR.rotation.x = s * amp * 0.7;
    }
  } else if (walking) {
    const k = Math.min(1, dt * 8);
    rig.legL.rotation.x += (0 - rig.legL.rotation.x) * k;
    rig.legR.rotation.x += (0 - rig.legR.rotation.x) * k;
    rig.kneeL.rotation.x += (0 - rig.kneeL.rotation.x) * k;
    rig.kneeR.rotation.x += (0 - rig.kneeR.rotation.x) * k;
    rig.torso.rotation.y *= 1 - k;
    if (!aiming) {
      rig.armL.rotation.x = Math.sin(t * 1.1 + ph) * 0.045;
      rig.armR.rotation.x = Math.sin(t * 1.1 + ph + 1.7) * 0.045;
      rig.armL.rotation.z = 0.06;
      rig.armR.rotation.z = -0.06;
    }
  }

  // combat aim posture: arms up and forward, slight lean
  if (aiming) {
    const k = Math.min(1, dt * 10);
    rig.armL.rotation.x += (-1.3 - rig.armL.rotation.x) * k;
    rig.armR.rotation.x += (-1.35 - rig.armR.rotation.x) * k;
    rig.armL.rotation.z *= 1 - k;
    rig.armR.rotation.z *= 1 - k;
    lean += 0.07;
  }

  // head: track the player within ~7 m while non-hostile, else slow scan
  let hy = Math.sin(t * 0.3 + ph) * 0.45;
  let hp = pumping ? 0.22 + rock * 0.08 : 0;   // bow with the rhythm; close-range tracking below still wins
  if (playerPos && !aiming) {
    const px = playerPos.x - npc.pos.x;
    const pz = playerPos.z - npc.pos.z;
    const d = Math.hypot(px, pz);
    if (d < 7) {
      let want = Math.atan2(px, pz) - npc.yaw;
      while (want > Math.PI) want -= Math.PI * 2;
      while (want < -Math.PI) want += Math.PI * 2;
      hy = Math.max(-1.05, Math.min(1.05, want));
      const dy = (playerPos.y + 1.3) - (npc.pos.y + (npc.kneel ? 1.0 : 1.6));
      hp = Math.max(-0.35, Math.min(0.35, -Math.atan2(dy, Math.max(0.6, d))));
    }
  }
  // Blend toward the whole pose. Adding a nod or hit to the last frame
  // compounds at high refresh rates and tips the head past the eyeline.
  if (npc.talking) hp += Math.sin(t * 5.2 + ph) * 0.05;
  if (fl > 0) hp -= 0.35 * fl;
  const hk = 1 - Math.exp(-dt * 6);
  rig.head.rotation.y += (hy - rig.head.rotation.y) * hk;
  rig.head.rotation.x += (hp - rig.head.rotation.x) * (fl > 0 ? 1 - Math.exp(-dt * 24) : hk);

  // talkable contacts turn their torso toward a nearby player
  if (npc.dialogueId && !aiming && npc.state !== 'flee' && playerPos) {
    const tpx = playerPos.x - npc.pos.x, tpz = playerPos.z - npc.pos.z;
    const tpd = Math.hypot(tpx, tpz);
    let twant = 0;
    if (tpd < 4.5 && tpd > 0.4) {
      twant = Math.atan2(tpx, tpz) - npc.yaw;
      while (twant > Math.PI) twant -= Math.PI * 2;
      while (twant < -Math.PI) twant += Math.PI * 2;
      twant = Math.max(-0.6, Math.min(0.6, twant));
    }
    rig.torso.rotation.y += (twant - rig.torso.rotation.y) * Math.min(1, dt * 4);
  }
  // telegraph: rifle arms snap up a beat before the bolt leaves the barrel
  if (npc.telegraph > 0) {
    const tk = Math.min(1, dt * 14);
    rig.armR.rotation.x += (-1.55 - rig.armR.rotation.x) * tk;
    rig.elbowR.rotation.x += (-0.12 - rig.elbowR.rotation.x) * tk;
    rig.armL.rotation.x += (-1.25 - rig.armL.rotation.x) * tk;
    rig.elbowL.rotation.x += (-0.6 - rig.elbowL.rotation.x) * tk;
    lean += 0.06;
  }
  rig.torso.rotation.x = lean;

  // Right-hand emphasis while a conversation is open.
  if (npc.talking) {
    rig.elbowR.rotation.x = -0.35 + Math.sin(t * 2.7 + ph) * 0.12;
  } else if (npc.telegraph <= 0 && !pumping) {
    rig.elbowL.rotation.x += (-0.15 - rig.elbowL.rotation.x) * Math.min(1, dt * 6);
    rig.elbowR.rotation.x += (-0.15 - rig.elbowR.rotation.x) * Math.min(1, dt * 6);
  }
  if (rig.gun) holdRifle(rig, aiming || npc.telegraph > 0, dt);
  if (rig.person) animatePerson(rig, npc, dt, t, playerPos);
}
