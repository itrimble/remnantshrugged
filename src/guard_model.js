// guard_model.js: the sculpted guard (art/guard.sculta) worn by the same joints
// the box figure used, with a rifle held in both hands. If the model can't be
// read, dressGuard() leaves the box figure as it was.
import * as THREE from 'three';
import { loadModel } from './models.js';

const PARTS = readParts(await loadModel('./models/guard/guard.glb'));
const UPPER = 0.30, FORE = 0.31;          // shoulder to elbow, elbow to palm
const AIM_TURN = -0.7;                    // how far the chest turns side-on to aim
const TINT = {
  sluice: { cloth: 0x20252c, plate: 0x55616c },
  calder: { cloth: 0x2a231b, plate: 0x63523d },
};

// joint -> material name -> geometry, turned to face the game's +Z.
function readParts(scene) {
  if (!scene) return null;
  const out = {};
  scene.updateMatrixWorld(true);
  scene.traverse((o) => {
    if (!o.isMesh) return;
    const [joint, mat] = (o.name || o.parent.name).split('_');
    const g = o.geometry.clone().applyMatrix4(o.matrixWorld).rotateY(-Math.PI / 2);
    (out[joint] ||= {})[mat] = g;
  });
  return out;
}

const mats = new Map();
function materials(world, faction) {
  const key = TINT[faction] ? faction : 'sluice';
  if (!mats.has(key)) {
    const T = world.tex, c = TINT[key];
    mats.set(key, {
      cloth: new THREE.MeshStandardMaterial({ color: c.cloth, roughness: 1, metalness: 0, roughnessMap: T.canvasRough, normalMap: T.canvasN, userData: { envScale: 0.4 } }),
      plate: new THREE.MeshStandardMaterial({ color: c.plate, roughness: 0.75, metalness: 0.55, roughnessMap: T.hullRough, normalMap: T.hullN, normalScale: new THREE.Vector2(0.35, 0.35) }),
      dark: new THREE.MeshStandardMaterial({ color: 0x0e1013, roughness: 0.62, metalness: 0.2 }),
    });
  }
  return mats.get(key);
}

export function dressGuard(world, rig, faction) {
  if (!PARTS) return;
  const m = { ...materials(world, faction), glow: rig.visorMat };
  const wear = (joint, name, mirrored) => {
    for (const o of [...joint.children]) if (!o.isGroup) joint.remove(o);
    for (const mat in PARTS[name]) {
      const mesh = new THREE.Mesh(PARTS[name][mat], m[mat]);
      if (mirrored) mesh.scale.x = -1;
      mesh.castShadow = mat !== 'glow';
      mesh.receiveShadow = mat !== 'glow';
      joint.add(mesh);
    }
  };
  // the old rifle is the only group on the torso that isn't a joint
  for (const o of [...rig.torso.children]) if (o.isGroup && o !== rig.head && o !== rig.armL && o !== rig.armR) rig.torso.remove(o);
  wear(rig.torso, 'torso'); wear(rig.head, 'head');
  wear(rig.armR, 'arm'); wear(rig.elbowR, 'elbow'); wear(rig.legR, 'leg'); wear(rig.kneeR, 'knee');
  wear(rig.armL, 'arm', true); wear(rig.elbowL, 'elbow', true); wear(rig.legL, 'leg', true); wear(rig.kneeL, 'knee', true);

  giveRifle(world, rig, faction);
}

// A rifle for anyone who fights, with the chest and neck turning round it.
export function giveRifle(world, rig, faction) {
  if (!PARTS) return;
  const m = { ...materials(world, faction), glow: rig.visorMat };
  // the chest turns side-on to shoulder the rifle while the face stays forward
  rig.waist = new THREE.Group(); rig.root.add(rig.waist); rig.waist.add(rig.torso);
  rig.neck = new THREE.Group(); rig.torso.add(rig.neck); rig.neck.add(rig.head);
  rig.gun = new THREE.Group(); rig.torso.add(rig.gun);
  for (const mat in PARTS.rifle) { const mesh = new THREE.Mesh(PARTS.rifle[mat], m[mat]); mesh.castShadow = mat !== 'glow'; rig.gun.add(mesh); }
  rig.muzzle = new THREE.Object3D(); rig.muzzle.position.set(0, 0.06, 0.70); rig.gun.add(rig.muzzle);
  rig.aimK = 0;
  holdRifle(rig, false, 0);
}

const pose = (x, y, z, dx, dy, dz, ux, uy, uz) => {
  const f = new THREE.Vector3(dx, dy, dz).normalize();
  const r = new THREE.Vector3(ux, uy, uz).cross(f).normalize();
  return { p: new THREE.Vector3(x, y, z), q: new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(r, f.clone().cross(r), f)) };
};
const CARRY = pose(-0.10, 0.17, 0.25, 0.75, -0.50, 0.34, -0.35, 0.80, 0.45);
const AIM = pose(0.035, 0.44, 0.35, -Math.sin(AIM_TURN), 0, Math.cos(AIM_TURN), 0, 1, 0);
export const GRIP = new THREE.Vector3(0, -0.02, -0.005), FOREND = new THREE.Vector3(0, 0.03, 0.25);

export function holdRifle(rig, aiming, dt) {
  rig.aimK += ((aiming ? 1 : 0) - rig.aimK) * Math.min(1, dt * 9);
  const k = rig.aimK;
  rig.waist.rotation.y = AIM_TURN * k;
  rig.neck.rotation.y = -AIM_TURN * k;
  rig.gun.position.lerpVectors(CARRY.p, AIM.p, k);
  rig.gun.quaternion.slerpQuaternions(CARRY.q, AIM.q, k);
  // the rig's "L" side is on the wearer's right
  reach(rig.armL, rig.elbowL, rig.gun, GRIP, -0.45);
  reach(rig.armR, rig.elbowR, rig.gun, FOREND, 0.45);
}

const _t = new THREE.Vector3(), _d = new THREE.Vector3(), _pole = new THREE.Vector3();
const _x = new THREE.Vector3(), _y = new THREE.Vector3(), _z = new THREE.Vector3(), _m = new THREE.Matrix4();
// Bend one arm so its palm lands on a point of the rifle; the elbow hangs down and out.
function reach(arm, elbow, gun, point, out) {
  _t.copy(point).applyQuaternion(gun.quaternion).add(gun.position).sub(arm.position);
  const len = Math.min(UPPER + FORE - 0.004, Math.max(0.12, _t.length()));
  _d.copy(_t).normalize();
  const cosA = (UPPER * UPPER + len * len - FORE * FORE) / (2 * UPPER * len);
  const sinA = Math.sqrt(Math.max(0, 1 - cosA * cosA));
  _pole.set(out, -1, -0.25).addScaledVector(_d, -_pole.dot(_d)).normalize();
  _y.copy(_d).multiplyScalar(cosA).addScaledVector(_pole, sinA);        // upper-arm direction
  _z.copy(_d).multiplyScalar(len).addScaledVector(_y, -UPPER);          // forearm
  const bend = Math.acos(Math.max(-1, Math.min(1, _z.dot(_y) / FORE)));
  _z.addScaledVector(_y, -_z.dot(_y)).normalize();
  _y.negate();
  _x.crossVectors(_y, _z);
  arm.quaternion.setFromRotationMatrix(_m.makeBasis(_x, _y, _z));
  elbow.rotation.set(-bend, 0, 0);
}
