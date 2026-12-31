// long_guns.js: the line rifle, the survey rifle and the flare mortar, cut from
// side profiles like sheet and billet, with bevelled edges, turned barrels and
// oiled stocks. Each gun ends up as one mesh per material. The barrel points
// along -Z; the grips sit where hands.js expects them.
import * as THREE from 'three';
import { mergeGeometries, toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js';

let grainTex = null;
function grain() {
  if (grainTex) return grainTex;
  const c = document.createElement('canvas'); c.width = 512; c.height = 128;
  const x = c.getContext('2d'); x.fillStyle = '#7a4a29'; x.fillRect(0, 0, 512, 128);
  let s = 7; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < 210; i++) {
    const y = rnd() * 128, a = 1 + rnd() * 5, f = 0.006 + rnd() * 0.01, p = rnd() * 6;
    x.strokeStyle = rnd() < 0.6 ? `rgba(38,18,8,${0.1 + rnd() * 0.3})` : `rgba(206,140,84,${0.05 + rnd() * 0.16})`; x.lineWidth = 0.5 + rnd() * 1.7;
    x.beginPath(); for (let u = 0; u <= 512; u += 16) x.lineTo(u, y + Math.sin(u * f + p) * a); x.stroke();
  }
  for (let i = 0; i < 14; i++) { x.fillStyle = `rgba(20,10,5,${0.12 + rnd() * 0.2})`; x.fillRect(rnd() * 512, rnd() * 128, 6 + rnd() * 34, 1 + rnd() * 1.5); }
  grainTex = new THREE.CanvasTexture(c); grainTex.colorSpace = THREE.SRGBColorSpace; grainTex.wrapS = grainTex.wrapT = THREE.RepeatWrapping; grainTex.repeat.set(2.6, 7); grainTex.anisotropy = 4;
  return grainTex;
}

