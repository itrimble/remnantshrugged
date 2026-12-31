// Viewmodels (G1): first-person tool meshes, one rounded group per tool parented
// to the camera. Beveled multi-material forms — worn gunmetal, rust steel, oiled
// hardwood, brass fittings and stippled polymer grips — carry the wear, with
// restrained emissive accents. Every group lives on layer 1 so the ViewmodelPass
// draws it after AO and mist with depth cleared: the tool never clips, never shades.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { setLayerTree } from './post.js';
import { loadModel } from './models.js';
import { realProp } from './real_props.js';
import { buildLongGun } from './long_guns.js';

// Viewmodel anchors: guns carry [hip, aim-down-sights]; the rest hold hip.
export const VM_DEFAULT = [0.2, -0.17, -0.42];
export const VM_POSES = {
  rivet_pistol: [[0.152, -0.119, -0.318], [0, -0.042, -0.421]],
  line_rifle: [[0.19, -0.2, -0.42], [0, -0.083, -0.27]],
  survey_rifle: [[0.19, -0.2, -0.44], [0, -0.088, -0.3]],
  flare_mortar: [[0.2, -0.21, -0.42], [0, -0.112, -0.42]],
  pry_bar: [[0.23, -0.23, -0.42]],
  shock_baton: [[0.23, -0.23, -0.42]],
  foam_canister: [[.148, -.129, -.355]],
  smoke_canister: [[.148, -.129, -.355]],
  jammer_pod: [[.148, -.129, -.355]],
};

export const MUZZLE = { rivet_pistol: [0, 0.04, -0.3], line_rifle: [0, 0.022, -0.76], survey_rifle: [0, 0.022, -0.92] };

const PISTOL = await loadModel('./models/service_pistol/service_pistol_2k.gltf');
// The file holds two pistols and loose magazines; these parts make the first one.
const PISTOL_PARTS = ['pistol_a', 'slide_a', 'hammer_a', 'trigger_a'];

// The file's barrel points along +X, and the game's tools point along -Z.
function realPistol(g, held) {
  const body = new THREE.Group();
  for (const name of PISTOL_PARTS) {
    const part = PISTOL.getObjectByName('service_pistol_' + name);
    body.add(part.clone());
  }
  if (held) {
    // Both loose magazines in the scan share the grip's origin.
    const socket = new THREE.Group();
    for (const fill of ['loaded', 'empty']) {
      const mag = PISTOL.getObjectByName('service_pistol_magazine_' + fill).clone();
      mag.position.set(0, 0, 0);
      mag.visible = fill === 'loaded';
      socket.add(mag);
    }
    body.add(socket);
    g.magazine = socket;
  }
  body.traverse((o) => { if (o.isMesh) o.castShadow = false; });
  body.rotation.y = Math.PI / 2;
  body.scale.setScalar(1.25);
  body.position.set(0, -0.046, -0.08);
  g.add(body);
}

// The scan is bare black iron, which can't be found in the mud, so it's painted.
let painted = null;
function redBar(m) {
  if (!painted) { painted = m.clone(); painted.color.setRGB(4.4, 2.7, 0.3); painted.metalness = 0.25; }
  return painted;
}

// A legible enamel collar above the thumb. The colour and words also match
// the pickup on the ferry. Share the texture between all dropped canisters.
const collars = new Map();
function collar(smoke) {
  if (collars.has(smoke)) return collars.get(smoke);
  const canvas = document.createElement('canvas');
  canvas.width = 1024; canvas.height = 104;
  const p = canvas.getContext('2d');
  p.fillStyle = smoke ? '#cc8131' : '#358a9d';
  p.fillRect(0, 0, 1024, 104);
  p.fillStyle = '#171e20';
  for (const y of [4, 94]) p.fillRect(0, y, 1024, 6);
  p.textAlign = 'center';
  for (let i = 0; i < 3; i++) {
    const x = 591 + (i - 1) * 341;
    p.fillStyle = '#161e21';
    p.font = '900 62px sans-serif';
    p.fillText(smoke ? 'SMOKE' : 'FOAM', x, 76);
    p.fillRect(x + 145, 29, 8, 47);
    p.fillRect(x + 161, 29, 3, 47);
  }
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 4;
  collars.set(smoke, map);
  return map;
}

