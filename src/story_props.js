// story_props.js — Extra 20: the script's physical details. The Osmere Ferry
// 04 stern locker that grounds Nadia Rook's "smoke canister in the locker"
// line, the chalk-marked G3 cable drum beside Dr. Vance and Breaker B-2, and
// the Pilgrim Camp turbine-base hydraulic pumps, taped children's drawings
// and brake pressure gauges that Brother Oake's rows actually keep. Zero new
// PointLights, zero per-frame allocations, buildCharacterRig untouched.

import * as THREE from 'three';
import { PUMP_FREQ } from './characters.js';

// ---------- procedural canvas textures ----------

function canvasTex(w, h, draw) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  draw(c.getContext('2d'));
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

function lockerPlaqueTex() {
  return canvasTex(256, 64, (g) => {
    g.fillStyle = '#1c2126'; g.fillRect(0, 0, 256, 64);
    g.strokeStyle = 'rgba(233,228,214,0.45)'; g.lineWidth = 3;
    g.strokeRect(5, 5, 246, 54);
    g.fillStyle = '#e9e4d6';
    g.font = 'bold 34px Georgia, serif';
    g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText('LOCKER 04', 128, 34);
  });
}

// Weathered timber flange face: plank grain, central bore, a hand-scrawled
// chalk G3, then dusty semi-transparent rub-out streaks over the chalk.
function flangeTex() {
  return canvasTex(256, 256, (g) => {
    g.fillStyle = '#6a5136'; g.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 9; i++) {
      g.fillStyle = i % 2 ? 'rgba(58,42,26,0.35)' : 'rgba(122,96,62,0.30)';
      g.fillRect(0, i * 28 + 4, 256, 24);
    }
    g.strokeStyle = 'rgba(40,28,16,0.4)'; g.lineWidth = 2;
    for (let i = 0; i < 22; i++) {
      const y = Math.random() * 256;
      g.beginPath(); g.moveTo(0, y);
      g.bezierCurveTo(85, y + (Math.random() - 0.5) * 18, 170, y + (Math.random() - 0.5) * 18, 256, y);
      g.stroke();
    }
    g.fillStyle = '#241a10';
    g.beginPath(); g.arc(128, 128, 26, 0, 7); g.fill();
    g.strokeStyle = '#4a3826'; g.lineWidth = 5;
    g.beginPath(); g.arc(128, 128, 29, 0, 7); g.stroke();
    g.save();
    g.translate(128, 92); g.rotate(-0.06);
    g.fillStyle = 'rgba(232,228,214,0.9)';
    g.font = 'bold 64px Georgia, serif';
    g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText('G3', 0, 0);
    g.restore();
    for (let i = 0; i < 16; i++) {
      g.fillStyle = 'rgba(106,81,54,' + (0.08 + Math.random() * 0.14).toFixed(2) + ')';
      g.save();
      g.translate(40 + Math.random() * 176, 56 + Math.random() * 80);
      g.rotate((Math.random() - 0.5) * 0.7);
      g.fillRect(-40 - Math.random() * 46, -6, 80 + Math.random() * 92, 10 + Math.random() * 12);
      g.restore();
    }
  });
}

// Backlit brake-hydraulic dial: 0-10 BAR, red 0-3, amber 3-6, green 6-9.
function dialTex() {
  return canvasTex(256, 256, (g) => {
    g.fillStyle = '#101418'; g.fillRect(0, 0, 256, 256);
    const cx = 128, cy = 128;
    const ang = (bar) => {
      const phi = 2.356 - bar * 0.4712;
      return Math.atan2(-Math.cos(phi), -Math.sin(phi));
    };
    for (const [b0, b1, col] of [[0, 3, '#c0392b'], [3, 6, '#d9a441'], [6, 9, '#4f9e5c']]) {
      g.strokeStyle = col; g.lineWidth = 13;
      g.beginPath(); g.arc(cx, cy, 96, ang(b0), ang(b1), false); g.stroke();
    }
    g.strokeStyle = '#e9e4d6'; g.fillStyle = '#e9e4d6';
    g.font = 'bold 20px Georgia, serif';
    g.textAlign = 'center'; g.textBaseline = 'middle';
    for (let b = 0; b <= 10; b += 2) {
      const phi = 2.356 - b * 0.4712;
      const dx = -Math.sin(phi), dy = Math.cos(phi);
      g.beginPath();
      g.moveTo(cx + dx * 78, cy - dy * 78);
      g.lineTo(cx + dx * 88, cy - dy * 88);
      g.stroke();
      g.fillText(String(b), cx + dx * 60, cy - dy * 60);
    }
    g.font = 'bold 17px Georgia, serif';
    g.fillText('0-10 BAR', cx, cy + 44);
    g.fillStyle = '#9fc4ff';
    g.font = 'bold 15px Georgia, serif';
    g.fillText('BRAKE HYD', cx, cy + 66);
    g.fillStyle = '#3a4149';
    g.beginPath(); g.arc(cx, cy, 10, 0, 7); g.fill();
  });
}

