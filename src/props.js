// props.js — diegetic dressing for the four interior areas: weathered signage
// painted on canvas at boot plus tucked environmental props. Signs are thin
// non-colliding plaques (dark frame + textured face, optional emissive accent);
// solid props that touch a wall are collided through world._collide so the
// static Octree owns them. Emissive meshes and halos only — zero PointLights.
import * as THREE from 'three';
import { drum, makeLOD, rbox, sbox } from './lod.js';
import { buildFerryLocker, buildG3CableDrum, buildCampTurbinePumps } from './story_props.js';
import { buildGateCoverBays } from './gate_cover.js';
import { dressEastShore } from './shore_works.js';
import { westStarters } from './obstacles.js';

const STYLES = {
  municipal: { bg: ['#2e3d4d', '#232e3a'], fg: '#e9e4d6', edge: '#10161d' },
  hazard: { bg: ['#17181a', '#101112'], fg: '#ffb040', edge: '#0a0a0b' },
  pilgrim: { bg: ['#262a20', '#1d2118'], fg: '#ddd8c8', edge: '#12140d' },
  shrine: { bg: ['#0c0e13', '#080a0e'], fg: '#e9e4d6', edge: '#e03c92' },
};

function signTex(style, text, w, h, maxFont = 46) {
  const s = STYLES[style] || STYLES.municipal;
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const g = c.getContext('2d');
  const grad = g.createLinearGradient(0, 0, 0, h);
  grad.addColorStop(0, s.bg[0]); grad.addColorStop(1, s.bg[1]);
  g.fillStyle = grad; g.fillRect(0, 0, w, h);
  g.strokeStyle = s.edge; g.lineWidth = 8; g.strokeRect(4, 4, w - 8, h - 8);
  if (style === 'municipal') {
    g.fillStyle = '#9aa2aa';
    for (const [rx, ry] of [[18, 18], [w - 18, 18], [18, h - 18], [w - 18, h - 18]]) {
      g.beginPath(); g.arc(rx, ry, 5, 0, 7); g.fill();
    }
  } else if (style === 'hazard') {
    g.fillStyle = s.fg;
    for (const y0 of [10, h - 26]) {
      for (let x = 8; x < w - 26; x += 34) {
        g.beginPath(); g.moveTo(x, y0 + 16); g.lineTo(x + 12, y0);
        g.lineTo(x + 24, y0); g.lineTo(x + 12, y0 + 16); g.fill();
      }
    }
  } else if (style === 'pilgrim') {
    g.strokeStyle = 'rgba(0,0,0,0.35)'; g.lineWidth = 3;
    for (let x = 24; x < w; x += 48) { g.beginPath(); g.moveTo(x, 6); g.lineTo(x, h - 6); g.stroke(); }
  } else {
    g.strokeStyle = 'rgba(233,228,214,0.14)'; g.lineWidth = 2;
    for (let y = 30; y < h - 20; y += 26) { g.beginPath(); g.moveTo(18, y); g.lineTo(w - 18, y); g.stroke(); }
    g.fillStyle = s.edge; g.fillRect(6, 6, 8, h - 12);
  }
  const lines = text.split('\n');
  g.textAlign = 'center'; g.textBaseline = 'middle';
  let size = Math.min(maxFont, Math.floor((h - (style === 'hazard' ? 64 : 40)) / lines.length));
  g.font = 'bold ' + size + 'px "Courier New", monospace';
  const widest = Math.max(...lines.map((ln) => g.measureText(ln).width));
  if (widest > w - 44) {
    size = Math.max(10, Math.floor(size * (w - 44) / widest));
    g.font = 'bold ' + size + 'px "Courier New", monospace';
  }
  const lead = size > 46 ? Math.round(size * 1.18) : size + 4;
  lines.forEach((ln, i) => {
    const y = h / 2 + (i - (lines.length - 1) / 2) * lead;
    if (style === 'pilgrim') { g.fillStyle = 'rgba(10,12,8,0.8)'; g.fillText(ln, w / 2 + 3, y + 3); }
    g.fillStyle = s.fg; g.fillText(ln, w / 2, y);
  });
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
  return t;
}

export function addSign(world, style, text, x, y, z, ry, w = 2.2, h = 0.8, opts = {}) {
  const g = new THREE.Group();
  g.position.set(x, y, z);
  g.rotation.y = ry;
  g.add(new THREE.Mesh(new THREE.BoxGeometry(w + 0.16, h + 0.16, 0.07),
    new THREE.MeshStandardMaterial({ color: 0x1a1d22, roughness: 0.8, metalness: 0.4 })));
  // Hazard paint reserves 64 pixels for the two striped borders. A small
  // equipment plate needs the same room for lettering as a full-size sign.
  const density = style === 'hazard' ? Math.max(160, 112 / h) : 160;
  const tex = signTex(style, text, Math.round(w * density), Math.round(h * density), opts.maxFont);
  const face = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshStandardMaterial({
    map: tex, roughness: 0.85, metalness: 0.05,
    emissive: 0xffffff, emissiveMap: tex, emissiveIntensity: opts.glow ?? 0.3,
  }));
  face.position.z = 0.04;
  g.add(face);
  if (opts.double) {
    const back2 = face.clone();
    back2.rotation.y = Math.PI;
    back2.position.z = -0.04;
    g.add(back2);
  }
  if (opts.accent) {
    const bar = new THREE.Mesh(new THREE.BoxGeometry(w * 0.7, 0.05, 0.05),
      new THREE.MeshBasicMaterial({ color: new THREE.Color(opts.accent).multiplyScalar(1.6) }));
    bar.position.set(0, -h / 2 - 0.06, 0.05);
    g.add(bar);
  }
  if (opts.hang) {
    const rodMat = new THREE.MeshStandardMaterial({ color: 0x22262c, roughness: 0.6, metalness: 0.6 });
    const len = opts.hang - y - h / 2;
    for (const rx of [-w * 0.35, w * 0.35]) {
      const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, len, 6), rodMat);
      rod.position.set(rx, h / 2 + len / 2, 0);
      g.add(rod);
    }
  }
  world.scene.add(g);
  return g;
}

