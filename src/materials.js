// materials.js — G3: PBR material families for Saltgate. Every tiling surface gains a
// seamless normal map, a roughness map carrying the family's real range, and (for
// painted steel and rust) a metalness map; large architectural surfaces also get a
// world-space macro breakup so 4 m tiles never read as tiles across 40 m floors.
// Nothing here allocates at runtime: all maps are drawn once at boot, and again only
// when Texture Memory changes (they ride the same _regen/_pairs machinery).
import * as THREE from 'three';

// ---------- canvas + noise helpers ----------
function makeCtx(size) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  return [c, c.getContext('2d', { willReadFrequently: true })];
}

function hash2(x, y, s) {
  let h = (x * 374761393 + y * 668265263 + s * 1274126177) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967295;
}

// Seamless value noise: lattice coords wrap at (px, py), so every map tiles.
function vnoise(x, y, s, px, py) {
  const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi;
  const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
  const wx = (n) => ((n % px) + px) % px, wy = (n) => ((n % py) + py) % py;
  const a = hash2(wx(xi), wy(yi), s), b = hash2(wx(xi + 1), wy(yi), s);
  const c = hash2(wx(xi), wy(yi + 1), s), d = hash2(wx(xi + 1), wy(yi + 1), s);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}

function fbm(x, y, s, px, py, oct = 3) {
  let v = 0, amp = 0.5, f = 1, tot = 0;
  for (let i = 0; i < oct; i++) { v += amp * vnoise(x * f, y * f, s + i * 131, px * f, py * f); tot += amp; amp *= 0.5; f *= 2; }
  return v / tot;
}

const gray = (v) => { const g = Math.max(0, Math.min(255, Math.round(v * 255))); return [g, g, g]; };
const smooth = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

function noiseCanvas(size, fn) {
  const [c, ctx] = makeCtx(size);
  const img = ctx.createImageData(size, size), d = img.data;
  let i = 0;
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const o = fn(x / size, y / size);
    d[i++] = o[0]; d[i++] = o[1]; d[i++] = o[2]; d[i++] = o.length > 3 ? o[3] : 255;
  }
  ctx.putImageData(img, 0, 0);
  return c;
}

// Height (luminance) -> seamless tangent-space normal map, wrapped sampling.
export function heightToNormalCanvas(src, strength = 1, outSize = src.width) {
  const sw = src.width, sh = src.height;
  const d = src.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, sw, sh).data;
  // A two-pixel wrap covers the slope and its 3x3 blur. Keep the original
  // summation order and precision, but calculate each luminance just once.
  const stride = sw + 4, l = new Float64Array(stride * (sh + 4));
  for (let y = 0; y < sh + 4; y++) {
    const start = ((y + 2 * sh - 2) % sh) * sw;
    for (let x = 0; x < stride; x++) {
      const i = (start + (x + 2 * sw - 2) % sw) * 4;
      l[y * stride + x] = (d[i] * 0.2126 + d[i + 1] * 0.7152 + d[i + 2] * 0.0722) / 255;
    }
  }
  const h = i => (l[i-stride-1] + l[i-stride] + l[i-stride+1] + l[i-1] + l[i] + l[i+1]
    + l[i+stride-1] + l[i+stride] + l[i+stride+1]) / 9;
  return noiseCanvas(outSize, (u, v) => {
    const x = (u * sw) | 0, y = (v * sh) | 0;
    const i = (y + 2) * stride + x + 2;
    const nx = -(h(i + 1) - h(i - 1)) * strength * 2.2;
    const ny = -(h(i + stride) - h(i - stride)) * strength * 2.2;
    const inv = 1 / Math.hypot(nx, ny, 1);
    return [(nx * inv * 0.5 + 0.5) * 255, (ny * inv * 0.5 + 0.5) * 255, (inv * 0.5 + 0.5) * 255];
  });
}

// ---------- family painters ----------
// Shared wear field for painted steel. Wear lives on the tile border — the panel
// seams — and on scratch lines, never as blobs mid-face.
const wear = (u, v) => fbm(u * 5, v * 5, 91, 5, 5, 3);
const scratch = (u, v) => { const s = vnoise(u * 4, v * 48, 17, 4, 48); return s > 0.86 ? (s - 0.86) / 0.14 : 0; };
const edgeBand = (u, v) => {
  const e = Math.min(Math.min(u, 1 - u), Math.min(v, 1 - v));
  return Math.max(0, 1 - e / 0.05);
};