// Four children's drawings in crayon on scrap paper, masking-tape corners.
function drawingTex(v) {
  return canvasTex(128, 160, (g) => {
    g.fillStyle = '#cfc6ae'; g.fillRect(0, 0, 128, 160);
    for (let i = 0; i < 7; i++) {
      g.fillStyle = 'rgba(120,104,78,' + (0.06 + Math.random() * 0.1).toFixed(2) + ')';
      g.beginPath();
      g.arc(Math.random() * 128, Math.random() * 160, 6 + Math.random() * 16, 0, 7);
      g.fill();
    }
    g.strokeStyle = 'rgba(90,78,58,0.5)'; g.lineWidth = 2;
    g.strokeRect(2, 2, 124, 156);
    g.lineCap = 'round';
    const stick = (x, y, s, col) => {
      g.strokeStyle = col; g.lineWidth = 4;
      g.beginPath(); g.arc(x, y - s * 1.6, s * 0.5, 0, 7); g.stroke();
      g.beginPath(); g.moveTo(x, y - s * 1.1); g.lineTo(x, y); g.stroke();
      g.beginPath(); g.moveTo(x - s * 0.7, y - s * 0.5); g.lineTo(x + s * 0.7, y - s * 0.5); g.stroke();
    };
    if (v === 0) {                       // glowing-halo turbine + stick kneelers
      g.strokeStyle = '#2e5fa3'; g.lineWidth = 5;
      g.beginPath(); g.arc(64, 62, 30, 0, 7); g.stroke();
      g.strokeStyle = '#c07a2a'; g.lineWidth = 4;
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2;
        g.beginPath();
        g.moveTo(64 + Math.cos(a) * 36, 62 + Math.sin(a) * 36);
        g.lineTo(64 + Math.cos(a) * 46, 62 + Math.sin(a) * 46);
        g.stroke();
      }
      stick(40, 132, 9, '#b03a2e'); stick(64, 136, 9, '#3f7d4e'); stick(88, 132, 9, '#b03a2e');
    } else if (v === 1) {                // barrier + waves + orange skyline
      g.fillStyle = '#c07a2a';
      for (const [bx, bw, bh] of [[10, 18, 30], [34, 14, 44], [54, 22, 26], [82, 16, 38], [104, 14, 24]]) {
        g.fillRect(bx, 66 - bh, bw, bh);
      }
      g.fillStyle = '#b03a2e'; g.fillRect(8, 74, 112, 12);
      g.fillStyle = '#cfc6ae';
      for (let i = 0; i < 6; i++) g.fillRect(12 + i * 20, 76, 8, 8);
      g.strokeStyle = '#2e5fa3'; g.lineWidth = 4;
      for (let r = 0; r < 3; r++) {
        g.beginPath();
        for (let x = 6; x <= 122; x += 4) g.lineTo(x, 104 + r * 16 + Math.sin(x * 0.35) * 5);
        g.stroke();
      }
    } else if (v === 2) {                // A-frame tent + lantern + family
      g.strokeStyle = '#3f7d4e'; g.lineWidth = 5;
      g.beginPath(); g.moveTo(64, 26); g.lineTo(24, 92); g.lineTo(104, 92); g.closePath(); g.stroke();
      g.beginPath(); g.moveTo(64, 26); g.lineTo(64, 92); g.stroke();
      g.fillStyle = '#c07a2a';
      g.beginPath(); g.arc(64, 112, 8, 0, 7); g.fill();
      g.strokeStyle = '#c07a2a'; g.lineWidth = 3;
      g.beginPath(); g.moveTo(64, 104); g.lineTo(64, 96); g.stroke();
      stick(34, 146, 8, '#b03a2e'); stick(56, 148, 10, '#2e5fa3'); stick(80, 144, 7, '#3f7d4e');
    } else {                             // ferry + sun/halo
      g.fillStyle = '#2e5fa3';
      g.beginPath(); g.moveTo(20, 96); g.lineTo(108, 96); g.lineTo(96, 116); g.lineTo(32, 116);
      g.closePath(); g.fill();
      g.fillStyle = '#b03a2e'; g.fillRect(48, 76, 32, 20);
      g.fillStyle = '#cfc6ae'; g.fillRect(54, 82, 8, 8); g.fillRect(66, 82, 8, 8);
      g.strokeStyle = '#c07a2a'; g.lineWidth = 4;
      g.beginPath(); g.arc(64, 36, 14, 0, 7); g.stroke();
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2;
        g.beginPath();
        g.moveTo(64 + Math.cos(a) * 18, 36 + Math.sin(a) * 18);
        g.lineTo(64 + Math.cos(a) * 25, 36 + Math.sin(a) * 25);
        g.stroke();
      }
    }
    g.fillStyle = 'rgba(228,222,202,0.8)';
    for (const [tx, ty, rot] of [[10, 10, -0.7], [118, 10, 0.7], [10, 150, 0.7], [118, 150, -0.7]]) {
      g.save(); g.translate(tx, ty); g.rotate(rot); g.fillRect(-14, -5, 28, 10); g.restore();
    }
  });
}

