// rider_moves.js: what the two hands do. They hold the tool, reload it and carry
// crates; and when an implant wakes or is switched on, the left arm does that
// implant's own move while light runs along it. No move ever holds the player up.
import * as THREE from 'three';
import { Hands, GRIPS, AWAY, basis } from './hands.js';
import { reader } from './adjuster/hardware.js';
import { ports, stateOf } from './adjuster/ports.js';
import { nerve, surge, recoil, ramp, flinch } from './adjuster/reflex.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const OPEN = [.18, .06, .08, .12, .17], REST = [.32, .27, .33, .41, .46];
const FIST = [.63, .87, .93, .96, 1], PAIR = [.55, .06, .09, .82, .89];
const key = (t, at, f, p, c, sw = .25) => ({
  t, at, q: basis(V(...f), V(...p), new THREE.Quaternion()), c, t2: sw,
});

// Raise the back of the wrist to read the bank, then act on the signal.
// The forearm leads. Knuckles stay high through the release of the fingers.
const read = (t, x, y, roll, c = FIST) =>
  key(t, [x, y + .018, -.348], [1, .22, .27], [.08, roll - .21, -1], c, .49);

export const MOVES = {
  surefoot: { s: 1.15, color: 0xffa43c, keys: [
    read(.22, .074, .018, -.05), read(.43, .086, .026, -.14),
    key(.65, [-.095, -.04, -.54], [.39, .25, -1], [.2, -1, -.22], FIST, .56),
    key(.81, [-.105, -.09, -.46], [.45, .16, -1], [.5, -1, .04], REST),
  ] },
  hush: { s: 1.5, color: 0x8f8cff, keys: [
    read(.22, .068, .023, -.24, REST), read(.38, .063, .025, -.38, REST),
    key(.58, [-.085, -.012, -.43], [.32, .3, -1], [.06, -1, -.28], OPEN),
    key(.82, [-.08, -.122, -.46], [.4, .1, -1], [0, -1, -.1], OPEN),
  ] },
  tidelung: { s: 1.5, color: 0x3fd8c4, keys: [
    read(.22, .063, -.015, .14), read(.46, .082, .032, .06, REST),
    key(.71, [-.085, .036, -.4], [.36, .96, -.33], [.08, -.18, -1], OPEN, .12),
    key(.82, [-.14, .005, -.43], [.28, .92, -.48], [.33, -.28, -1], REST),
  ] },
  secondLook: { s: 1.35, color: 0xf0e6c4, keys: [
    read(.22, .049, .012, .03), read(.36, .042, .024, .01, PAIR),
    key(.53, [-.14, -.026, -.37], [.28, 1, -.31], [.18, -.12, -1], PAIR, .49),
    key(.81, [.028, -.009, -.38], [.32, 1, -.29], [.18, -.21, -1], PAIR, .49),
  ] },
  ballast: { s: 1.6, color: 0xff6a35, keys: [
    read(.24, .086, .012, .25, REST), read(.46, .082, .026, .14),
    key(.61, [-.02, -.052, -.418], [.82, .33, -.55], [.16, -.62, -1], FIST, .58),
    key(.81, [-.05, .045, -.36], [.4, .88, -.3], [.82, -.31, -.57], FIST, .61),
  ] },
  mend: { s: 1.7, color: 0xff8f86, keys: [
    read(.2, .065, .015, -.04), read(.42, .079, .021, -.18),
    key(.65, [.025, .006, -.396], [.94, .42, -.1], [0, -.14, -1], OPEN, .12),
    read(.82, .058, .012, .16),
  ] },
  steady: { s: 1.5, color: 0xbfe2ff, keys: [
    read(.21, .064, .016, -.23), read(.41, .075, .018, -.33, PAIR),
    key(.62, [-.068, -.067, -.467], [.39, .19, -1], [0, -1, -.2], PAIR, .53),
    key(.83, [-.068, -.067, -.467], [.39, .19, -1], [0, -1, -.2], PAIR, .53),
  ] },
  bulwark: { s: 1.45, color: 0xffd27a, keys: [
    read(.24, .072, .015, .07), read(.41, .085, .027, .01),
    key(.63, [-.044, .051, -.343], [.34, .92, -.13], [.28, .02, -1], FIST, .59),
    key(.81, [-.031, .035, -.355], [.45, .89, -.2], [.24, 0, -1], FIST, .59),
  ] },
};
const CARRY = { L: { at: [-0.3, -0.2, -0.5], f: [0.25, 0.15, -1], p: [1, 0.1, 0.1], c: OPEN, t: 0.1 }, R: { at: [0.3, -0.2, -0.5], f: [-0.25, 0.15, -1], p: [-1, 0.1, 0.1], c: OPEN, t: 0.1 } };
const BELT = { at: [-0.12, -0.42, -0.22], f: [0.4, -0.5, -1], p: [1, 0, 0.3], c: REST, t: 0.3 };
const READY = { at: [-.185, -.425, -.297], f: [.69, .53, -.51], p: [.1, -.64, -.82], c: REST, t: .32 };
const BEADS = 28, PLATES = 8;
const ease = (x) => { x = Math.min(1, Math.max(0, x)); return x * x * (3 - 2 * x); };
const mix = (a, b, k) => a + (b - a) * k;

