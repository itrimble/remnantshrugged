// people.js: lifelike people (Microsoft Rocketbox, MIT) with motion-captured
// movement. The game still drives the simple joints in characters.js; this file
// reads those joints for head turns, stagger and aim, and lays them over the
// recorded motion. A person whose files can't be read keeps the box figure.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { clone } from 'three/addons/utils/SkeletonUtils.js';
import { giveRifle, GRIP, FOREND } from './guard_model.js';
import { guardCast } from './guard_cast.js';
import { stroke } from './extras.js';
import { tramTape, showPalm } from './opening/wrist.js';

const DIR = './models/people/';
const CAST = {
  ...guardCast,
  npc_mara: { dir: 'mara', sex: 'f' },
  npc_nadia: { dir: 'nadia', sex: 'f' },
  npc_kestrel: { dir: 'kestrel', sex: 'm' },
  npc_vance: { dir: 'vance', sex: 'm', tint: 0xb0aca4 },
  npc_oake: { dir: 'oake', sex: 'm', tint: 0x6a655c },
  p_kneel1: { dir: 'pilgrim1', sex: 'm', tint: 0x9c8e74 },
  p_kneel2: { dir: 'pilgrim2', sex: 'f', tint: 0x8f8474 },
  p_kneel3: { dir: 'pilgrim3', sex: 'm', tint: 0xa09888 },
  p_watch1: { dir: 'watch1', sex: 'm', tint: 0x8a7f74 },
  p_watch2: { dir: 'watch2', sex: 'm', tint: 0x938674 },
};
// Bodies several people can wear, each in slightly different colours.
const WARDROBE = {
  suit1: 'm', suit2: 'm',
  crew1: 'm', crew2: 'm', crew3: 'm', crew4: 'f', wood: 'm',
  crowd0: 'f', crowd1: 'm', crowd2: 'm', crowd3: 'f', crowd4: 'm', crowd5: 'm', crowd6: 'f', crowd7: 'm',
  crowd8: 'm', crowd9: 'f', crowd10: 'm', crowd11: 'm', crowd12: 'f', crowd13: 'm', crowd14: 'm', crowd15: 'f',
};
for (const dir in WARDROBE) CAST[dir] = { dir, sex: WARDROBE[dir], shared: true };
const GUARDS = {
  g_resp1: 'guard2', g_resp2: 'guard1', g_resp3: 'guard2', g_resp4: 'guard1', g_road: 'guard2', g_bulk: 'guard1', g_north: 'guard2', g_west: 'guard1', g_strip: 'guard2', g_lane_n: 'guard1', g_lane_s: 'guard2',
  npc_osei: 'osei', npc_mara_man1: 'suit1', npc_mara_man2: 'suit2',
};
const SHADES = [0xa89c8c, 0x8c8478, 0x9a948c, 0x7f7a70, 0xa08e78];
const CLIPS = ['f_idle', 'f_talk', 'f_walk', 'm_idle', 'm_talk', 'm_walk', 'm_run', 'm_kneel',
  'f_run', 'f_kneel', 'm_look', 'f_look', 'm_listen', 'f_listen', 'm_work'];
const FACE = /Eye|Jaw|Lip|Tongue|Mouth|Masseter|Caninus|Cheek|brow|Nose|Nub/i;

const gltf = new GLTFLoader(), images = new THREE.TextureLoader();
// Complete WebP decoding while the other characters are loading instead
// of leaving a synchronous decode for the first texture upload.
const bitmaps = typeof createImageBitmap === 'function' && new THREE.ImageBitmapLoader()
  .setOptions({ imageOrientation: 'none', premultiplyAlpha: 'none', colorSpaceConversion: 'none' });
const quiet = (what) => (error) => { console.warn('Person not loaded: ' + what, error); return null; };
const clips = {}, bodies = {};
await Promise.all([
  ...CLIPS.map(async (n) => { const g = await gltf.loadAsync(`${DIR}clips/${n}.glb`).catch(quiet(n)); if (g) clips[n] = g.animations[0]; }),
  ...Object.entries(CAST).map(async ([id, c]) => { bodies[id] = await loadBody(c).catch(quiet(c.dir)); }),
]);

