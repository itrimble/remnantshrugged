// dialogue_stage.js — S3: conversation staging. While a person conversation is
// open the camera frames the speaker's face and upper shoulders, one reused
// pool light (world._pool[7]) becomes a warm 3/4 portrait key, and the speaker
// turns, breathes and gestures while the world stays paused and the player
// reads at their own pace. Zero per-frame allocations, zero new lights, zero
// runtime shader compiles.

import * as THREE from 'three';
import { animateCharacter } from './characters.js';
import { shotFor } from './shot_director.js';

// module-level scratch: nothing is allocated per frame
const _head = new THREE.Vector3();   // the speaker's head
const _eye = new THREE.Vector3();    // the player's eye
const _cam = new THREE.Vector3();    // the framed camera position
const _target = new THREE.Vector3(); // look-at point, just below the head
const _dir = new THREE.Vector3();
const _right = new THREE.Vector3();
const _lookFeet = new THREE.Vector3();   // camera minus animateCharacter's +1.3 eye offset
const _ray = new THREE.Ray();
const _focus = new THREE.Vector3();  // what the lens is focused on
const LENS = 38;                      // a portrait lens: the face, not the room
const PROBE = [0, 0.45, -0.45, 0.9, -0.9, 1.5, -1.5, Math.PI];

export class DialogueStage {
  constructor({ engine, world, fx, items }) {
    this.engine = engine;
    this.world = world;
    this.fx = fx;
    this.items = items;
    this.npc = null;
    this.savedYaw = 0;
    this.savedPitch = 0;
    this.remote = false;
    this.snap = true;
    this._shotNode = null;
    this._shot = shotFor(null, null);
  }

  setSpeaker(npc) {
    const e = this.engine;
    if (!npc) { this.end(); return; }
    if (this.npc === npc) return;
    if (!this.npc) {
      // first frame of this conversation: remember the player's own camera
      this.savedYaw = e.yaw;
      this.savedPitch = e.pitch;
      this.remote = npc.pos.distanceTo(e.position) > 4.5;
      if (this.remote && this.world.culler) this.world.culler.setForceAll(true);
      this.snap = this.remote || !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
    }
    if (this.npc) { this.npc.talking = false; this.npc.mouth = undefined; this.npc.cuffAt = undefined; }
    this.npc = npc;
    npc.talking = true;
    this._shotNode = this.dialogue?.active?.nodeId || null;
    this._shot = shotFor(npc.id, this._shotNode);
    this.wide = window.innerWidth > window.innerHeight * 1.35;
    this._vantage(); this._clear();
    document.body.classList.toggle('portrait', this.wide);
    e.portraitFov = this._shot.lens;
    this._key();
    e.cameraOverride = true;
    for (const id in this.items.vms) this.items.vms[id].visible = false; this.items.arms.hide();
    if (this.snap) {
      e.camera.position.copy(_cam);
      e.camera.lookAt(_target);
      e.camera.fov = this._shot.lens; e.camera.updateProjectionMatrix();
    }
  }

  // Nobody else stands between the lens and the person speaking.
  _clear() {
    this._show();
    for (const n of this.dialogue.ai.npcs) {
      if (n === this.npc || n.gone || !n.mesh || !n.mesh.visible || Math.abs(n.pos.y - this.npc.pos.y) > 2) continue;
      const ax = _cam.x - _head.x, az = _cam.z - _head.z, l2 = ax * ax + az * az || 1;
      const u = Math.max(0, Math.min(1.5, ((n.pos.x - _head.x) * ax + (n.pos.z - _head.z) * az) / l2));
      if (Math.hypot(n.pos.x - _head.x - ax * u, n.pos.z - _head.z - az * u) < 0.35 + u * 0.5) { n.mesh.visible = false; this.away.push(n); }
    }
  }

  _show() { for (const n of this.away || []) if (!n.gone) n.mesh.visible = true; this.away = []; }

  end(restorePose = true) {
    const e = this.engine;
    e.post.focus = null; e.portraitFov = 0;
    document.body.classList.remove('portrait'); this._show();
    if (this.npc) { this.npc.talking = false; this.npc.mouth = undefined; this.npc.cuffAt = undefined; this.npc.palmAt=undefined; this.npc = null; this._shotNode = null; }
    if (!e.cameraOverride) return;
    e.cameraOverride = false;
    const l = this.world._pool[7];
    l.decay = 1.4;
    l.intensity = 0;
    this.world._lSlot[7] = -1;
    this.world.snapLights(e.position);
    if (restorePose && this.remote) { e.yaw = this.savedYaw; e.pitch = this.savedPitch; }
    if (this.world.culler) this.world.culler.setForceAll(false);
    e._syncCamera(0);
  }

