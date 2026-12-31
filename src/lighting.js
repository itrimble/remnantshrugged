// LightingRig (G1): a designed four-light rig per area — a shadow-casting
// key, a sky/ceiling hemisphere fill, a warm lamp bounce and a cool rim —
// plus the per-area mist spec the post pipeline reads. Lights persist for the
// whole session and only their colour, intensity and placement change, so
// switching areas never recompiles a shader. Every light sits on layers 0/1/2
// so the world render, the layer-2 FX pass and the layer-1 viewmodel pass are
// all lit by the same rig.
import * as THREE from 'three';

// Per-area palette. keyDir/warmDir/rimDir are offsets from the target (the
// player); colours are tuned dark-but-readable so night stays night while the
// floor ahead, the way on and every figure still read. mist feeds MistPass.
const AREAS = {
  mudflat: {
    key: 0x8eb0e0, keyI: 1.7, keyDir: [0.45, 0.8, 0.4],
    sky: 0x2a3a58, gnd: 0x151820, hemiI: 1.0,
    warm: 0xd98438, warmI: 0.8, warmDir: [-0.7, 0.3, 0.5],
    rim: 0x6ea8e0, rimI: 1.0, rimDir: [0.6, 0.35, -0.7],
    mist: 0x0c1626, hb: 0.4, hf: 0.22, df: 0.011, maxMist: 0.56,
  },
  causeway: {
    key: 0x9ab8e6, keyI: 1.7, keyDir: [0.5, 0.72, 0.45],
    sky: 0x2e3e5c, gnd: 0x161a24, hemiI: 1.0,
    warm: 0xe08e3c, warmI: 0.78, warmDir: [-0.6, 0.32, 0.55],
    rim: 0x7ab6ee, rimI: 0.9, rimDir: [0.62, 0.34, -0.68],
    mist: 0x141e30, hb: 3.2, hf: 0.18, maxMist: 0.55,
  },
  pump: {
    key: 0x88c2d8, keyI: 1.9, keyDir: [0.2, 0.95, 0.25],
    sky: 0x4488a4, gnd: 0x1d3c4a, hemiI: 1.25,
    warm: 0xe89844, warmI: 0.8, warmDir: [-0.65, 0.3, 0.5],
    rim: 0x86dcf2, rimI: 0.9, rimDir: [0.6, 0.36, -0.7],
    mist: 0x0d222c, hb: 1.4, hf: 0.26, maxMist: 0.66,
  },
  camp: {
    key: 0xc8b094, keyI: 1.8, keyDir: [0.15, 0.95, 0.3],
    sky: 0x5a4a3e, gnd: 0x3b2d22, hemiI: 1.15,
    warm: 0xf09c42, warmI: 1.0, warmDir: [-0.6, 0.28, 0.55],
    rim: 0x8fb8e0, rimI: 1.0, rimDir: [0.62, 0.34, -0.66],
    mist: 0x16141a, hb: 3.4, hf: 0.2, maxMist: 0.62,
  },
  gate: {
    key: 0x92a6e8, keyI: 1.9, keyDir: [0.1, 0.98, 0.2],
    sky: 0x48589c, gnd: 0x28223d, hemiI: 1.25,
    warm: 0xdc6498, warmI: 0.9, warmDir: [-0.55, 0.3, 0.6],
    rim: 0x8ac8ff, rimI: 1.0, rimDir: [0.6, 0.36, -0.7],
    mist: 0x0d1124, hb: 3.5, hf: 0.14, maxMist: 0.64,
  },
};

const _c = new THREE.Color();
const _v = new THREE.Vector3();
const KEY_DIST = 70;

export class LightingRig {
  constructor(scene) {
    this.scene = scene;
    const a = AREAS.mudflat;
    this.key = new THREE.DirectionalLight(a.key, a.keyI);
    this.key.castShadow = true;
    this.key.shadow.bias = -0.0005;
    this.key.shadow.normalBias = 0.025;
    this.key.shadow.mapSize.set(2048, 2048);
    const sc = this.key.shadow.camera;
    sc.left = -40; sc.right = 40; sc.top = 40; sc.bottom = -40; sc.near = 1; sc.far = 160;
    this.hemi = new THREE.HemisphereLight(a.sky, a.gnd, a.hemiI);
    this.warm = new THREE.DirectionalLight(a.warm, a.warmI);
    this.rim = new THREE.DirectionalLight(a.rim, a.rimI);
    this.warmT = new THREE.Object3D();
    this.rimT = new THREE.Object3D();
    this.warm.target = this.warmT;
    this.rim.target = this.rimT;
    for (const l of [this.key, this.hemi, this.warm, this.rim]) {
      l.layers.enable(1); l.layers.enable(2);
      scene.add(l);
    }
    scene.add(this.key.target, this.warmT, this.rimT);
    this.mist = { color: new THREE.Color(a.mist), heightBase: a.hb, heightFalloff: a.hf, maxMist: a.maxMist, distFalloff: a.df === undefined ? 0.021 : a.df };
    this.area = 'mudflat';
    this._p = new THREE.Vector3(2, 1, 16);
  }

  // G2: shadow map size and the ortho frustum half-width per preset.
  setShadow(n, frustum) {
    if (this.key.shadow.mapSize.x !== n || this.key.shadow.mapSize.y !== n) {
      this.key.shadow.mapSize.set(n, n);
      if (this.key.shadow.map) { this.key.shadow.map.dispose(); this.key.shadow.map = null; }
    }
    const sc = this.key.shadow.camera;
    if (frustum && sc.left !== -frustum) {
      sc.left = -frustum; sc.right = frustum; sc.top = frustum; sc.bottom = -frustum;
      sc.updateProjectionMatrix();
    }
  }

  // Place a light + its target relative to the player, then lerp colour/intensity.
  _place(light, target, dir, p, k, color, intensity) {
    _v.set(dir[0], dir[1], dir[2]).normalize().multiplyScalar(KEY_DIST);
    target.position.copy(p);
    light.position.copy(p).add(_v);
    target.updateMatrixWorld();
    light.color.lerp(_c.setHex(color), k);
    light.intensity += (intensity - light.intensity) * k;
  }

  // area + player position; dt drives the lerp, snap=true jumps (teleport/boot).
  apply(area, playerPos, dt, snap) {
    const a = AREAS[area] || AREAS.mudflat;
    const k = snap ? 1 : Math.min(1, Math.max(0, dt) * 2.4);
    const p = this._p.copy(playerPos);
    this.area = area;
    this._place(this.key, this.key.target, a.keyDir, p, k, a.key, a.keyI);
    this._place(this.warm, this.warmT, a.warmDir, p, k, a.warm, a.warmI);
    this._place(this.rim, this.rimT, a.rimDir, p, k, a.rim, a.rimI);
    this.hemi.color.lerp(_c.setHex(a.sky), k);
    this.hemi.groundColor.lerp(_c.setHex(a.gnd), k);
    this.hemi.intensity += (a.hemiI - this.hemi.intensity) * k;
    const m = this.mist;
    m.color.lerp(_c.setHex(a.mist), k);
    m.heightBase += (a.hb - m.heightBase) * k;
    m.heightFalloff += (a.hf - m.heightFalloff) * k;
    m.maxMist += (a.maxMist - m.maxMist) * k;
    m.distFalloff += ((a.df === undefined ? 0.021 : a.df) - m.distFalloff) * k;
  }
}