async function loadBody(c) {
  const { scene } = await gltf.loadAsync(`${DIR}${c.dir}/body.glb`);
  const meshes = [];
  scene.traverse((o) => { if (o.isMesh) meshes.push(o); });
  const seen = new Map();
  await Promise.all(meshes.map(async (m) => {
    const name = m.material.name;
    if (!seen.has(name)) seen.set(name, material(c, name));
    m.material = await seen.get(name);
  }));
  return { scene, meshes };
}

async function material(c, name) {
  const get = async (kind, srgb) => {
    const url = `${DIR}${c.dir}/${name}_${kind}.webp`;
    const pixels = bitmaps && await bitmaps.loadAsync(url).catch(() => null);
    const t = pixels ? new THREE.Texture(pixels) : await images.loadAsync(url);
    t.flipY = false; t.anisotropy = 4;
    if (srgb) t.colorSpace = THREE.SRGBColorSpace;
    if (pixels) t.needsUpdate = true;
    return t;
  };
  const hair = /opacity/i.test(name);
  const m = new THREE.MeshStandardMaterial({ name, metalness: 0, roughness: 0.8, color: c.tint && !/head/i.test(name) ? c.tint : 0xffffff });
  const rough = !hair && !/^crowd/.test(c.dir);
  [m.map, m.normalMap, m.roughnessMap] = await Promise.all([
    get('color', true), hair ? null : get('normal'), rough ? get('rough') : null,
  ]);
  if (hair) { m.alphaTest = 0.45; m.side = THREE.DoubleSide; }
  if (rough) m.roughness = 1;
  return m;
}

// One recording fitted to one body: turns for every bone, height for the hips only.
function fit(clip, scale) {
  const out = clip.clone();
  out.tracks = out.tracks.filter((t) => {
    if (FACE.test(t.name) || t.name.endsWith('.scale')) return false;
    if (!t.name.endsWith('.position')) return true;
    if (t.name !== 'Bip01.position') return false;
    // take out the distance walked, so the game alone moves the person
    const v = t.values, n = v.length - 3, x = v[0], z = v[2], dx = v[n] - x, dz = v[n + 2] - z;
    for (let i = 0; i <= n; i += 3) {
      const k = t.times[i / 3] / t.times[t.times.length - 1];
      v[i] = (v[i] - x - dx * k) * scale; v[i + 1] *= scale; v[i + 2] = (v[i + 2] - z - dz * k) * scale;
    }
    return true;
  });
  return out;
}
const hipHeight = (clip) => clip.tracks.find((t) => t.name === 'Bip01.position').values[1];

// Match the tracking shot to the recorded distance from heel strike to
// heel strike. Leave the actual player and the collision body at the mark.
export function approach(root) {
  if (!clips.m_walk || !clips.m_idle) return null;
  const scale = root.getObjectByName('Bip01').position.y / hipHeight(clips.m_idle);
  const z = clips.m_walk.tracks.find(t => t.name === 'Bip01.position').values;
  const stride = (z[z.length - 1] - z[2]) * scale;
  const clip = fit(clips.m_walk, scale);
  const mixer = new THREE.AnimationMixer(root);
  const walk = mixer.clipAction(clip);
  return {
    advance(seconds, duration) {
      walk.play();
      mixer.setTime(seconds);
      root.translateZ((seconds - duration) * stride / clip.duration);
    },
    stop() { walk.stop(); }
  };
}