  update(dt, simTime) {
    const n = this.npc;
    if (!n) return;
    const e = this.engine, d = this.dialogue;
    // A portrait can be a listener. Nadia hears the tape with Varga,
    // and the person across from him waits until he finishes a reply.
    n.talking = d?.active?.who !== 'Recorder' && (!d?.spoken || (!!d.voice.playing && !d.voice.mine));
    if (!n.talking) n.mouth = 0;
    else if (d?.spoken) n.mouth = (n.mouth || 0) + (d.voice.mouth() - (n.mouth || 0)) * (1 - Math.exp(-28 * dt));
    else n.mouth = undefined;
    // Keep the gesture on the pause before “It works”, including with voices off.
    if (n.id === 'npc_osei') {
      const line = d?.active?.nodeId === 'wrist';
      const elapsed = d?.spoken ? d.voice.seconds() : null;
      n.cuffAt = line ? (elapsed ?? (n.cuffAt || 0) + dt) : undefined;
    }
    if(n.id==='npc_kestrel') {
      const node=d?.active?.nodeId;
      const t=d?.spoken ? (d.voice.mine?0:d.voice.seconds()??0) : (n.palmAt??0)+dt;
      n.palmAt=node==='hands'||node==='word'?t:undefined;
    }
    const curNode = d?.active?.nodeId || null;
    if (curNode !== this._shotNode) {
      this._shotNode = curNode;
      this._shot = shotFor(n.id, curNode);
      e.portraitFov = this._shot.lens;
      this._vantage();
      if (this.snap) {
        e.camera.position.copy(_cam);
        e.camera.fov = this._shot.lens;
        e.camera.updateProjectionMatrix();
      }
    }
    if (Math.abs(this._headY(n) - _head.y) > 0.08) this._vantage();   // they stood up, or sat down
    if (!this.snap) {
      const k = 1 - Math.exp(-9 * Math.min(dt, 0.05));
      e.camera.position.lerp(_cam, k);
      if (Math.abs(e.camera.fov - this._shot.lens) > 0.05) {
        e.camera.fov += (this._shot.lens - e.camera.fov) * k;
        e.camera.updateProjectionMatrix();
      }
    }
    e.camera.lookAt(_target);
    this._key();   // re-assert the key after world.update ramped the pool
    n.yaw = Math.atan2(e.camera.position.x - n.pos.x, e.camera.position.z - n.pos.z);
    if (n.mesh) n.mesh.rotation.y = n.yaw;
    // animateCharacter adds 1.3 m of eye height to playerPos — hand it the
    // camera's feet, or the speaker stares 20 degrees up at the ceiling
    _lookFeet.set(e.camera.position.x, e.camera.position.y - 1.3, e.camera.position.z);
    if (n.rig) animateCharacter(n.rig, n, dt, simTime, _lookFeet);
    e.post.focus = n.rig && n.rig.headBone ? n.rig.headBone.getWorldPosition(_focus) : _focus.copy(_head);
    for (const id in this.items.vms) this.items.vms[id].visible = false; this.items.arms.hide();
  }

  _headY(n) {
    const b = n.rig && n.rig.headBone;
    return b ? b.getWorldPosition(_focus).y + 0.08 : n.pos.y + (n.kneel ? 1.10 : 1.64);
  }

  // The unobstructed portrait vantage: ~2 m from the speaker at head height
  // minus a touch, never inside a wall or prop.
  _vantage() {
    const e = this.engine, n = this.npc;
    const headY = this._headY(n);
    _head.set(n.pos.x, headY, n.pos.z);
    _eye.set(e.position.x, e.position.y + 1.5, e.position.z);
    const sh = this._shot || shotFor(n.id, this._shotNode);
    let dist = sh.dist;
    const near = _eye.distanceTo(_head) <= 4.5 && this.fx.hasLOS(_eye, _head);
    _ray.origin.copy(_head);
    if (near) {
      // along the player-to-speaker horizontal axis, clamped by geometry
      _dir.set(_eye.x - _head.x, 0, _eye.z - _head.z);
      if (_dir.lengthSq() < 1e-6) _dir.set(Math.sin(n.baseYaw), 0, Math.cos(n.baseYaw));
      _dir.normalize();
      _ray.direction.copy(_dir);
      const hit = e.octree ? e.octree.rayIntersect(_ray) : null;
      const want = Math.min(sh.dist + 0.05, Math.max(1.25, Math.min(sh.dist, _eye.distanceTo(_head) * 0.45)));
      dist = hit ? Math.min(want, Math.max(0.9, hit.distance - 0.35)) : want;
    } else {
      // remote or obstructed: probe in front of the speaker, clearest wins
      let pick = 0, best = -1;
      for (let i = 0; i < PROBE.length; i++) {
        const a = n.baseYaw + PROBE[i];
        _ray.direction.set(Math.sin(a), 0, Math.cos(a));
        const hit = e.octree ? e.octree.rayIntersect(_ray) : null;
        const clear = hit ? hit.distance : 99;
        if (clear > best) { best = clear; pick = i; }
        if (clear >= sh.dist) { pick = i; break; }
      }
      const a = n.baseYaw + PROBE[pick];
      _dir.set(Math.sin(a), 0, Math.cos(a));
      dist = Math.min(sh.dist, Math.max(0.9, best - 0.35));   // tight rooms clamp hard, never through walls
    }
    _cam.copy(_head).addScaledVector(_dir, dist);
    _cam.y = headY + sh.heightBias;
    // the face sits in the upper third; on a wide screen they stand to the left of the words
    const side = this.wide ? dist * sh.sideBias : 0;
    _target.set(_head.x + _dir.z * side, headY - dist * (this.wide ? sh.pitchBias : 0.16), _head.z - _dir.x * side);
  }

  // The face key: pool slot 7, warm-neutral, on the camera-facing upper-right
  // side of the face. The area pool shares all eight slots, so update()
  // re-asserts this every frame after world.update() ramped it, and end()
  // lets snapLights reclaim the slot — a compiled light is reused, never added.
  _key() {
    const l = this.world._pool[7];
    const sh = this._shot || shotFor(null, null);
    _dir.copy(_cam).sub(_head);
    if (_dir.lengthSq() < 1e-6) _dir.set(0, 0, 1);
    _dir.normalize();
    _right.set(_dir.z, 0, -_dir.x);   // the camera's right, horizontally
    l.position.set(
      _head.x + _dir.x * sh.keyDist + _right.x * sh.keyRight,
      _head.y + sh.keyUp,
      _head.z + _dir.z * sh.keyDist + _right.z * sh.keyRight);
    l.color.setHex(sh.keyColor);
    l.distance = 7;
    l.decay = 1.5;
    l.intensity = sh.keyIntensity;
  }
}