class Shop {
  constructor(world) {
    const t = world.tex, m = (o) => world._mat(o); this.bins = {};
    this.mats = {
      steel: m({ map: t.gunmetal, color: new THREE.Color(2.1, 2.2, 2.35), roughness: 0.42, metalness: 0.7 }), dark: m({ color: 0x3a4047, roughness: 0.5, metalness: 0.5 }),
      black: m({ color: 0x0b0c0e, roughness: 0.9, metalness: 0.1 }), wood: m({ map: grain(), roughness: 0.46, metalness: 0.02 }),
      rubber: m({ color: 0x17191c, roughness: 0.92, metalness: 0.04 }), brass: m({ color: 0xb08048, roughness: 0.32, metalness: 0.8 }), paint: m({ color: 0xb4452a, roughness: 0.5, metalness: 0.2 }),
    };
  }
  glow(name, c, k) { this.mats[name] = new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(k) }); }
  put(mat, geo, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) {
    if (rz) geo.rotateZ(rz); if (rx) geo.rotateX(rx); if (ry) geo.rotateY(ry); geo.translate(x, y, z);
    const g = geo.index ? geo.toNonIndexed() : geo; for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(k)) g.deleteAttribute(k);
    (this.bins[mat] = this.bins[mat] || []).push(g);
  }
  // A side profile, [forward, up, corner radius] in metres, cut to a width.
  cut(mat, pts, w, x = 0, bevel = 0.004, holes = []) {
    const trace = (s, P) => {
      const n = P.length;
      P.forEach((b, i) => {
        const a = P[(i + n - 1) % n], c = P[(i + 1) % n], la = Math.hypot(a[0] - b[0], a[1] - b[1]), lc = Math.hypot(c[0] - b[0], c[1] - b[1]);
        const r = Math.min(b[2] || 0, la / 2.05, lc / 2.05), p = [b[0] + (a[0] - b[0]) * r / la, b[1] + (a[1] - b[1]) * r / la], q = [b[0] + (c[0] - b[0]) * r / lc, b[1] + (c[1] - b[1]) * r / lc];
        if (i) s.lineTo(...p); else s.moveTo(...p); if (r) s.quadraticCurveTo(b[0], b[1], ...q);
      }); s.closePath(); return s;
    };
    const s = trace(new THREE.Shape(), pts); for (const h of holes) s.holes.push(trace(new THREE.Path(), h));
    const d = Math.max(0.001, w - bevel * 2), g = new THREE.ExtrudeGeometry(s, { depth: d, bevelEnabled: bevel > 0, bevelThickness: bevel, bevelSize: bevel, bevelOffset: -bevel, bevelSegments: 2, curveSegments: 7 });
    g.translate(0, 0, -d / 2); g.rotateY(Math.PI / 2); this.put(mat, toCreasedNormals(g, 0.6), x);
  }
  // A turned part along the barrel: [forward, radius] steps.
  turn(mat, steps, y, x = 0, seg = 20) {
    const g = new THREE.LatheGeometry(steps.map(([f, r]) => new THREE.Vector2(r, f)), seg); this.put(mat, toCreasedNormals(g, 0.6), x, y, 0, -Math.PI / 2);
  }
  rod(mat, r, len, x, y, z, rx = 0, rz = 0, seg = 12) { this.put(mat, new THREE.CylinderGeometry(r, r, len, seg), x, y, z, rx, 0, rz); }
  box(mat, w, h, d, x, y, z, rx = 0) { this.put(mat, new THREE.BoxGeometry(w, h, d), x, y, z, rx); }
  tube(mat, pts, r, seg = 24) { this.put(mat, new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p))), seg, r, 7)); }
  guard(z0, z1, y, drop) { this.tube('dark', [[0, y, z0], [0, y - drop * 0.8, z0 - 0.004], [0, y - drop, (z0 + z1) / 2], [0, y - drop * 0.8, z1 + 0.004], [0, y, z1]], 0.0042); }
  grip(mat, top, z) {   // raked pistol grip with finger swells and side panels
    this.cut(mat, [[-z + 0.026, top], [-z + 0.012, top - 0.03, 0.01], [-z + 0.013, top - 0.05, 0.01], [-z + 0.002, top - 0.072, 0.01], [-z - 0.008, top - 0.116, 0.008], [-z - 0.054, top - 0.11, 0.012], [-z - 0.04, top - 0.05, 0.03], [-z - 0.036, top, 0.01]], 0.034, 0, 0.008);
    for (const s of [-1, 1]) for (let i = 0; i < 6; i++) this.box('black', 0.0015, 0.0022, 0.03, s * 0.0172, top - 0.036 - i * 0.0105, z + 0.018 + i * 0.0032, 0.2);
  }
  done(g) { for (const [k, list] of Object.entries(this.bins)) { const m = new THREE.Mesh(mergeGeometries(list), this.mats[k]); m.castShadow = false; g.add(m); } }
}