// ---------- 1. Osmere Ferry 04: the stern locker ----------

export function buildFerryLocker(world) {
  const f = world.ferry;
  const lk = new THREE.Group();
  lk.position.set(2.48, 1.30, 8.20);
  f.add(lk);
  const shell = world._mat({ color: 0x39424c, roughness: 0.55, metalness: 0.6 });
  const trim = world._mat({ color: 0x23282e, roughness: 0.7, metalness: 0.45 });
  // grounded plinth + closed lower cabinet with louver slats
  world._mesh(new THREE.BoxGeometry(0.58, 0.10, 0.90), trim, 0, 0.05, 0, { parent: lk });
  const cab = world._mesh(new THREE.BoxGeometry(0.54, 0.66, 0.86), shell, 0, 0.43, 0, { parent: lk });
  for (let i = 0; i < 3; i++) {
    world._mesh(new THREE.BoxGeometry(0.02, 0.05, 0.6), trim, -0.28, 0.28 + i * 0.16, 0, { parent: lk });
  }
  // open upper cubby: shelf (top at ferry-local y 2.08), sides, back, top cap
  world._mesh(new THREE.BoxGeometry(0.54, 0.04, 0.86), shell, 0, 0.76, 0, { parent: lk });
  for (const s of [-1, 1]) {
    world._mesh(new THREE.BoxGeometry(0.54, 0.70, 0.05), shell, 0, 1.13, s * 0.405, { parent: lk });
  }
  const back = world._mesh(new THREE.BoxGeometry(0.06, 1.56, 0.86), shell, 0.24, 0.78, 0, { parent: lk });
  const cap = world._mesh(new THREE.BoxGeometry(0.54, 0.08, 0.86), shell, 0, 1.52, 0, { parent: lk });
  // upper door hinged on the forward (-Z) edge, swung ~110 deg toward the cabin
  const door = new THREE.Group();
  door.position.set(-0.25, 1.13, -0.43);
  door.rotation.y = -1.92;
  lk.add(door);
  world._mesh(new THREE.BoxGeometry(0.04, 0.70, 0.84), shell, 0, 0, 0.42, { parent: door });
  world._mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.12, 6), world.mats.brass,
    0.035, 0.28, 0.76, { parent: door }).rotation.z = Math.PI / 2;
  // stencilled header plaque over the opening
  const pt = lockerPlaqueTex();
  const plaque = world._mesh(new THREE.PlaneGeometry(0.6, 0.13),
    world._mat({ map: pt, roughness: 0.8, emissive: 0xffffff, emissiveMap: pt, emissiveIntensity: 0.18 }),
    -0.274, 1.52, 0, { parent: lk });
  plaque.rotation.y = -Math.PI / 2;
  // colliders for the lower cabinet, back panel and top cap ONLY: the open
  // cubby is never enclosed, so entities._focus's octree ray reaches the
  // canister instead of being occluded by a solid box
  world._proxy(new THREE.BoxGeometry(0.54, 0.66, 0.86), cab);
  world._proxy(new THREE.BoxGeometry(0.06, 1.56, 0.86), back);
  world._proxy(new THREE.BoxGeometry(0.54, 0.08, 0.86), cap);
  f.updateWorldMatrix(true, false);
  world.anchors.pk_smoke_ferry = {
    pos: new THREE.Vector3(2.40, 2.08, 8.20).applyMatrix4(f.matrixWorld),
    quat: f.quaternion.clone(),
  };
}

