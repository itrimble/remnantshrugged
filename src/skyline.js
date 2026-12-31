// The burning skyline of Osmere, harbour cranes and the silent Tally
// monolith. Extracted from world.js so the level builder stays under 600 lines.
import * as THREE from 'three';

function seededRandom(seed) {
  let a = seed >>> 0;
  return () => {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Extra 5: wide soft harbour-horizon glow. Smooth alpha falloff to 0 on all
// four edges (no hard rectangle anywhere), sodium amber peaking low near the
// waterline, deep magenta tinting the outer flanks.
function horizonGlowTex() {
  const cv = document.createElement('canvas');
  cv.width = 256; cv.height = 64;
  const ctx = cv.getContext('2d');
  const img = ctx.createImageData(256, 64), d = img.data;
  let i = 0;
  for (let py = 0; py < 64; py++) {
    const vv = py / 63;   // gentle rise from the top, peak hugging the waterline
    const va = vv < 0.88 ? Math.pow(vv / 0.88, 2.2) * 0.9 : Math.max(0, 1 - (vv - 0.88) / 0.12) * 0.9;
    for (let px = 0; px < 256; px++) {
      const uf = Math.max(0, 1 - Math.abs(px / 255 - 0.5) / 0.5);
      const a = va * uf * uf * (3 - 2 * uf);
      d[i++] = Math.round(200 * uf + 110 * (1 - uf));
      d[i++] = Math.round(100 * uf + 34 * (1 - uf));
      d[i++] = Math.round(34 * uf + 72 * (1 - uf));
      d[i++] = Math.round(255 * a);
    }
  }
  ctx.putImageData(img, 0, 0);
  const tx = new THREE.CanvasTexture(cv);
  tx.colorSpace = THREE.SRGBColorSpace;
  tx.wrapS = tx.wrapT = THREE.ClampToEdgeWrapping;
  return tx;
}

export function buildSkyline(world) {
  const rnd = seededRandom(4242);
  const mats = [
    world._mat({ map: world.tex.winA, emissiveMap: world.tex.winAEm, emissive: 0xffffff, emissiveIntensity: 2.2, roughness: 0.9, metalness: 0.2 }),
    world._mat({ map: world.tex.winB, emissiveMap: world.tex.winBEm, emissive: 0xffffff, emissiveIntensity: 2.2, roughness: 0.9, metalness: 0.2 }),
    world._mat({ map: world.tex.winC, emissiveMap: world.tex.winCEm, emissive: 0xffffff, emissiveIntensity: 2.2, roughness: 0.9, metalness: 0.2 }),
  ];
  const dark = world._mat({ color: 0x11141a, roughness: 0.9, metalness: 0.3 });
  // G2/Extra 5: one unit box instanced per material; the per-instance matrix
  // carries size, yaw and placement. 3 tower batches + ONE dark batch for
  // rooftop caps, spires and cranes keep Layer-0 draws at 7.
  const unit = new THREE.BoxGeometry(1, 1, 1);
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion();
  const e = new THREE.Euler(), v = new THREE.Vector3(), sc = new THREE.Vector3();
  const put = (im, k, x, y, z, sx, sy, sz, ry, rz) => {
    e.set(0, ry, rz); q.setFromEuler(e); v.set(x, y, z); sc.set(sx, sy, sz);
    im.setMatrixAt(k, m4.compose(v, q, sc));
  };
  // causeway (12, -42) -> monolith (38, -152) sightline: a full-depth
  // exclusion corridor so no near tower can block the Tally.
  const sightX = (z) => 12 + 26 * (-42 - z) / 110;
  // Extra 12: cranes are placed first so tower sampling can exclude their
  // footprints and sightlines. The old [-6, -108] crane hid its mast behind a
  // skyscraper while its 22 m boom jutted out of the tower's side into empty
  // sky like a broken floating bar; every crane now sits in an open
  // waterfront pocket with a readable silhouette.
  const CRANES = [
    { cx: -62, cz: -100, dir: 1, bi: 0, mudflat: true },
    { cx: 13.5, cz: -102, dir: -1, bi: 1, mudflat: false },
    { cx: 88, cz: -100, dir: -1, bi: 2, mudflat: false },
  ];
  const craneBlocked = (x, z, w, d) => {
    for (const c of CRANES) {
      const midX = c.cx + c.dir * 4.1, halfW = 10.2;
      if (Math.abs(x - midX) < halfW + w * 0.5 + 3.5 && Math.abs(z - c.cz) < 12 + d * 0.5) return true;
      const sc = (-42 - z) / (-42 - c.cz);
      if (Math.abs(x - (12 + (midX - 12) * sc)) < halfW * sc + w * 0.5 + 3.5) return true;
      if (c.mudflat) {
        const ms = (16 - z) / (16 - c.cz);
        if (Math.abs(x - (2 + (midX - 2) * ms)) < halfW * ms + w * 0.5 + 3.5) return true;
      }
    }
    return false;
  };
  const buckets = [[], [], []];
  const darkParts = [];
  let placed = 0, guard = 0;
  while (placed < 40 && guard++ < 400) {
    const x = -128 + rnd() * 270;
    const z = -106 - rnd() * 56;
    const w = 6 + rnd() * 7, d = 6 + rnd() * 6;
    const h = 20 + rnd() * 26 + (z < -128 ? rnd() * 18 : 0);
    if (Math.abs(x - sightX(z)) < 17 + w * 0.5) continue;
    if (craneBlocked(x, z, w, d)) continue;
    const ry = (rnd() - 0.5) * 0.3;
    buckets[placed % 3].push([w, h, d, x, h / 2 - 0.8, z, ry]);
    placed++;
    const caps = rnd() < 0.75 ? (rnd() < 0.4 ? 2 : 1) : 0;
    for (let k = 0; k < caps; k++) {   // stepped dark rooftop mechanical caps
      const f = 0.45 + rnd() * 0.33, chh = 1.8 + rnd() * 3.7;
      darkParts.push([x, h - 0.8 + chh / 2, z, w * f, chh, d * f, ry, 0]);
    }
    if (h > 34 && rnd() < 0.4) {       // slender spire on taller towers
      const sh = 5 + rnd() * 9, sw = 0.24 + rnd() * 0.14;
      darkParts.push([x, h - 0.8 + sh / 2, z, sw, sh, sw, ry, 0]);
    }
  }
  buckets.forEach((list, mi) => {
    if (!list.length) return;
    const im = new THREE.InstancedMesh(unit, mats[mi], list.length);
    list.forEach(([w, h, d, x, y, z, ry], k) => put(im, k, x, y, z, w, h, d, ry, 0));
    world.scene.add(im);
  });
  // Extra 12: readable dockside portal-crane silhouettes — splayed legs over
  // an open portal arch, pedestal, machinery cab with operator nose, apex
  // A-frame, counter-jib and weight, angled luffing boom with stay cables,
  // pulsing tip beacon. Still ONE dark instanced batch: zero new draw calls.
  const pushBar = (x0, y0, x1, y1, z, thick, depth) => {
    darkParts.push([(x0 + x1) / 2, (y0 + y1) / 2, z,
      Math.hypot(x1 - x0, y1 - y0), thick, depth, 0, Math.atan2(y1 - y0, x1 - x0)]);
  };
  for (const c of CRANES) {
    const { cx, cz, dir, bi } = c;
    pushBar(cx - 2.6, -0.8, cx - 1.1, 7.4, cz, 0.85, 1.0);   // splayed portal legs
    pushBar(cx + 2.6, -0.8, cx + 1.1, 7.4, cz, 0.85, 1.0);
    darkParts.push([cx, 7.3, cz, 3.6, 0.9, 1.8, 0, 0]);       // portal crossbeam
    darkParts.push([cx, 11.75, cz, 1.3, 8.2, 1.3, 0, 0]);     // pedestal column
    darkParts.push([cx - dir * 0.4, 17.4, cz, 3.6, 3.2, 2.2, 0, 0]);  // machinery cab
    darkParts.push([cx + dir * 1.4, 16.9, cz, 1.3, 1.8, 1.8, 0, 0]);  // operator nose
    darkParts.push([cx - dir * 0.3, 21.1, cz, 0.9, 4.2, 1.1, 0, 0]);  // apex A-frame
    darkParts.push([cx - dir * 3.4, 18.2, cz, 4.8, 0.65, 0.9, 0, 0]); // counter-jib
    darkParts.push([cx - dir * 5.3, 17.5, cz, 1.6, 1.8, 1.6, 0, 0]);  // counterweight
    const px = cx + dir * 1.4, py = 17.6;                      // boom pivot
    const tipX = px + dir * 14.5 * Math.cos(0.48), tipY = py + 14.5 * Math.sin(0.48);
    pushBar(px, py, tipX, tipY, cz, 0.72, 0.72);               // angled luffing boom
    pushBar(cx - dir * 0.3, 23.0, px + (tipX - px) * 0.78, py + (tipY - py) * 0.78, cz, 0.24, 0.24);
    pushBar(cx - dir * 0.3, 23.0, cx - dir * 5.3, 18.5, cz, 0.22, 0.22);
    world.atmo.beacon(null, tipX, tipY + 0.45, cz, bi % 2 ? 0xe03c92 : 0xffa040, 1.5 + bi * 0.5);
  }
  const dim = new THREE.InstancedMesh(unit, dark, darkParts.length);
  darkParts.forEach(([x, y, z, sx, sy, sz, ry, rz], k) => put(dim, k, x, y, z, sx, sy, sz, ry, rz));
  world.scene.add(dim);
  // the Tally: dark, silent, enormous — own open corridor, crown above all.
  // Stepped setbacks keep the top silhouette inside the viewport from both
  // Mudflat and Causeway; the seam is a narrow architectural slit, not a
  // bloom-triggering cyan bar.
  const monoMat = world._mat({ color: 0x04050a, roughness: 0.35, metalness: 0.9 });
  const mono = world._mesh(new THREE.BoxGeometry(12.6, 58, 7.6), monoMat, 40, 28.5, -160);
  mono.rotation.y = -0.12;
  mono.userData.noShadow = true;
  for (const [tw, th, td, ty] of [[9.6, 6.5, 6.2, 32.25], [6.4, 4.0, 4.8, 37.5]]) {
    const tier = world._mesh(new THREE.BoxGeometry(tw, th, td), monoMat, 0, ty, 0, { parent: mono });
    tier.userData.noShadow = true;
  }
  // faint vertical accent slit on the south face, parented so the rotation
  // matches exactly; stops below the stepped crown instead of slicing sky
  const seam = new THREE.Mesh(new THREE.BoxGeometry(0.18, 44, 0.10),
    new THREE.MeshBasicMaterial({ color: 0x162638 }));
  seam.position.set(0, -1.0, 3.83);
  seam.userData.noShadow = true;
  mono.add(seam);
  world.atmo.pulse(seam.material, 0x1c3148, 0.5, 0.8);
  // wide soft warm horizon glow behind towers and monolith, zero hard edges
  const band = new THREE.Mesh(new THREE.PlaneGeometry(340, 56),
    new THREE.MeshBasicMaterial({ map: horizonGlowTex(), transparent: true, opacity: 0.62, depthWrite: false, fog: false, blending: THREE.AdditiveBlending }));
  band.position.set(14, 24, -168);
  band.userData.noAO = true;
  world.scene.add(band);
}