function lineRifle(s) {
  s.glow('hot', 0xff5aa0, 1.5);
  // pressed receiver, top cover and rail
  s.cut('steel', [[-0.075, 0.03, 0.012], [-0.07, -0.026, 0.01], [0.205, -0.03, 0.006], [0.225, -0.012, 0.01], [0.335, -0.012, 0.006], [0.335, 0.052, 0.006], [-0.04, 0.052, 0.014]], 0.05);
  s.cut('dark', [[-0.055, 0.05], [0.33, 0.05], [0.33, 0.062, 0.005], [-0.045, 0.062, 0.008]], 0.032, 0, 0.003);
  for (let i = 0; i < 13; i++) s.box('dark', 0.022, 0.006, 0.0095, 0, 0.0645, -0.035 - i * 0.0215);
  s.box('black', 0.002, 0.021, 0.07, 0.0252, 0.031, -0.13); s.box('steel', 0.003, 0.016, 0.05, 0.0256, 0.031, -0.124);
  s.rod('dark', 0.0055, 0.03, 0.036, 0.034, -0.186, 0, Math.PI / 2); s.rod('steel', 0.0075, 0.012, 0.052, 0.034, -0.186, 0, Math.PI / 2);
  for (const [z, y] of [[0.045, 0.0], [-0.045, -0.008], [-0.2, 0.0], [-0.31, 0.02]]) for (const x of [-1, 1]) s.rod('dark', 0.0052, 0.003, x * 0.0256, y, z, 0, Math.PI / 2, 10);
  s.box('dark', 0.005, 0.006, 0.02, -0.027, 0.004, -0.02, 0.35);
  // the live line: a glass tube let into the left side, clipped to the handguard
  s.rod('hot', 0.0042, 0.24, -0.0275, 0.04, -0.2, Math.PI / 2); for (const z of [-0.085, -0.2, -0.315]) s.box('brass', 0.007, 0.014, 0.01, -0.027, 0.04, z);
  s.tube('rubber', [[-0.027, 0.04, -0.32], [-0.034, 0.03, -0.36], [-0.034, 0.012, -0.42], [-0.024, 0.012, -0.5]], 0.0042);
  // vented handguard over the barrel
  s.cut('wood', [[0.332, -0.032, 0.01], [0.545, -0.022, 0.014], [0.552, 0.01, 0.006], [0.332, 0.012, 0.004]], 0.05, 0, 0.01);
  s.turn('steel', [[0.333, 0.001], [0.333, 0.026], [0.55, 0.0235], [0.556, 0.02], [0.556, 0.001]], 0.024);
  for (let i = 0; i < 5; i++) for (const a of [-0.95, 0, 0.95]) s.put('black', new THREE.CapsuleGeometry(0.0055, 0.014, 3, 8), Math.sin(a) * 0.0215, 0.024 + Math.cos(a) * 0.0215, -0.368 - i * 0.038, Math.PI / 2);
  s.turn('dark', [[0.55, 0.0115], [0.69, 0.0105], [0.69, 0.017], [0.698, 0.0185], [0.752, 0.0185], [0.76, 0.0165], [0.76, 0.008], [0.7, 0.007]], 0.024);
  for (let i = 0; i < 3; i++) s.box('black', 0.04, 0.007, 0.006, 0, 0.024, -0.708 - i * 0.015);
  // sights: a hooded post and an aperture
  s.box('dark', 0.012, 0.04, 0.014, 0, 0.05, -0.625); s.put('dark', new THREE.TorusGeometry(0.0125, 0.0025, 6, 18), 0, 0.083, -0.625); s.box('dark', 0.0022, 0.013, 0.003, 0, 0.0765, -0.625);
  s.box('dark', 0.026, 0.012, 0.022, 0, 0.066, 0.02); s.put('dark', new THREE.TorusGeometry(0.0088, 0.0026, 6, 18), 0, 0.083, 0.02);
  // curved magazine, trigger, grip
  s.cut('dark', [[0.118, -0.02], [0.185, -0.02], [0.196, -0.09, 0.05], [0.222, -0.158, 0.004], [0.156, -0.176, 0.004], [0.128, -0.1, 0.05]], 0.028);
  for (const x of [-1, 1]) for (let i = 0; i < 3; i++) s.box('steel', 0.0015, 0.1, 0.0035, x * 0.0143, -0.088, -0.142 - i * 0.017, 0.14);
  s.guard(-0.115, -0.018, -0.026, 0.04); s.box('steel', 0.006, 0.026, 0.006, 0, -0.04, -0.058, -0.25);
  s.grip('rubber', -0.022, 0.0);
  // stock: a comb, a thumb cut and a butt pad
  s.cut('wood', [[-0.062, 0.034, 0.008], [-0.06, -0.018, 0.01], [-0.16, -0.036, 0.03], [-0.335, -0.098, 0.012], [-0.342, 0.028, 0.012], [-0.17, 0.036, 0.03]], 0.04, 0, 0.011, [[[-0.17, 0.004, 0.014], [-0.18, -0.022, 0.014], [-0.285, -0.054, 0.018], [-0.288, -0.002, 0.016]]]);
  s.cut('rubber', [[-0.338, 0.031, 0.008], [-0.331, -0.101, 0.008], [-0.35, -0.106, 0.008], [-0.36, 0.03, 0.008]], 0.042, 0, 0.005); s.box('brass', 0.0415, 0.006, 0.012, 0, 0.012, 0.078);
}

