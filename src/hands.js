// hands.js: Varga's own two arms (Microsoft Rocketbox, MIT), seen from his eyes.
// Each hand is told where to be, which way its fingers point and which way the
// palm faces; the elbow and shoulder follow. Everything is in camera space and
// on layer 1, with the tools. If the file can't be read, the tools float as before.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { setLayerTree } from './post.js';
import { fitFingers } from './pistol_grip.js';

const DIR = './models/arms/';
const V = (x, y, z) => new THREE.Vector3(x, y, z);
const loaded = await (async () => {
  const pics = new THREE.TextureLoader();
  const pic = async (kind, srgb) => {
    const t = await pics.loadAsync(`${DIR}arms_${kind}.webp`);
    t.flipY = false; t.anisotropy = 8;
    if (srgb) t.colorSpace = THREE.SRGBColorSpace;
    return t;
  };
  const [gltf, map, normalMap, roughnessMap] = await Promise.all([new GLTFLoader().loadAsync(DIR + 'arms.glb'), pic('color', true), pic('normal'), pic('rough')]);
  const material = new THREE.MeshStandardMaterial({ name: 'arms', map, normalMap, roughnessMap });
  // A little sky bounce on the raised hand. A layer-specific light would
  // change the lighting program for every material in the preload pass.
  material.onBeforeCompile = shader => {
    shader.fragmentShader = shader.fragmentShader.replace('#include <lights_fragment_end>', `
      #include <lights_fragment_end>
      float bounce = max(0., dot(normal, normalize(vec3(-.42, .55, .78))));
      reflectedLight.indirectDiffuse += diffuseColor.rgb * vec3(.134, .179, .219) * bounce;
    `);
  };
  material.customProgramCacheKey = () => 'rs-arms-bounce';
  return { scene: gltf.scene, material };
})().catch((error) => { console.warn('Arms not loaded', error); return null; });

const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion();
const _x = V(), _y = V(), _z = V(), _d = V(), _pole = V(), _elbow = V(), _wrist = V();

// A turn that carries one pair of directions on to another.
function basis(f, p, out) {
  _x.copy(f).normalize(); _y.copy(p).addScaledVector(_x, -p.dot(_x)).normalize(); _z.crossVectors(_x, _y);
  return out.setFromRotationMatrix(_m.makeBasis(_x, _y, _z));
}

class Arm {
  constructor(root, side) {
    const s = side === 'L' ? 'L' : 'R';
    const bone = (n) => root.getObjectByName(`Bip01_${s}_${n}`);
    this.side = s; this.root = root;
    this.upper = bone('UpperArm'); this.fore = bone('Forearm'); this.hand = bone('Hand');
    const at = (b) => b.getWorldPosition(V()), turnOf = (b) => b.getWorldQuaternion(new THREE.Quaternion());
    const wrist = at(this.hand), index = at(bone('Finger1')), middle = at(bone('Finger2')), pinky = at(bone('Finger4'));
    const f = middle.clone().sub(wrist).normalize(), a = index.clone().sub(pinky);
    const p = s === 'L' ? V().crossVectors(f, a) : V().crossVectors(a, f);
    p.normalize(); a.crossVectors(s === 'L' ? p : f, s === 'L' ? f : p).normalize();
    this.lenA = at(this.upper).distanceTo(at(this.fore)); this.lenB = at(this.fore).distanceTo(wrist);
    // how far the middle of the palm is from the wrist: along the fingers, and out of the palm
    this.palm = middle.distanceTo(wrist) * 0.78;
    const local = (b, dir) => dir.clone().applyQuaternion(turnOf(b).invert()).normalize();
    this.restHand = basis(local(this.hand, f), local(this.hand, p), new THREE.Quaternion()).invert();
    const along = (b, c) => c.position.clone().normalize();
    this.restFore = basis(along(this.fore, this.hand), local(this.fore, p), new THREE.Quaternion()).invert();
    this.restUpper = basis(along(this.upper, this.fore), local(this.upper, p), new THREE.Quaternion()).invert();
    // every finger joint closes towards the palm; the thumb also swings across it
    const close = V().crossVectors(f, p), swing = V().crossVectors(a, p);
    this.joints = [];
    for (let i = 0; i < 5; i++) for (let j = 0; j < 3; j++) {
      const b = bone('Finger' + i + (j || ''));
      const axis = i ? close : V().crossVectors(at(bone('Finger02')).sub(at(bone('Finger0'))).normalize(), p.clone().multiplyScalar(0.55).addScaledVector(a, -0.85));
      this.joints.push({ b, i, j, rest: b.quaternion.clone(), axis: local(b, axis), swing: local(b, swing) });
    }
    fitFingers(this, GRIPS.rivet_pistol[s], basis);
    if (s === 'R') {
      fitFingers(this, GRIPS.smoke_canister.R, basis, 'barrel');
      fitFingers(this, GRIPS.jammer_pod.R, basis, 'pod');
    }
    this.elbowAt = V(0, 0, 0); this.wristAt = V(0, 0, 0);
    this.pos = V(0, -2, 0); this.quat = new THREE.Quaternion();
  }