// ---------- 2. Pump Gallery: the chalk-marked G3 cable drum ----------

export function buildG3CableDrum(world) {
  const g = new THREE.Group();
  g.position.set(60.15, 3.20, -41.95);
  g.rotation.y = -0.58;
  world.scene.add(g);
  const timber = world._mat({ map: world.tex.timber, roughness: 0.95 });
  const rubber = world.mats.rubber;
  const steelM = world._mat({ color: 0x4a5058, roughness: 0.45, metalness: 0.75 });
  const faceMat = world._mat({ map: flangeTex(), roughness: 0.9 });
  // two timber flanges with the rubbed-out chalk G3 on both faces
  for (const s of [-1, 1]) {
    world._mesh(new THREE.CylinderGeometry(0.46, 0.46, 0.065, 20), timber,
      0, 0.46, s * 0.1825, { parent: g }).rotation.x = Math.PI / 2;
    const face = world._mesh(new THREE.CircleGeometry(0.455, 20), faceMat,
      0, 0.46, s * 0.218, { parent: g });
    if (s < 0) face.rotation.y = Math.PI;
  }
  // wound cable layers + coil ribs + steel bushing and bolt studs
  world._mesh(new THREE.CylinderGeometry(0.30, 0.30, 0.30, 16), rubber,
    0, 0.46, 0, { parent: g }).rotation.x = Math.PI / 2;
  for (const cz of [-0.09, 0, 0.09]) {
    world._mesh(new THREE.TorusGeometry(0.30, 0.014, 6, 18), rubber, 0, 0.46, cz, { parent: g });
  }
  world._mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.5, 10), steelM,
    0, 0.46, 0, { parent: g }).rotation.x = Math.PI / 2;
  for (const [bx, by] of [[0.16, 0], [-0.16, 0], [0, 0.16], [0, -0.16]]) {
    world._mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.03, 6), steelM,
      bx, 0.46 + by, 0.235, { parent: g }).rotation.x = Math.PI / 2;
  }
  // grounded timber chocks wedged under the rim
  for (const s of [-1, 1]) {
    world._mesh(new THREE.BoxGeometry(0.14, 0.10, 0.34), timber,
      s * 0.24, 0.05, 0, { parent: g }).rotation.z = -s * 0.25;
  }
  // loose cable tail on the deck toward Breaker B-2, stopping clear of Vance
  const tail = new THREE.QuadraticBezierCurve3(
    new THREE.Vector3(60.50, 3.24, -41.70),
    new THREE.Vector3(60.62, 3.22, -41.55),
    new THREE.Vector3(60.80, 3.23, -41.50));
  world.scene.add(new THREE.Mesh(new THREE.TubeGeometry(tail, 6, 0.035, 6), rubber));
  // one compact collider for the whole reel: X spans the flange rims, Z the
  // axle direction, matching the rotation.x = PI/2 flanges (Round 2 review)
  const proxy = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.92, 0.54));
  proxy.position.set(60.15, 3.66, -41.95);
  proxy.rotation.y = -0.58;
  world.colliders.push(proxy);
}

// ---------- 3. Pilgrim Camp: turbine-base hydraulic pumps ----------

const PUMP_ANGLES = [148, 128, 108, 72].map((deg) => (deg * Math.PI) / 180);

// 8 stations: pump housing hugs the r 3.50 plinth rim at r 3.66, the kneeling
// pilgrim sits outside it at r 4.22 (clear of the 3.95 m NPC pushout), facing
// straight inward. Phases stay near 0 so the rows rock together.
export const CAMP_PUMP_STATIONS = [99, 121].flatMap((cx) =>
  PUMP_ANGLES.map((a, i) => ({
    a, cx,
    x: cx + 4.22 * Math.cos(a),
    z: -59.5 + 4.22 * Math.sin(a),
    px: cx + 3.66 * Math.cos(a),
    pz: -59.5 + 3.66 * Math.sin(a),
    yaw: Math.atan2(-Math.cos(a), -Math.sin(a)),
    phase: (i % 2) * 0.12,
  })));

const _lampRed = new THREE.Color(0xff3850);
const _lampGreen = new THREE.Color(0x7fe08a);
const _lampC = new THREE.Color();