// Concrete roughness: fine organic grain plus a smooth damp ramp — no hard
// step, so walls and ceilings never show repeating C-shaped blobs. The
// large-scale wet/dry sheen is the macro breakup's job (world-space, never
// repeats per tile).
const concrete = (s, base, damp, seed, fg, fd) => noiseCanvas(s, (u, v) => {
  const n = fbm(u * fg, v * fg, seed, fg, fg, 3);
  let r = base + (n - 0.5) * 0.12;
  const w = fbm(u * fd, v * fd, seed + 48, fd, fd, 2);
  return gray(r + (damp - r) * smooth(0.52, 0.88, w));
});

const PAINTERS = {
  // painted steel: satin 0.40-0.58, deep scratches down to ~0.24
  sheetRough: (s) => noiseCanvas(s, (u, v) => {
    const brush = vnoise(u * 96, v * 6, 5, 96, 6) * 0.08;
    let r = 0.44 + brush + (wear(u, v) - 0.5) * 0.12;
    const sc = scratch(u, v), eb = edgeBand(u, v);
    r -= 0.2 * sc * sc;                          // smooth scratch ramp, no speckle
    r -= 0.14 * eb * eb;                         // seams worn bright by handling
    return gray(r);
  }),
  sheetMetal: (s) => noiseCanvas(s, (u, v) => {
    const eb = edgeBand(u, v), sc = scratch(u, v);
    const bare = Math.min(1, eb * eb * 1.2 + sc * sc * 2.0);
    return gray(0.30 + (wear(u, v) - 0.5) * 0.10 + bare * 0.60);
  }),
  // rust: matte iron oxide, flaking dark-steel pockets go metallic
  hullMetal: (s) => noiseCanvas(s, (u, v) => gray(0.15 + smooth(0.50, 0.78, fbm(u * 6, v * 6, 43, 6, 6, 3)) * 0.65)),
  panelRough: (s) => concrete(s, 0.88, 0.70, 29, 4, 6),
  floorRough: (s) => concrete(s, 0.85, 0.48, 211, 4, 3),
  ceilRough: (s) => concrete(s, 0.90, 0.74, 401, 4, 6),
  timberRough: (s) => noiseCanvas(s, (u, v) => gray(0.88 + (vnoise(u * 4, v * 48, 13, 4, 48) - 0.5) * 0.10
    + (fbm(u * 8, v * 8, 3, 8, 8) - 0.5) * 0.06)),
  canvasRough: (s) => noiseCanvas(s, (u, v) => gray(0.92 + Math.sin(u * Math.PI * 64) * Math.sin(v * Math.PI * 64) * 0.03
    + (fbm(u * 6, v * 6, 23, 6, 6) - 0.5) * 0.06)),
  grateRough: (s) => noiseCanvas(s, (u, v) => gray(0.55 + (wear(u, v) - 0.5) * 0.16)),
  chevronRough: (s) => noiseCanvas(s, (u, v) => gray(0.60 + (wear(u, v) - 0.5) * 0.14)),
  // brass: burnished 0.20-0.44, crevice patina 0.58
  brassRough: (s) => noiseCanvas(s, (u, v) => {
    const n = fbm(u * 7, v * 7, 57, 7, 7, 3);
    return gray(0.24 + n * 0.20 + smooth(0.60, 0.85, n) * 0.14);
  }),
  brassN: (s) => {
    const [c, ctx] = makeCtx(s);
    ctx.fillStyle = '#808080'; ctx.fillRect(0, 0, s, s);
    for (let i = 0; i < s * 3; i++) {
      const y = hash2(i, 7, 3) * s, x = hash2(i, 13, 5) * s, len = 4 + hash2(i, 29, 9) * s * 0.4;
      const v = 118 + ((hash2(i, 31, 11) * 40) | 0);
      ctx.strokeStyle = 'rgb(' + v + ',' + v + ',' + v + ')';
      ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + len, y + (hash2(i, 37, 13) - 0.5) * 2); ctx.stroke();
    }
    return heightToNormalCanvas(c, 0.5);
  },
  // glass: near-clear, grime and condensation patches
  glassRough: (s) => noiseCanvas(s, (u, v) => {
    const grime = fbm(u * 4, v * 4, 67, 4, 4, 3);
    return gray(0.07 + grime * 0.07 + smooth(0.55, 0.85, grime) * 0.16);
  }),
  glassN: (s) => noiseCanvas(s, (u, v) => {
    const n = fbm(u * 9, v * 9, 83, 9, 9, 2), e = 0.02;
    const nx = -(fbm((u + e) * 9, v * 9, 83, 9, 9, 2) - n) * 6;
    const ny = -(fbm(u * 9, (v + e) * 9, 83, 9, 9, 2) - n) * 6;
    const inv = 1 / Math.hypot(nx, ny, 1);
    return [(nx * inv * 0.5 + 0.5) * 255, (ny * inv * 0.5 + 0.5) * 255, (inv * 0.5 + 0.5) * 255];
  }),
  // rubber: ribbed + stippled
  rubberRough: (s) => noiseCanvas(s, (u, v) => gray(0.58 + Math.abs(Math.sin(v * Math.PI * 20)) * 0.08
    + (fbm(u * 12, v * 12, 71, 12, 12, 2) - 0.5) * 0.12)),
  rubberN: (s) => noiseCanvas(s, (u, v) => {
    const nx = (fbm(u * 24, v * 24, 19, 24, 24, 1) - 0.5) * 0.8;
    const ny = Math.sin(v * Math.PI * 20) * 0.5;
    const inv = 1 / Math.hypot(nx, ny, 1);
    return [(nx * inv * 0.5 + 0.5) * 255, (ny * inv * 0.5 + 0.5) * 255, (inv * 0.5 + 0.5) * 255];
  }),
  // puddle alpha: organic blobs, soft edges, quad border always clear
  puddleA: (s) => noiseCanvas(s, (u, v) => {
    const edge = 1 - Math.min(1, Math.hypot(u - 0.5, v - 0.5) * 2.1);
    const n = fbm(u * 3, v * 3, 101, 3, 3, 4);
    return gray(Math.max(0, Math.min(1, (n - 0.42) * 3.2)) * edge * edge);
  }),
  // puddle surface: low-frequency ripple normals so reflections shiver, not boil
  puddleN: (s) => {
    const h = (u, v) => fbm(u * 4, v * 4, 137, 4, 4, 3);
    return noiseCanvas(s, (u, v) => {
      const e = 0.02, n0 = h(u, v);
      const nx = -(h(u + e, v) - n0) * 3.2;
      const ny = -(h(u, v + e) - n0) * 3.2;
      const inv = 1 / Math.hypot(nx, ny, 1);
      return [(nx * inv * 0.5 + 0.5) * 255, (ny * inv * 0.5 + 0.5) * 255, (inv * 0.5 + 0.5) * 255];
    });
  },
  // Extra 28: seamless water ripple normals. Wrapping fbm plus integer-cycle
  // directional wave harmonics (u*k1 + v*k2) tile perfectly; central finite
  // differences at a fixed UV step (e = 0.015) keep normal strength identical
  // across the 128 px and 256 px Texture Memory tiers.
  rippleN: (s) => {
    const h = (u, v) => fbm(u * 6, v * 6, 211, 6, 6, 3) * 0.62
      + Math.sin((u * 3 + v) * Math.PI * 2) * 0.16
      + Math.sin((v * 2 - u) * Math.PI * 2 + 1.7) * 0.12
      + vnoise(u * 14, v * 14, 307, 14, 14) * 0.10;
    const e = 0.015;
    return noiseCanvas(s, (u, v) => {
      const nx = -(h(u + e, v) - h(u - e, v)) * 2.6;
      const ny = -(h(u, v + e) - h(u, v - e)) * 2.6;
      const inv = 1 / Math.hypot(nx, ny, 1);
      return [(nx * inv * 0.5 + 0.5) * 255, (ny * inv * 0.5 + 0.5) * 255, (inv * 0.5 + 0.5) * 255];
    });
  },
  // stain alpha: vertical drips, strong at the top, fading down
  stainA: (s) => noiseCanvas(s, (u, v) => {
    const drip = vnoise(u * 22, v * 3, 113, 22, 3);
    const wide = fbm(u * 5, v * 5, 127, 5, 5, 2);
    const fade = Math.max(0, 1 - v * 1.25);
    return gray(Math.max(0, Math.min(1, (drip * 0.7 + wide * 0.5 - 0.42) * 2.4)) * fade);
  }),
};

