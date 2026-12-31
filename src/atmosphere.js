// Atmosphere: the rain volume, steam puffs, pulsing harbour beacons and lamp
// flicker. Split out of world.js so every module stays under 600 lines.
import * as THREE from 'three';
import { setLayerTree } from './post.js';

const MAX_RAIN = 700;
const _sc = [0, 0]; // G2: scatter result scratch — no per-drop allocation

export class Atmosphere {
  constructor(scene, tex) {
    this.scene = scene;
    this.tex = tex;
    this._steam = [];
    this._beacons = [];
    this._flicker = [];
    this._arcs = [];
    this._halos = [];
    this._dummy = new THREE.Object3D();
    this._buildRain();
  }

  setRainCount(n) {
    if (this.rain) this.rain.count = Math.min(n, MAX_RAIN);
  }

  // G2: clutter tier — low hides steam and lamp halos, medium hides steam,
  // high and ultra keep every ambient layer. The rain count is separate.
  setClutterLevel(tier) {
    const steam = tier === 'high' || tier === 'ultra';
    for (const s of this._steam) s.sprite.visible = steam;
    const halos = tier !== 'low';
    for (const h of this._halos) h.sprite.visible = halos;
  }

  // Rain only falls over the open exterior (mudflat, causeway).
  setOutdoor(isOutdoor) {
    if (this.rainGroup) this.rainGroup.visible = !!isOutdoor;
  }

  // Register a material to strobe like an electric arc (pump water, conduits).
  // pair = [meshA, meshB]: snap between two bolt variants as the crackle dips.
  // glow: sprite whose opacity follows the strobe. Both optional.
  arc(mat, color, speed = 13, pair = null, glow = null) {
    this._arcs.push({ mat, base: new THREE.Color(color), speed, phase: this._arcs.length * 2.1, pair, glow, low: false, alt: false });
  }

  // Pulsing emissive sphere (harbour beacon). parent may be null (world space).
  beacon(parent, x, y, z, color, speed) {
    const mat = new THREE.MeshBasicMaterial({ color: new THREE.Color(color) });
    const m = new THREE.Mesh(new THREE.SphereGeometry(0.3, 10, 8), mat);
    m.position.set(x, y, z);
    (parent || this.scene).add(m);
    setLayerTree(m, 2);
    this.halo(x, y, z, color, 1.3, 0.3, parent);
    this._beacons.push({ mat, base: new THREE.Color(color), speed, phase: this._beacons.length * 1.3 });
    return m;
  }

  // Register an existing material to pulse (bulkhead seam, votive rack).
  pulse(mat, color, speed, phase) {
    this._beacons.push({ mat, base: new THREE.Color(color), speed, phase });
  }

  // Soft steam puff column at a world-space position.
  steamSpot(pos) {
    for (let i = 0; i < 2; i++) {
      const mat = new THREE.SpriteMaterial({
        map: this.tex.glow, color: 0x93a2b5, transparent: true, opacity: 0, depthWrite: false,
      });
      const s = new THREE.Sprite(mat);
      s.position.copy(pos);
      this.scene.add(s);
      setLayerTree(s, 2);
      this._steam.push({ sprite: s, base: pos.clone(), phase: i * 0.5 + this._steam.length * 0.17 });
    }
  }

  // Additive glow sprite (lamp halo): zero PointLights, depthWrite off.
  halo(x, y, z, color, scale = 1.6, opacity = 0.4, parent = null) {
    const mat = new THREE.SpriteMaterial({
      map: this.tex.glow, color, transparent: true, opacity,
      depthWrite: false, blending: THREE.AdditiveBlending,
    });
    const s = new THREE.Sprite(mat);
    s.position.set(x, y, z);
    s.scale.set(scale, scale, 1);
    (parent || this.scene).add(s);
    setLayerTree(s, 2);
    this._halos.push({ sprite: s, base: opacity, phase: this._halos.length * 0.9 });
  }