// The same mesh is held and lies on the ground (entity_meshes.js).
export function buildTool(id, world, held = false) {
  const t = world.tex;
  // Shared PBR materials with surface wear; two or three per tool.
  const gun = () => world._mat({ map: t.gunmetal, roughness: 0.5, metalness: 0.8 });
  const steel = () => world._mat({ map: t.hull, roughness: 0.58, metalness: 0.55 });
  const dark = () => world._mat({ color: 0x20242a, roughness: 0.8, metalness: 0.2 });
  const rubber = () => world._mat({ color: 0x15171b, roughness: 0.95, metalness: 0.05 });
  const wood = () => world._mat({ map: t.timber, roughness: 0.75, metalness: 0.05 });
  const brass = () => world._mat({ color: 0xa27848, roughness: 0.38, metalness: 0.75 });
  const enamel = (c) => world._mat({ color: c, roughness: 0.42, metalness: 0.25 });
  const glow = (c, m) => new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(m || 2) });
  // Geometry helpers. Rings/ribs are short cylinder bands so their orientation
  // always matches the element they wrap; small fittings are beveled boxes.
  const box = (w, h, d, mat, x, y, z, parent, rx) => {
    const m = new THREE.Mesh(new RoundedBoxGeometry(w, h, d, 2, Math.min(w, h, d) * 0.16), mat);
    m.position.set(x, y, z); if (rx !== undefined) m.rotation.x = rx; parent.add(m); return m;
  };
  const cyl = (r1, r2, h, mat, x, y, z, parent, rx, seg) => {
    const m = new THREE.Mesh(new THREE.CylinderGeometry(r1, r2, h, seg || 14), mat);
    m.position.set(x, y, z); if (rx !== undefined) m.rotation.x = rx; parent.add(m); return m;
  };
  const sph = (r, mat, x, y, z, parent) => {
    const m = new THREE.Mesh(new THREE.SphereGeometry(r, 12, 10), mat);
    m.position.set(x, y, z); parent.add(m); return m;
  };
  // Compact hand-sized canister (~0.03m radius, ~0.105m tall): recessed cap,
  // nozzle/valve, safety pin/lever and grip ribs on a scuffed enamel body.
  const canister = (g, bodyColor, bandColor) => {
    const c = new THREE.Group(); c.rotation.x = held ? 0 : .32; g.add(c);
    const skin = enamel(bodyColor), rim = gun(), boot = rubber(), trim = brass();
    cyl(.0305, .031, .112, skin, 0, .004, 0, c, 0, 32);
    cyl(.032, .030, .005, rim, 0, -.053, 0, c, 0, 32);
    cyl(.0318, .0318, .063, enamel(bandColor), 0, -.008, 0, c, 0, 32);
    for (let i = 0; i < 5; i++) cyl(.0326, .0326, .003, boot, 0, -.037 + i * .014, 0, c, 0, 32);
    cyl(.031, .031, .020, world._mat({ map: collar(id === 'smoke_canister'), roughness: .59 }), 0, .048, 0, c, 0, 32);
    cyl(.0314, .0314, .003, rim, 0, .060, 0, c, 0, 32);
    cyl(.019, .0305, .009, skin, 0, .066, 0, c, 0, 32);
    cyl(.018, .019, .009, boot, 0, .074, 0, c, 0, 24);
    cyl(.012, .013, .009, trim, 0, .081, 0, c, 0, 20);
    cyl(.0065, .0065, .001, boot, 0, .0856, 0, c, 0, 16);
    const latch = box(.013, .006, .053, rim, 0, .09, .009, c, -.04);
    latch.rotation.y = -.48;
    box(.012, .034, .008, rim, -.016, .075, .030, c, -.34).rotation.y = -.48;
    const loop = new THREE.Mesh(new THREE.TorusGeometry(.0105, .00145, 8, 28), trim);
    loop.rotation.y = -1.08;
    loop.position.set(-.020, .081, .003);
    c.add(loop);
    box(.017, .005, .007, trim, -.012, .082, .012, c, 0);
  };
  // Jammer: a distinct compact beveled emitter pod, not a canister.
  const jammer = (g) => {
    const c = new THREE.Group(); c.rotation.x = held ? 0 : .3; g.add(c);
    c.add(new THREE.Mesh(new RoundedBoxGeometry(0.068, 0.1, 0.058, 3, 0.02), world._mat({ color: 0x2a2f36, roughness: 0.5, metalness: 0.6 })));
    cyl(0.024, 0.028, 0.042, gun(), 0, 0.07, 0, c, 0, 14);
    sph(0.011, glow(0x35e0e0, 1.6), 0, 0.094, 0, c);
    for (let i = 0; i < 3; i++) box(0.072, 0.011, 0.011, dark(), 0, -0.024 + i * 0.026, 0.02, c, 0);
    box(0.014, 0.014, 0.014, glow(0x35e0e0, 1.3), 0, 0.02, 0.03, c, 0);
  };
  const build = {
    // One forged bar: a gooseneck claw at the far end, a flat chisel at the near.
    pry_bar: (g) => {
      const real = realProp('crowbar_01');
      if (real) { real.rotation.set(-Math.PI / 2, Math.PI, 0); real.scale.setScalar(1.36); real.position.set(0, -0.042, 0.13); real.castShadow = false; real.material = redBar(real.material); g.add(real); return; }
      const v = (y, z) => new THREE.Vector3(0, y, z), red = enamel(0xa82a1e), bare = world._mat({ map: t.gunmetal, color: 0xb9bec4, roughness: 0.34, metalness: 0.9 });
      const c = new THREE.Group(); c.rotation.x = 0.1; g.add(c);
      const bar = new THREE.CatmullRomCurve3([v(0, 0.1), v(0, -0.2), v(0, -0.56), v(0.03, -0.63), v(0.055, -0.69), v(0.03, -0.75), v(-0.03, -0.765)]);
      c.add(new THREE.Mesh(new THREE.TubeGeometry(bar, 40, 0.0135, 6), red));
      for (const s of [-1, 1]) { const f = box(0.013, 0.085, 0.012, bare, s * 0.011, -0.066, -0.752, c, 0.2); f.rotation.z = s * 0.13; }
      box(0.034, 0.03, 0.022, bare, 0, -0.022, -0.764, c, 0.1);
      box(0.036, 0.009, 0.075, bare, 0, -0.004, 0.13, c, 0.12);
      cyl(0.0175, 0.0175, 0.19, rubber(), 0, 0, -0.05, c, Math.PI / 2, 12);
      for (let i = 0; i < 5; i++) cyl(0.0192, 0.0192, 0.008, rubber(), 0, 0, 0.02 - i * 0.035, c, Math.PI / 2, 12);
    },
    shock_baton: (g) => {
      cyl(0.026, 0.034, 0.2, dark(), 0, 0, -0.06, g, Math.PI / 2 - 0.16, 12);
      sph(0.036, rubber(), 0, 0.006, 0.05, g);
      cyl(0.037, 0.037, 0.03, brass(), 0, -0.004, -0.17, g, Math.PI / 2 - 0.16, 12);
      box(0.014, 0.014, 0.014, glow(0x6fd8ff, 1.4), 0, 0.022, -0.17, g);
      cyl(0.019, 0.026, 0.3, dark(), 0, -0.012, -0.34, g, Math.PI / 2 - 0.16, 10);
      box(0.07, 0.016, 0.05, gun(), 0, -0.036, -0.2, g, 0.16);
      cyl(0.011, 0.005, 0.1, brass(), 0.013, -0.041, -0.518, g, Math.PI / 2 - 0.16, 8);
      cyl(0.011, 0.005, 0.1, brass(), -0.013, -0.041, -0.518, g, Math.PI / 2 - 0.16, 8);
      sph(0.015, glow(0x9fe8ff, 1.6), 0, -0.049, -0.565, g);
    },
    rivet_pistol: (g) => {
      if (PISTOL) return realPistol(g, held);
      box(0.062, 0.075, 0.3, gun(), 0, 0.03, -0.14, g);
      for (let i = 0; i < 3; i++) box(0.066, 0.018, 0.016, dark(), 0, 0.03, -0.2 + i * 0.032, g);
      box(0.012, 0.012, 0.07, brass(), 0.032, 0.03, -0.06, g);
      box(.045, .025, .2, gun(), 0, .001, -.12, g);
      box(.039, .115, .062, rubber(), 0, -.054, -.075, g, -.25);
      box(.04, .009, .063, gun(), 0, -.109, -.061, g);
      box(.009, .03, .01, steel(), 0, -.016, -.148, g, -.23);
      box(.018, .035, .008, gun(), 0, -.024, -.175, g);
      box(.018, .005, .075, gun(), 0, -.042, -.142, g);
      cyl(0.015, 0.015, 0.02, dark(), 0, 0.03, -0.3, g, Math.PI / 2, 10);
      box(0.012, 0.022, 0.012, gun(), 0, 0.078, -0.27, g);
      box(0.03, 0.016, 0.012, gun(), 0, 0.072, -0.02, g);
      box(0.009, 0.009, 0.009, glow(0xffb054, 1.4), 0, 0.088, -0.27, g);
    },
    line_rifle: (g) => buildLongGun('line_rifle', world, g),
    survey_rifle: (g) => buildLongGun('survey_rifle', world, g),
    flare_mortar: (g) => buildLongGun('flare_mortar', world, g),
    foam_canister: (g) => canister(g, 0xd8d2c0, 0x3f6fb0),
    smoke_canister: (g) => canister(g, 0x586469, 0x32383a),
    jammer_pod: (g) => jammer(g),
  };
  if (!build[id]) return null;
  const g = new THREE.Group();
  build[id](g);
  return g;
}
export const TOOL_IDS = ['pry_bar', 'shock_baton', 'rivet_pistol', 'line_rifle', 'survey_rifle', 'flare_mortar', 'foam_canister', 'smoke_canister', 'jammer_pod'];

export function buildViewmodels(camera, world) {
  const vms = {};
  for (const id of TOOL_IDS) {
    const g = buildTool(id, world, true);
    // The pickup is oversized to read on the ground. In Varga's hand use the
    // scan at 1:1. Scaling the group keeps the muzzle and ejection anchors on it.
    if (id === 'rivet_pistol') g.scale.setScalar(.8);
    g.visible = false;
    setLayerTree(g, 1);
    camera.add(g);
    vms[id] = g;
  }
  return vms;
}