// Extra 8: seamless painted structural-steel girder albedo — 2x2 welded plate
// panels, crisp dark seam grooves with a 1 px bevel highlight, seam bolt heads,
// gentle per-plate tonal shift, soft grime streaks and fine speckle. Zero
// corrugation: the old sheet tex's high-contrast ribs read as zebra stripes on
// long ceiling ribs, vault beams, pilasters and turbine drums.
export function girderCanvas(size = 256) {
  return noiseCanvas(size, (u, v) => {
    let r = 74, g = 83, b = 94;                       // #4a535e blue-slate base
    const shift = (hash2(u < 0.5 ? 0 : 1, v < 0.5 ? 0 : 1, 61) - 0.5) * 9;
    r += shift; g += shift; b += shift;
    const grime = (fbm(u * 3, v * 6, 71, 3, 6, 2) - 0.5) * 7;
    const spec = (vnoise(u * 48, v * 48, 7, 48, 48) - 0.5) * 4;
    r += grime + spec; g += grime + spec; b += grime + spec;
    const seam = (x) => Math.min(Math.min(x, 1 - x) * size, Math.abs(x - 0.5) * size);
    const su = seam(u), sv = seam(v);
    if (su < 1.6) { const k = 1 - su / 1.6; r *= 1 - 0.42 * k; g *= 1 - 0.42 * k; b *= 1 - 0.42 * k; }
    else if (su < 3.0) { const k = 1 - (su - 1.6) / 1.4; r += 12 * k; g += 12 * k; b += 12 * k; }
    if (sv < 1.6) { const k = 1 - sv / 1.6; r *= 1 - 0.42 * k; g *= 1 - 0.42 * k; b *= 1 - 0.42 * k; }
    else if (sv < 3.0) { const k = 1 - (sv - 1.6) / 1.4; r += 12 * k; g += 12 * k; b += 12 * k; }
    // bolt heads hugging the seams, every size/8 along each plate edge
    const rowV = Math.abs(((v * 8) % 1) - 0.5) * (size / 8);
    const rowU = Math.abs(((u * 8) % 1) - 0.5) * (size / 8);
    if (su < 2.4 && rowV < 2.4) { const dd = Math.hypot(su, rowV); if (dd < 1.5) { r += 16; g += 16; b += 16; } else if (dd < 2.4) { r -= 10; g -= 10; b -= 10; } }
    if (sv < 2.4 && rowU < 2.4) { const dd = Math.hypot(sv, rowU); if (dd < 1.5) { r += 16; g += 16; b += 16; } else if (dd < 2.4) { r -= 10; g -= 10; b -= 10; } }
    return [r, g, b];
  });
}