  // Physical lamp bollard: post, emissive head and a soft additive halo.
  lampPost(x, y, z, color, h = 2.4) {
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.09, h, 8),
      new THREE.MeshStandardMaterial({ color: 0x1a1d22, roughness: 0.8, metalness: 0.4 }));
    post.position.set(x, y + h / 2, z);
    this.scene.add(post);
    const cap = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.1, 8),
      new THREE.MeshStandardMaterial({ color: 0x14171b, roughness: 0.7, metalness:0.5 }));
    cap.position.set(x, y + h + 0.13, z);
    this.scene.add(cap);
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.09, 8, 6),
      new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(1.35) }));
    head.position.set(x, y + h + 0.05, z);
    this.scene.add(head);
    setLayerTree(head, 2);
    this.halo(x, y + h + 0.05, z, color, 0.95, 0.22);
  }

  // Register a material whose colour flickers like a warm lamp.
  flicker(mat, base) {
    this._flicker.push({ mat, base });
  }

  _buildRain() {
    const geo = new THREE.BoxGeometry(0.008, 0.55, 0.008);
    const mat = new THREE.MeshBasicMaterial({
      color: 0x6f88a8, transparent: true, opacity: 0.18,
      depthWrite: false, blending: THREE.AdditiveBlending,
    });
    this.rain = new THREE.InstancedMesh(geo, mat, MAX_RAIN);
    this.rain.frustumCulled = false;
    this.rainGroup = new THREE.Group();
    this.rainGroup.add(this.rain);
    this.scene.add(this.rainGroup);
    setLayerTree(this.rainGroup, 2);
    let a = 9091 >>> 0;
    const rnd = () => {
      a |= 0; a = (a + 0x6D2B79F5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
    this.rainData = [];
    // keep streaks out of a column around the camera so none render as huge slabs
    const scatter = () => {
      for (let tries = 0; tries < 8; tries++) {
        const x = (rnd() - 0.5) * 46, z = (rnd() - 0.5) * 46;
        if (Math.hypot(x, z) > 4.2) { _sc[0] = x; _sc[1] = z; return _sc; }
      }
      _sc[0] = 10; _sc[1] = 10;
      return _sc;
    };
    this._scatter = scatter;
    for (let i = 0; i < MAX_RAIN; i++) {
      const [x, z] = scatter();
      this.rainData.push({ x, y: rnd() * 14, z, v: 13 + rnd() * 8 });
    }
    this.rain.count = 450;
  }

  update(dt, elapsed, playerPos) {
    // rain falls around the player volume; skip the matrix work indoors
    if (this.rain && this.rainGroup.visible) {
      this.rainGroup.position.set(playerPos.x, 0, playerPos.z);
      const d = this._dummy;
      const data = this.rainData;
      const n = this.rain.count;
      for (let i = 0; i < n; i++) {
        const r = data[i];
        r.y -= r.v * dt;
        r.x -= 1.6 * dt;
        if (r.y < -1) {
          r.y = 12 + Math.random() * 4;
          const [nx, nz] = this._scatter();
          r.x = nx;
          r.z = nz;
        }
        if (r.x < -24) r.x += 48;
        d.position.set(r.x, r.y, r.z);
        d.rotation.set(0, 0, 0.14);
        d.updateMatrix();
        this.rain.setMatrixAt(i, d.matrix);
      }
      this.rain.instanceMatrix.needsUpdate = true;
    }
    // steam puffs
    for (const s of this._steam) {
      const t = (elapsed * 0.22 + s.phase) % 1;
      s.sprite.position.set(s.base.x + t * 0.8, s.base.y + t * 3.4, s.base.z);
      const sc = 1.1 + t * 2.6;
      s.sprite.scale.set(sc, sc, 1);
      s.sprite.material.opacity = 0.16 * Math.sin(Math.PI * t);
    }
    // pulsing beacons
    for (const b of this._beacons) {
      const k = 0.55 + 0.45 * Math.sin(elapsed * b.speed + b.phase);
      b.mat.color.copy(b.base).multiplyScalar(0.35 + k * 1.7);
    }
    // lamp flicker
    for (const f of this._flicker) {
      const k = 1 + 0.08 * Math.sin(elapsed * 9.3) + 0.05 * Math.sin(elapsed * 23.7);
      f.mat.color.copy(f.base).multiplyScalar(2.2 * k);
    }
    for (const h of this._halos) {
      h.sprite.material.opacity = h.base * (0.8 + 0.2 * Math.sin(elapsed * 1.7 + h.phase));
    }
    // electric arcs: fast double-sine strobe reads as crackling current;
    // paired bolts snap to a fresh jagged path whenever the crackle dips low
    for (const ar of this._arcs) {
      const k = Math.abs(Math.sin(elapsed * ar.speed + ar.phase) * Math.sin(elapsed * ar.speed * 2.7 + ar.phase * 1.7));
      if (!ar.pair) { ar.mat.color.copy(ar.base).multiplyScalar(0.35 + k * 2.4); continue; }
      const k2 = k * k;
      ar.mat.color.copy(ar.base).multiplyScalar(0.2 + k2 * 2.8);
      const low = k2 < 0.06;
      if (low && !ar.low) { ar.alt = !ar.alt; ar.pair[0].visible = !ar.alt; ar.pair[1].visible = ar.alt; }
      ar.low = low;
      if (ar.glow) ar.glow.material.opacity = 0.10 + k2 * 0.30;
    }
  }
}