export function dressPerson(world, rig, spec) {
  const key = spec.cast || GUARDS[spec.id] || spec.id, c = CAST[key];
  if (!c || !bodies[key] || !clips[c.sex + '_idle']) return false;
  const body = c.shared ? copyBody(bodies[key], spec.faction) : bodies[key];
  const joints = [rig.torso, rig.head, rig.armL, rig.armR, rig.elbowL, rig.elbowR, rig.legL, rig.legR, rig.kneeL, rig.kneeR];
  for (const j of [rig.root, ...joints]) for (const o of [...j.children]) if (o !== rig.pick && !joints.includes(o)) j.remove(o);
  rig.root.add(body.scene);
  body.scene.updateMatrixWorld(true);
  const bone = (n) => body.scene.getObjectByName('Bip01_' + n);
  const mixer = new THREE.AnimationMixer(body.scene);
  const k = body.scene.getObjectByName('Bip01').position.y / hipHeight(clips[c.sex + '_idle']);
  const acts = {};
  const rest = spec.kneel ? 'kneel' : spec.pose || 'idle';
  const all = spec.cast ? ['idle', 'run', 'kneel', rest] : ['idle', 'talk', 'walk', 'run', 'kneel'];
  for (const n of new Set(all)) {
    const src = clips[c.sex + '_' + n] || clips['m_' + n];
    if (!src) continue;
    const a = acts[n] = mixer.clipAction(fit(src, k));
    a.play(); a.setEffectiveWeight(0);
    a.time = Math.random() * a.getClip().duration;
  }
  for (const m of body.meshes) {
    m.receiveShadow = true;               // shadows are switched on close by
    sendOnce(m.skeleton, rig);
    m.computeBoundingSphere(); m.boundingSphere.radius *= 1.5;
  }
  const face = {};
  for (const n of ['MJaw', 'LEyeBlinkTop', 'REyeBlinkTop']) { const b = bone(n); if (b) face[n] = { b, rest: b.quaternion.clone() }; }
  rig.person = {
    meshes: body.meshes, sex: c.sex, rest, bar: spec.bar, wait: 0, mixer, acts, face, spine: bone('Spine1'), neck: bone('Neck'), head: bone('Head'),
    // the rig's "L" side is on the wearer's right
    trigger: [bone('R_UpperArm'), bone('R_Forearm'), bone('R_Hand')],
    support: [bone('L_UpperArm'), bone('L_Forearm'), bone('L_Hand')],
    scene: body.scene, blink: 1 + Math.random() * 4, turn: Math.floor(Math.random() * 3), x: null, z: null, speed: 0,
  };
  rig.headBone = rig.person.head;
  if (spec.id === 'npc_osei'||spec.id==='npc_kestrel') {
    const fingers = side => [1, 2, 3, 4].flatMap(i => ['', '1', '2'].map(j => {
      const joint = bone(side + '_Finger' + i + j);
      return { joint, rest: joint.quaternion.clone() };
    }));
    rig.person.fingers = fingers('L');
    rig.person.hold = fingers('R');
    if (spec.id==='npc_kestrel')rig.person.tape=tramTape(rig.person);
    // The index finger rests alongside the stock.
    const bend = [0.7, 0.91, 0.55];
    rig.person.hold.forEach(({ rest }, i) =>
      rest.multiply(_q.setFromAxisAngle(_w.set(0, 0, 1), i < 3 ? -0.1 : bend[i % 3])));
  }
  if (spec.armed) giveRifle(world, rig, spec.faction);
  animatePerson(rig, { pos: rig.root.position, state: 'idle' }, 1, 0);
  return true;
}

let shade = 0;
function copyBody(src, faction) {
  const scene = clone(src.scene), meshes = [];
  const tint = faction === 'pilgrim' ? SHADES[shade++ % SHADES.length] : 0xc4c4c4;
  const lift = faction === 'sluice' ? 2.6 : 1;     // black uniforms still have to read at night
  scene.traverse((o) => {
    if (!o.isMesh) return;
    meshes.push(o);
    if (/head|opacity/i.test(o.material.name)) return;
    o.material = o.material.clone();
    o.material.color.setHex(tint).multiplyScalar(lift);
  });
  return { scene, meshes };
}