// Extra 8: opaque warm radial lantern-bounce RGB map for tent emissiveMap.
// Woven canvas lines, no alpha — a clamped RGB ramp, never a transparent
// cutoff edge. Extra 13 R2: the old [0,255,207,134] peak at *1.7 falloff
// stamped a bright oval hotspot on the liners; the peak is dialed to a soft
// amber and spread over radius ~1.15 into warm rust edges so liners glow evenly.
export function tentGlowCanvas(size = 128) {
  const STOPS = [[0, 175, 115, 58], [0.45, 120, 70, 30], [0.78, 62, 32, 12],
    [1, 40, 20, 8]];
  return noiseCanvas(size, (u, v) => {
    const t = Math.min(1, Math.hypot(u - 0.5, v - 0.5) * 1.15);
    let i = 0;
    while (i < STOPS.length - 2 && t > STOPS[i + 1][0]) i++;
    const a = STOPS[i], b = STOPS[i + 1];
    const k = smooth(a[0], b[0], t);
    const r = a[1] + (b[1] - a[1]) * k, g = a[2] + (b[2] - a[2]) * k, bl = a[3] + (b[3] - a[3]) * k;
    const weave = Math.sin(u * Math.PI * 32) * Math.sin(v * Math.PI * 32) * 6;
    return [r + weave, g + weave, bl + weave];
  });
}

