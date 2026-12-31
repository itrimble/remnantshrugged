// CombatFX: shared spatial utilities and active world effects for M3.
// Line-of-sight and hit helpers (Octree + closed doors + smoke), projectile
// motion (enemy bolts, thrown canisters, flare shells), the three tactical
// zones (smoke, foam, jammer). What a shot looks like is in bullets.js. No
// effect ever adds a dynamic PointLight.
import * as THREE from 'three';
import { setLayerTree } from './post.js';
import { Bullets, HOT } from './bullets.js';

const GRAV = 18;
const ZONE_LIFE = 14;          // seconds every tactical zone lives
const JAM_RADIUS = 6.5;
const SMOKE_RADIUS = 2.6;
const FOAM_RADIUS = 2.6;

const _v1 = new THREE.Vector3();
const _v2 = new THREE.Vector3();
const _v3 = new THREE.Vector3();
const _s1 = new THREE.Vector3();
const _s2 = new THREE.Vector3();
const _s3 = new THREE.Vector3();
const _prev = new THREE.Vector3();
const _ray = new THREE.Ray();

const _near = new THREE.Vector3();
const burstGeo = new THREE.RingGeometry(0.42, 0.52, 28);

function basicMat(color, mult = 1.8, opts = {}) {
  return new THREE.MeshBasicMaterial(Object.assign({
    color: new THREE.Color(color).multiplyScalar(mult),
    transparent: true, opacity: 0.95, depthWrite: false,
    blending: THREE.AdditiveBlending,
  }, opts));
}

// Ray-vs-AABB slab test against a list of boxes; returns the closest hit
// distance within maxDist, or null. Used for closed doors blocking shots,
// sight lines, cameras and turrets.
export function rayHitsBoxes(origin, dir, maxDist, boxes) {
  let best = null;
  for (let i = 0; i < boxes.length; i++) {
    const box = boxes[i];
    let tmin = 0, tmax = maxDist, miss = false;
    for (const axis of ['x', 'y', 'z']) {
      const o = origin[axis], d = dir[axis];
      const lo = box.min[axis], hi = box.max[axis];
      if (Math.abs(d) < 1e-8) {
        if (o < lo || o > hi) { miss = true; break; }
      } else {
        let t1 = (lo - o) / d, t2 = (hi - o) / d;
        if (t1 > t2) { const t = t1; t1 = t2; t2 = t; }
        if (t1 > tmin) tmin = t1;
        if (t2 < tmax) tmax = t2;
        if (tmin > tmax) { miss = true; break; }
      }
    }
    if (!miss && (best === null || tmin < best)) best = tmin;
  }
  return best;
}

// Does segment a->b pass within r of point c? (smoke blocking a sight line)
function segSphereHit(a, b, c, r) {
  _s1.subVectors(b, a);
  const len2 = _s1.lengthSq();
  let t = len2 > 1e-9 ? _s2.subVectors(c, a).dot(_s1) / len2 : 0;
  t = Math.max(0, Math.min(1, t));
  _s3.copy(a).addScaledVector(_s1, t);
  return _s3.distanceToSquared(c) <= r * r;
}