const steel = (world) => world._mat({ map: world.tex.girder, roughness: 0.6, metalness: 0.55 });
const dark = (world) => world._mat({ color: 0x22262c, roughness: 0.6, metalness: 0.5 });
const glowMat = (c, m) => new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(m || 1.8) });
export function dressCauseway(world) {
  const d = world._dummy;
  addSign(world, 'municipal', 'SLUICE POST 07 · CHECKPOINT', 5, 5.8, -41.78, 0, 3.4, 0.55, { accent: 0x6fa8e8 });
  addSign(world, 'municipal', 'PUMP GALLERY →\nSECTOR B', 37.76, 9.0, -61.6, -Math.PI / 2, 2.8, 1.05, { glow: 0.38 });
  addSign(world, 'hazard', 'AIR INTAKE\nDO NOT BLOCK', 0.78, 4.65, -46.4, -Math.PI / 2, 1.9, 0.7);
  addSign(world, 'municipal', '↓ LOWER CULVERT', 29.5, 4.1, -60.6, 0, 1.5, 0.5);
  world._mesh(new THREE.BoxGeometry(0.07, 0.55, 0.07), dark(world), 29.5, 3.49, -60.6);
  // raised toll-barrier assembly moved 3.4 m north of the stanchion: grounded
  // hinge housing, boom spans west across the lane, traffic passes underneath
  world._mesh(new THREE.BoxGeometry(0.46, 0.08, 0.46), dark(world), 17, 3.24, -50.4);
  world._collide(world._mesh(new THREE.BoxGeometry(0.34, 1.05, 0.36), dark(world), 17, 3.77, -50.4));
  const axle = world._mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.62, 8), dark(world), 17, 4.25, -50.33);
  axle.rotation.x = Math.PI / 2;
  const arm = new THREE.Group();
  arm.position.set(17, 4.25, -50.10);   // on the protruding axle, clear of the housing face
  arm.rotation.z = -1.26;   // ~72 degrees up from horizontal
  world._mesh(new THREE.BoxGeometry(3.0, 0.12, 0.10), world.mats.rust, -1.5, 0, 0, { parent: arm });
  world._mesh(new THREE.BoxGeometry(0.55, 0.14, 0.12), dark(world), 0.28, 0, 0, { parent: arm });
  world._mesh(new THREE.BoxGeometry(0.22, 0.24, 0.20), dark(world), 0.50, 0, 0, { parent: arm });
  world._mesh(new THREE.SphereGeometry(0.07, 8, 6), glowMat(0xff3050, 2), -3.02, 0, 0, { parent: arm });
  world.scene.add(arm);
  // power feed rerouted out of the skyline sightline: armored deck channel
  // flush on the asphalt plus tight risers on the guardhouse wall and post
  world._mesh(new THREE.BoxGeometry(7.8, 0.06, 0.22), dark(world), 13.1, 3.23, -47.0);
  world._mesh(new THREE.BoxGeometry(7.8, 0.03, 0.10), world.mats.rubber, 13.1, 3.265, -47.0);
  for (const cx of [10.5, 12.3, 14.1, 15.9]) {
    world._mesh(new THREE.BoxGeometry(0.10, 0.09, 0.26), dark(world), cx, 3.245, -47.0);
  }
  world._mesh(new THREE.BoxGeometry(0.18, 0.05, 4.8), dark(world), 17.0, 3.225, -48.0);
  world._mesh(new THREE.CylinderGeometry(0.045, 0.045, 2.75, 8), dark(world), 9.20, 4.58, -47.0);
  world._mesh(new THREE.BoxGeometry(0.14, 0.32, 0.24), dark(world), 9.22, 5.95, -47.0);
  world._mesh(new THREE.CylinderGeometry(0.04, 0.04, 2.75, 8), dark(world), 16.86, 4.58, -47.0);
  // guardhouse interior: desk lamp, ledger binders, wall electrical box
  const hood = world._mesh(new THREE.ConeGeometry(0.22, 0.2, 10, 1, true), glowMat(0xffb066, 1.4), 5, 4.42, -48.3);
  world._mesh(new THREE.CylinderGeometry(0.02, 0.04, 0.36, 6), dark(world), 5, 4.14, -48.3);
  world.atmo.halo(5, 4.3, -48.3, 0xffb066, 1.5, 0.3);
  for (const [bx, bh] of [[4.4, 0.24], [4.62, 0.2], [4.84, 0.26]]) {
    world._mesh(new THREE.BoxGeometry(0.16, bh, 0.3), world._mat({ color: 0x3a2e22, roughness: 0.9 }), bx, 3.96 + bh / 2, -48.5);
  }
  world._mesh(new THREE.BoxGeometry(0.5, 0.7, 0.12), dark(world), 7.5, 4.6, -49.7);
  world._mesh(new THREE.BoxGeometry(0.06, 0.06, 0.04), glowMat(0x35e0e0, 2), 7.5, 4.75, -49.62);
  // Extra 18: the duty log lies flat on the clear right half of the guardhouse
  // desk (top y 3.955), paper up and skewed for a player entering by the
  // south door; the chit, binders and lamp stay west of x 5.02
  world.anchors.note_sluice_log = {
    pos: new THREE.Vector3(5.52, 3.975, -48.26),
    quat: new THREE.Quaternion().setFromEuler(new THREE.Euler(-Math.PI / 2, -0.16, 0, 'YXZ')),
  };
  // bollards tucked flush against the north parapet, cable spools in the SW corner
  const bolGeo = new THREE.CylinderGeometry(0.11, 0.13, 0.85, 8);
  const bol = new THREE.InstancedMesh(bolGeo, dark(world), 8);
  let bi = 0;
  for (const bx of [4, 6.6, 18, 20.6]) {
    for (const bz of [-62.9, -62.5]) {
      d.position.set(bx, 3.62, bz); d.rotation.set(0, 0, 0); d.updateMatrix();
      bol.setMatrixAt(bi++, d.matrix);
    }
  }
  world.scene.add(bol);
  for (const [sx, sz] of [[-2.2, -41], [-1.7, -42.1]]) {
    const sp = world._mesh(new THREE.CylinderGeometry(0.34, 0.34, 0.3, 10), world._mat({ map: world.tex.timber, roughness: 0.9 }), sx, 3.5, sz);
    sp.rotation.x = Math.PI / 2;
  }
  // Extra 12: hooded bulkhead sconces on the guardhouse facades and the north
  // parapet — dark steel housing, top lip, restrained emissive lens, soft
  // halo. Emissive meshes only: zero PointLights, zero colliders, so guard
  // and player navigation in obstacles.js is unaffected.
  const bulkhead = (x, y, z, col, ry) => {
    const g = new THREE.Group();
    g.position.set(x, y, z);
    g.rotation.y = ry;
    const st = dark(world);
    world._mesh(new THREE.BoxGeometry(0.16, 0.34, 0.3), st, 0.08, 0, 0, { parent: g });
    world._mesh(new THREE.BoxGeometry(0.24, 0.05, 0.36), st, 0.1, 0.195, 0, { parent: g });
    world._mesh(new THREE.BoxGeometry(0.035, 0.18, 0.2), glowMat(col, 1.35), 0.155, -0.01, 0, { parent: g });
    world.scene.add(g);
    world.atmo.halo(x + Math.cos(ry) * 0.2, y - 0.01, z - Math.sin(ry) * 0.2, col, 1.1, 0.2);
  };
  // origins sit on the concrete faces (east wall 9.15; west wall 0.80 — wallSegments
  // defaults to 0.4 m thick; parapet inner face -63.50) so housing backs never float
  bulkhead(9.15, 5.35, -48.6, 0xffb066, 0);               // guardhouse east facade, +x
  bulkhead(0.80, 5.45, -48.0, 0xffb066, Math.PI);        // guardhouse west facade, -x
  bulkhead(13.0, 3.92, -63.50, 0x76aee8, -Math.PI / 2);  // north parapet, facing south
  bulkhead(24.5, 3.92, -63.50, 0x76aee8, -Math.PI / 2);
}