// Extra 15: vertical night-harbour horizon gradient for the Gate-Control Hall
// slit windows. Canvas y = 0 maps to the slit top (y 12.5) and y = h to the
// bottom (5.5); the visible aperture y 6..12 spans ~7%..93% of the height.
export function slitSkyCanvas(w = 64, h = 256) {
  const cv = document.createElement('canvas');
  cv.width = w; cv.height = h;
  const ctx = cv.getContext('2d');
  const g = ctx.createLinearGradient(0, 0, 0, h);
  g.addColorStop(0.00, '#0d1528');
  g.addColorStop(0.42, '#18243f');
  g.addColorStop(0.58, '#2b243c');
  g.addColorStop(0.70, '#b86c28');
  g.addColorStop(0.78, '#6e3818');
  g.addColorStop(0.86, '#221922');
  g.addColorStop(1.00, '#0f1420');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);
  // subtle horizontal haze bands so it reads as an exterior night vista
  ctx.globalAlpha = 0.10;
  ctx.fillStyle = '#1a2438';
  ctx.fillRect(0, 0.30 * h, w, 2);
  ctx.fillRect(0, 0.36 * h, w, 1.5);
  ctx.fillStyle = '#3a2c3c';
  ctx.fillRect(0, 0.52 * h, w, 2);
  ctx.fillRect(0, 0.82 * h, w, 3);
  ctx.globalAlpha = 1;
  return cv;
}

// Extra 9: procedural framed-CRT screen canvas — dark phosphor glass with a
// radial tube glow, crisp monospace Saltgate/Tally status lines (never door
// codes), scanlines and a faint diagonal glass sheen.
export function crtScreenCanvas(nodeId, w = 512, h = 384) {
  const LINES = {
    term_causeway: ['SALTGATE // POST 07', 'TALLY LINK: SILENT 23:52', 'LOW WATER: 02:10',
      'CAM-01 / SL: ONLINE', 'GATES 1,2,4: MANUAL SHUT'],
    term_pump: ['SALTGATE // PUMP GALLERY', 'CHANNEL: LIVE HV', 'BREAKER B-2: CLOSED',
      'TEMP FEED: SEE WIRING PLATE', 'WORK ORDER: 3816'],
    term_camp: ['SALTGATE // TURBINE HALL', 'DRUMS 01-02: AT REST', 'HYD BRAKE: HOLDING',
      'OCCUPANCY: 43 (DRAFT: 0)', 'GATE BLAST: SEALED'],
    term_gate: ['SALTGATE // TALLY CORE', 'TALLY STATE: SUSPENDED', 'GATE THREE: CLOCK 02:10',
      'LICENCE: 4471 OPEN', 'SECURITY: ARMED'],
  };
  const lines = LINES[nodeId] || LINES.term_causeway;
  const [c, ctx] = makeCtx(w, h);
  const g = ctx.createRadialGradient(w / 2, h / 2, 10, w / 2, h / 2, w * 0.7);
  g.addColorStop(0, '#0c222a'); g.addColorStop(1, '#040b0e');
  ctx.fillStyle = '#061116'; ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
  ctx.strokeStyle = '#123a44'; ctx.lineWidth = 3; ctx.strokeRect(6, 6, w - 12, h - 12);
  ctx.fillStyle = '#0e2c36'; ctx.fillRect(14, 14, w - 28, 34);
  ctx.fillStyle = '#5ef0e0'; ctx.font = 'bold 22px "Courier New", monospace';
  ctx.fillText(lines[0], 24, 39);
  const cols = ['#5ef0e0', '#d8eef0', '#ffb054', '#5ef0e0', '#ff78b8'];
  ctx.font = 'bold 20px "Courier New", monospace';
  for (let i = 1; i < lines.length; i++) {
    ctx.fillStyle = cols[i % cols.length];
    ctx.fillText(lines[i], 24, 88 + (i - 1) * 42);
  }
  ctx.fillStyle = '#d8eef0';
  ctx.fillText(nodeId === 'term_gate' ? '> LAST ENTRY READY _' : '> AUTH REQ [CODE/SYS] _', 24, h - 26);
  ctx.fillStyle = 'rgba(0,0,0,0.32)';
  for (let y = 0; y < h; y += 4) ctx.fillRect(0, y, w, 2);
  const sh = ctx.createLinearGradient(0, 0, w, h);
  sh.addColorStop(0.42, 'rgba(255,255,255,0)'); sh.addColorStop(0.5, 'rgba(255,255,255,0.05)');
  sh.addColorStop(0.58, 'rgba(255,255,255,0)');
  ctx.fillStyle = sh; ctx.fillRect(0, 0, w, h);
  return c;
}