// The frame is drawn in several passes. Send the bones to the graphics card
// only after the person has moved, not once for every pass.
function sendOnce(skeleton, rig) {
  if (skeleton.sendOnce) return;
  skeleton.sendOnce = true;
  const send = skeleton.update, last = new THREE.Matrix4().set(...new Array(16).fill(NaN));
  let pose = -1;
  skeleton.update = function () {
    const w = rig.root.matrixWorld;
    if (pose === rig.poseCount && last.equals(w)) return;
    pose = rig.poseCount; last.copy(w);
    send.call(this);
  };
}

const SHADOW_RANGE = 16;
const _q = new THREE.Quaternion(), _p = new THREE.Quaternion(), _r = new THREE.Quaternion(), _e = new THREE.Euler(0, 0, 0, 'YXZ');
const _s = new THREE.Vector3(), _el = new THREE.Vector3(), _h = new THREE.Vector3(), _t = new THREE.Vector3(), _d = new THREE.Vector3(), _g = new THREE.Vector3(), _w = new THREE.Vector3();

// Turn a bone by a rotation given in world space.
function turn(bone, q) {
  bone.parent.getWorldQuaternion(_p);
  bone.quaternion.premultiply(_p).premultiply(q).premultiply(_p.invert());
  bone.updateMatrixWorld(true);
}
// Same, for a yaw and pitch as the person sees them.
function face(rig, bone, yaw, pitch) {
  rig.root.getWorldQuaternion(_r);
  _q.setFromEuler(_e.set(pitch, yaw, 0)).premultiply(_r).multiply(_r.invert());
  turn(bone, _q);
}

export function animatePerson(rig, npc, dt, t, viewer) {
  const p = rig.person;
  // someone far off is posed on every third frame
  if (viewer && Math.hypot(viewer.x - npc.pos.x, viewer.z - npc.pos.z) > SHADOW_RANGE && (p.wait += dt, p.turn = (p.turn + 1) % 3) !== 0) return;
  dt += p.wait; p.wait = 0;
  rig.poseCount = (rig.poseCount || 0) + 1;
  const near = !viewer || Math.hypot(viewer.x - npc.pos.x, viewer.z - npc.pos.z) < SHADOW_RANGE;
  if (p.near !== near) { p.near = near; for (const m of p.meshes) m.castShadow = near; }
  if (p.x !== null && dt > 0) {
    const v = Math.hypot(npc.pos.x - p.x, npc.pos.z - p.z) / dt;
    p.speed += ((v < 12 ? v : 0) - p.speed) * Math.min(1, dt * 8);
  }
  p.x = npc.pos.x; p.z = npc.pos.z;
  const want = p.speed > 2.4 || (npc.state === 'flee' && !p.acts.walk) ? 'run' : npc.state === 'cower' || (rig.kneel && npc.state !== 'flee') ? 'kneel'
    : p.speed > 0.15 ? 'walk' : npc.talking ? 'talk' : npc.state === 'patrol' ? p.rest : 'idle';
  const now = p.acts[want] ? want : 'idle', pumping = p.bar && now === 'kneel' && npc.state !== 'cower';
  for (const n in p.acts) {
    const a = p.acts[n], w = a.getEffectiveWeight();
    a.setEffectiveWeight(w + ((n === now ? 1 : 0) - w) * Math.min(1, dt * 7));
  }
  if (p.acts.walk) p.acts.walk.timeScale = Math.max(0.5, p.speed / 1.35);
  p.mixer.update(dt);
  rig.root.updateMatrixWorld(true);

  const chest = rig.waist ? rig.waist.rotation.y : 0;
  let lean = rig.torso.rotation.x;
  if (pumping) {
    const k = stroke(t);
    lean = 0.1 + k * 0.16;
    if (!p.bar.userData.ownMotion) {
      p.bar.position.z = (p.bar.userData.z ??= p.bar.position.z) - k * 0.13;
      p.bar.updateMatrixWorld(true);
    }
  }
  face(rig, p.spine, chest + rig.torso.rotation.y, lean);
  const yaw = rig.head.rotation.y - chest, pitch = rig.head.rotation.x - rig.torso.rotation.x;
  face(rig, p.neck, yaw * 0.45, pitch * 0.4);
  face(rig, p.head, yaw * 0.55, pitch * 0.6);

  if (rig.gun) {
    if (p.hold) brace(rig, p);
    else grab(rig, p.trigger, rig.gun, GRIP, -1);
    if (p.tape) showPalm(rig,p,npc.palmAt,grab);
    else if (p.fingers && npc.cuffAt > 2.08 && npc.cuffAt < 4.75) flexWrist(rig, p, npc.cuffAt);
    else grab(rig, p.support, rig.gun, FOREND, 1);
    if (p.fingers && npc.cuffAt > 2.16) lookBack(rig, p, npc.cuffAt);
  }
  if (pumping) {
    // facing the bar, the right hand is towards its +X; a lever of one's own is held at its middle
    const own = p.bar.userData.ownMotion, x = own ? 0 : npc.pos.x - p.bar.position.x, y = own ? 0.36 : 0.62;
    grab(rig, p.trigger, p.bar, _g.set(x + (own ? 0.14 : 0.2), y, 0), -1);
    grab(rig, p.support, p.bar, _g.set(x - (own ? 0.14 : 0.2), y, 0), 1);
  }

  p.blink -= dt;
  if (p.blink < -0.14) p.blink = 2 + Math.random() * 4;
  const shut = p.blink < 0 ? Math.sin(Math.min(1, -p.blink / 0.14) * Math.PI) : 0;
  pose(p.face.LEyeBlinkTop, shut * 0.45); pose(p.face.REyeBlinkTop, shut * 0.45);
  const talk = typeof npc.mouth === 'number' ? npc.mouth : npc.talking ? Math.max(0, Math.sin(t * 13) * 0.5 + Math.sin(t * 7.3) * 0.5) : 0;
  pose(p.face.MJaw, talk * 0.16);
}

