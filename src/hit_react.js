// hit_react.js — bullets test the body you can see, and people react to them.
import * as THREE from 'three';
import { collapse } from './people.js';

export const FLINCH = 0.42;      // seconds of stagger after a hit
const FALL = 1.0;                // seconds from standing to the ground
const REACH = 1.4;               // broad check round the middle of the body

const _rc = new THREE.Raycaster();
_rc.layers.enableAll();
const _mid = new THREE.Vector3();
const _hits = [];

// Nearest visible body part on the ray, or null. The invisible conversation
// box around each person never stops a bullet.
export function hitBody(npc, ray, maxDist) {
  _mid.set(npc.pos.x, npc.pos.y + 0.95, npc.pos.z);
  if (ray.distanceSqToPoint(_mid) > REACH * REACH) return null;
  _rc.ray.copy(ray);
  _rc.near = 0;
  _rc.far = maxDist;
  _hits.length = 0;
  npc.mesh.updateMatrixWorld(true);
  _rc.intersectObject(npc.mesh, true, _hits);
  for (const h of _hits) {
    if (h.object === npc.rig.pick || !h.object.visible) continue;
    let head = !!npc.rig.headBone && h.point.distanceTo(npc.rig.headBone.getWorldPosition(_mid)) < 0.2;
    for (let o = h.object; o && o !== npc.mesh; o = o.parent) if (o === npc.rig.head) head = true;
    return { npc, point: h.point.clone(), dist: h.distance, headshot: head };
  }
  return null;
}

// How high the root sits when a box figure is on its back.
export const lieHeight = (npc) => (npc.rig && npc.rig.person ? 0.14 : 0.3);
export const hash = (id) => { let h = 7; for (const c of id) h = (h * 31 + c.charCodeAt(0)) >>> 0; return h; };

export function startFall(npc) { npc.fallT = FALL; npc.talking = false; npc.mouth = undefined; poseFall(npc, 0); }

export function poseFall(npc, dt) {
  if (!(npc.fallT > 0)) return;
  npc.fallT = Math.max(0, npc.fallT - dt);
  layOut(npc, 1 - npc.fallT / FALL);
}

// How a body lies: the same every time for the same person, so a saved game,
// an act of the story and a bullet all leave them in one pose.
export function layOut(npc, k = 1) {
  npc.mesh.position.copy(npc.pos);
  npc.mesh.rotation.set(0, npc.yaw, 0);
  if (npc.rig && npc.rig.person) { collapse(npc.rig, npc, k, hash(npc.id)); return; }
  npc.mesh.rotation.x = -Math.PI / 2 * k * k;
  npc.mesh.position.y = npc.pos.y + lieHeight(npc) * k * k;
}