// Normal maps derived from each family's existing albedo canvas.
const NORMALS = [
  ['mud', 'N', 0.5], ['seawall', 'N', 0.6], ['hull', 'N', 1.5], ['sheet', 'N', 0.45],
  ['timber', 'N', 0.9], ['asphalt', 'N', 0.35], ['panel', 'N', 0.5], ['floor', 'N', 1.0],
  ['ceil', 'N', 0.8], ['canvas', 'N', 0.7], ['grate', 'N', 1.1], ['chevron', 'N', 0.6],
  ['girder', 'N', 0.55],
];

const STANDALONE = ['hullMetal', 'panelRough', 'floorRough', 'ceilRough',
  'timberRough', 'canvasRough', 'grateRough', 'chevronRough', 'brassRough', 'brassN',
  'glassRough', 'glassN', 'rubberRough', 'rubberN', 'puddleA', 'puddleN', 'stainA'];
// roughness/metalness maps inherit the albedo's repeat and anisotropy
const ALBEDO_OF = { sheetRough: 'sheet', hullMetal: 'hull', panelRough: 'panel', floorRough: 'floor',
  ceilRough: 'ceil', timberRough: 'timber', canvasRough: 'canvas', grateRough: 'grate', chevronRough: 'chevron' };

// Register every derived map with the texture-memory machinery so a Settings change
// redraws albedo, roughness, metalness and normals together. sheetRough and
// sheetMetal share one generator call through the pairs list.
export function attachPBR(T, regen, pairs) {
  // Albedo generators already registered with the resize machinery are the only
  // source of truth for redrawing a derived map at a new size.
  const plain = (f) => { while (f.plain) f = f.plain; return f; };    // without the scanned wear
  const alb = (key, s) => {
    for (const [t, redraw] of regen) if (t === T[key]) { const o = plain(redraw)(s); return Array.isArray(o) ? o[0] : o; }
    for (const [a, b, gen] of pairs) if (a === T[key]) { const o = plain(gen)(s); return Array.isArray(o) ? o[0] : o; }
    for (const [a, b, gen] of pairs) if (b === T[key]) { const o = plain(gen)(s); return Array.isArray(o) ? o[0] : o; }
    return null;
  };
  // Detail maps are low-frequency: they never exceed 256, so a texture-memory
  // change below or above the cap never redraws them. __rsCap is the ceiling,
  // __rs stays the true drawn size; setResolution compares against min(size, cap).
  const CAP = 256;
  const regCap = (t, draw) => { t.__rsCap = CAP; regen.push([t, draw]); };
  const mk = (canvas, base) => {
    const t = new THREE.CanvasTexture(canvas);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    if (base) { t.repeat.copy(base.repeat); t.anisotropy = base.anisotropy; } else t.anisotropy = 4;
    return t;
  };
  for (const [key, suf, strength] of NORMALS) {
    const base = T[key];
    if (!base) continue;
    const nSize = Math.min(base.image.width, CAP);
    const t = mk(heightToNormalCanvas(base.image, strength, nSize), base);
    t.__rs = nSize;
    regCap(t, (s) => heightToNormalCanvas(alb(key, s), strength, Math.min(s, CAP)));
    T[key + suf] = t;
  }
  const sr = mk(PAINTERS.sheetRough(256), T.sheet), sm = mk(PAINTERS.sheetMetal(256), T.sheet);
  sr.__rs = sm.__rs = 256; sr.__rsCap = sm.__rsCap = CAP;
  pairs.push([sr, sm, (s) => [PAINTERS.sheetRough(s), PAINTERS.sheetMetal(s)]]);
  T.sheetRough = sr; T.sheetMetal = sm;
  for (const key of STANDALONE) {
    const t = mk(PAINTERS[key](256), ALBEDO_OF[key] ? T[ALBEDO_OF[key]] : null);
    t.__rs = 256;
    regCap(t, (s) => PAINTERS[key](s));
    T[key] = t;
  }
  // Extra 28: scrolling water ripple normals, repeat-matched to the two water
  // planes (150x130 mudflat -> 16x14, 27.6x13.6 pump channel -> 6x3) so the
  // tiling never stretches; redrawn with the texture-memory machinery.
  T.rippleN = mk(PAINTERS.rippleN(256), { repeat: new THREE.Vector2(16, 14), anisotropy: 4 });
  T.pumpRippleN = mk(PAINTERS.rippleN(256), { repeat: new THREE.Vector2(6, 3), anisotropy: 4 });
  for (const rt of [T.rippleN, T.pumpRippleN]) { rt.__rs = 256; regCap(rt, (s) => PAINTERS.rippleN(s)); }
  return T;
}