const flashGeo = new THREE.PlaneGeometry(1, 1);
let flashPic = null;
function flashMat(color) {
  if (!flashPic) {
    const c = document.createElement('canvas'); c.width = c.height = 128;
    const x = c.getContext('2d'); x.translate(64, 64); x.globalCompositeOperation = 'lighter';
    const glow = x.createRadialGradient(0, 0, 0, 0, 0, 60);
    glow.addColorStop(0, 'rgba(255,255,255,1)'); glow.addColorStop(0.16, 'rgba(255,225,170,0.8)'); glow.addColorStop(0.5, 'rgba(255,140,50,0.16)'); glow.addColorStop(1, 'rgba(0,0,0,0)');
    x.fillStyle = glow; x.fillRect(-64, -64, 128, 128);
    for (const [a, r, w] of [[0.1, 62, 7], [1.2, 44, 9], [2.0, 58, 6], [3.3, 50, 8], [4.1, 36, 9], [5.2, 60, 6]]) {
      x.save(); x.rotate(a);
      const ray = x.createLinearGradient(0, 0, r, 0);
      ray.addColorStop(0, 'rgba(255,240,200,0.9)'); ray.addColorStop(1, 'rgba(255,110,20,0)');
      x.fillStyle = ray; x.beginPath(); x.moveTo(0, -w); x.quadraticCurveTo(r * 0.4, -w * 0.3, r, 0); x.quadraticCurveTo(r * 0.4, w * 0.3, 0, w); x.fill(); x.restore();
    }
    flashPic = new THREE.CanvasTexture(c); flashPic.colorSpace = THREE.SRGBColorSpace;
  }
  return new THREE.MeshBasicMaterial({ map: flashPic, color: new THREE.Color(color).multiplyScalar(2.2), transparent: true, opacity: 0.95, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
}

export class CombatFX {
  constructor(scene, engine, entities) {
    this.audio = null;   // wired by main (M5 one-shot SFX)
    this.scene = scene;
    this.engine = engine;
    this.entities = entities;
    this.hooks = {};            // { damagePlayer(amount, msg, pos) } set by main
    this.projectiles = [];
    this.smokeZones = [];
    this.foamZones = [];
    this.jammerZones = [];
    this.fx = [];
    this.muzzles = [];
    this.bullets = new Bullets(scene, engine);
    this.t = 0;                 // seconds of effect time, for pulses and expiry
  }

  // ---------- queries ----------
  isSmokedSegment(a, b) {
    for (const z of this.smokeZones) {
      _v1.copy(z.pos); _v1.y += 0.9;
      if (segSphereHit(a, b, _v1, z.radius * z.growth + 0.4)) return true;
    }
    return false;
  }

  isFoamed(pos) {
    for (const z of this.foamZones) {
      const dx = pos.x - z.pos.x, dz = pos.z - z.pos.z;
      if (dx * dx + dz * dz < FOAM_RADIUS * FOAM_RADIUS
        && pos.y >= z.pos.y - 1.0 && pos.y < z.pos.y + 2.2) return true;
    }
    return false;
  }

  isJammed(pos) {
    for (const z of this.jammerZones) {
      if (pos.distanceToSquared(z.pos) < JAM_RADIUS * JAM_RADIUS) return true;
    }
    return false;
  }

  // Full sight line: smoke, static Octree geometry, then closed doors.
  hasLOS(a, b) {
    if (this.isSmokedSegment(a, b)) return false;
    const dist = a.distanceTo(b);
    if (dist < 0.001) return true;
    _v1.subVectors(b, a).normalize();
    _ray.origin.copy(a);
    _ray.direction.copy(_v1);
    const occ = this.engine.octree ? this.engine.octree.rayIntersect(_ray) : null;
    if (occ && occ.distance < dist - 0.15) return false;
    const boxes = this.entities ? this.entities.doorBoxes : null;
    if (boxes && boxes.length && rayHitsBoxes(a, _v1, dist - 0.1, boxes) !== null) return false;
    return true;
  }

  // ---------- short-lived effects ----------
  // A shot that has already been worked out: streak from a to b, then `landed`.
  tracer(a, b, color = HOT, landed = null) { this.bullets.shot(a, b, landed, color); }

  // Sparks: thin, hot, falling. `size` below one means a small shower.
  spark(pos, color = 0xffc46a, n = 6, size = 1) {
    this.bullets.spray(pos, null, n, { color, speed: 3 + 3 * size, life: 0.34, spread: 1 });
  }

  // A wound: dark, dull drops thrown on the way the round was going.
  blood(pos, from) {
    _near.set(pos.x - (from ? from.x : pos.x), 0.15, pos.z - (from ? from.z : pos.z)).normalize();
    this.bullets.wound(pos, _near);
  }

  // A ragged star of burning gas at the end of the barrel, never the same twice.
  muzzleFlash(pos, color = 0xffc46a, size = 0.5) {
    const mat = flashMat(color), g = new THREE.Mesh(flashGeo, mat);
    g.position.copy(pos);
    if (this.engine && this.engine.camera) g.quaternion.copy(this.engine.camera.quaternion);
    g.rotateZ(Math.random() * Math.PI * 2);
    g.layers.set(2);
    this.scene.add(g);
    this.muzzles.push({ g, mat, size: size * (0.8 + Math.random() * 0.4), t: 0.055 });
  }

  burst(pos, color = 0xff8a2a) {
    const ring = new THREE.Mesh(burstGeo, basicMat(color, 2.6, { side: THREE.DoubleSide }));
    ring.position.copy(pos);
    ring.rotation.x = -Math.PI / 2;
    ring.layers.set(2);
    this.scene.add(ring);
    this.fx.push({ kind: 'burst', mesh: ring, life: 0.5, max: 0.5 });
    this.spark(pos, color, 14);
  }

  // ---------- tactical zones ----------
  spawnSmoke(pos) {
    const g = new THREE.Group();
    g.position.copy(pos);
    const mat = new THREE.MeshStandardMaterial({
      color: 0x8a93a3, roughness: 1, transparent: true, opacity: 0, depthWrite: false,
    });
    for (let i = 0; i < 7; i++) {
      const puff = new THREE.Mesh(new THREE.IcosahedronGeometry(0.9 + Math.random() * 0.5, 1), mat);
      puff.position.set((Math.random() - 0.5) * 2.2, 0.7 + Math.random() * 1.3, (Math.random() - 0.5) * 2.2);
      g.add(puff);
    }
    this.scene.add(g);
    this.smokeZones.push({ pos: pos.clone(), radius: SMOKE_RADIUS, growth: 0.4, age: 0, group: g, mat });
  }

  spawnFoam(pos) {
    const g = new THREE.Group();
    g.position.copy(pos);
    const mat = new THREE.MeshStandardMaterial({ color: 0xd8d2c0, roughness: 0.95 });
    for (let i = 0; i < 9; i++) {
      const mound = new THREE.Mesh(new THREE.IcosahedronGeometry(0.42 + Math.random() * 0.3, 0), mat);
      mound.position.set((Math.random() - 0.5) * 3, 0.12, (Math.random() - 0.5) * 3);
      mound.scale.y = 0.45;
      g.add(mound);
    }
    this.scene.add(g);
    this.foamZones.push({ pos: pos.clone(), age: 0, group: g, mat });
  }

  spawnJammer(pos) {
    const g = new THREE.Group();
    g.position.copy(pos);
    const pod = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.24, 0.3, 8),
      new THREE.MeshStandardMaterial({ color: 0x1a222c, roughness: 0.5, metalness: 0.6, emissive: 0x0a3a44, emissiveIntensity: 1.4 }));
    pod.position.y = 0.15;
    const band = new THREE.Mesh(new THREE.TorusGeometry(0.2, 0.03, 6, 14), basicMat(0x35e0e0, 2.4));
    band.rotation.x = Math.PI / 2;
    band.position.y = 0.24;
    const disc = new THREE.Mesh(new THREE.CircleGeometry(JAM_RADIUS, 32),
      basicMat(0x35e0e0, 1.0, { opacity: 0.06, side: THREE.DoubleSide }));
    disc.rotation.x = -Math.PI / 2;
    disc.position.y = 0.07;
    const ring = new THREE.Mesh(new THREE.TorusGeometry(JAM_RADIUS, 0.045, 6, 40), basicMat(0xe03c92, 2.2, { opacity: 0.5 }));
    ring.rotation.x = Math.PI / 2;
    ring.position.y = 0.09;
    g.add(pod, band, disc, ring);
    setLayerTree(g, 2);
    this.scene.add(g);
    this.jammerZones.push({ pos: pos.clone(), age: 0, group: g, ring, band });
  }

  // G2: one representative of every dynamically spawned CombatFX material and
  // geometry family, so preload can compile them all before the first frame.
  buildWarmupGroup() {
    const g = new THREE.Group();
    const mk = (mesh) => { mesh.layers.set(2); mesh.frustumCulled = false; g.add(mesh); };
    this.bullets.warm(g);
    mk(new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.045, 0.045), basicMat(0xffc46a, 2.4)));
    mk(new THREE.Mesh(new THREE.RingGeometry(0.42, 0.52, 28), basicMat(0xff8a2a, 2.6, { side: THREE.DoubleSide })));
    mk(new THREE.Mesh(new THREE.PlaneGeometry(1, 1), flashMat(0xffc46a)));
    mk(new THREE.Mesh(new THREE.IcosahedronGeometry(0.9, 1), new THREE.MeshStandardMaterial({
      color: 0x8a93a3, roughness: 1, transparent: true, opacity: 0.5, depthWrite: false,
    })));
    mk(new THREE.Mesh(new THREE.IcosahedronGeometry(0.42, 0), new THREE.MeshStandardMaterial({ color: 0xd8d2c0, roughness: 0.95 })));
    mk(new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.24, 0.3, 8), new THREE.MeshStandardMaterial({
      color: 0x1a222c, roughness: 0.5, metalness: 0.6, emissive: 0x0a3a44, emissiveIntensity: 1.4,
    })));
    mk(new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.22, 8), basicMat(0xd8d2c0, 1.6)));
    mk(new THREE.Mesh(new THREE.SphereGeometry(0.09, 8, 6), basicMat(0xff8a2a, 2.8)));
    return g;
  }

  _removeZone(list, i) {
    const z = list[i];
    this.scene.remove(z.group);
    const mats = new Set();
    z.group.traverse((o) => {
      if (o.geometry && o.geometry !== burstGeo) o.geometry.dispose();
      if (o.material) mats.add(o.material);
    });
    for (const m of mats) m.dispose();
    list.splice(i, 1);
  }

  // ---------- projectiles ----------
  // A round in flight that can still miss. It is worked out from `from`, but is
  // seen leaving `opts.muzzle` when the gun is not where the sum starts.
  fireBolt(from, dir, opts = {}) {
    const speed = opts.speed ?? 90, mesh = this.bullets._take('bolts').m;
    mesh.visible = false;
    mesh.material.color.set(opts.color ?? HOT).multiplyScalar(3);
    const at = opts.muzzle || from;
    if (this.audio && opts.sfx) this.audio.at(opts.sfx, at);
    this.projectiles.push({
      kind: 'bolt', pos: from.clone(), vel: dir.clone().normalize().multiplyScalar(speed), from: from.clone(),
      off: opts.muzzle ? opts.muzzle.clone().sub(from) : new THREE.Vector3(), gone: 0, stun: !!opts.stun,
      grav: false, life: (opts.range ?? 60) / speed, hostile: !!opts.hostile,
      dmg: opts.dmg ?? 8, msg: opts.msg || null, mesh, onImpact: opts.onImpact || null,
    });
  }

  // The visible streak behind a round, eased from the barrel onto its true path.
  _drawBolt(p, step) {
    p.gone += step;
    const k = Math.max(0, 1 - p.gone / 7), back = Math.min(p.gone, 4.2);
    _v1.copy(p.pos).addScaledVector(p.off, k);
    _v2.copy(p.vel).normalize(); _v3.copy(p.pos).addScaledVector(_v2, -back).addScaledVector(p.off, Math.max(0, 1 - (p.gone - back) / 7));
    p.mesh.visible = true;
    this.bullets.lay(p.mesh, _v3, _v1, this.bullets._wide(_v1) * 1.15);
  }

  _dropMesh(p) {
    if (p.kind === 'bolt') { p.mesh.visible = false; return; }
    this.scene.remove(p.mesh); p.mesh.geometry.dispose(); p.mesh.material.dispose();
  }

  throwCanister(from, dir, itemKind, opts = {}) {
    if (this.audio) this.audio.throwWhoosh();
    const color = itemKind === 'foam' ? 0xd8d2c0 : itemKind === 'smoke' ? 0x9aa3b2 : 0x35e0e0;
    const mesh = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.22, 8), basicMat(color, 1.6));
    mesh.position.copy(from);
    mesh.layers.set(2);
    this.scene.add(mesh);
    this.projectiles.push({
      kind: 'canister', itemKind, pos: from.clone(),
      vel: dir.clone().normalize().multiplyScalar(7.5).add(_v1.set(0, 4.2, 0)),
      grav: true, life: 4, mesh, onImpact: opts.onImpact || null, onLand: opts.onLand || null,
    });
  }

  fireShell(from, dir, opts = {}) {
    const mesh = new THREE.Mesh(new THREE.SphereGeometry(0.09, 8, 6), basicMat(0xff8a2a, 2.8));
    mesh.position.copy(from);
    mesh.layers.set(2);
    this.scene.add(mesh);
    this.projectiles.push({
      kind: 'shell', pos: from.clone(), vel: dir.clone().normalize().multiplyScalar(opts.speed ?? 20),
      grav: true, life: 6, mesh, onExplode: opts.onExplode || null,
    });
  }

  _detonate(p, point) {
    if (p.kind === 'bolt') {
      if (!point || p.struckPlayer) return;               // spent in the air, or it found him
      _v1.copy(p.vel).normalize(); _near.copy(point).addScaledVector(_v1, -1.2);
      if (p.stun) { this.spark(point, 0x86b8ff, 9, 0.8); if (this.audio) this.audio.at('baton.discharge', point, { gain: -8 }); }
      else this.bullets.strike(_near.clone(), _v1.clone(), 1.2);
    }
    else if (p.kind === 'canister') {
      const at = point || p.pos;
      if (this.audio) this.audio.canister(p.itemKind, at);
      if (p.itemKind === 'foam') this.spawnFoam(at);
      else if (p.itemKind === 'smoke') this.spawnSmoke(at);
      else this.spawnJammer(at);
      this.spark(at, 0x9aa3b2, 5);
      if (p.onLand) p.onLand(at);
    } else if (p.kind === 'shell') {
      const at = point || p.pos;
      this.burst(at, 0xff8a2a);
      if (p.onExplode) p.onExplode(at);
    }
    if (p.onImpact) p.onImpact(point || p.pos);
  }

  _updateProjectiles(dt) {
    const player = this.engine.position;
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const p = this.projectiles[i];
      p.life -= dt;
      if (p.grav) p.vel.y -= GRAV * dt;
      _prev.copy(p.pos);
      _v2.copy(p.vel).multiplyScalar(dt);
      const step = _v2.length();
      p.pos.add(_v2);
      if (p.kind !== 'bolt') p.mesh.position.copy(p.pos);
      let impact = false;
      let point = null;
      if (step > 1e-4) {
        _ray.origin.copy(_prev);
        _ray.direction.copy(_v2).normalize();
        const occ = this.engine.octree ? this.engine.octree.rayIntersect(_ray) : null;
        if (occ && occ.distance <= step + 0.06) { impact = true; point = occ.position.clone(); }
        const boxes = this.entities ? this.entities.doorBoxes : null;
        const dh = boxes && boxes.length ? rayHitsBoxes(_prev, _ray.direction, step, boxes) : null;
        if (dh !== null && (!impact || dh < _prev.distanceTo(point))) {
          impact = true;
          point = _prev.clone().addScaledVector(_ray.direction, dh);
        }
      }
      if (!impact && p.hostile && this.engine.active && !this.engine.paused && !this.engine.invulnerable) {
        _v3.set(player.x, player.y + 0.9, player.z);
        if (segSphereHit(_prev, p.pos, _v3, 0.6)) {
          impact = true; p.struckPlayer = true;
          point = p.pos.clone();
          // A terminal pauses the fight. A sentry may have changed sides since it fired.
          const message = typeof p.msg === 'function' ? p.msg() : p.msg;
          if (this.hooks.damagePlayer) this.hooks.damagePlayer(p.dmg, message || 'A Sluice Guard puts a round through you.', _prev);
        }
      }
      if (p.kind === 'bolt') this._pass(p, step, impact ? point : null);
      if (impact || p.life <= 0) {
        this._detonate(p, point);
        this._dropMesh(p);
        this.projectiles.splice(i, 1);
      } else if (p.kind === 'bolt') this._drawBolt(p, step);
    }
  }

  // A round that misses is heard going by, from the side it went by on.
  _pass(p, step, stopped) {
    if (p.passed || !p.hostile || p.struckPlayer || step < 1e-4) return;
    const ear = this.engine.camera.position;
    _near.copy(p.vel).normalize();
    const t = _v1.subVectors(ear, _prev).dot(_near);
    if (t > step || (stopped && t > _prev.distanceTo(stopped))) return;   // not level with him yet
    p.passed = true;
    if (t < -step) return;                                                // it was fired from behind his ear
    _near.multiplyScalar(t).add(_prev);
    const d = _near.distanceTo(ear);
    this.lastPass = d;
    if (d < 2.4 && this.audio) this.audio.at('bullet.pass', _near, { gain: -3 * d });
  }

  _updateZones(dt) {
    this.t += dt;
    for (let i = this.smokeZones.length - 1; i >= 0; i--) {
      const z = this.smokeZones[i];
      z.age += dt;
      z.growth = 0.4 + Math.min(1, z.age / 6) * 1.0;
      z.group.scale.setScalar(z.growth + 0.6);
      const fade = z.age > ZONE_LIFE - 2.5 ? Math.max(0, (ZONE_LIFE - z.age) / 2.5) : 1;
      z.mat.opacity = 0.34 * Math.min(1, z.age / 1.2) * fade;
      if (z.age >= ZONE_LIFE) this._removeZone(this.smokeZones, i);
    }
    for (let i = this.foamZones.length - 1; i >= 0; i--) {
      const z = this.foamZones[i];
      z.age += dt;
      if (z.age >= ZONE_LIFE) this._removeZone(this.foamZones, i);
    }
    for (let i = this.jammerZones.length - 1; i >= 0; i--) {
      const z = this.jammerZones[i];
      z.age += dt;
      const k = 0.5 + 0.5 * Math.sin(this.t * 7);
      z.ring.material.opacity = (0.28 + 0.3 * k) * (z.age > ZONE_LIFE - 2 ? Math.max(0, (ZONE_LIFE - z.age) / 2) : 1);
      z.band.material.opacity = 0.7 + 0.3 * k;
      if (z.age >= ZONE_LIFE) this._removeZone(this.jammerZones, i);
    }
  }

  _updateFx(dt) {
    for (let i = this.fx.length - 1; i >= 0; i--) {
      const f = this.fx[i];
      f.life -= dt;
      if (f.kind === 'burst') {
        f.mesh.scale.addScalar(dt * 9);
        f.mesh.material.opacity = Math.max(0, f.life / f.max);
      }
      if (f.life <= 0) {
        this.scene.remove(f.mesh);
        f.mesh.material.dispose();
        this.fx.splice(i, 1);
      }
    }
  }

  update(dt) {
    this._updateMuzzles(dt);
    this._updateProjectiles(dt);
    this._updateZones(dt);
    this._updateFx(dt);
    this.bullets.update(dt);
  }

  _updateMuzzles(dt) {
    for (let i = this.muzzles.length - 1; i >= 0; i--) {
      const m = this.muzzles[i];
      m.t -= dt;
      if (m.t <= 0) {
        this.scene.remove(m.g);
        m.mat.dispose();
        this.muzzles.splice(i, 1);
      } else {
        const k = m.t / 0.055;
        m.mat.opacity = 0.95 * k;
        m.g.scale.setScalar(m.size * (0.75 + (1 - k) * 0.6));
      }
    }
  }

  // Wipe every active effect (area restart / death respawn).
  clear() {
    for (const p of this.projectiles) this._dropMesh(p);
    this.bullets.clear();
    this.projectiles.length = 0;
    for (let i = this.smokeZones.length - 1; i >= 0; i--) this._removeZone(this.smokeZones, i);
    for (let i = this.foamZones.length - 1; i >= 0; i--) this._removeZone(this.foamZones, i);
    for (let i = this.jammerZones.length - 1; i >= 0; i--) this._removeZone(this.jammerZones, i);
    for (const f of this.fx) {
      this.scene.remove(f.mesh);
      f.mesh.material.dispose();
    }
    this.fx.length = 0;
    for (const m of this.muzzles) { this.scene.remove(m.g); m.mat.dispose(); }
    this.muzzles.length = 0;
  }
}
