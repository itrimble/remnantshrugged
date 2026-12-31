// Engine: renderer + post chain, unified input, fixed-step Octree capsule physics, coyote time, crouch clearance, wall-clamped lean, noclip (F4), safety respawn.
import * as THREE from 'three';
import { Octree } from 'three/addons/math/Octree.js';
import { Capsule } from 'three/addons/math/Capsule.js';
import { GamepadManager } from './gamepad.js';
import { createTextures } from './textures.js';
import { PostPipeline } from './post.js';
import { renderView } from './adjuster/impact.js';
import { defaults as settingsDefaults, apply as applySettingsSchema, TEXTURE_TIERS, REFLECTION_TIERS } from './settings.js';
import { loadHarbourIBL } from './ibl.js';

const RADIUS = 0.35;
const STAND_H = 1.7;
const CROUCH_H = 1.05;
const EYE_STAND = 1.55;
const EYE_CROUCH = 0.9;
const GRAVITY = 22;
const JUMP_V = 7.2;
const SPEED_WALK = 3.4;
const SPEED_RUN = 5.6;
const SPEED_CROUCH = 1.7;
const FLOOR_MIN = -25;
const MOUSE_SENS = 0.0022;
// G2: per-frame scratch — the hot path allocates nothing.
const _offs = [0, 0, 0], _ex = [0, 0], _ey = [0, 0], _ez = [0, 0];
const SYNTH_EDGES = ['interact', 'inventory', 'rider', 'up'];
const PAD_YAW_RATE = 2.6;   // rad/s at full stick, sensitivity 1
const PAD_PITCH_RATE = 2.0;