export function dressMudflat(world) {
  const f = world.ferry;
  f.updateWorldMatrix(true, false);
  // Extra 20: the stern locker grounds Nadia Rook's "smoke canister in the
  // locker" line and carries the pk_smoke_ferry pickup anchor
  buildFerryLocker(world);
  // stern deck crate grounding the Tally omen clipboard, clear of the
  // gangplank lane, Nadia Rook and Renn's recorder
  const crate = world._mesh(new THREE.BoxGeometry(0.8, 0.7, 0.8),
    world._mat({ map: world.tex.timber, roughness: 0.95 }), -1.55, 1.65, 9.2, { parent: f, cast: true });
  world._proxy(new THREE.BoxGeometry(0.8, 0.7, 0.8), crate);
  const q = f.quaternion.clone().multiply(
    new THREE.Quaternion().setFromEuler(new THREE.Euler(-Math.PI / 2, 0, 0.25)));
  world.anchors.note_tally_omen = {
    pos: new THREE.Vector3(-1.55, 2.02, 9.2).applyMatrix4(f.matrixWorld), quat: q,
  };
  // brow-sign support stanchions + top trim bar riveted to the cabin roof
  const darkSteel = dark(world);
  for (const lx of [-1.8, 0.15, 2.1]) {
    world._mesh(new THREE.BoxGeometry(0.07, 0.56, 0.07), darkSteel, lx, 3.88, -0.38, { parent: f });
  }
  world._mesh(new THREE.BoxGeometry(4.5, 0.08, 0.1), darkSteel, 0.15, 5.12, -0.38, { parent: f });
  // slim navigation mast behind the brow sign, compact marine lantern on top
  world._mesh(new THREE.CylinderGeometry(0.055, 0.08, 3.0, 8), darkSteel, 0, 5.1, -2.6, { parent: f });
  world._mesh(new THREE.BoxGeometry(0.9, 0.05, 0.05), darkSteel, 0, 6.05, -2.6, { parent: f });
  world._mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.08, 10), darkSteel, 0, 6.6, -2.6, { parent: f });
  const lensMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(0xff8a2a).multiplyScalar(1.6) });
  world._mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.15, 10), lensMat, 0, 6.68, -2.6, { parent: f });
  world.atmo.pulse(lensMat, 0xff8a2a, 2.1, 0.7);
  world._mesh(new THREE.ConeGeometry(0.12, 0.14, 10), darkSteel, 0, 6.77, -2.6, { parent: f });
  for (const [bx, bz] of [[0.09, 0], [-0.09, 0], [0, 0.09], [0, -0.09]]) {
    world._mesh(new THREE.BoxGeometry(0.02, 0.24, 0.02), darkSteel, bx, 6.68, -2.6 + bz, { parent: f });
  }
  world.atmo.halo(0, 6.66, -2.6, 0xff8a2a, 0.65, 0.24, f);
  // Saltgate south face: hooded grazing sconces between the ribs, parapet
  // coping and portal cheek uplights (sluice doorway x 10..14 stays clear)
  const scHood = dark(world);
  const scCool = new THREE.MeshBasicMaterial({ color: new THREE.Color(0x6ea4e2).multiplyScalar(1.15) });
  const scWarm = new THREE.MeshBasicMaterial({ color: new THREE.Color(0xffb066).multiplyScalar(1.15) });
  for (const sx of [-2, 6, 18, 26, 34]) {
    for (const sy of [3.6, 11.2]) {
      const warm = sy < 6;
      world._mesh(new THREE.BoxGeometry(0.5, 0.14, 0.24), scHood, sx, sy + 0.12, -34.66);
      world._mesh(new THREE.BoxGeometry(0.4, 0.05, 0.05), warm ? scWarm : scCool, sx, sy + 0.03, -34.54);
      world.atmo.halo(sx, sy, -34.4, warm ? 0xffb066 : 0x6ea4e2, 1.35, 0.2);
    }
  }
  world._mesh(new THREE.BoxGeometry(46, 0.35, 0.6),
    world._mat({ color: 0x39404a, roughness: 0.9, metalness: 0.06 }), 17, 15.85, -34.60);
  for (const ux of [9.3, 14.7]) {
    world._mesh(new THREE.BoxGeometry(0.34, 0.12, 0.3), scHood, ux, 3.26, -34.60);
    world._mesh(new THREE.BoxGeometry(0.24, 0.05, 0.05), scWarm, ux, 3.34, -34.58);
    world.atmo.halo(ux, 3.42, -34.45, 0xffb066, 1.1, 0.16);
  }
  // Extra 22: dressed eastern perimeter seawall, dock pilings, shore cluster
  dressEastShore(world);
}