  // fingers: [thumb, index, middle, ring, little], each a bend from 0 (straight) to 1 (fist);
  // swing: how far the thumb comes across the palm.
  curl(fingers, swing, brace, clearIndex, grip) {
    for (const k of this.joints) {
      const bend = fingers[k.i] * (k.i ? [1.15, 1.6, 1.0][k.j] : [0.35, 0.7, 0.95][k.j]);
      k.b.quaternion.copy(k.rest);
      if (!k.i && !k.j) k.b.quaternion.multiply(_q.setFromAxisAngle(k.swing, swing));
      k.b.quaternion.multiply(_q.setFromAxisAngle(k.axis, bend));
      if (brace) {
        k.b.quaternion.slerp(k[grip], brace);
        if (clearIndex && k.clear) k.b.quaternion.slerp(k.clear, clearIndex);
        if (grip === 'contact' && this.side === 'R' && k.i === 1 && k.j === 1 && fingers[1] > .3) {
          k.b.quaternion.multiply(_q.setFromAxisAngle(k.axis, (fingers[1] - .3) * brace * .44));
        }
      }
    }
  }

  // pos: middle of the palm; quat: from basis(fingers, palm). Both in camera space.
  reach(shoulder, brace, gesture) {
    const { upper, fore, hand } = this;
    _d.set(1, 0, 0).applyQuaternion(this.quat);                       // fingers
    const palm = _y.set(0, 1, 0).applyQuaternion(this.quat).clone();
    _wrist.copy(this.pos).addScaledVector(_d, -this.palm).addScaledVector(palm, -0.012);
    const S = _pole.copy(shoulder);
    // Lift and draw the shoulder back as the forearm comes up to eye level.
    S.y += .115 * (brace + gesture);
    S.z += .122 * brace - .035 * gesture;
    const to = V().subVectors(_wrist, S);
    let far = to.length();
    const max = (this.lenA + this.lenB) * 0.985;
    if (far > max) { S.addScaledVector(to, (far - max) / far); to.subVectors(_wrist, S); far = max; }
    to.normalize();
    const k = (this.lenA * this.lenA - this.lenB * this.lenB + far * far) / (2 * far);
    const h = Math.sqrt(Math.max(0, this.lenA * this.lenA - k * k));
    const down = V(this.side === 'R' ? 0.45 : -0.45, -1, 0.1);
    // Guide the elbow out to the side for a watch check. Keep a downward
    // pull even when the hand points straight along the shoulder axis.
    down.addScaledVector(_d, -2.8 * gesture);
    down.addScaledVector(to, -down.dot(to)).normalize();
    _elbow.copy(S).addScaledVector(to, k).addScaledVector(down, h);
    if (brace || gesture) {
      // A grip fixes the palm on the prop, so its elbow must follow. A free
      // gesture also has room to turn the metacarpals into line with the arm.
      const foreDir = V().subVectors(_wrist, _elbow).normalize();
      const angle = foreDir.angleTo(_d);
      const excess = angle - .22;
      if (excess > 0) {
        const delta = new THREE.Quaternion().setFromUnitVectors(foreDir, _d);
        const share = (brace + gesture * .25) * excess / angle;
        foreDir.applyQuaternion(_q.identity().slerp(delta, share));
        _elbow.copy(_wrist).addScaledVector(foreDir, -this.lenB);
        S.sub(_elbow).setLength(this.lenA).add(_elbow);
        if (gesture) {
          const relax = _q.identity().slerp(delta, .75 * gesture * excess / angle).invert();
          this.quat.premultiply(relax);
          _d.applyQuaternion(relax); palm.applyQuaternion(relax);
          this.pos.copy(_wrist).addScaledVector(_d, this.palm).addScaledVector(palm, .012);
        }
      }
    }
    this.elbowAt.copy(_elbow); this.wristAt.copy(_wrist);
    // upper arm
    const qp = parentTurn(upper, this.root);
    upper.position.copy(S).applyMatrix4(toParent(upper, this.root));
    const qU = basis(V().subVectors(_elbow, S), palm, new THREE.Quaternion()).multiply(this.restUpper);
    upper.quaternion.copy(qp.invert()).multiply(qU);
    const qF = basis(V().subVectors(_wrist, _elbow), palm, new THREE.Quaternion()).multiply(this.restFore);
    fore.quaternion.copy(_q.copy(qU).invert()).multiply(qF);
    const qH = _q2.copy(this.quat).multiply(this.restHand);
    hand.quaternion.copy(_q.copy(qF).invert()).multiply(qH);
  }
}
// The bones' parent never moves relative to the rig, so these are worked out once.
function parentTurn(b, root) {
  if (!b.pTurn) { b.pTurn = new THREE.Quaternion(); for (let o = b.parent; o && o !== root.parent; o = o.parent) b.pTurn.premultiply(o.quaternion); }
  return b.pTurn.clone();
}
function toParent(b, root) {
  if (!b.pInv) { b.pInv = new THREE.Matrix4(); for (let o = b.parent; o && o !== root.parent; o = o.parent) { o.updateMatrix(); b.pInv.premultiply(o.matrix); } b.pInv.invert(); }
  return b.pInv;
}

