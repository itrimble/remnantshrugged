// bullets.js — what a shot looks like: a thin hot streak from the barrel to
// whatever it strikes, a breath of smoke, then dust, chips, a hole, and brass
// on the floor. Every piece comes from a fixed pool, and every material here is
// of a kind the game already compiles behind the loading screen.
import * as THREE from 'three';

const SPEED = 170;              // metres a second, what the eye can still catch
const LONG = 11;                // metres of streak
const TRAIL = 0.2;
const HOLES = 48, SLIVERS = 90, PUFFS = 26, CHIPS = 40, CASES = 14, STREAKS = 20;
const HOT = 0xffc890, STUN = 0x86b8ff;
const DUST = { concrete: 0x8d877c, timber: 0x7a6248, mud: 0x352b20, steel: 0x505256, grate: 0x505256, water: 0x93a4ae, cloth: 0x5e5a52 };
const CHIP = { concrete: 0x77736a, timber: 0x6d5236, mud: 0x2a221a, steel: 0x55585c, grate: 0x55585c };

const quad = new THREE.PlaneGeometry(1, 1);
const chipGeo = new THREE.TetrahedronGeometry(1, 0);
const caseGeo = new THREE.CylinderGeometry(0.0052, 0.0052, 0.021, 8);
const _x = new THREE.Vector3(), _y = new THREE.Vector3(), _z = new THREE.Vector3(), _c = new THREE.Vector3(), _d = new THREE.Vector3();
const _m = new THREE.Matrix4();
const rnd = (a, b) => a + Math.random() * (b - a);

function picture(w, h, draw) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
let art = null;
function pictures() {
  if (art) return art;
  // brightest near the nose, thinning to nothing at the tail
  const streak = picture(256, 32, (g, w, h) => {
    const d = g.createImageData(w, h);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const u = x / (w - 1), v = Math.abs(y - (h - 1) / 2) / (h / 2), wide = 0.16 + 0.46 * u * u;
      const a = Math.max(0, 1 - v / wide) ** 1.4 * u ** 0.7 * (u > 0.975 ? (1 - u) / 0.025 : 1), i = (y * w + x) * 4;
      d.data[i] = 255; d.data[i + 1] = 215 + 40 * u; d.data[i + 2] = 150 + 105 * u * u; d.data[i + 3] = 255 * a;
    }
    g.putImageData(d, 0, 0);
  });
  const smoke = picture(128, 128, (g) => {
    for (let i = 0; i < 26; i++) {
      const a = i * 2.4, r = 4 + i * 1.25, x = 64 + Math.cos(a) * r, y = 64 + Math.sin(a) * r, s = 14 + (i * 7) % 13;
      const q = g.createRadialGradient(x, y, 0, x, y, s); q.addColorStop(0, 'rgba(255,255,255,0.2)'); q.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = q; g.fillRect(0, 0, 128, 128);
    }
  });
  const hole = (metal) => picture(64, 64, (g) => {
    const q = g.createRadialGradient(32, 32, 0, 32, 32, 31);
    if (metal) { q.addColorStop(0, 'rgba(0,0,0,1)'); q.addColorStop(0.2, 'rgba(4,4,5,1)'); q.addColorStop(0.3, 'rgba(60,60,62,0.9)'); q.addColorStop(0.42, 'rgba(16,15,14,0.55)'); q.addColorStop(1, 'rgba(10,9,8,0)'); }
    else { q.addColorStop(0, 'rgba(0,0,0,1)'); q.addColorStop(0.16, 'rgba(6,6,6,0.98)'); q.addColorStop(0.34, 'rgba(20,18,16,0.72)'); q.addColorStop(1, 'rgba(18,16,14,0)'); }
    g.fillStyle = q; g.fillRect(0, 0, 64, 64);
    g.strokeStyle = 'rgba(5,5,5,0.6)'; g.lineWidth = 1;
    if (!metal) for (const [a, r] of [[0.4, 24], [1.7, 18], [2.9, 27], [4.4, 20], [5.5, 25]]) { g.beginPath(); g.moveTo(32 + Math.cos(a) * 7, 32 + Math.sin(a) * 7); g.lineTo(32 + Math.cos(a + 0.2) * r, 32 + Math.sin(a + 0.2) * r); g.stroke(); }
  });
  return (art = { streak, smoke, hole: hole(false), dent: hole(true) });
}