export function dressPump(world) {
  const d = world._dummy;
  // The starter bank shields a kneeling worker. The two gaps behind it lead
  // back to the service duct and the manual controls at the bulkhead.
  const [x, z, width, depth, height] = westStarters;
  const steelCase = world._mat({ map: world.tex.girder, color: 0x668487, emissive: 0x071216, metalness: 0.44, roughness: 0.7 });
  const edging = world._mat({ color: 0x252b32, metalness: 0.55, roughness: 0.6 });
  const yellow = world._mat({ color: 0xe6a832, emissive: 0x916004, roughness: 0.72 });
  world._collide(world._mesh(new THREE.BoxGeometry(width, height, depth), steelCase, x, 3.2 + height / 2, z));
  world._mesh(new THREE.BoxGeometry(width + 0.05, 0.06, depth + 0.06), yellow, x, 3.2 + height - 0.06, z);
  world._mesh(new THREE.BoxGeometry(width + 0.04, 0.14, depth + 0.04), edging, x, 3.27, z);
  for (let i = 0; i < 4; i++) {
    const cz = z + (i - 1.5) * depth / 4;
    world._mesh(rbox(width + 0.04, 0.87, depth / 4 - 0.07, 0.025, 1), steelCase, x, 3.81, cz);
    world._mesh(new THREE.BoxGeometry(width + 0.1, 0.17, 0.05), edging, x, 3.81, cz + 0.44);
    world._mesh(new THREE.BoxGeometry(width + 0.08, 0.035, 0.28), yellow, x, 4.15, cz);
  }
  addSign(world, 'hazard', 'B-2 WEST', x - width / 2 - 0.05, 3.83, z + 0.57, -Math.PI / 2, 0.72, 0.32);
  addSign(world, 'municipal', 'BREAKER B-2 · SUMP 1 / SUMP 2\nG3 DRIVE (TEMP)', 62, 5.2, -38.55, Math.PI, 3.2, 0.8);
  addSign(world, 'hazard', '⚡ LIVE CHANNEL\nHIGH VOLTAGE', 53, 3.85, -43.45, 0, 1.8, 0.7, { double: true });
  addSign(world, 'hazard', '⚡ LIVE CHANNEL\nHIGH VOLTAGE', 53, 3.85, -58.55, Math.PI, 1.8, 0.7, { double: true });
  addSign(world, 'municipal', 'TURBINE HALL · SECTOR C →', 85.75, 6.25, -51, -Math.PI / 2, 2.8, 0.8);
  addSign(world, 'municipal', 'SERVICE DUCT 03', 85.75, 8.2, -43, -Math.PI / 2, 1.8, 0.6);
  // two-bar industrial guardrails (~0.9 m) on the clean spans only: the west/
  // east wading approaches and the tw_pump tripwire gap stay rail-free
  const segs = [[54.5, 57.8], [59.2, 73.5]];
  const railMat = world._mat({ color: 0x262d36, roughness: 0.56, metalness: 0.62 });
  const posts = [];
  for (const z of [-43.9, -58.1]) {
    for (const [a, b] of segs) {
      world._mesh(new THREE.BoxGeometry(b - a, 0.055, 0.055), railMat, (a + b) / 2, 4.08, z);
      world._mesh(new THREE.BoxGeometry(b - a, 0.04, 0.04), railMat, (a + b) / 2, 3.68, z);
      const n = Math.max(1, Math.round((b - a) / 2.2));
      for (let i = 0; i <= n; i++) posts.push([a + ((b - a) * i) / n, z]);
    }
  }
  const pm = new THREE.InstancedMesh(new THREE.BoxGeometry(0.055, 0.9, 0.055), railMat, posts.length);
  const pb = new THREE.InstancedMesh(new THREE.BoxGeometry(0.13, 0.03, 0.13), railMat, posts.length);
  posts.forEach(([px, pz], i) => {
    d.position.set(px, 3.65, pz); d.rotation.set(0, 0, 0); d.updateMatrix();
    pm.setMatrixAt(i, d.matrix);
    d.position.set(px, 3.215, pz); d.updateMatrix();
    pb.setMatrixAt(i, d.matrix);
  });
  world.scene.add(pm, pb);
  d.scale.set(1, 1, 1); d.rotation.set(0, 0, 0);
  // grounded twin legs under the LIVE CHANNEL hazard signs
  for (const hz of [-43.45, -58.55]) {
    for (const sx of [-0.65, 0.65]) world._mesh(new THREE.BoxGeometry(0.05, 0.3, 0.05), railMat, 53 + sx, 3.35, hz);
  }
  // valve wheels, gauge clusters and risers tying housings to overhead pipes
  for (const px of [56, 70]) {
    const wheel = world._mesh(new THREE.TorusGeometry(0.22, 0.045, 6, 12), world.mats.brass, px, 4.6, -42.9);
    world._mesh(new THREE.CylinderGeometry(0.1, 0.1, 0.1, 10), glowMat(0x9fc4ff, 1.2), px + 0.7, 4.2, -42.85).rotation.x = Math.PI / 2;
    const gz = world._mesh(new THREE.CircleGeometry(0.09, 10), world.mats.glass, px + 0.7, 4.2, -42.79);
    gz.userData.noAO = gz.userData.noShadow = true;
    world._mesh(new THREE.CylinderGeometry(0.12, 0.12, 3.4, 8), steel(world), px + 1.5, 8.3, -41.2);
  }
  // hanger rods tie the upper duct ledges back to the ceiling structure
  for (const [lx, lz] of [[40.5, -43.75], [84.5, -43.75]]) {
    world._mesh(new THREE.CylinderGeometry(0.04, 0.04, 3.4, 6), dark(world), lx, 8.35, lz);
  }
  // sagging power cable with ceramic collars from Breaker B-2 into the channel
  const run = world._mesh(new THREE.CylinderGeometry(0.05, 0.05, 5.2, 6), world.mats.rubber, 62, 3.25, -41.6);
  run.rotation.x = Math.PI / 2;
  const curve = new THREE.QuadraticBezierCurve3(
    new THREE.Vector3(62, 3.25, -44.2), new THREE.Vector3(62, 3.0, -45.8), new THREE.Vector3(62, 1.6, -46.6));
  world.scene.add(new THREE.Mesh(new THREE.TubeGeometry(curve, 8, 0.05, 6), world.mats.rubber));
  for (const [cx, cy, cz] of [[62, 3.25, -40.2], [62, 3.25, -42.2], [62, 2.6, -45.5]]) {
    const collar = world._mesh(new THREE.CylinderGeometry(0.09, 0.09, 0.12, 8),
      world._mat({ color: 0xd8d2c0, roughness: 0.5 }), cx, cy, cz);
    collar.rotation.x = Math.PI / 2;
  }
  // bulkhead light cages: cold blue on the walls, amber over Breaker B-2
  for (const [lx, lz, col] of [[46, -38.6, 0x9fc4ff], [62, -38.6, 0xffb040], [78, -38.6, 0x9fc4ff], [46, -63.4, 0x9fc4ff], [62, -63.4, 0x9fc4ff], [78, -63.4, 0x9fc4ff]]) {
    world._mesh(new THREE.BoxGeometry(0.5, 0.22, 0.12), glowMat(col, 1.5), lx, 5.6, lz);
    world._mesh(new THREE.BoxGeometry(0.6, 0.3, 0.06), dark(world), lx, 5.6, lz + (lz < -50 ? -0.06 : 0.06));
    const pane = world._mesh(new THREE.PlaneGeometry(0.5, 0.22), world.mats.glass, lx, 5.6, lz + (lz < -50 ? 0.075 : -0.075));
    pane.userData.noAO = pane.userData.noShadow = true;
    world.atmo.halo(lx, 5.6, lz, col, 1.3, 0.28);
  }
  // maintenance drums in the unused corners: chamfered rims near, plain far,
  // collision unchanged (the plain 10-segment cylinder proxy)
  for (const [dx, dz] of [[40, -62.5], [84, -62.5]]) {
    const drumLod = drum(0.45, 1.0, world.mats.rust, 22);
    drumLod.position.set(dx, 3.7, dz);
    world.scene.add(drumLod);
    world._proxy(new THREE.CylinderGeometry(0.45, 0.45, 1.0, 10), drumLod);
  }
  // Extra 18: grounded note mounts. The pump warning posts flush on the west
  // bulkhead's inner face (x 38.20), south of the door frame; the channel
  // ledger rests on a steel maintenance box against the east channel wall
  // (inner face x 78.0), clear of the arcs (west of x 75.0) and sluice mouth.
  world.anchors.note_pump_warning = {
    pos: new THREE.Vector3(38.22, 4.55, -49.10),
    quat: new THREE.Quaternion().setFromEuler(new THREE.Euler(0, Math.PI / 2, 0, 'YXZ')),
  };
  world._collide(world._mesh(new THREE.BoxGeometry(0.80, 1.05, 1.10), steel(world), 77.60, 1.525, -46.0));
  world._mesh(new THREE.BoxGeometry(0.84, 0.05, 1.14), dark(world), 77.58, 2.075, -46.0);
  world.anchors.note_pump_ledger = {
    pos: new THREE.Vector3(77.58, 2.12, -46.0),
    quat: new THREE.Quaternion().setFromEuler(new THREE.Euler(-Math.PI / 2, -Math.PI / 2 + 0.12, 0, 'YXZ')),
  };
  // Extra 20: the chalk-marked G3 cable drum beside Vance and Breaker B-2
  buildG3CableDrum(world);
}
export function dressCamp(world) {
  const d = world._dummy;
  addSign(world, 'pilgrim', 'TURBINE HALL · UNITS 01–02', 86.25, 6.3, -51, Math.PI / 2, 3.0, 0.9);
  addSign(world, 'pilgrim', 'THE TALLY RESTS · SPEAK SOFTLY', 110, 7.6, -65.7, 0, 4.6, 1.1, { glow: 0.22 });
  addSign(world, 'municipal', 'GATE-CONTROL HALL · RESTRICTED', 133.75, 6.35, -51, -Math.PI / 2, 2.8, 0.8);
  addSign(world, 'pilgrim', 'CABLE TRENCH → GATE', 127.4, 4.1, -61.2, 0, 1.6, 0.5);
  world._mesh(new THREE.BoxGeometry(0.07, 0.55, 0.07), dark(world), 127.4, 3.49, -61.2);
  // prayer pennants strung with sag between the turbine drums
  const penGeo = new THREE.PlaneGeometry(0.28, 0.36);
  const pen = new THREE.InstancedMesh(penGeo, new THREE.MeshBasicMaterial({ color: 0xffffff, side: THREE.DoubleSide }), 12);
  const bone = new THREE.Color(0xe9e4d6), amber = new THREE.Color(0xffb040);
  for (let i = 0; i < 12; i++) {
    const u = i / 11;
    d.position.set(100 + u * 20, 9.4 - Math.sin(Math.PI * u) * 1.1, -59.5);
    d.rotation.set(0, 0, 0); d.updateMatrix();
    pen.setMatrixAt(i, d.matrix);
    pen.setColorAt(i, i % 2 ? amber : bone);
  }
  pen.instanceColor.needsUpdate = true;
  world.scene.add(pen);
  // salvaged cable garlands flanking the dais
  for (const gx of [99, 121]) {
    const gc = new THREE.QuadraticBezierCurve3(
      new THREE.Vector3(gx, 8.6, -59.5), new THREE.Vector3((gx + 110) / 2, 6.2, -55.5), new THREE.Vector3(111.0, 6.2, -51));
    world.scene.add(new THREE.Mesh(new THREE.TubeGeometry(gc, 10, 0.03, 6), dark(world)));
  }
  // offering ledge in the south-wall bay between piers, grounded on legs
  world._mesh(new THREE.BoxGeometry(5, 0.12, 0.45), steel(world), 107, 3.75, -36.22);
  for (const lx of [105.2, 107, 108.8]) world._mesh(new THREE.BoxGeometry(0.08, 0.5, 0.08), steel(world), lx, 3.45, -36.22);
  const vg = new THREE.SphereGeometry(0.07, 8, 6);
  const vm = glowMat(0xffa040, 2.2);
  const vwax = world._mat({ color: 0xd8d2c0, roughness: 0.6 });
  for (let i = 0; i < 5; i++) {
    world._mesh(new THREE.CylinderGeometry(0.04, 0.05, 0.1, 6), vwax, 105.6 + i * 0.7, 3.86, -36.22);
    world._mesh(vg, vm, 105.6 + i * 0.7, 3.97, -36.22);
  }
  // high bridge-crane beam with hanging chains, clear of every walkway
  world._mesh(new THREE.BoxGeometry(46, 0.5, 0.6), steel(world), 110, 12.4, -51);
  for (const cx of [100, 106, 114, 120]) {
    world._mesh(new THREE.CylinderGeometry(0.03, 0.03, 1.6, 6), dark(world), cx, 11.4, -51);
  }
  // Extra 18: low timber sermon stand at the dais edge grounds Brother Oake's
  // sermon clipboard on a sloped reading desk; one invisible proxy box carries
  // the collision. The torn Tally dispatch posts on the crate shrine's west face.
  const stand = new THREE.Group();
  stand.position.set(108.75, 3.70, -49.85);
  stand.rotation.y = -1.10;
  const standTimber = world._mat({ map: world.tex.timber, roughness: 0.95 });
  world._mesh(new THREE.BoxGeometry(0.48, 0.06, 0.44), standTimber, 0, 0.03, 0, { parent: stand });
  world._mesh(new THREE.BoxGeometry(0.18, 0.06, 0.18), dark(world), 0, 0.09, 0, { parent: stand });
  world._mesh(new THREE.BoxGeometry(0.14, 0.74, 0.14), standTimber, 0, 0.43, 0, { parent: stand });
  const sermonDesk = world._mesh(new THREE.BoxGeometry(0.62, 0.04, 0.68), standTimber, 0, 0.80, 0.02, { parent: stand });
  sermonDesk.rotation.x = 0.42;
  world._mesh(new THREE.BoxGeometry(0.62, 0.045, 0.03), standTimber, 0, 0.03, 0.325, { parent: sermonDesk });
  world.scene.add(stand);
  const standProxy = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.84, 0.48));
  standProxy.position.set(108.75, 4.12, -49.85);
  standProxy.userData.surface = 'timber'; world.colliders.push(standProxy);
  stand.updateWorldMatrix(true, true);
  world.anchors.note_oake_sermon = {
    pos: new THREE.Vector3(0, 0.04, -0.01).applyMatrix4(sermonDesk.matrixWorld),
    quat: sermonDesk.getWorldQuaternion(new THREE.Quaternion())
      .multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(-Math.PI / 2, 0, 0.04))),
  };
  world.anchors.note_tally_fragment = {
    pos: new THREE.Vector3(115.68, 4.60, -44.10),
    quat: new THREE.Quaternion().setFromEuler(new THREE.Euler(0, -Math.PI / 2, 0.04, 'YXZ')),
  };
  // Extra 20: turbine-base hydraulic pumps, taped drawings and brake gauges
  world._campPumps = buildCampTurbinePumps(world);
}