export function buildCampTurbinePumps(world) {
  const d = world._dummy;
  const st = CAMP_PUMP_STATIONS;
  const shell = world._mat({ map: world.tex.girder, roughness: 0.6, metalness: 0.55 });
  const darkM = world._mat({ color: 0x23282e, roughness: 0.65, metalness: 0.5 });
  const gripM = world._mat({ color: 0x1c1f24, roughness: 0.7, metalness: 0.3 });
  const matM = world._mat({ color: 0x3a352a, roughness: 1 });

  // static instanced batches: base plates, barrels, brass glands, feed pipes,
  // folded kneeling mats under each pilgrim
  const plates = new THREE.InstancedMesh(new THREE.BoxGeometry(0.34, 0.06, 0.30), shell, 8);
  const barrels = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.09, 0.11, 0.46, 10), shell, 8);
  const collars = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.055, 0.055, 0.09, 8), world.mats.brass, 8);
  const pipes = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.035, 0.035, 0.62, 8), shell, 8);
  const kneelMats = new THREE.InstancedMesh(new THREE.BoxGeometry(0.62, 0.03, 0.72), matM, 8);
  st.forEach((s, i) => {
    d.position.set(s.px, 3.23, s.pz); d.rotation.set(0, Math.PI / 2 - s.a, 0); d.updateMatrix();
    plates.setMatrixAt(i, d.matrix);
    d.position.set(s.px, 3.47, s.pz); d.rotation.set(0, 0, 0); d.updateMatrix();
    barrels.setMatrixAt(i, d.matrix);
    d.position.set(s.px, 3.72, s.pz); d.rotation.set(0, 0, 0); d.updateMatrix();
    collars.setMatrixAt(i, d.matrix);
    d.position.set(s.cx + 3.43 * Math.cos(s.a), 3.36, -59.5 + 3.43 * Math.sin(s.a));
    d.rotation.set(Math.PI / 2, Math.PI / 2 - s.a, 0, 'YXZ'); d.updateMatrix();
    pipes.setMatrixAt(i, d.matrix);
    d.position.set(s.x, 3.215, s.z); d.rotation.set(0, s.yaw, 0); d.updateMatrix();
    kneelMats.setMatrixAt(i, d.matrix);
  });
  world.scene.add(plates, barrels, collars, pipes, kneelMats);

  // animated instanced batches: pivoting lever shafts + T-bar grips, driven
  // through the single shared world._dummy scratch (zero per-frame allocs)
  const leverGeo = new THREE.BoxGeometry(0.05, 0.36, 0.05);
  leverGeo.translate(0, 0.18, 0);
  const gripGeo = new THREE.CylinderGeometry(0.022, 0.022, 0.40, 8);
  gripGeo.rotateZ(Math.PI / 2);
  gripGeo.translate(0, 0.36, 0);
  const levers = new THREE.InstancedMesh(leverGeo, darkM, 8);
  const grips = new THREE.InstancedMesh(gripGeo, gripM, 8);
  levers.frustumCulled = false;
  grips.frustumCulled = false;
  world.scene.add(levers, grips);

  // children's drawings taped to both casings, clear of the ribs and the gauge
  const drawMats = [0, 1, 2, 3].map((v) => {
    const tx = drawingTex(v);
    return world._mat({
      map: tx, roughness: 0.9, emissive: 0xffffff, emissiveMap: tx,
      emissiveIntensity: 0.16, side: THREE.DoubleSide,
    });
  });
  const patches = [[5.135, 0.43, 62], [5.135, 0.43, 104], [4.17, 0.30, 68], [4.17, 0.30, 110]];
  for (const cx of [99, 121]) {
    patches.forEach(([by, bh, deg], pi) => {
      const a = (deg * Math.PI) / 180;
      const tl = 0.26 / 3.225;
      const geo = new THREE.CylinderGeometry(3.225, 3.225, bh, 4, 1, true,
        Math.PI / 2 - a - tl / 2, tl);
      const m = world._mesh(geo, drawMats[(pi + (cx > 100 ? 2 : 0)) % 4], cx, by, -59.5);
      m.rotation.y = pi % 2 ? 0.02 : -0.02;
    });
  }

  // brake pressure gauges, one per turbine at 118 deg, y 5.18
  const ga = (118 * Math.PI) / 180;
  const dialT = dialTex();
  const gauges = [];
  for (const cx of [99, 121]) {
    const gg = new THREE.Group();
    gg.position.set(cx + Math.cos(ga) * 3.26, 5.18, -59.5 + Math.sin(ga) * 3.26);
    gg.rotation.y = Math.PI / 2 - ga;
    world.scene.add(gg);
    world._mesh(new THREE.CylinderGeometry(0.34, 0.34, 0.14, 18), darkM,
      0, 0, 0, { parent: gg }).rotation.x = Math.PI / 2;
    world._mesh(new THREE.TorusGeometry(0.33, 0.03, 8, 22), world.mats.brass, 0, 0, 0.055, { parent: gg });
    const dial = world._mesh(new THREE.CircleGeometry(0.30, 24),
      world._mat({ map: dialT, roughness: 0.6, emissive: 0xffffff, emissiveMap: dialT, emissiveIntensity: 0.4 }),
      0, 0, 0.075, { parent: gg });
    dial.userData.noAO = dial.userData.noShadow = true;
    const glass = world._mesh(new THREE.CircleGeometry(0.315, 24), world.mats.glass, 0, 0, 0.088, { parent: gg });
    glass.userData.noAO = glass.userData.noShadow = true;
    const lampMat = new THREE.MeshBasicMaterial({ color: 0x7fe08a });
    world._mesh(new THREE.SphereGeometry(0.028, 8, 6), lampMat, 0, 0.30, 0.075, { parent: gg });
    const needleGeo = new THREE.BoxGeometry(0.016, 0.24, 0.01);
    needleGeo.translate(0, 0.09, 0);
    const needle = world._mesh(needleGeo, new THREE.MeshBasicMaterial({ color: 0xd83a2a }),
      0, 0, 0.082, { parent: gg });
    needle.userData.noAO = needle.userData.noShadow = true;
    // brass standpipe linking the gauge down into the plinth
    world._mesh(new THREE.CylinderGeometry(0.045, 0.045, 1.35, 8), world.mats.brass,
      cx + Math.cos(ga) * 3.30, 4.325, -59.5 + Math.sin(ga) * 3.30);
    world._mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.06, 8), world.mats.brass,
      cx + Math.cos(ga) * 3.30, 3.70, -59.5 + Math.sin(ga) * 3.30);
    gauges.push({ needle, lampMat });
  }

  // controller: levers + gauge pulse phase-lock to ai._t via PUMP_FREQ
  const ctrl = {
    _amp: 1, _pressure: 0.76, _t: 0,
    // one marker per lever, moved with it, for the hands that hold the grip
    handles: st.map(() => { const o = new THREE.Object3D(); o.matrixAutoUpdate = false; o.userData.ownMotion = true; return o; }),
    get pressure() { return this._pressure; },
    update(dt, t, scattered, paused) {
      if (paused) return;
      this._t = t;
      if (scattered) {
        this._amp = Math.max(0, this._amp - dt / 1.5);
        this._pressure = Math.max(0.08, this._pressure - 0.045 * dt);
      } else {
        this._amp = 1;
        this._pressure = 0.76 + 0.028 * Math.sin(t * PUMP_FREQ);
      }
      this._refresh();
    },
    sync(scattered) {
      if (scattered) return;   // let a scattered camp's pressure bleed down visibly
      this._amp = 1;
      this._pressure = 0.76;
      this._refresh();
    },
    _refresh() {
      const t = this._t;
      for (let i = 0; i < 8; i++) {
        const tilt = -Math.sin(t * PUMP_FREQ + st[i].phase) * 0.34 * this._amp
          + (1 - this._amp) * 0.22;
        d.position.set(st[i].px, 3.46, st[i].pz);
        d.rotation.set(tilt, Math.PI / 2 - st[i].a, 0, 'YXZ');
        d.updateMatrix();
        levers.setMatrixAt(i, d.matrix);
        grips.setMatrixAt(i, d.matrix);
        this.handles[i].matrix.copy(d.matrix);
      }
      levers.instanceMatrix.needsUpdate = true;
      grips.instanceMatrix.needsUpdate = true;
      const k = Math.max(0, Math.min(1, (this._pressure - 0.12) / 0.30));
      _lampC.copy(_lampRed).lerp(_lampGreen, k).multiplyScalar(1.8);
      for (const gz of gauges) {
        gz.needle.rotation.z = 2.356 - this._pressure * 4.712;
        gz.lampMat.color.copy(_lampC);
      }
    },
  };
  ctrl._refresh();
  return ctrl;
}