// Where each hand goes on each tool, in the tool's own space:
// at (middle of the palm), f (fingers), p (palm faces), c (finger bends), t (thumb swing).
const FIST = [0.75, 0.9, 0.92, 0.95, 0.95];
const TRIGGER = [0.35, 0.3, 0.86, 0.9, 0.92];
const pistolGrip = (y, z, x = 0.024) => ({ at: [x, y, z], f: [-0.12, -0.3, -1], p: [-1, 0, 0.05], c: TRIGGER, t: 0.5 });
const foreEnd = (y, z) => ({ at: [-0.004, y, z], f: [1, 0.1, -0.25], p: [-0.1, 1, 0], c: [0.3, 0.55, 0.6, 0.62, 0.62], t: 0.3 });
const rod = (y, z) => ({ at: [0.024, y, z], f: [-0.1, -0.8, -0.6], p: [-1, 0.1, 0], c: FIST, t: 0.8 });
const can = { at: [.038, -.006, -.009], f: [-.44, .15, -.89], p: [-.9, -.02, .43], c: FIST, t: .5, wrap: 'barrel' };
export const GRIPS = {
  rivet_pistol: {
    R: { at: [.017, -.043, -.060], f: [-.035, .2, -1], p: [-1, -.04, .015], c: [.12, .26, .57, .62, .68], t: .23 },
    L: { at: [-.029, -.060, -.076], f: [.09, .2, -.98], p: [1, .04, .09], c: [.13, .61, .66, .68, .68], t: .02 },
  },
  line_rifle: { R: pistolGrip(-0.066, 0.012, 0.031), L: foreEnd(-0.058, -0.27) },
  survey_rifle: { R: pistolGrip(-0.07, -0.005, 0.034), L: foreEnd(-0.058, -0.3) },
  flare_mortar: { R: pistolGrip(-0.09, 0.015, 0.036), L: { at: [-0.03, -0.055, -0.27], f: [0.1, -0.2, -1], p: [1, 0, 0.1], c: FIST, t: 0.6 } },
  pry_bar: { R: rod(0, -0.05) }, shock_baton: { R: rod(-0.002, -0.05) },
  foam_canister: { R: can }, smoke_canister: { R: can },
  jammer_pod: { R: { ...can, at: [.041, -.006, -.009], wrap: 'pod' } },
};
export const TILT = { pry_bar: 0.6, shock_baton: 0.55, foam_canister: .295, smoke_canister: .295, jammer_pod: .295 };
const SHOULDER = { R: V(0.2, -0.3, 0.06), L: V(-0.2, -0.3, 0.06) };
const AWAY = { R: { at: [0.3, -0.62, -0.2], f: [0, -0.5, -1], p: [-1, 0, 0], c: [0.3, 0.4, 0.4, 0.4, 0.4], t: 0.2 }, L: { at: [-0.3, -0.62, -0.2], f: [0, -0.5, -1], p: [1, 0, 0], c: [0.3, 0.4, 0.4, 0.4, 0.4], t: 0.2 } };