const paint = (map, color, mult, opacity, glow) => new THREE.MeshBasicMaterial({
  map, color: new THREE.Color(color).multiplyScalar(mult), transparent: true, opacity, depthWrite: false,
  side: THREE.DoubleSide, blending: glow ? THREE.AdditiveBlending : THREE.NormalBlending,
});

export class Bullets {
  constructor(scene, engine) {
    this.scene = scene;
    this.engine = engine;
    this.surfaces = null;       // wired by main
    this.sfx = null;
    const p = pictures();
    this.group = new THREE.Group();
    scene.add(this.group);
    const pool = (n, geo, mat) => Array.from({ length: n }, () => {
      const m = new THREE.Mesh(geo, typeof mat === 'function' ? mat() : mat);
      m.visible = false; m.layers.set(2); m.frustumCulled = false; m.userData.noAO = m.userData.noShadow = true;
      this.group.add(m);
      return { m, life: 0, v: new THREE.Vector3(), i: 0 };
    });
    this.streaks = pool(STREAKS, quad, () => paint(p.streak, HOT, 3.2, 1, true));
    this.bolts = pool(16, quad, () => paint(p.streak, HOT, 3, 1, true));     // rounds that can still miss (combat_fx.js)
    this.trails = pool(STREAKS, quad, () => paint(p.smoke, 0x9a9a9a, 1, 0.1, false));
    this.puffs = pool(PUFFS, quad, () => paint(p.smoke, 0xffffff, 1, 0.5, false));
    this.holes = pool(HOLES, quad, () => paint(p.hole, 0xffffff, 1, 1, false));
    for (const h of this.holes) { h.m.material.polygonOffset = true; h.m.material.polygonOffsetFactor = -4; h.m.material.polygonOffsetUnits = -4; }
    this.tints = new Map();
    this.slivers = pool(SLIVERS, quad, this._tint(HOT, true));
    this.chips = pool(CHIPS, chipGeo, () => new THREE.MeshStandardMaterial({ color: 0x77736a, roughness: 0.95 }));
    this.cases = pool(CASES, caseGeo, new THREE.MeshStandardMaterial({ color: 0xb08a3c, roughness: 0.32, metalness: 0.95 }));
    this._next = {};
    this._out = {};
  }

  _tint(color, glow) {
    const k = color + (glow ? 'g' : 'd');
    if (!this.tints.has(k)) this.tints.set(k, paint(pictures().streak, color, glow ? 2.8 : 1, 1, glow));
    return this.tints.get(k);
  }

  _take(name) { const l = this[name], i = this._next[name] = ((this._next[name] ?? -1) + 1) % l.length; l[i].m.visible = true; return l[i]; }

  // Lay a quad from `tail` to `nose`, turned to face the player.
  lay(mesh, tail, nose, wide) {
    _x.subVectors(nose, tail);
    const len = _x.length();
    if (len < 1e-4) return;
    _x.divideScalar(len);
    _c.addVectors(tail, nose).multiplyScalar(0.5);
    _z.subVectors(this.engine.camera.position, _c);
    _y.crossVectors(_z, _x);
    if (_y.lengthSq() < 1e-8) _y.set(0, 1, 0); else _y.normalize();
    _z.crossVectors(_x, _y);
    mesh.quaternion.setFromRotationMatrix(_m.makeBasis(_x, _y, _z));
    mesh.position.copy(_c);
    mesh.scale.set(len, wide, 1);
  }

  // A streak seen from close behind is a dot, from far away a hair: widen it a
  // little with distance so it never drops below a pixel.
  _wide(at) { return 0.02 + Math.min(0.05, this.engine.camera.position.distanceTo(at) * 0.0014); }