function surveyRifle(s) {
  s.glow('lens', 0x6fa8e8, 1.1);
  // one long stock from butt to fore-end
  s.cut('wood', [[-0.352, 0.022, 0.01], [-0.344, -0.092, 0.012], [-0.17, -0.044, 0.05], [-0.07, -0.028, 0.02], [0.13, -0.03, 0.02], [0.2, -0.034, 0.04], [0.56, -0.012, 0.016], [0.565, 0.014, 0.008], [0.0, 0.016, 0.01], [-0.06, 0.012, 0.02], [-0.16, 0.034, 0.04]], 0.044, 0, 0.012);
  s.cut('rubber', [[-0.347, 0.026, 0.008], [-0.339, -0.096, 0.008], [-0.358, -0.1, 0.008], [-0.37, 0.024, 0.008]], 0.044, 0, 0.005);
  s.grip('wood', -0.02, -0.014);
  // receiver, bolt and barrel
  s.turn('steel', [[-0.065, 0.001], [-0.065, 0.016], [-0.058, 0.0205], [0.26, 0.0205], [0.272, 0.018], [0.4, 0.0145], [0.86, 0.0112], [0.86, 0.001]], 0.028, 0, 24);
  s.turn('brass', [[0.858, 0.006], [0.858, 0.0155], [0.866, 0.0175], [0.905, 0.0175], [0.915, 0.015], [0.915, 0.006]], 0.028); for (const z of [-0.874, -0.892]) s.box('black', 0.037, 0.006, 0.006, 0, 0.028, z);
  s.box('black', 0.012, 0.017, 0.085, 0.0155, 0.034, -0.12); s.rod('steel', 0.0095, 0.08, 0.0105, 0.031, -0.12, Math.PI / 2);
  s.tube('steel', [[0.014, 0.03, -0.012], [0.036, 0.022, -0.012], [0.052, 0.002, -0.006]], 0.0052, 12); s.put('steel', new THREE.SphereGeometry(0.011, 14, 10), 0.055, -0.004, -0.004);
  s.turn('dark', [[-0.092, 0.001], [-0.092, 0.011], [-0.066, 0.0135], [-0.064, 0.001]], 0.028);
  s.cut('dark', [[0.09, -0.02], [0.165, -0.02], [0.166, -0.072, 0.008], [0.094, -0.066, 0.008]], 0.03); s.guard(-0.09, -0.004, -0.024, 0.036); s.box('steel', 0.006, 0.024, 0.006, 0, -0.038, -0.045, -0.25);
  for (const z of [-0.5, -0.36]) s.turn('steel', [[-z - 0.007, 0.001], [-z - 0.007, 0.0265], [-z + 0.007, 0.0265], [-z + 0.007, 0.001]], 0.01);
  // surveyor's telescope: bells, turrets, rings and a leather eyecup
  s.turn('dark', [[0.02, 0.018], [0.02, 0.0255], [0.075, 0.0255], [0.095, 0.0165], [0.25, 0.0165], [0.285, 0.0275], [0.335, 0.029], [0.338, 0.0275], [0.338, 0.0245], [0.326, 0.0235]], 0.088, 0, 28);
  s.turn('rubber', [[0.024, 0.0195], [-0.012, 0.0205], [-0.015, 0.0235], [-0.012, 0.0262], [0.024, 0.0275], [0.03, 0.0255]], 0.088, 0, 28); s.turn('brass', [[0.318, 0.0292], [0.318, 0.0302], [0.33, 0.0302], [0.33, 0.0292]], 0.088, 0, 28);
  s.put('lens', new THREE.CircleGeometry(0.0236, 24), 0, 0.088, -0.327, 0, Math.PI); s.put('black', new THREE.CircleGeometry(0.0182, 24), 0, 0.088, -0.019);
  s.rod('brass', 0.0105, 0.02, 0, 0.11, -0.172); s.rod('dark', 0.0118, 0.006, 0, 0.122, -0.172); s.rod('brass', 0.0095, 0.018, 0.024, 0.088, -0.172, 0, Math.PI / 2);
  for (const z of [-0.115, -0.225]) { s.turn('steel', [[-z - 0.008, 0.0168], [-z - 0.008, 0.0205], [-z + 0.008, 0.0205], [-z + 0.008, 0.0168]], 0.088); s.box('steel', 0.016, 0.034, 0.016, 0, 0.056, z); s.rod('dark', 0.004, 0.046, 0, 0.088, z, 0, Math.PI / 2, 8); }
}