export class Hands {
  constructor(camera) {
    this.ok = !!loaded;
    if (!loaded) return;
    this.root = loaded.scene;
    this.root.updateMatrixWorld(true);
    this.arms = { L: new Arm(this.root, 'L'), R: new Arm(this.root, 'R') };
    this.root.traverse((o) => { if (o.isMesh) { o.material = loaded.material; o.frustumCulled = false; o.castShadow = o.receiveShadow = false; } });
    setLayerTree(this.root, 1);
    this.root.visible = false;
    camera.add(this.root);
    this.now = { L: null, R: null };
  }

  // Three steps, so a tool can move fast and the hand never lags behind it:
  // pose() where it belongs, toward() part of the way somewhere else, apply().
  pose(side, pose, tool) {
    const n = this.now[side] || (this.now[side] = { at: V(0, -1, 0), q: new THREE.Quaternion(), c: [0, 0, 0, 0, 0], t: 0 });
    n.at.set(...pose.at); basis(V(...pose.f), V(...pose.p), n.q);
    if (tool) { n.at.applyQuaternion(tool.quaternion).add(tool.position); n.q.premultiply(tool.quaternion); }
    for (let i = 0; i < 5; i++) n.c[i] = pose.c[i];
    n.t = pose.t;
  }

  toward(side, pose, k, tool) {
    const n = this.now[side];
    const at = V(...pose.at);
    const q = pose.q || basis(V(...pose.f), V(...pose.p), _q);
    if (tool) {
      at.applyQuaternion(tool.quaternion).add(tool.position);
      q.premultiply(tool.quaternion);
    }
    n.at.lerp(at, k);
    n.q.slerp(q, k);
    for (let i = 0; i < 5; i++) n.c[i] += (pose.c[i] - n.c[i]) * k;
    n.t += (pose.t - n.t) * k;
  }

  apply(side, brace = 0, gesture = 0, clearIndex = 0, grip = 'contact') {
    const n = this.now[side], arm = this.arms[side];
    arm.pos.copy(n.at); arm.quat.copy(n.q);
    arm.curl(n.c, n.t, brace, clearIndex, grip);
    arm.reach(SHOULDER[side], brace, gesture);
  }
}
export { AWAY, basis };