  // A shot already decided: from the barrel to where it lands, then `done`.
  shot(from, to, done, color = HOT) {
    const s = this._take('streaks'), t = this._take('trails');
    if (s.done) { const d = s.done; s.done = null; d(); }          // the pool came round: land the old one now
    s.from = (s.from || new THREE.Vector3()).copy(from); s.to = (s.to || new THREE.Vector3()).copy(to);
    s.len = from.distanceTo(to); s.go = 0; s.life = 1; s.done = done || null; s.fresh = true;
    s.m.material.color.set(color).multiplyScalar(3.2);
    t.life = t.max = 0.5; this.lay(t.m, from, to, 0.045); t.m.material.opacity = TRAIL;
    this._drawShot(s);
  }

  _drawShot(s) {
    const head = Math.min(s.len, s.go + Math.min(LONG, s.len)), tail = Math.max(0, head - LONG);
    _d.subVectors(s.to, s.from).divideScalar(Math.max(1e-4, s.len));
    this._a = this._a || new THREE.Vector3(); this._b = this._b || new THREE.Vector3();
    this._a.copy(s.from).addScaledVector(_d, tail); this._b.copy(s.from).addScaledVector(_d, head);
    this.lay(s.m, this._a, this._b, this._wide(this._b));
  }

  // Thin slivers that fly and fall: sparks when they glow, blood when they do not.
  spray(pos, dir, n, { color = HOT, glow = true, speed = 6, wide = 0.012, life = 0.3, spread = 0.8 } = {}) {
    for (let i = 0; i < n; i++) {
      const s = this._take('slivers');
      s.m.material = this._tint(color, glow);
      s.m.position.copy(pos); s.p = (s.p || new THREE.Vector3()).copy(pos);
      s.v.set(rnd(-1, 1), rnd(-1, 1), rnd(-1, 1)).multiplyScalar(spread);
      if (dir) s.v.add(dir); else s.v.y += 0.5;
      s.v.normalize().multiplyScalar(speed * rnd(0.35, 1));
      s.life = s.max = life * rnd(0.5, 1); s.wide = wide; s.glow = glow;
      s.m.scale.setScalar(0.0001);
    }
  }

  puff(pos, dir, color, size = 0.3, opacity = 0.5, life = 0.6) {
    const s = this._take('puffs');
    s.m.position.copy(pos); s.v.set(0, 0.15, 0); if (dir) s.v.addScaledVector(dir, 0.9);
    s.life = s.max = life; s.size = size; s.o = opacity; s.turn = rnd(0, 6.28);
    s.m.material.color.set(color);
  }

  // Everything a round does to what it hits.
  strike(from, dir, dist, { quiet = false } = {}) {
    if (!this.surfaces) return null;
    const h = this.surfaces.struck(from, dir, dist, this._out), at = _c.copy(from).addScaledVector(dir, h.dist).clone();
    const out = at.clone().addScaledVector(h.normal, 0.02), n = h.normal.clone(), metal = h.surface === 'steel' || h.surface === 'grate';
    if (h.surface === 'water') {
      this.spray(at, n, 14, { color: 0x8fa4ae, glow: false, speed: 4.2, wide: 0.012, life: 0.5, spread: 0.35 });
      this.puff(out, n, DUST.water, 0.28, 0.35, 0.45);
    } else {
      this.puff(out, n, DUST[h.surface] || DUST.concrete, metal ? 0.22 : 0.5, metal ? 0.35 : 0.62, metal ? 0.4 : 0.85);
      if (metal) this.spray(out, _d.copy(dir).reflect(n), 11, { speed: 9, life: 0.36, spread: 0.5, wide: 0.018 });
      else if (h.surface === 'concrete') this.spray(out, n, 7, { speed: 7, life: 0.2, wide: 0.015 });
      this._chip(out, n, h.surface, metal ? 0 : h.surface === 'mud' ? 6 : 5);
      if (h.solid && h.surface !== 'mud' && h.surface !== 'cloth') this._hole(at, n, metal);
    }
    if (this.sfx && !quiet) {
      const kind = this.sfx.bank ? this.sfx.bank.surfaces.impact[h.surface] || this.sfx.bank.surfaces.default : 'concrete';
      this.sfx.play('impact.' + kind, { pos: at });
      // a shallow angle on something hard throws the round off with a whine
      if ((metal || h.surface === 'concrete') && Math.abs(dir.dot(n)) < 0.5 && Math.random() < 0.55) this.sfx.play('bullet.ricochet', { pos: at, delay: 0.02 });
    }
    return h.surface;
  }