function flareMortar(s) {
  s.glow('hot', 0xff8a2a, 1.5);
  // a wide tube on a hinged frame
  s.turn('steel', [[-0.01, 0.001], [-0.01, 0.058], [0.02, 0.061], [0.06, 0.061], [0.07, 0.053], [0.45, 0.0505], [0.462, 0.057], [0.5, 0.0605], [0.512, 0.059], [0.512, 0.0465], [0.44, 0.0445], [0.1, 0.043]], 0.02, 0, 32);
  s.turn('hot', [[0.468, 0.0452], [0.468, 0.0466], [0.484, 0.0468], [0.484, 0.0452]], 0.02, 0, 32); s.turn('black', [[0.12, 0.001], [0.12, 0.0445], [0.44, 0.0447]], 0.02, 0, 24);
  s.turn('paint', [[0.36, 0.0512], [0.36, 0.0522], [0.4, 0.0522], [0.4, 0.0512]], 0.02, 0, 32); s.turn('paint', [[0.41, 0.0512], [0.41, 0.0522], [0.418, 0.0522], [0.418, 0.0512]], 0.02, 0, 32);
  for (const f of [0.1, 0.135, 0.17]) s.turn('dark', [[f, 0.05], [f, 0.056], [f + 0.014, 0.056], [f + 0.014, 0.05]], 0.02, 0, 32);
  s.cut('dark', [[-0.075, 0.03, 0.02], [-0.07, -0.05, 0.012], [0.105, -0.056, 0.01], [0.12, -0.03, 0.01], [0.02, -0.01, 0.01], [0.0, 0.066, 0.012], [-0.05, 0.064, 0.02]], 0.056, 0, 0.006);
  s.rod('brass', 0.012, 0.07, 0, -0.034, -0.095, 0, Math.PI / 2, 18); s.rod('steel', 0.006, 0.076, 0, -0.034, -0.095, 0, Math.PI / 2);
  s.cut('steel', [[-0.05, 0.052, 0.004], [-0.066, 0.09, 0.006], [-0.094, 0.098, 0.005], [-0.09, 0.084, 0.006], [-0.078, 0.05, 0.004]], 0.016, 0, 0.003); s.box('brass', 0.018, 0.014, 0.03, 0.03, 0.05, 0.022);
  s.guard(-0.09, -0.004, -0.05, 0.04); s.box('steel', 0.007, 0.026, 0.007, 0, -0.064, -0.05, -0.25); s.grip('wood', -0.044, 0.012);
  // turned fore-grip, leaf sight, lanyard ring
  s.cut('wood', [[0.2, -0.026, 0.01], [0.206, -0.056, 0.014], [0.27, -0.064, 0.02], [0.334, -0.056, 0.014], [0.34, -0.026, 0.01]], 0.056, 0, 0.012); s.box('brass', 0.03, 0.004, 0.02, 0, -0.0665, -0.27);
  s.box('dark', 0.026, 0.008, 0.02, 0, 0.074, -0.2); s.cut('dark', [[0.196, 0.076], [0.196, 0.118, 0.003], [0.202, 0.118, 0.003], [0.202, 0.076]], 0.026, 0, 0.001); s.box('hot', 0.004, 0.004, 0.001, 0, 0.112, -0.1955);
  s.put('brass', new THREE.TorusGeometry(0.011, 0.0022, 6, 16), 0, -0.165, 0.062, 0, Math.PI / 2);
}

export const LONG_GUNS = { line_rifle: lineRifle, survey_rifle: surveyRifle, flare_mortar: flareMortar };
export function buildLongGun(id, world, g) { const s = new Shop(world); LONG_GUNS[id](s); s.done(g); }