const PREVENT = new Set(['Tab', 'Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'F3', 'F4', 'F5', 'F9']);

export class Engine {
  constructor(canvas, opts = {}) {
    this.canvas = canvas;
    this.quality = opts.quality || 'high';
    this.settings = settingsDefaults();
    this.baseFov = 74;
    this.fpsCap = 0;
    this._initRenderer();
    this.tex = createTextures(Math.min(16, this.renderer.capabilities.getMaxAnisotropy() || 16));
    this.position = new THREE.Vector3(2, 1, 16); // feet
    this.velocity = new THREE.Vector3();
    this.yaw = 0;
    this.pitch = 0;
    this.grounded = false;
    this.coyote = 0;
    this.crouchActive = false;
    this.crouchAmt = 0;
    this.lean = 0;
    this.leanTarget = 0;
    this.noclip = false;
    this.feel = null;   // render-time camera juice, wired by main.js
    this.invulnerable = false;
    this.active = false;   // playing (title dismissed, not paused)
    this.paused = false; this.cameraOverride = false;   // S3: dialogue framing owns the camera
    this.areaId = 'mudflat';
    this.lastInputDevice = 'kb';
    this.keys = new Set();
    this.synthetic = null;
    this.world = null;
    this.dynamicBoxes = [];   // live THREE.Box3 list (doors etc.), mutated by entities
    this.moveMods = null;     // () -> { speedMult, jumpMult, wadeDrag } from skills.js
    this._synthPrev = {};
    this.stats = { fps: 0, ms: 0, calls: 0, triangles: 0, x: 0, y: 0, z: 0, noclip: false };
    this.onKey = null;        // (code, down) -> main/ui routing
    this.onPadEdge = null;    // (name) -> main/ui routing
    this.onLockLost = null;
    this._pad = null;
    this.aimFriction = 1.0;
    this._padCrouch = false;
    this._prevPos = new THREE.Vector3(2, 1, 16); this._acc = 0; this._prevInit = false;
    this._locked = false;
    this.gamepad = new GamepadManager();
    this._ray = new THREE.Ray();
    this._sphere = new THREE.Sphere();

    this._initScene();
    this._initPost();
    this._initInput();
    this.capsule = new Capsule(new THREE.Vector3(), new THREE.Vector3(0, 1, 0), RADIUS);
    this._bindResize();
  }

  _initRenderer() {
    this.renderer = new THREE.WebGLRenderer({
      canvas: this.canvas, antialias: true, powerPreference: 'high-performance',
    });
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.15;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.setClearColor(0x05070b, 1);
    this.renderer.info.autoReset = false;
  }

  _initScene() {
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(74, 1, 0.1, 600);
    this.startle = 0;
    this._beforeKick = new THREE.Quaternion();
    this.camera.rotation.order = 'YXZ';
    this.scene.add(this.camera);
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    const env = new THREE.Scene();
    const dome = new THREE.Mesh(
      new THREE.SphereGeometry(60, 24, 16),
      new THREE.MeshBasicMaterial({ map: this.tex.sky, side: THREE.BackSide })
    );
    env.add(dome);
    const band = (color, x, y, z, w, h) => {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color }));
      m.position.set(x, y, z);
      m.lookAt(0, y, 0);
      env.add(m);
    };
    band(0x7a4212, 0, 3, -52, 90, 12);
    band(0x5e1a42, 34, 5, -46, 34, 7);
    band(0x16323f, 0, -44, 0, 130, 130); // cold sea bounce from below
    this._envTex = pmrem.fromScene(env, 0.06).texture;
    this.scene.environment = this._envTex;
    pmrem.dispose();
    loadHarbourIBL(this);
  }

  _initPost() {
    this.post = new PostPipeline(this.renderer, this.scene, this.camera, this.world);
    this.post.applySettings(this.settings);
  }

  _bindResize() {
    const apply = () => {
      let w = window.innerWidth, h = window.innerHeight;
      const mode = (this.settings && this.settings.aspect) || 0; // G2: letterbox shape, 0 = window
      if (mode > 0) { if (w / h > mode) w = Math.round(h * mode); else h = Math.round(w / mode); }
      if (!w || !h) return;
      this.post.resize(w, h);
      const cv = this.renderer.domElement;
      cv.style.left = mode > 0 ? Math.round((window.innerWidth - w) / 2) + 'px' : '';
      cv.style.top = mode > 0 ? Math.round((window.innerHeight - h) / 2) + 'px' : '';
    };
    window.addEventListener('resize', apply);
    this._applyResize = apply;
    apply();
  }

  setQuality(q) { this.setGraphics({ preset: q }); }

  // G1+G2: merge a request through the settings schema, apply it live, return all.
  setGraphics(partial) {
    const s = applySettingsSchema(this.settings, partial);
    this.quality = s.preset;
    this.post.applySettings(s);
    const lit = this.world && this.world.lighting;
    if (lit) lit.setShadow(s.shadowSize, s.shadowFrustum);
    const tier = TEXTURE_TIERS[s.textureMemory] || TEXTURE_TIERS.high;
    if (this.tex.setResolution) this.tex.setResolution(tier.size, s.anisotropy);
    if (this.world) {
      this.world.setDrawDistance(s.drawDistance, this.camera);
      this.world.setRainCount(s.rain);
      if (this.world.setClutterLevel) this.world.setClutterLevel(s.rainClutter);
      this.world.setLightPool(s.lightPool);
      this.world.setReflections(this._envTex, REFLECTION_TIERS[s.reflections]);
    }
    this.baseFov = s.fov;
    this.camera.fov = s.fov;
    this.camera.updateProjectionMatrix();
    this.fpsCap = s.fpsCap;
    this._applyResize();
    return s;
  }

  getRenderStats() { return this.post.getStats(); }

  _initInput() {
    window.addEventListener('keydown', (e) => {
      if (PREVENT.has(e.code)) e.preventDefault();
      const first = !this.keys.has(e.code);
      this.keys.add(e.code);
      this.lastInputDevice = 'kb';
      if (this.onKey) this.onKey(e.code, true, e.repeat);
      if (first && e.code === 'F3' && this.onToggleDebug) this.onToggleDebug();
      if (first && e.code === 'F4') this.toggleNoclip();
    });
    window.addEventListener('keyup', (e) => {
      this.keys.delete(e.code);
      if (this.onKey) this.onKey(e.code, false, false);
    });
    window.addEventListener('blur', () => this.keys.clear());
    document.addEventListener('mousedown', () => { this.lastInputDevice = 'kb'; });

    this.canvas.addEventListener('click', () => {
      this.lastInputDevice = 'kb';
      if (!this.active || this.paused) return;
      this.requestLock();
    });
    document.addEventListener('pointerlockchange', () => {
      const was = this._locked;
      this._locked = document.pointerLockElement === this.canvas;
      if (was && !this._locked && this.active && !this.paused && this.onLockLost) this.onLockLost();
    });
    document.addEventListener('pointerlockerror', () => { this._locked = false; });
    this.canvas.addEventListener('wheel', () => { this.lastInputDevice = 'kb'; }, { passive: true });
    document.addEventListener('mousemove', (e) => {
      const locked = document.pointerLockElement === this.canvas;
      if (locked || Math.hypot(e.movementX || 0, e.movementY || 0) > 3) this.lastInputDevice = 'kb';
      if (!locked || !this.active || this.paused) return;
      this.yaw -= (e.movementX || 0) * MOUSE_SENS;
      this.pitch -= (e.movementY || 0) * MOUSE_SENS * (this.settings && this.settings.invertY ? -1 : 1);
      this._clampPitch();
    });
  }

  requestLock() {
    if (document.pointerLockElement === this.canvas) return;
    try {
      const p = this.canvas.requestPointerLock();
      if (p && typeof p.catch === 'function') p.catch(() => {});
    } catch { /* pointer lock unavailable; input still works unlocked */ }
  }

  rumble(profile) { if (this.gamepad) this.gamepad.vibrate(profile); }

  toggleNoclip() {
    this.noclip = !this.noclip;
    this.invulnerable = this.noclip;
    if (this.noclip) this.velocity.set(0, 0, 0);
  }

  setInput(partial) {
    this.synthetic = partial && typeof partial === 'object' ? partial : null;
  }

  _clampPitch() {
    const lim = Math.PI / 2 - 0.05;
    if (this.pitch > lim) this.pitch = lim;
    if (this.pitch < -lim) this.pitch = -lim;
  }

  _gatherInput(dt) {
    const inp = this._inp || (this._inp = { moveX: 0, moveZ: 0, run: false, crouch: false, jump: false, leanL: false, leanR: false });
    inp.moveX = 0; inp.moveZ = 0; inp.run = false; inp.crouch = false; inp.jump = false; inp.leanL = false; inp.leanR = false;
    const k = this.keys;
    if (k.has('KeyW') || k.has('ArrowUp')) inp.moveZ += 1;
    if (k.has('KeyS') || k.has('ArrowDown')) inp.moveZ -= 1;
    if (k.has('KeyA') || k.has('ArrowLeft')) inp.moveX -= 1;
    if (k.has('KeyD') || k.has('ArrowRight')) inp.moveX += 1;
    inp.run = k.has('ShiftLeft') || k.has('ShiftRight');
    inp.crouch = k.has('ControlLeft') || k.has('ControlRight');
    inp.jump = k.has('Space');
    inp.leanL = k.has('KeyQ');
    inp.leanR = k.has('KeyE');

    const pad = this._pad;
    if (pad && pad.active) {
      if (pad.used) this.lastInputDevice = 'pad';
      inp.moveX += pad.moveX;
      inp.moveZ += pad.moveZ;
      inp.run = inp.run || pad.down.L3;
      inp.jump = inp.jump || pad.down.CROSS;
      inp.leanL = inp.leanL || pad.down.L1;
      inp.leanR = inp.leanR || pad.down.R1;
    }
    inp.crouch = inp.crouch || this._padCrouch;

    const s = this.synthetic;
    if (s) {
      if (s.forward) inp.moveZ += 1;
      if (s.backward || s.back) inp.moveZ -= 1;
      if (s.left) inp.moveX -= 1;
      if (s.right) inp.moveX += 1;
      if (typeof s.moveX === 'number') inp.moveX += s.moveX;
      if (typeof s.moveZ === 'number') inp.moveZ += s.moveZ;
      inp.run = inp.run || !!s.run || !!s.sprint;
      inp.crouch = inp.crouch || !!s.crouch;
      inp.jump = inp.jump || !!s.jump;
      inp.leanL = inp.leanL || !!s.leanLeft;
      inp.leanR = inp.leanR || !!s.leanRight;
    }

    if (inp.moveX > 1) inp.moveX = 1; else if (inp.moveX < -1) inp.moveX = -1;
    if (inp.moveZ > 1) inp.moveZ = 1; else if (inp.moveZ < -1) inp.moveZ = -1;
    return inp;
  }

  _handlePadFrame() {
    const p = this._pad;
    if (!p) { this._padCrouch = false; return; } // pad unplugged: drop the latched crouch
    if (p.used) this.lastInputDevice = 'pad';
    if (!this.onPadEdge) return;
    if (p.just.CIRCLE) {
      if (this.active && !this.paused) this._padCrouch = !this._padCrouch;
      this.onPadEdge('back');
    }
    if (p.just.OPTIONS) this.onPadEdge('pause');
    if (p.just.CROSS) this.onPadEdge('confirm');
    if (p.just.SQUARE) this.onPadEdge('interact');
    if (p.just.TRIANGLE) this.onPadEdge('inventory');
    if (this.paused && p.just.L3) this.onPadEdge('inspect');
    if (p.just.R3) this.onPadEdge('rider');
    if (p.just.UP) this.onPadEdge('up');
    if (p.just.DOWN) this.onPadEdge('down');
    if (p.just.LEFT) this.onPadEdge('left');
    if (p.just.RIGHT) this.onPadEdge('right');
  }

  setWorld(world) {
    this.world = world;
    if (this.post) this.post.world = world;
    const holder = new THREE.Group();
    for (const m of world.colliders) holder.add(m.clone(true));
    this.octree = new Octree(new THREE.Box3()).fromGraphNode(holder);
  }

  _curHeight() {
    return STAND_H + (CROUCH_H - STAND_H) * this.crouchAmt;
  }

  _updateCapsule() {
    const h = this._curHeight();
    this.capsule.start.set(this.position.x, this.position.y + RADIUS, this.position.z);
    this.capsule.end.set(this.position.x, this.position.y + h - RADIUS, this.position.z);
    this.capsule.radius = RADIUS;
  }

  _wading() {
    const w = this.world;
    if (!w || !this.grounded) return false;
    if (w.isWading) return w.isWading(this.position);
    if (this.position.y > w.waterLevel + 0.25) return false;
    return w.groundHeight(this.position.x, this.position.z) < w.waterLevel;
  }

  _stepPhysics(dt) {
    if (this.noclip) { this._noclipMove(dt); return; }
    const inp = this._gatherInput(dt);
    this.leanTarget = (inp.leanR ? 1 : 0) - (inp.leanL ? 1 : 0);

    const wantCrouch = inp.crouch;
    if (wantCrouch) {
      this.crouchActive = true;
    } else if (this.crouchActive) {
      const amt = this.crouchAmt;
      const y = this.position.y;
      this.capsule.start.set(this.position.x, y + CROUCH_H + 0.05, this.position.z);
      this.capsule.end.set(this.position.x, y + STAND_H - RADIUS, this.position.z);
      this.capsule.radius = RADIUS;
      const blocked = this.octree ? this.octree.capsuleIntersect(this.capsule) : null;
      this.crouchAmt = amt;
      this._updateCapsule();
      if (!blocked) this.crouchActive = false;
    }
    const targetAmt = this.crouchActive ? 1 : 0;
    this.crouchAmt += (targetAmt - this.crouchAmt) * Math.min(1, 10 * dt);
    if (Math.abs(this.crouchAmt - targetAmt) < 0.01) this.crouchAmt = targetAmt;

    const mods = this.moveMods ? this.moveMods() : null;
    const speed = (this.crouchActive ? SPEED_CROUCH : (inp.run ? SPEED_RUN : SPEED_WALK)) * (mods ? mods.speedMult || 1 : 1);
    let drag = 1;
    if (this._wading()) drag = mods && mods.wadeDrag != null ? mods.wadeDrag : 0.55;

    const sin = Math.sin(this.yaw), cos = Math.cos(this.yaw);
    let mx = inp.moveX, mz = inp.moveZ;
    const len = Math.hypot(mx, mz);
    if (len > 1) { mx /= len; mz /= len; }
    const wishX = (-sin * mz + cos * mx) * speed * drag;
    const wishZ = (-cos * mz - sin * mx) * speed * drag;

    const accel = this.grounded ? 14 : 5;
    const blend = Math.min(1, accel * dt);
    this.velocity.x += (wishX - this.velocity.x) * blend;
    this.velocity.z += (wishZ - this.velocity.z) * blend;
    if (this.grounded && len < 0.01) {
      const f = Math.min(1, 12 * dt);
      this.velocity.x -= this.velocity.x * f;
      this.velocity.z -= this.velocity.z * f;
      if (Math.abs(this.velocity.x) < 0.02) this.velocity.x = 0;
      if (Math.abs(this.velocity.z) < 0.02) this.velocity.z = 0;
    }

    this.velocity.y -= GRAVITY * dt;
    if (inp.jump && (this.grounded || this.coyote > 0)) {
      this.velocity.y = JUMP_V * (mods ? mods.jumpMult || 1 : 1);
      this.grounded = false;
      this.coyote = 0;
    }

    this.position.addScaledVector(this.velocity, dt);

    this.grounded = false;
    for (let i = 0; i < 3; i++) {
      let hit = false;
      this._updateCapsule();
      const oc = this.octree ? this.octree.capsuleIntersect(this.capsule) : null;
      if (oc && isFinite(oc.depth) && oc.depth > 0) {
        hit = true;
        this.position.addScaledVector(oc.normal, oc.depth);
        const vn = this.velocity.dot(oc.normal);
        if (vn < 0) this.velocity.addScaledVector(oc.normal, -vn);
        if (oc.normal.y > 0.5) {
          this.grounded = true;
          if (this.velocity.y < 0) this.velocity.y = 0;
        } else if (oc.normal.y < -0.5) {
          if (this.velocity.y > 0) this.velocity.y = 0;
        }
      }
      if (this._dynamicPush()) hit = true;
      if (!hit) break;
    }
    if (this.octree) {
      this._sphere.center.set(this.position.x, this.position.y + 0.06, this.position.z);
      this._sphere.radius = 0.18;
      const g = this.octree.sphereIntersect(this._sphere);
      if (g && g.normal.y > 0.3) {
        this.grounded = true;
        if (this.velocity.y < 0) this.velocity.y = 0;
      }
    }
    if (this.grounded) this.coyote = 0.12;
    else this.coyote = Math.max(0, this.coyote - dt);
  }

  _dynamicPush() {
    const list = this.dynamicBoxes;
    if (!list || list.length === 0) return false;
    const h = this._curHeight();
    _offs[0] = RADIUS; _offs[1] = h - RADIUS;
    const nOff = h - 2 * RADIUS > 0.7 ? 3 : 2; if (nOff === 3) _offs[2] = h * 0.5;
    let any = false;
    for (const box of list) {
      for (let oi = 0; oi < nOff; oi++) { const oy = _offs[oi];
        const px = this.position.x, py = this.position.y + oy, pz = this.position.z;
        const cx = Math.max(box.min.x, Math.min(px, box.max.x));
        const cy = Math.max(box.min.y, Math.min(py, box.max.y));
        const cz = Math.max(box.min.z, Math.min(pz, box.max.z));
        let dx = px - cx, dy = py - cy, dz = pz - cz;
        const d2 = dx * dx + dy * dy + dz * dz;
        if (d2 > RADIUS * RADIUS) continue;
        any = true;
        if (d2 > 1e-8) {
          const d = Math.sqrt(d2);
          dx /= d; dy /= d; dz /= d;
          const depth = RADIUS - d;
          this.position.x += dx * depth;
          this.position.y += dy * depth;
          this.position.z += dz * depth;
          const vn = this.velocity.x * dx + this.velocity.y * dy + this.velocity.z * dz;
          if (vn < 0) {
            this.velocity.x -= dx * vn;
            this.velocity.y -= dy * vn;
            this.velocity.z -= dz * vn;
          }
          if (dy > 0.5) { this.grounded = true; if (this.velocity.y < 0) this.velocity.y = 0; }
        } else {
          _ex[0] = px - box.min.x + RADIUS; _ex[1] = box.max.x - px + RADIUS;
          _ey[0] = py - box.min.y + RADIUS; _ey[1] = box.max.y - py + RADIUS;
          _ez[0] = pz - box.min.z + RADIUS; _ez[1] = box.max.z - pz + RADIUS;
          const m = Math.min(_ex[0], _ex[1], _ey[0], _ey[1], _ez[0], _ez[1]);
          if (m === _ey[0]) this.position.y -= _ey[0];
          else if (m === _ey[1]) this.position.y += _ey[1];
          else if (m === _ex[0]) this.position.x -= _ex[0];
          else if (m === _ex[1]) this.position.x += _ex[1];
          else if (m === _ez[0]) this.position.z -= _ez[0];
          else this.position.z += _ez[1];
        }
      }
    }
    return any;
  }

  _noclipMove(dt) {
    const inp = this._gatherInput(dt);
    this.leanTarget = 0;
    const cp = Math.cos(this.pitch), sp = Math.sin(this.pitch);
    const sin = Math.sin(this.yaw), cos = Math.cos(this.yaw);
    const speed = inp.run ? 16 : 8;
    let up = 0;
    if (inp.jump) up += 1;
    if (inp.crouch) up -= 1;
    this.velocity.set(0, 0, 0);
    this.position.x += (-sin * cp * inp.moveZ + cos * inp.moveX) * speed * dt;
    this.position.z += (-cos * cp * inp.moveZ - sin * inp.moveX) * speed * dt;
    this.position.y += (sp * inp.moveZ + up) * speed * dt;
    this.grounded = false;
    this.coyote = 0;
  }

  _syncCamera(dt, alpha = 1) {
    const eye = EYE_STAND + (EYE_CROUCH - EYE_STAND) * this.crouchAmt;
    this.lean += (this.leanTarget - this.lean) * Math.min(1, 8 * Math.max(dt, 1e-4));
    const cam = this.camera, a = alpha;
    const px = this._prevPos.x + (this.position.x - this._prevPos.x) * a;
    const py = this._prevPos.y + (this.position.y - this._prevPos.y) * a;
    const pz = this._prevPos.z + (this.position.z - this._prevPos.z) * a;
    cam.position.set(px, py + eye, pz);
    const rightX = Math.cos(this.yaw), rightZ = -Math.sin(this.yaw);
    let off = this.lean * 0.3;
    if (Math.abs(off) > 0.001 && this.octree) {
      this._ray.origin.set(px, py + eye - 0.25, pz);
      this._ray.direction.set(rightX * Math.sign(off), 0, rightZ * Math.sign(off));
      const hit = this.octree.rayIntersect(this._ray);
      const maxD = Math.abs(off) + 0.28;
      if (hit && hit.distance < maxD) off = Math.sign(off) * Math.max(0, hit.distance - 0.26);
    }
    cam.position.x += rightX * off;
    cam.position.z += rightZ * off;
    cam.rotation.set(this.pitch, this.yaw, -this.lean * 0.05);
    if (this.feel && dt > 0 && this.active && this.feel.offsets) {
      const o = this.feel.offsets;
      cam.position.x += rightX * o.posX; cam.position.z += rightZ * o.posX;
      cam.position.y += o.posY;
      cam.rotation.x += o.pitch; cam.rotation.z += o.roll;
    }
  }

  teleport(pos, yaw) {
    this.position.set(pos.x, pos.y, pos.z);
    this.velocity.set(0, 0, 0);
    if (typeof yaw === 'number' && isFinite(yaw)) this.yaw = yaw;
    this.pitch = 0;
    this.grounded = false;
    this.coyote = 0;
    this.crouchActive = false;
    this.crouchAmt = 0;
    this.lean = 0;
    this.leanTarget = 0;
    this._padCrouch = false;
    this._prevPos.copy(this.position); this._acc = 0;
    this._updateCapsule();
    this._syncCamera(0);
  }

  _respawn() {
    const w = this.world;
    const sp = w && w.spawns && w.spawns[this.areaId];
    if (sp) this.teleport(sp.pos, sp.yaw);
    else this.teleport(new THREE.Vector3(2, 1, 16), 0);
  }

  setActive(a) {
    this.active = !!a;
    if (!this.active) { this.keys.clear(); this.velocity.set(0, 0, 0); }
  }

  setPaused(p) {
    this.paused = !!p;
    if (this.paused) {
      this.keys.clear();
      this.velocity.set(0, 0, 0);
      if (document.pointerLockElement === this.canvas) { try { document.exitPointerLock(); } catch { /* ignore */ } }
    }
  }

  _applyLook(dt) {
    const pad = this._pad, s = this.synthetic;
    if (pad && pad.active) {
      const f = this.aimFriction || 1.0;
      this.yaw -= pad.lookX * this.gamepad.sensitivity * PAD_YAW_RATE * f * dt;
      this.pitch += pad.lookY * this.gamepad.sensitivity * PAD_PITCH_RATE * f * dt;
      this._clampPitch();
    }
    if (s) {
      if (typeof s.yawDelta === 'number' || typeof s.lookX === 'number') this.yaw -= ((s.yawDelta || 0) + (s.lookX || 0)) * dt;
      if (typeof s.pitchDelta === 'number' || typeof s.lookY === 'number') this.pitch -= ((s.pitchDelta || 0) + (s.lookY || 0)) * dt;
      this._clampPitch();
    }
  }

  update(dtRaw) {
    const dt = Math.min(dtRaw, 0.05);
    this._pad = this.gamepad ? this.gamepad.poll() : null;
    this._handlePadFrame();
    const sy = this.synthetic;
    if (sy) {
      for (const k of SYNTH_EDGES) {
        if (sy[k] && !this._synthPrev[k] && this.onPadEdge) this.onPadEdge(k);
      }
    }
    const sp = this._synthPrev;
    sp.interact = !!(sy && sy.interact); sp.inventory = !!(sy && sy.inventory);
    sp.rider = !!(sy && sy.rider); sp.up = !!(sy && sy.up);
    if (this.active && !this.paused) {
      this._applyLook(dt);
      if (!this._prevInit) { this._prevInit = true; this._prevPos.copy(this.position); }
      this._acc = Math.min(this._acc + dt, 5 / 60);
      let n = 0;
      while (this._acc >= 1 / 60 && n++ < 5) { this._prevPos.copy(this.position); this._stepPhysics(1 / 60); this._acc -= 1 / 60; }
      if (this.position.y < FLOOR_MIN) this._respawn();
      this._syncCamera(dt, this._acc * 60);
    } else {
      if (!this.cameraOverride) this._syncCamera(0);
    }
    const st = this.stats;
    st.x = this.position.x; st.y = this.position.y; st.z = this.position.z;
    st.noclip = this.noclip;
  }

  render() {
    renderView(this);
    const s = this.post._stats; // G2: direct read — render() clones nothing
    this.stats.calls = s.drawCalls;
    this.stats.triangles = s.triangles;
  }
}