  _hole(at, n, metal) {
    const h = this._take('holes');
    h.m.material.map = metal ? pictures().dent : pictures().hole;
    _y.set(0, 1, 0); if (Math.abs(n.y) > 0.9) _y.set(1, 0, 0);
    _x.crossVectors(_y, n).normalize(); _y.crossVectors(n, _x);
    h.m.quaternion.setFromRotationMatrix(_m.makeBasis(_x, _y, n));
    h.m.rotateZ(rnd(0, 6.28));
    h.m.position.copy(at).addScaledVector(n, 0.006);
    h.m.scale.setScalar(metal ? rnd(0.045, 0.06) : rnd(0.08, 0.12));
  }

  _chip(at, n, surface, count) {
    for (let i = 0; i < count; i++) {
      const c = this._take('chips');
      c.m.material.color.setHex(CHIP[surface] || CHIP.concrete);
      c.m.position.copy(at); c.m.scale.set(rnd(0.004, 0.013), rnd(0.003, 0.008), rnd(0.004, 0.012));
      c.v.set(rnd(-1, 1), rnd(-0.4, 1), rnd(-1, 1)).multiplyScalar(1.3).addScaledVector(n, rnd(1, 3.2));
      c.life = rnd(0.5, 1.0); c.floor = at.y - 1.6; c.spin = rnd(-18, 18);
    }
  }

  // Brass out of the breech, to the right, down to the floor he stands on.
  eject(at, right, up, floor, wet) {
    const c = this._take('cases');
    c.m.position.copy(at);
    c.v.copy(right).multiplyScalar(rnd(1.5, 2.3)).addScaledVector(up, rnd(1.4, 2.2));
    c.life = 7; c.floor = floor + 0.006; c.spin = rnd(14, 30); c.hits = 0; c.wet = wet;
    c.m.rotation.set(rnd(0, 3), rnd(0, 3), rnd(0, 3));
  }

  // Blood: dark, dull and quickly gone.
  wound(pos, dir) {
    this.spray(pos, dir, 16, { color: 0x5a070a, glow: false, speed: 3.4, wide: 0.022, life: 0.5, spread: 0.55 });
    this.puff(pos, dir, 0x4a080a, 0.34, 0.75, 0.38);
  }