// Osei briefly carries the weight in one hand. The talking clip normally
// turns both palms up, so anchor the gloved wrist in the prop's own frame.
const _glove = new THREE.Vector3(-0.035, -0.013, -0.087);
const _grip = new THREE.Quaternion(-0.5, -0.5, -0.5, 0.5);
function brace(rig, p) {
  grab(rig, p.trigger, rig.gun, _glove, -1, 0);
  const hand = p.trigger[2];
  hand.parent.getWorldQuaternion(_p);
  hand.quaternion.copy(_p.invert()).multiply(rig.gun.getWorldQuaternion(_r)).multiply(_grip);
  for (let i = 0; i < p.hold.length; i++) p.hold[i].joint.quaternion.copy(p.hold[i].rest);
  hand.updateMatrixWorld(true);
}

// Lift the supporting hand clear of the gun, glance down, close and open the
// fingers once, then return to the moving fore-end. All coordinates are local.
const _wrist = new THREE.Vector3(), _palm = new THREE.Vector3();
function flexWrist(rig, p, t) {
  const ease = THREE.MathUtils.smoothstep;
  const lift = ease(t, 2.08, 2.88) - ease(t, 4.02, 4.75);
  const squeeze = ease(t, 2.74, 3.08) - ease(t, 3.12, 3.62);
  rig.root.worldToLocal(rig.gun.localToWorld(_wrist.copy(FOREND)));
  _wrist.lerp(_palm.set(0.195, 1.37, 0.36), lift);
  _wrist.z += 0.22 * lift * (1 - lift);
  grab(rig, p.support, rig.root, _wrist, 1);
  const hand = p.support[2];
  hand.getWorldPosition(_h);
  p.fingers[3].joint.getWorldPosition(_d).sub(_h).normalize();
  _palm.set(0.02 - 0.3 * squeeze, 0.87, 0.5 - 0.2 * squeeze).normalize().applyQuaternion(rig.root.getWorldQuaternion(_r));
  _q.setFromUnitVectors(_d, _palm).slerp(_r.identity(), 1 - lift);
  turn(hand, _q);
  for (let i = 0; i < p.fingers.length; i++) {
    const f = p.fingers[i];
    const bend = (i % 3 === 1 ? 1.05 : 0.63) * squeeze;
    f.joint.quaternion.slerp(_q.copy(f.rest).multiply(_p.setFromAxisAngle(_w.set(0, 0, 1), bend)), lift);
  }
  hand.updateMatrixWorld(true);
}