// Two small pictures of light: a spark with a hot middle, and a plate lit at its edges.
function lightMap(draw) {
  const c = document.createElement('canvas'); c.width = c.height = 64; draw(c.getContext('2d'));
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
const spark = (x) => { const g = x.createRadialGradient(32, 32, 0, 32, 32, 32); for (const [a, v] of [[0, 1], [0.13, 0.95], [0.26, 0.42], [0.55, 0.11], [1, 0]]) g.addColorStop(a, `rgba(255,255,255,${v})`); x.fillStyle = g; x.fillRect(0, 0, 64, 64); };
const plate = (x) => { x.fillStyle = 'rgba(255,255,255,0.2)'; x.fillRect(0, 0, 64, 64); x.strokeStyle = 'rgba(255,255,255,0.4)'; x.lineWidth = 12; x.strokeRect(0, 0, 64, 64); x.strokeStyle = '#fff'; x.lineWidth = 4; x.strokeRect(1, 1, 62, 62); x.lineWidth = 1.5; x.strokeStyle = 'rgba(255,255,255,0.5)'; x.beginPath(); x.moveTo(20, 32); x.lineTo(44, 32); x.moveTo(32, 20); x.lineTo(32, 44); x.stroke(); };

export class FirstPerson {
  constructor(camera) {
    this.camera = camera;
    this.hands = new Hands(camera);
    this.reduced = matchMedia('(prefers-reduced-motion: reduce)');
    this.move = null; this.w = 0; this.t = 0; this.time = 0;
    if (!this.hands.ok) return;
    this.cuff = reader();
    this.cuff.node.scale.setScalar(.001);
    this.cuff.node.traverse(o => { o.layers.set(1); o.castShadow = o.receiveShadow = false; });
    this.hands.root.add(this.cuff.node);
    this.channels = [];
    this.axis = V(); this.back = V(); this.up = V();
    const glow = () => new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: true });
    this.fx = new THREE.Group(); this.fx.visible = false;
    this.beads = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.03, 0.03), glow(), BEADS);
    this.plates = new THREE.InstancedMesh(new THREE.BoxGeometry(.034, .002, .006), glow(), PLATES);
    this.ring = new THREE.Mesh(new THREE.TorusGeometry(1, 0.012, 6, 48), glow());
    this.beads.material.map = lightMap(spark); this.plates.material.map = lightMap(plate);
    for (const m of [this.beads, this.plates, this.ring]) { m.layers.set(1); m.frustumCulled = false; m.renderOrder = 5; this.fx.add(m); }
    camera.add(this.fx);
    this._o = new THREE.Object3D();
  }

  play(id, waking = false) {
    if (!MOVES[id]) return;
    this.move = id; this.first = waking; this.t = 0;
    this.pace = waking ? .59 : 1;
  }
  stop() { this.move = null; this.w = 0; this.t = 0; this.first = false; }
  kick() {
    return this.move && !this.reduced.matches ? surge(this.t) * (this.first ? 1 : .56) : 0;
  }
  reaction() {
    return this.move && this.first && !this.reduced.matches ? recoil(this.t) : 0;
  }
  hide() { if (this.hands.ok) { this.hands.root.visible = false; this.fx.visible = false; } }

  // vm: the tool group in view, already placed for this frame (or null)
  update(dt, vm, id, items, carrying, state) {
    const h = this.hands;
    this.time += dt;
    if (this.move && (state.story?.defied === 'yes' || state.flags.crime?.suspended)) this.stop();
    const m = this.move ? MOVES[this.move] : null;
    if (m) {
      const before = this.t;
      this.t += dt * this.pace / m.s;
      for (const mark of [.235, .355, .51]) {
        if (before < mark && this.t >= mark) this.sound?.(mark, this.first);
      }
      if (this.t >= 1) this.move = null;
    }
    if (!h.ok) return;
    const up = m && this.move ? ease(this.t / .225) * (1 - ease((this.t - .81) / .19)) : 0;
    this.w = up;
    const grip = vm ? GRIPS[id] : null;
    if (!grip && !carrying && !m) { this.hide(); h.now.L = h.now.R = null; return; }
    h.root.visible = true;
    const base = (s) => (carrying ? CARRY[s] : grip && grip[s]) || AWAY[s];
    const tool = (s) => (!carrying && grip && grip[s] ? vm : null);
    // the trigger finger squeezes with the kick of the shot
    const right = base('R'), left = base('L');
    h.pose('R', right, tool('R'));
    if (grip && items.kick > 0 && items.swingT <= 0) h.now.R.c[1] = mix(right.c[1], .55, ease(items.kick * 1.7));
    const free = m && left === AWAY.L;
    h.pose('L', free ? READY : left, tool('L'));
    if (free) {
      // A tall viewport sees farther down the body. Start and finish the
      // free sweep close to the chest, below the bottom edge of the frame.
      const tuck = ease((1.12 - this.camera.aspect) / .7);
      h.now.L.at.z += .187 * tuck;
      h.now.L.at.y -= .085 * tuck;
    }
    const pistol = tool('R') && id === 'rivet_pistol' ? 1 : 0;
    const magazine = pistol && vm.magazine;
    if (magazine) {
      const empty = state.inventory[items.equipped]?.ammo?.mag === 0 && items.reloadT > .6 * items.reloadTotal;
      magazine.children[0].visible = !empty;
      magazine.children[1].visible = empty;
      magazine.position.set(0, 0, 0);
    }
    let release = 0;
    if (items.reloadT > 0 && items.reloadTotal > 0 && grip && grip.L) {
      const p = 1 - items.reloadT / items.reloadTotal;
      if (magazine) {
        // Unseat, reach below the frame, drive the replacement home and
        // re-grip. The prop and fingers travel together in the tilted frame.
        const slide = .345 * ease((p - .11) / .25) * (1 - ease((p - .42) / .255));
        release = ease(p / .145) * (1 - ease((p - .71) / .17));
        const travel = slide * (1 - up);
        magazine.position.set(-.27 * travel, -travel, 0);
        h.toward('L', {
          at: [-.022, -.104 - slide, -.052 + .27 * slide],
          f: [.24, .43, -.94], p: [1, .19, .24],
          c: [.42, .58, .64, .68, .71], t: .34,
        }, release, vm);
      } else {
        release = ease(p / .28) * (1 - ease((p - .5) / .28));
        h.toward('L', BELT, release);
      }
    }
    let reflex = 0;
    if (m && up > 0 && !carrying) {
      const pose = nerve(this.along(m, this.t), this.move, this.t, this.first, this.reduced.matches);
      if (!grip && this.first && !this.reduced.matches) reflex = flinch(h, this.t);
      // Peel away from the grip before turning the wrist. With a weapon up,
      // read the lamps to the left of the sight line, even while aiming.
      if (grip) {
        pose.at[0] -= .142;
        pose.at[2] -= .057;
      }
      h.toward('L', pose, up);
      if (grip?.L) h.now.L.at.x -= .096 * Math.sin(up * Math.PI);
    }
    const contact = pistol * (1 - up) * (1 - release);
    h.apply('R', right.wrap ? 1 : pistol, reflex ? 1 : 0, pistol * release, right.wrap);
    h.apply('L', contact, free ? 1 : pistol ? 1 - contact : up);
    this.fitReader(state);
    const stroke = m ? ramp(this.t, .288, .373) * ramp(this.t, .81, .496) : 0;
    this.cuff.pressure(stroke, m ? m.color : 0xd39a45, this.kick());
    this.lights(m, carrying ? 0 : up);
  }

  fitReader(state) {
    const arm = this.hands.arms.L, node = this.cuff.node;
    node.position.copy(arm.wristAt);
    this.axis.subVectors(arm.elbowAt, arm.wristAt).normalize();
    this.back.set(0, -1, 0).applyQuaternion(arm.quat);
    basis(this.axis, this.up.crossVectors(this.back, this.axis), node.quaternion);
    const index = ports.indexOf(this.move || state.flags.primedRider);
    let changed = this.marked !== index;
    for (let i = 0; i < ports.length; i++) {
      const status = stateOf(state, ports[i]);
      if (status !== this.channels[i]) { this.channels[i] = status; changed = true; }
    }
    if (changed) this.cuff.set(this.channels, index);
    this.marked = index;
  }

  // Where the hand is part way through a move.
  along(m, t) {
    const k = m.keys;
    let i = 0;
    while (i < k.length - 1 && t > k[i + 1].t) i++;
    const a = k[i], b = k[Math.min(i + 1, k.length - 1)], u = a === b ? 0 : ease((t - a.t) / (b.t - a.t));
    const at = a.at.map((v, j) => mix(v, b.at[j], u));
    if (this.move === 'steady' && !this.reduced.matches) { const shake = Math.max(0, 1 - t / 0.55) * 0.008; at[0] += Math.sin(this.time * 47) * shake; at[1] += Math.sin(this.time * 61 + 1) * shake; }
    if (this.move === 'ballast' && !this.reduced.matches) at[1] += Math.sin(this.time * 38) * 0.0025 * u;
    // Interpolating two direction vectors separately can collapse the palm
    // frame mid-roll. Take the short rotation between whole hand frames.
    const q = a.q.clone().slerp(b.q, u);
    return { at, q, c: a.c.map((v, j) => mix(v, b.c[j], u)), t: mix(a.t2, b.t2, u) };
  }

  // The light that goes with each move, laid out from the elbow, wrist and palm.
  lights(m, up) {
    const id = this.move;
    this.fx.visible = !!(m && id && up > 0.02 && this.t > .332 && !this.reduced.matches);
    if (!this.fx.visible) return;
    const arm = this.hands.arms.L, t = this.t, o = this._o, E = arm.elbowAt, W = arm.wristAt, P = arm.pos;
    const dir = V(0, 0, 0).subVectors(W, E).normalize();
    const palm = V(0, 1, 0).applyQuaternion(arm.quat), back = palm.clone().negate().addScaledVector(dir, palm.dot(dir)).normalize(), side = V(0, 0, 0).crossVectors(dir, back);
    const glow = up * ramp(t, .332, .39) * (.34 + .64 * surge(t)) * ramp(t, .86, .63);
    for (const x of [this.beads, this.plates, this.ring]) { x.material.color.setHex(m.color).multiplyScalar(1.15); x.material.opacity = glow; }
    this.ring.material.opacity *= .43;
    this.beads.visible = id !== 'bulwark'; this.plates.visible = id === 'bulwark';
    this.ring.visible = id === 'hush' || id === 'steady' || id === 'ballast' || id === 'secondLook';
    const around = (u, a, r) => o.position.copy(E).lerp(W, u).addScaledVector(back, Math.cos(a) * r).addScaledVector(side, Math.sin(a) * r);
    for (let k = 0; k < BEADS; k++) {
      const u = k / BEADS, r1 = Math.abs(Math.sin(k * 12.9898) * 43758.5453) % 1, r2 = Math.abs(Math.sin(k * 78.233) * 12543.123) % 1;
      let s = 1; o.rotation.set(0, 0, 0);
      if (id === 'surefoot') { const v = (u + t * 2.6) % 1; around(.28 + v * .76, v * 9 + (k % 2) * Math.PI, .06); s = .27 + v * .72; }
      else if (id === 'hush') { const fall = ease((t - 0.2 - r1 * 0.2) / 0.4), a = u * Math.PI * 2; o.position.set(P.x + Math.cos(a) * mix(0.05 + r2 * 0.12, 0.075, fall), mix(P.y + 0.02 + r1 * 0.12, P.y - 0.035, fall), P.z + Math.sin(a) * mix(0.05 + r1 * 0.1, 0.055, fall)); s = mix(1.1, 0.5, fall); }
      else if (id === 'tidelung') { const v = (r1 + t * 1.3) % 1; o.position.copy(W).lerp(P, r2); o.position.x += Math.sin(this.time * 4 + k) * 0.015 + (r2 - 0.5) * 0.08; o.position.y += v * 0.17 - 0.01; s = (0.4 + r2 * 1.5) * (1 - v * 0.7); }
      else if (id === 'secondLook') { o.position.set(P.x + 0.012, P.y + 0.02 + (u - 0.3) * 0.3, P.z - 0.02 - r1 * 0.004); s = 0.35 + 0.5 * Math.abs(Math.sin(u * 20 + this.time * 14)); }
      else if (id === 'ballast') { const band = k % 2; around(0.62 + band * 0.24, u * Math.PI * 4 + this.time * (band ? 1.6 : -1.6), mix(0.1, 0.052, ease(t / 0.5))); s = 1.25; }
      else if (id === 'mend') { const on = ease((t * 1.5 - u) / 0.08); around(.92 - u * .62, (k % 2 ? 1 : -1) * .68, .071); s = on * (t * 1.5 - u < .16 ? 1.25 : .56); }
      else if (id === 'steady') { const j = Math.max(0, 1 - t / 0.55) * 0.03; o.position.set(P.x + (u - 0.5) * 0.34, P.y + 0.045 + Math.sin(this.time * 40 + k * 2.1) * j, P.z); s = 0.55; }
      o.scale.setScalar(Math.max(0.001, s * .58)); o.updateMatrix(); this.beads.setMatrixAt(k, o.matrix);
    }
    this.beads.instanceMatrix.needsUpdate = true;
    if (id === 'bulwark') {
      const q = basis(dir, back, new THREE.Quaternion());
      for (let k = 0; k < PLATES; k++) {
        const row = Math.floor(k / 2), out = ease((t - 0.2 - row * 0.07) / 0.16);
        around(1 - out * (.18 + row * .143), 0, .056);
        o.position.addScaledVector(side, (k % 2 ? 1 : -1) * .035 * out);
        o.quaternion.copy(q); o.scale.setScalar(Math.max(0.001, out)); o.updateMatrix(); this.plates.setMatrixAt(k, o.matrix);
      }
      this.plates.instanceMatrix.needsUpdate = true;
    }
    const ring = this.ring;
    if (id === 'hush') { ring.position.set(P.x, P.y - 0.035, P.z); ring.rotation.set(Math.PI / 2, 0, 0); ring.scale.setScalar(mix(0.2, 0.05, ease((t - 0.25) / 0.55))); }
    else if (id === 'steady') { ring.position.set(P.x + Math.sin(this.time * 9) * Math.max(0, 1 - t / 0.55) * 0.12, P.y + 0.045, P.z); ring.rotation.set(0, 0, 0); ring.scale.setScalar(0.013); }
    else if (id === 'secondLook') { ring.position.set(P.x + 0.012, P.y + 0.105, P.z - 0.02); ring.rotation.set(0, 0, 0); ring.scale.setScalar(0.03 + 0.012 * Math.sin(t * Math.PI)); }
    else if (id === 'ballast') { around(0.74, 0, 0); ring.position.copy(o.position); ring.quaternion.setFromUnitVectors(V(0, 0, 1), dir); ring.scale.setScalar(mix(0.13, 0.055, ease(t / 0.5))); }
  }
}