// ---------- macro breakup: 2-octave world-space noise, shared program key ----------
const RS_VARYING = 'varying vec3 vRsWorldPos;\n';
const RS_NOISE = RS_VARYING + `
float rsHash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float rsNoise(vec2 p) {
  vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(rsHash(i), rsHash(i + vec2(1.0, 0.0)), f.x), mix(rsHash(i + vec2(0.0, 1.0)), rsHash(i + vec2(1.0, 1.0)), f.x), f.y);
}
`;

const MACRO = new Set(['mud', 'seawall', 'asphalt', 'panel', 'floor', 'ceil', 'girder']);

export function applyMacroBreakup(mat) {
  if (mat.userData.__rsMacro) return mat;
  mat.userData.__rsMacro = true;
  mat.onBeforeCompile = (shader) => {
    shader.vertexShader = RS_VARYING + shader.vertexShader.replace('#include <begin_vertex>',
      '#include <begin_vertex>\n' +
      '#ifdef USE_INSTANCING\n' +
      '  vRsWorldPos = (modelMatrix * instanceMatrix * vec4(transformed, 1.0)).xyz;\n' +
      '#else\n' +
      '  vRsWorldPos = (modelMatrix * vec4(transformed, 1.0)).xyz;\n' +
      '#endif');
    shader.fragmentShader = RS_NOISE + shader.fragmentShader
      .replace('#include <map_fragment>', '#include <map_fragment>\n' +
        'vec2 rsMP = vRsWorldPos.xz + vRsWorldPos.y * 0.35;\n' +
        'float rsMacro = rsNoise(rsMP * 0.34) * 0.62 + rsNoise(rsMP * 0.075 + 17.0) * 0.38;\n' +
        'diffuseColor.rgb *= mix(0.85, 1.10, rsMacro);')
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n' +
        'float rsDamp = smoothstep(0.58, 0.88, rsMacro);\n' +
        'roughnessFactor *= mix(1.0, 0.86, rsDamp * 0.6);');
  };
  mat.customProgramCacheKey = () => 'rs-macro-pbr-v1';
  return mat;
}

// ---------- auto-attach by albedo identity ----------
const MAPS = {
  mud: { n: 'mudN' },
  seawall: { n: 'seawallN' },
  hull: { n: 'hullN', metal: 'hullMetal' },
  sheet: { n: 'sheetN', rough: 'sheetRough', metal: 'sheetMetal' },
  girder: { n: 'girderN', rough: 'sheetRough', metal: 'sheetMetal' },
  timber: { n: 'timberN', rough: 'timberRough' },
  asphalt: { n: 'asphaltN' },
  panel: { n: 'panelN', rough: 'panelRough' },
  floor: { n: 'floorN', rough: 'floorRough' },
  ceil: { n: 'ceilN', rough: 'ceilRough' },
  canvas: { n: 'canvasN', rough: 'canvasRough' },
  grate: { n: 'grateN', rough: 'grateRough' },
  chevron: { n: 'chevronN', rough: 'chevronRough' },
};