// Follow the glove, then meet Varga's eyes for the question. The captured
// nod starts at a different point on every visit. This rig looks along Y.
function lookBack(rig, p, t) {
  const ease = THREE.MathUtils.smoothstep;
  const look = _w.set(0.17, 1, 0).normalize().applyQuaternion(p.head.getWorldQuaternion(_r));
  const meet = ease(t, 3.32, 4.28);
  _d.set(0, -0.04, 1).applyQuaternion(rig.root.getWorldQuaternion(_r));
  if (meet < 1) {
    p.head.localToWorld(_h.set(10, 0, 0));
    p.fingers[3].joint.getWorldPosition(_palm).sub(_h).normalize();
    _d.lerp(_palm, 1 - meet);
  }
  _q.setFromUnitVectors(look, _d.normalize()).slerp(_r.identity(), 1 - 0.8 * ease(t, 2.16, 2.8));
  turn(p.head, _q);
}

// Life going out of a person: the knees give, then the body goes over and lies
// limp. k runs from 0 (standing) to 1 (on the ground); seed picks which way.
const LIMBS = ['L_UpperArm', 'R_UpperArm', 'L_Forearm', 'R_Forearm', 'L_Thigh', 'R_Thigh', 'L_Calf', 'R_Calf'];
const LOW = ['Head', 'L_Hand', 'R_Hand', 'L_Foot', 'R_Foot', 'Spine1', 'Pelvis', 'L_Calf', 'R_Calf', 'L_Forearm', 'R_Forearm'];
const THICK = { Head: 0.1, Spine1: 0.12, Pelvis: 0.12 };
export function collapse(rig, npc, k, seed) {
  const p = rig.person, root = rig.root;
  if (!p.limp) { p.limp = {}; for (const n of new Set([...LIMBS, ...LOW])) p.limp[n] = p.scene.getObjectByName('Bip01_' + n); }
  const side = seed & 1 ? 1 : -1, back = (seed >> 1) % 3 !== 0 ? -1 : 1, r = ((seed >> 3) % 100) / 100;
  const buckle = Math.min(1, k / 0.45), over = Math.max(0, (k - 0.25) / 0.75), e = over * over * (3 - 2 * over);
  const bend = p.acts.kneel ? buckle * 0.8 * (1 - e) + e * (0.16 + r * 0.12) : 0;
  for (const n in p.acts) p.acts[n].setEffectiveWeight(n === 'idle' ? 1 - bend : n === 'kneel' ? bend : 0);
  p.mixer.update(0);
  root.rotation.x = back * Math.PI / 2 * e;
  root.updateMatrixWorld(true);
  const swing = (n, x, z, y = 0) => { const b = p.limp[n]; if (b) limb(rig, b, x * e, y * e, z * e); };
  // the wearer's left is towards +X
  swing('L_UpperArm', 0.15 * back, 0.5 + r * 0.7); swing('R_UpperArm', -0.2 * back, -0.35 - (1 - r) * 0.8);
  face(rig, p.head, side * 0.75 * e, 0.15 * e);
  pose(p.face.LEyeBlinkTop, 0.4 * k); pose(p.face.REyeBlinkTop, 0.4 * k); pose(p.face.MJaw, 0.09 * k);
  // the trunk settles first, then each joint drops to the ground under its weight
  const settle = (parts) => {
    let low = Infinity;
    for (const n of parts) { const b = p.limp[n]; if (b) low = Math.min(low, b.getWorldPosition(_g).y - (THICK[n] || 0.055) * (0.4 + 0.6 * e)); }
    if (low < Infinity) { root.position.y += npc.pos.y - low; root.updateMatrixWorld(true); }
  };
  if (e > 0) {
    settle(['Pelvis', 'Spine1', 'Head']);
    for (const [bone, end] of DROP) drop(p.limp[bone], p.limp[end], npc.pos.y + 0.055, e * e);
  }
  settle(LOW);
  root.updateMatrixWorld(true);
  rig.poseCount = (rig.poseCount || 0) + 1;
}
const DROP = [];
for (const s of ['L_', 'R_']) DROP.push([s + 'UpperArm', s + 'Forearm'], [s + 'Forearm', s + 'Hand'], [s + 'Thigh', s + 'Calf'], [s + 'Calf', s + 'Foot']);
// Swing a bone about its joint until its far end is at height y.
const _reach = new THREE.Vector3(), _aim = new THREE.Vector3();
function drop(bone, end, y, k) {
  if (!bone || !end) return;
  bone.getWorldPosition(_g); end.getWorldPosition(_reach).sub(_g);
  const len = _reach.length(), flat = Math.hypot(_reach.x, _reach.z);
  if (len < 0.01 || flat < 0.01) return;
  const h = Math.max(-0.98 * len, Math.min(0.98 * len, y - _g.y)), r = Math.sqrt(len * len - h * h) / flat;
  _aim.set(_reach.x * r, h, _reach.z * r).normalize();
  _q.setFromUnitVectors(_reach.normalize(), _aim);
  if (k < 1) _q.slerp(_r.identity(), 1 - k);
  turn(bone, _q);
}
// Turn a limb about the axes of the person it belongs to.
function limb(rig, bone, x, y, z) {
  rig.root.getWorldQuaternion(_r);
  _q.setFromEuler(_e.set(x, y, z)).premultiply(_r).multiply(_r.invert());
  turn(bone, _q);
}