export function dressGate(world) {
  addSign(world, 'shrine', 'SALTGATE BARRIER\nTALLY CORE 01', 163.2, 14.45, -51, -Math.PI / 2, 4.8, 1.45, { hang: 18, accent: 0xe03c92, glow: 0.55, maxFont: 78 });
  buildGateCoverBays(world);
  addSign(world, 'municipal', 'GATE-CONTROL HALL · ARMED SECURITY', 137.3, 7.75, -51, Math.PI / 2, 3.0, 0.7);
  addSign(world, 'municipal', 'OVERWATCH GALLERY · TIDE TELEMETRY', 134.3, 8.4, -45, Math.PI / 2, 2.6, 0.6);
  // low-profile floor cable runs radiating toward the shrine plinth
  for (const [w, dp, x, z] of [[18, 0.14, 147, -60], [0.14, 7.5, 156, -56.2], [0.14, 4.0, 148, -65.6], [0.14, 4.0, 164, -65.6], [8, 0.14, 160, -46]]) {
    world._mesh(new THREE.BoxGeometry(w, 0.03, dp), world.mats.rubber, x, 3.22, z);
  }
  // relay cabinets flush against the north and south walls, server-rack texture
  const rackMat = world._mat({
    map: world.tex.server, emissiveMap: world.tex.serverEm, emissive: 0xffffff,
    emissiveIntensity: 1.2, roughness: 0.6, metalness: 0.4,
  });
  for (const [cx, cz] of [[143.5, -67.6], [148.5, -67.6], [153.5, -67.6], [148.5, -34.4], [153.5, -34.4], [158.5, -34.4]]) {
    const cab = makeLOD(new THREE.Mesh(rbox(1.1, 2.2, 0.6, 0.05, 2), rackMat), new THREE.Mesh(sbox(1.1, 2.2, 0.6), rackMat), 20);
    cab.position.set(cx, 4.3, cz); world.scene.add(cab);
    world._proxy(new THREE.BoxGeometry(1.1, 2.2, 0.6), cab);
    world._mesh(new THREE.BoxGeometry(0.06, 0.06, 0.04), glowMat(0x35e0e0, 2), cx + 0.4, 5.1, cz + (cz < -50 ? 0.32 : -0.32));
  }
  // telemetry consoles along the balcony west wall, >1.8 m of walkway left
  for (const [cz, col] of [[-58, 0x6fa8e8], [-51, 0xffb040], [-44, 0x6fa8e8]]) {
    const con = makeLOD(new THREE.Mesh(rbox(0.5, 0.9, 1.2, 0.04, 2), dark(world)), new THREE.Mesh(sbox(0.5, 0.9, 1.2), dark(world)), 16);
    con.position.set(134.7, 7.15, cz); world.scene.add(con);
    world._proxy(new THREE.BoxGeometry(0.5, 0.9, 1.2), con);
    world._mesh(new THREE.PlaneGeometry(0.9, 0.4), glowMat(col, 1.4), 134.96, 7.35, cz).rotation.y = Math.PI / 2;
    const cs = world._mesh(new THREE.PlaneGeometry(0.9, 0.4), world.mats.glass, 135.03, 7.35, cz);
    cs.rotation.y = Math.PI / 2;
    cs.userData.noAO = cs.userData.noShadow = true;
  }
  // suspended votive lantern cages flanking the shrine symmetrically in Z
  for (const [lx, lz] of [[157.5, -55], [157.5, -47]]) {
    world._mesh(new THREE.CylinderGeometry(0.02, 0.02, 10.4, 6), dark(world), lx, 12.8, lz);
    world._mesh(new THREE.SphereGeometry(0.12, 8, 6), glowMat(0xffa040, 2.2), lx, 7.6, lz);
    world._mesh(new THREE.TorusGeometry(0.18, 0.02, 6, 10), dark(world), lx, 7.6, lz).rotation.x = Math.PI / 2;
    world.atmo.halo(lx, 7.6, lz, 0xffa040, 1.5, 0.3);
  }
  // Extra 15: recessed floor cable trenches + modular grate strips leading
  // down the hall to the shrine plinth and out to the two high arc coils.
  // Non-colliding, ultra-low-profile (tops at 3.232, <= 0.032 above DECK),
  // receiveShadow only; T.grate's repeat is never mutated.
  const d = world._dummy;
  const troughMat = world._mat({ color: 0x0b0e14, roughness: 0.95, metalness: 0.15 });
  const curbMat = world._mat({ color: 0x1e242c, roughness: 0.58, metalness: 0.65 });
  const grateMat = world._mat({ map: world.tex.grate, roughness: 0.72, metalness: 0.65, color: 0x8d9aa8 });
  const tLen = 18.8, tMid = 147.6;
  const im = (geo, mat, n) => { const m = new THREE.InstancedMesh(geo, mat, n); m.receiveShadow = true; world.scene.add(m); return m; };
  const curb = im(new THREE.BoxGeometry(tLen, 0.032, 0.07), curbMat, 4);
  const caps = im(new THREE.BoxGeometry(0.07, 0.032, 0.86), curbMat, 4);
  const bays = im(new THREE.BoxGeometry(2.05, 0.014, 0.72), grateMat, 16);
  const ties = im(new THREE.BoxGeometry(0.14, 0.016, 0.8), curbMat, 14);
  const tBack = im(new THREE.BoxGeometry(0.5, 0.008, 2.14), troughMat, 4);
  const tGrate = im(new THREE.BoxGeometry(0.42, 0.014, 2.0), grateMat, 4);
  const tLip = im(new THREE.BoxGeometry(0.06, 0.032, 2.14), curbMat, 8);
  const lGrate = im(new THREE.BoxGeometry(0.42, 0.014, 6.2), grateMat, 2);
  let ci = 0, pi = 0, bi = 0, ti = 0, xi = 0, gi = 0, li = 0, loi = 0;
  for (const tz of [-52.5, -49.5]) {
    world._mesh(new THREE.BoxGeometry(tLen, 0.008, 0.86), troughMat, tMid, 3.205, tz, { receive: true });
    const cab = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.026, tLen, 6), world.mats.rubber);
    cab.rotation.z = Math.PI / 2; cab.position.set(tMid, 3.204, tz - 0.16); world.scene.add(cab);
    const trc = new THREE.Mesh(new THREE.CylinderGeometry(0.020, 0.020, tLen, 6), curbMat);
    trc.rotation.z = Math.PI / 2; trc.position.set(tMid, 3.204, tz + 0.18); world.scene.add(trc);
    for (const s of [-0.43, 0.43]) {
      d.position.set(tMid, 3.216, tz + s); d.rotation.set(0, 0, 0); d.updateMatrix();
      curb.setMatrixAt(ci++, d.matrix);
    }
    for (const cx of [138.2, 156.95]) {
      d.position.set(cx, 3.216, tz); d.updateMatrix();
      caps.setMatrixAt(pi++, d.matrix);
    }
    for (let k = 0; k < 8; k++) {
      d.position.set(139.4 + k * 2.34, 3.225, tz); d.updateMatrix();
      bays.setMatrixAt(bi++, d.matrix);
    }
    for (let k = 0; k < 7; k++) {
      d.position.set(140.57 + k * 2.34, 3.220, tz); d.updateMatrix();
      ties.setMatrixAt(ti++, d.matrix);
    }
  }
  for (const tx of [141, 146, 151, 156]) {
    d.position.set(tx, 3.205, -51); d.updateMatrix(); tBack.setMatrixAt(xi++, d.matrix);
    d.position.set(tx, 3.225, -51); d.updateMatrix(); tGrate.setMatrixAt(gi++, d.matrix);
    for (const s of [-0.26, 0.26]) {
      d.position.set(tx + s, 3.216, -51); d.updateMatrix(); tLip.setMatrixAt(li++, d.matrix);
    }
  }
  for (const zm of [-56.25, -45.75]) {
    world._mesh(new THREE.BoxGeometry(0.6, 0.008, 6.5), troughMat, 161, 3.205, zm, { receive: true });
    const cab = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.026, 6.5, 6), world.mats.rubber);
    cab.rotation.x = Math.PI / 2; cab.position.set(161, 3.204, zm); world.scene.add(cab);
    d.position.set(161, 3.225, zm); d.updateMatrix(); lGrate.setMatrixAt(loi++, d.matrix);
  }
  // Extra 18: watertight dark-steel reading wedge on the shrine lectern (top
  // y 4.80) grounds the Final Ledger, sloped 12.1 degrees down toward the
  // west hall entrance so it reads from down the hall
  const beta = Math.atan2(0.15, 0.70);
  const wedgeGeo = new THREE.ExtrudeGeometry(new THREE.Shape([
    new THREE.Vector2(-0.35, 0), new THREE.Vector2(0.35, 0),
    new THREE.Vector2(0.35, 0.18), new THREE.Vector2(-0.35, 0.03),
  ]), { depth: 0.56, bevelEnabled: false });
  wedgeGeo.translate(0, 0, -0.28);
  world._mesh(wedgeGeo, dark(world), 160.0, 4.80, -50.0);
  world.anchors.note_final_ledger = {
    pos: new THREE.Vector3(160.0 - 0.02 * Math.sin(beta), 4.905 + 0.02 * Math.cos(beta), -50.0),
    quat: new THREE.Quaternion().setFromEuler(new THREE.Euler(-(Math.PI / 2 - beta), -Math.PI / 2, 0, 'YXZ')),
  };
}