export function enhanceMaterial(mat, T) {
  if (!mat || !mat.map || !T) return mat;
  for (const key in MAPS) {
    if (mat.map !== T[key]) continue;
    const m = MAPS[key];
    if (m.n && !mat.normalMap) mat.normalMap = T[m.n];
    if (m.rough && !mat.roughnessMap) { mat.roughnessMap = T[m.rough]; mat.roughness = 1; }
    if (m.metal && !mat.metalnessMap) { mat.metalnessMap = T[m.metal]; mat.metalness = 1; }
    if (MACRO.has(key)) applyMacroBreakup(mat);
    break;
  }
  return mat;
}

// ---------- shared library materials for props ----------
export function createMaterialLibrary(T) {
  const std = (o) => new THREE.MeshStandardMaterial(o);
  return {
    brass: std({ color: 0xb89246, metalness: 0.9, roughness: 1, roughnessMap: T.brassRough, normalMap: T.brassN, userData: { envScale: 1.3 } }),
    glass: std({ color: 0x9fb4c0, metalness: 0.05, roughness: 1, roughnessMap: T.glassRough, normalMap: T.glassN, transparent: true, opacity: 0.34, depthWrite: false, side: THREE.DoubleSide, userData: { noAO: true, noShadow: true, envScale: 1.7 } }),
    rubber: std({ color: 0x181b1f, metalness: 0.03, roughness: 1, roughnessMap: T.rubberRough, normalMap: T.rubberN, userData: { envScale: 0.6 } }),
    rust: std({ map: T.hull, roughnessMap: T.hullRough, normalMap: T.hullN, metalnessMap: T.hullMetal, roughness: 1, metalness: 1, userData: { envScale: 0.8 } }),
    canvas: std({ map: T.canvas, roughnessMap: T.canvasRough, normalMap: T.canvasN, roughness: 1, metalness: 0, userData: { envScale: 0.25 } }),
  };
}

// ---------- Extra 1: baked shoreline alpha ----------
// The flat water plane at WATER_LEVEL slices the coarse 72x64 ground mesh with
// polygonal sawtooth triangles. Baking an alphaMap from WATER_LEVEL -
// groundHeight(x, z) feathers the water onto the mud instead. The feather starts
// above the coarse mesh's worst chord error (0.0494 m) plus the max breakup, so
// no visible pixel with alpha > 0 is ever depth-clipped by a ground triangle.
export function bakeShoreAlphaMap(gh, waterLevel, w = 512, h = 512) {
  const cv = document.createElement('canvas');
  cv.width = w; cv.height = h;
  const ctx = cv.getContext('2d');
  const img = ctx.createImageData(w, h), d = img.data;
  let i = 0;
  for (let py = 0; py < h; py++) {
    const z = ((py + 0.5) / h - 0.5) * 130;   // flipY=true: py 0 -> v 1 -> worldZ -65
    for (let px = 0; px < w; px++) {
      const x = ((px + 0.5) / w - 0.5) * 150;
      // deterministic 2-octave edge breakup, |bk| <= 0.011 m (~1.5 m / ~0.6 m waves)
      const bk = (vnoise(x * 0.667, z * 0.667, 311, 8192, 8192) - 0.5) * 0.0146
        + (vnoise(x * 1.667 + 7.31, z * 1.667 - 3.17, 417, 8192, 8192) - 0.5) * 0.0074;
      const t = Math.max(0, Math.min(1, (waterLevel - gh(x, z) + bk - 0.062) / 0.158));
      const v = Math.round(t * t * (3 - 2 * t) * 255);
      d[i++] = v; d[i++] = v; d[i++] = v; d[i++] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  const tx = new THREE.CanvasTexture(cv);
  tx.wrapS = tx.wrapT = THREE.ClampToEdgeWrapping;
  tx.anisotropy = 4;
  return tx;
}