function pose(f, angle) {
  if (!f) return;
  f.b.quaternion.copy(f.rest).multiply(_q.setFromAxisAngle(_w.set(0, 0, 1), angle));
}

// Bend an arm so the palm lands on a point of an object, elbow down and out.
// World-space reach for the ferry torch and breaker handle.
export function reachFor(rig,arm,point,side) {
  const goal=rig.root.worldToLocal(point.clone());
  grab(rig,arm,rig.root,goal,side,.076);
  const hand=arm[2],middle=hand.getObjectByName(hand.name.replace('_Hand','_Finger2'));
  if(!middle)return;
  hand.getWorldPosition(_h);
  const along=middle.getWorldPosition(_d).sub(_h).normalize();
  turn(hand,_q.setFromUnitVectors(along,_t.copy(point).sub(_h).normalize()));
}

function grab(rig, [upper, fore, hand], object, point, side, palm = 0.07) {
  upper.getWorldPosition(_s); fore.getWorldPosition(_el); hand.getWorldPosition(_h);
  const a = _s.distanceTo(_el), b = _el.distanceTo(_h);
  object.localToWorld(_t.copy(point)).sub(_s);
  const len = Math.min(a + b - 0.004, Math.max(0.12, _t.length() - palm));
  _t.normalize();
  rig.root.getWorldQuaternion(_r);
  _w.set(0.45 * side, -1, -0.25).applyQuaternion(_r);
  _w.addScaledVector(_t, -_w.dot(_t)).normalize();
  const c = Math.min(1, (a * a + len * len - b * b) / (2 * a * len));
  const elbow = _d.copy(_t).multiplyScalar(c).addScaledVector(_w, Math.sqrt(1 - c * c));   // upper-arm direction
  const goal = _w.copy(_t).multiplyScalar(len).addScaledVector(elbow, -a).normalize();      // forearm direction
  turn(upper, _q.setFromUnitVectors(_h.copy(_el).sub(_s).normalize(), elbow));
  fore.getWorldPosition(_el); hand.getWorldPosition(_h);
  turn(fore, _q.setFromUnitVectors(_h.sub(_el).normalize(), goal));
}
