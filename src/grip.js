// grip.js: a person's hands closed round what they hold. The arm carries the
// palm to a place on the object, the wrist turns the way that place asks for,
// and each finger bends round it. Works on any Rocketbox body, both hands.
import * as THREE from 'three';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const _x = V(), _y = V(), _z = V(), _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _p = new THREE.Quaternion(), _r = new THREE.Quaternion(), _hand = new THREE.Quaternion();
const _s = V(), _el = V(), _h = V(), _t = V(), _d = V(), _w = V(), _f = V(), _n = V();

// The turn that carries +X to the way the fingers point and +Y to the way the palm faces.
function basis(f, p, out) {
  _x.copy(f).normalize(); _y.copy(p).addScaledVector(_x, -p.dot(_x)).normalize(); _z.crossVectors(_x, _y);
  return out.setFromRotationMatrix(_m.makeBasis(_x, _y, _z));
}

// Where each hand goes on the guards' rifle, in the rifle's own space: +Z is the
// muzzle, +Y is up and +X is the holder's left. at: middle of the palm, f: fingers,
// p: palm faces, c: bends of thumb, index, middle, ring, little (0 to 1), t: thumb swing.
const grip = (at, f, p, c, t, back) => ({ at: V(...at), q: basis(V(...f), V(...p), new THREE.Quaternion()), c, t, back });
export const RIFLE = {
  R: grip([-0.026, -0.026, -0.02], [0.1, -0.32, 1], [1, 0, -0.08], [0.35, 0.35, 0.86, 0.9, 0.92], 0.5),
  L: grip([0.006, 0.016, 0.3], [-1, 0.12, 0.3], [0.1, 1, 0], [0.3, 0.6, 0.64, 0.66, 0.66], 0.3, 0.2),
};

// Read one hand while the body still stands as it was modelled.
export function readHand(scene, side) {
  const bone = (n) => scene.getObjectByName(`Bip01_${side}_${n}`);
  const upper = bone('UpperArm'), fore = bone('Forearm'), hand = bone('Hand');
  if (!upper || !fore || !hand || !bone('Finger2') || !bone('Finger1') || !bone('Finger4')) return null;
  const at = (b) => b.getWorldPosition(V());
  const wrist = at(hand), middle = at(bone('Finger2'));
  const f = middle.clone().sub(wrist).normalize(), a = at(bone('Finger1')).sub(at(bone('Finger4')));
  const p = (side === 'L' ? V().crossVectors(f, a) : V().crossVectors(a, f)).normalize();
  a.crossVectors(side === 'L' ? p : f, side === 'L' ? f : p).normalize();
  const local = (b, dir) => dir.clone().applyQuaternion(b.getWorldQuaternion(new THREE.Quaternion()).invert()).normalize();
  const close = V().crossVectors(f, p), swing = V().crossVectors(a, p), joints = [];
  for (let i = 0; i < 5; i++) for (let j = 0; j < 3; j++) {
    const b = bone('Finger' + i + (j || ''));
    if (!b) continue;
    const axis = i ? close : V().crossVectors(at(bone('Finger02')).sub(at(bone('Finger0'))).normalize(), p.clone().multiplyScalar(0.55).addScaledVector(a, -0.85));
    joints.push({ b, i, j, rest: b.quaternion.clone(), axis: local(b, axis), swing: local(b, swing) });
  }
  return { at: V(), side, upper, fore, hand, joints, palm: middle.distanceTo(wrist) * 0.78, rest: basis(local(hand, f), local(hand, p), new THREE.Quaternion()).invert() };
}

// Turn a bone by a rotation given in world space.
function turn(bone, q) {
  bone.parent.getWorldQuaternion(_p);
  bone.quaternion.premultiply(_p).premultiply(q).premultiply(_p.invert());
  bone.updateMatrixWorld(true);
}

export function hold(rig, h, object, g) {
  const { upper, fore, hand } = h, out = h.side === 'L' ? 1 : -1;
  object.getWorldQuaternion(_hand).multiply(g.q);
  _f.set(1, 0, 0).applyQuaternion(_hand); _n.set(0, 1, 0).applyQuaternion(_hand);
  upper.getWorldPosition(_s); fore.getWorldPosition(_el); hand.getWorldPosition(_h);
  const a = _s.distanceTo(_el), b = _el.distanceTo(_h);
  // The wrist is a palm's length behind the middle of the palm, and a little above it.
  // A short arm takes hold further back along the fore-end, as anyone would.
  h.at.copy(g.at);
  for (;;) {
    object.localToWorld(_t.copy(h.at)).addScaledVector(_f, -h.palm).addScaledVector(_n, -0.012).sub(_s);
    if (!g.back || h.at.z <= g.back || _t.length() < a + b - 0.01) break;
    h.at.z -= 0.01;
  }
  const len = Math.min(a + b - 0.004, Math.max(0.12, _t.length()));
  _t.normalize();
  rig.root.getWorldQuaternion(_r);
  _w.set(0.45 * out, -1, -0.25).applyQuaternion(_r);
  _w.addScaledVector(_t, -_w.dot(_t)).normalize();
  const c = Math.max(-1, Math.min(1, (a * a + len * len - b * b) / (2 * a * len)));
  const elbow = _d.copy(_t).multiplyScalar(c).addScaledVector(_w, Math.sqrt(1 - c * c));
  const goal = _w.copy(_t).multiplyScalar(len).addScaledVector(elbow, -a).normalize();
  turn(upper, _q.setFromUnitVectors(_h.copy(_el).sub(_s).normalize(), elbow));
  fore.getWorldPosition(_el); hand.getWorldPosition(_h);
  turn(fore, _q.setFromUnitVectors(_h.sub(_el).normalize(), goal));
  fore.getWorldQuaternion(_p);
  hand.quaternion.copy(_p.invert()).multiply(_hand).multiply(h.rest);
  for (const k of h.joints) {
    const bend = g.c[k.i] * (k.i ? [1.15, 1.6, 1.0][k.j] : [0.35, 0.7, 0.95][k.j]);
    k.b.quaternion.copy(k.rest);
    if (!k.i && !k.j) k.b.quaternion.multiply(_q.setFromAxisAngle(k.swing, g.t));
    k.b.quaternion.multiply(_q.setFromAxisAngle(k.axis, bend));
  }
  hand.updateMatrixWorld(true);
}

// How far the middle of the palm is from where it should be, for the tests.
export function miss(h, object, g) {
  object.updateWorldMatrix(true, false);
  h.hand.getWorldPosition(_h);
  object.getWorldQuaternion(_hand).multiply(g.q);
  _f.set(1, 0, 0).applyQuaternion(_hand); _n.set(0, 1, 0).applyQuaternion(_hand);
  return _h.addScaledVector(_f, h.palm).addScaledVector(_n, 0.012).distanceTo(object.localToWorld(_t.copy(h.at)));
}