  update(dt) {
    const cam = this.engine.camera;
    for (const s of this.streaks) {
      if (!s.life) continue;
      if (!s.fresh) s.go += SPEED * dt;
      s.fresh = false;                                   // always seen for one whole frame at the barrel
      if (s.go + Math.min(LONG, s.len) >= s.len && s.done) { const d = s.done; s.done = null; d(); }
      if (s.go > s.len) { s.life = 0; s.m.visible = false; continue; }
      const head = Math.min(s.len, s.go + LONG);
      _d.subVectors(s.to, s.from).divideScalar(Math.max(1e-4, s.len));
      this._a.copy(s.from).addScaledVector(_d, s.go); this._b.copy(s.from).addScaledVector(_d, head);
      this.lay(s.m, this._a, this._b, this._wide(this._b));
    }
    for (const t of this.trails) if (t.life > 0) { t.life -= dt; t.m.material.opacity = TRAIL * Math.max(0, t.life / t.max); if (t.life <= 0) t.m.visible = false; }
    for (const s of this.slivers) {
      if (!(s.life > 0)) continue;
      s.life -= dt;
      if (s.life <= 0) { s.m.visible = false; continue; }
      s.v.y -= 11 * dt; s.v.multiplyScalar(1 - 1.6 * dt);
      s.p.addScaledVector(s.v, dt);
      const k = s.life / s.max;
      this._a = this._a || new THREE.Vector3();
      this._a.copy(s.p).addScaledVector(s.v, -(s.glow ? 0.022 : 0.012));
      this.lay(s.m, this._a, s.p, s.wide * (0.35 + 0.65 * k));
    }
    for (const s of this.puffs) {
      if (!(s.life > 0)) continue;
      s.life -= dt;
      if (s.life <= 0) { s.m.visible = false; continue; }
      const k = 1 - s.life / s.max;
      s.v.multiplyScalar(1 - 3 * dt); s.m.position.addScaledVector(s.v, dt);
      s.m.quaternion.copy(cam.quaternion); s.m.rotateZ(s.turn + k * 0.4);
      s.m.scale.setScalar(s.size * (0.35 + 1.5 * Math.sqrt(k)));
      s.m.material.opacity = s.o * (1 - k) ** 1.5;
    }
    for (const c of this.chips) this._drop(c, dt, 0.25);
    for (const c of this.cases) this._drop(c, dt, 0.36);
  }

  _drop(c, dt, bounce) {
    if (!(c.life > 0)) return;
    c.life -= dt;
    if (c.life <= 0) { c.m.visible = false; return; }
    if (c.rest) { if (c.v.lengthSq() < 0.01) return; c.rest = false; }
    c.v.y -= 9.8 * dt;
    c.m.position.addScaledVector(c.v, dt);
    c.m.rotateX(c.spin * dt); c.m.rotateZ(c.spin * 0.7 * dt);
    if (c.m.position.y > c.floor) return;
    if (c.hits !== undefined) {
      if (c.hits++ === 0 && this.sfx) this.sfx.play(c.wet ? 'gun.casing.water' : 'gun.casing', { pos: c.m.position });
      if (c.wet) { c.life = 0; c.m.visible = false; return; }
    }
    c.m.position.y = c.floor;
    c.v.y = Math.abs(c.v.y) * bounce; c.v.x *= 0.55; c.v.z *= 0.55; c.spin *= 0.5;
    if (c.v.y < 0.25) { c.v.set(0, 0, 0); c.rest = true; if (c.hits !== undefined) c.m.rotation.set(Math.PI / 2, c.m.rotation.y, 0); }
  }

  // One of each, on screen while the shaders are compiled.
  warm(g) {
    const p = pictures();
    for (const [geo, mat] of [[quad, paint(p.streak, HOT, 3.2, 1, true)], [quad, paint(p.smoke, 0xffffff, 1, 0.5, false)], [quad, this.holes[0].m.material.clone()],
      [chipGeo, new THREE.MeshStandardMaterial({ color: 0x77736a, roughness: 0.95 })], [caseGeo, new THREE.MeshStandardMaterial({ color: 0xb08a3c, roughness: 0.32, metalness: 0.95 })]]) {
      const m = new THREE.Mesh(geo.clone(), mat); m.layers.set(2); m.frustumCulled = false; g.add(m);
    }
  }

  clear() {
    for (const l of ['streaks', 'bolts', 'trails', 'slivers', 'puffs', 'holes', 'chips', 'cases']) for (const s of this[l]) { s.life = 0; s.done = null; s.m.visible = false; }
  }
}

export { HOT, STUN };

// Where a gunner points. Rounds now fly faster than they did, so the gunner
// lags by the time that was saved: someone running is as hard to hit as before.
export function lagAim(from, engine, height, before, now, out) {
  const p = engine.position, v = engine.velocity, d = Math.hypot(p.x - from.x, p.z - from.z), lag = d / before - d / now;
  return out.set(p.x - v.x * lag, p.y + height, p.z - v.z * lag);
}
