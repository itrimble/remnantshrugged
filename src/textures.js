// Procedural canvas textures for Remnant Shrugged. No external assets: every map is
// drawn at runtime on a 2D canvas and wrapped in a THREE.CanvasTexture. Albedo maps carry
// SRGBColorSpace; roughness/bump variants stay linear. All textures tile (RepeatWrapping).
import { weather } from './surfaces.js';
import * as THREE from 'three';
import { attachPBR, girderCanvas, tentGlowCanvas, crtScreenCanvas, slitSkyCanvas } from './materials.js';

function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function makeCtx(w, h) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  return [c, c.getContext('2d')];
}

function toTexture(canvas, { repeat = [1, 1], srgb = true, aniso = 4 } = {}) {
  const t = new THREE.CanvasTexture(canvas);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(repeat[0], repeat[1]);
  t.anisotropy = aniso;
  t.needsUpdate = true;
  return t;
}

function speckle(ctx, w, h, n, colors, rnd, rMin = 0.6, rMax = 2.4) {
  for (let i = 0; i < n; i++) {
    ctx.fillStyle = colors[(rnd() * colors.length) | 0];
    const r = rMin + rnd() * (rMax - rMin);
    ctx.beginPath();
    ctx.arc(rnd() * w, rnd() * h, r, 0, Math.PI * 2);
    ctx.fill();
  }
}

function streaks(ctx, w, h, n, color, rnd, maxLen = 90) {
  ctx.strokeStyle = color;
  for (let i = 0; i < n; i++) {
    const x = rnd() * w, y = rnd() * h, len = 12 + rnd() * maxLen;
    ctx.globalAlpha = 0.05 + rnd() * 0.12;
    ctx.lineWidth = 0.6 + rnd() * 1.8;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + (rnd() - 0.5) * 6, y + len);
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
}

// --- wet mudflat silt / shingle -------------------------------------------
// Seamless + macro-neutral: every stroke and grit wraps across the tile edges
// and no large patch is painted, so applyMacroBreakup owns wet/dry variation.
function mudCanvases(size = 512) {
  const rnd = mulberry32(11), sc = size / 512;
  const [c, ctx] = makeCtx(size, size);
  const wrap = (px, py, r, fn) => { fn(px, py); if (px < r) fn(px + size, py); if (px > size - r) fn(px - size, py); if (py < r) fn(px, py + size); if (py > size - r) fn(px, py - size); };
  const flow = (g, x, y, len, dr, col, wdt, al) => {
    g.strokeStyle = col; g.lineWidth = wdt; g.globalAlpha = al;
    wrap(x, y, len + 3, (px, py) => { g.beginPath(); g.moveTo(px, py); g.quadraticCurveTo(px + len * dr * 0.5, py + len * 0.5, px + len * dr, py + len); g.stroke(); });
  };
  ctx.fillStyle = '#484035';
  ctx.fillRect(0, 0, size, size);
  for (let i = 0; i < 240; i++) {   // directional tidal-flow furrows + mineral streaks
    flow(ctx, rnd() * size, rnd() * size, (10 + rnd() * 46) * sc, 0.35 + (rnd() - 0.5) * 0.22,
      rnd() > 0.45 ? 'rgba(30,26,20,1)' : 'rgba(122,110,90,1)', (0.5 + rnd() * 1.1) * sc, 0.06 + rnd() * 0.12);
  }
  ctx.globalAlpha = 1;
  const grit = ['#584f42', '#383129', '#63594a', '#2c261f'];
  for (let i = 0; i < 1400; i++) {  // shingle & shell-grit micro-grain
    const x = rnd() * size, y = rnd() * size, r = (0.35 + rnd() * 0.7) * sc, col = grit[(rnd() * grit.length) | 0];
    wrap(x, y, r, (px, py) => { ctx.fillStyle = col; ctx.beginPath(); ctx.arc(px, py, r, 0, Math.PI * 2); ctx.fill(); });
  }
  const [cr, ctxr] = makeCtx(size, size);
  const rnd2 = mulberry32(12);
  ctxr.fillStyle = '#d4d4d4';
  ctxr.fillRect(0, 0, size, size);
  for (let i = 0; i < 200; i++) {   // damp-silt roughness streaks aligned with the flow
    flow(ctxr, rnd2() * size, rnd2() * size, (12 + rnd2() * 50) * sc, 0.35 + (rnd2() - 0.5) * 0.22,
      rnd2() > 0.5 ? '#b0b0b0' : '#c4c4c4', (0.6 + rnd2() * 1.4) * sc, 0.10 + rnd2() * 0.10);
  }
  ctxr.globalAlpha = 1;
  for (let i = 0; i < 900; i++) {   // fine grit roughness speckle
    const x = rnd2() * size, y = rnd2() * size, r = (0.4 + rnd2() * 0.6) * sc, col = rnd2() > 0.5 ? '#8c8c8c' : '#b2b2b2';
    wrap(x, y, r, (px, py) => { ctxr.fillStyle = col; ctxr.beginPath(); ctxr.arc(px, py, r, 0, Math.PI * 2); ctxr.fill(); });
  }
  return [c, cr];
}

// --- salt-stained brutalist concrete ---------------------------------------
function seawallCanvases(size = 512) {
  const rnd = mulberry32(23);
  const [c, ctx] = makeCtx(size, size);
  ctx.fillStyle = '#54585c';
  ctx.fillRect(0, 0, size, size);
  // panel seams
  ctx.strokeStyle = 'rgba(20,22,24,0.55)';
  ctx.lineWidth = 2;
  for (let i = 1; i < 4; i++) {
    ctx.beginPath(); ctx.moveTo((size / 4) * i, 0); ctx.lineTo((size / 4) * i, size); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(0, (size / 2) * i); ctx.lineTo(size, (size / 2) * i); ctx.stroke();
  }
  // form-tie holes
  for (let i = 0; i < 24; i++) {
    const x = 20 + rnd() * (size - 40), y = 20 + rnd() * (size - 40);
    ctx.fillStyle = 'rgba(16,18,20,0.7)';
    ctx.beginPath(); ctx.arc(x, y, 2.6, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = 'rgba(120,124,128,0.35)';
    ctx.beginPath(); ctx.arc(x - 0.8, y - 0.8, 1.1, 0, Math.PI * 2); ctx.fill();
  }
  streaks(ctx, size, size, 46, '#c9cdd1', rnd, 130);   // salt runnel
  streaks(ctx, size, size, 26, '#1d2126', rnd, 90); // grime
  speckle(ctx, size, size, 800, ['#5e6266', '#484c50', '#6a6e72', '#3c4044'], rnd, 0.5, 1.7);
  const [cr, ctxr] = makeCtx(size, size);
  ctxr.fillStyle = '#c8c8c8';
  ctxr.fillRect(0, 0, size, size);
  speckle(ctxr, size, size, 600, ['#9a9a9a', '#e0e0e0', '#7c7c7c'], mulberry32(24), 0.6, 2.0);
  return [c, cr];
}

// --- riveted rusted ferry hull plate --------------------------------------
function hullCanvases(size = 512) {
  const rnd = mulberry32(37);
  const [c, ctx] = makeCtx(size, size);
  ctx.fillStyle = '#5c4736';
  ctx.fillRect(0, 0, size, size);
  // plate rows
  for (let ry = 0; ry < 4; ry++) {
    const y0 = (size / 4) * ry;
    ctx.fillStyle = ry % 2 ? 'rgba(74,54,40,0.35)' : 'rgba(30,24,20,0.30)';
    ctx.fillRect(0, y0, size, size / 4);
    ctx.strokeStyle = 'rgba(14,11,9,0.75)';
    ctx.lineWidth = 2.4;
    ctx.beginPath(); ctx.moveTo(0, y0); ctx.lineTo(size, y0); ctx.stroke();
    // rivets along the seam
    for (let x = 8; x < size; x += 22) {
      ctx.fillStyle = 'rgba(150,110,80,0.5)';
      ctx.beginPath(); ctx.arc(x, y0 + 5, 2.1, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = 'rgba(20,14,10,0.6)';
      ctx.beginPath(); ctx.arc(x + 0.7, y0 + 5.7, 1.1, 0, Math.PI * 2); ctx.fill();
    }
  }
  // rust blooms
  for (let i = 0; i < 30; i++) {
    const x = rnd() * size, y = rnd() * size, r = 8 + rnd() * 34;
    const g = ctx.createRadialGradient(x, y, 1, x, y, r);
    g.addColorStop(0, rnd() > 0.4 ? 'rgba(146,74,32,0.42)' : 'rgba(96,52,28,0.40)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.fillRect(x - r, y - r, r * 2, r * 2);
  }
  streaks(ctx, size, size, 30, '#8a4a22', rnd, 70);
  speckle(ctx, size, size, 700, ['#5c4433', '#2e2119', '#7a4c2a', '#1f1712'], rnd, 0.5, 1.9);
  const [cr, ctxr] = makeCtx(size, size);
  ctxr.fillStyle = '#d0d0d0';
  ctxr.fillRect(0, 0, size, size);
  speckle(ctxr, size, size, 500, ['#8a8a8a', '#f0f0f0'], mulberry32(38), 0.6, 2.2);
  return [c, cr];
}

// --- corrugated industrial sheet metal -------------------------------------
function sheetCanvases(size = 256) {
  const rnd = mulberry32(51);
  const [c, ctx] = makeCtx(size, size);
  ctx.fillStyle = '#5c6670';
  ctx.fillRect(0, 0, size, size);
  const corr = 16;
  for (let x = 0; x < size; x += corr) {
    const g = ctx.createLinearGradient(x, 0, x + corr, 0);
    g.addColorStop(0, 'rgba(20,24,28,0.55)');
    g.addColorStop(0.5, 'rgba(160,174,186,0.42)');
    g.addColorStop(1, 'rgba(20,24,28,0.55)');
    ctx.fillStyle = g;
    ctx.fillRect(x, 0, corr, size);
  }
  streaks(ctx, size, size, 18, '#6e4a26', rnd, 60);
  speckle(ctx, size, size, 300, ['#6a747e', '#3e464e', '#7c868f'], rnd, 0.5, 1.4);
  return [c, null];
}

// --- weathered timber -------------------------------------------------------
function timberCanvases(size = 256) {
  const rnd = mulberry32(67);
  const [c, ctx] = makeCtx(size, size);
  ctx.fillStyle = '#5c4c38';
  ctx.fillRect(0, 0, size, size);
  const plank = size / 4;
  for (let p = 0; p < 4; p++) {
    const y0 = p * plank;
    ctx.fillStyle = p % 2 ? 'rgba(92,76,56,0.5)' : 'rgba(56,44,32,0.5)';
    ctx.fillRect(0, y0, size, plank);
    ctx.strokeStyle = 'rgba(14,11,8,0.8)';
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(0, y0); ctx.lineTo(size, y0); ctx.stroke();
    // grain
    ctx.strokeStyle = 'rgba(24,18,12,0.4)';
    ctx.lineWidth = 1;
    for (let i = 0; i < 9; i++) {
      const y = y0 + 4 + rnd() * (plank - 8);
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.bezierCurveTo(size * 0.3, y + (rnd() - 0.5) * 5, size * 0.7, y + (rnd() - 0.5) * 5, size, y);
      ctx.stroke();
    }
  }
  speckle(ctx, size, size, 260, ['#5c4c38', '#332a1e', '#6e5c44'], rnd, 0.5, 1.5);
  return [c, null];
}

// --- hazard chevron paint ---------------------------------------------------
function chevronCanvas(size = 256) {
  const [c, ctx] = makeCtx(size, size);
  ctx.fillStyle = '#15161a';
  ctx.fillRect(0, 0, size, size);
  ctx.fillStyle = '#c9a232';
  const w = size / 4;
  ctx.save();
  ctx.translate(size / 2, size / 2);
  ctx.rotate(-Math.PI / 4);
  for (let x = -size; x < size; x += w * 2) {
    ctx.fillRect(x, -size, w, size * 2);
  }
  ctx.restore();
  // wear
  const rnd = mulberry32(83);
  speckle(ctx, size, size, 340, ['rgba(10,10,12,0.5)', 'rgba(60,58,52,0.4)'], rnd, 0.6, 2.4);
  return c;
}

// --- wet dark asphalt / grating --------------------------------------------
function asphaltCanvases(size = 256) {
  const rnd = mulberry32(97);
  const [c, ctx] = makeCtx(size, size);
  ctx.fillStyle = '#181a1e';
  ctx.fillRect(0, 0, size, size);
  // grating slots
  ctx.fillStyle = 'rgba(6,7,9,0.9)';
  for (let y = 6; y < size; y += 18) ctx.fillRect(8, y, size - 16, 6);
  speckle(ctx, size, size, 500, ['#22252a', '#101216', '#2c3036'], rnd, 0.5, 1.5);
  const [cr, ctxr] = makeCtx(size, size);
  ctxr.fillStyle = '#7a7a7a';
  ctxr.fillRect(0, 0, size, size);
  speckle(ctxr, size, size, 400, ['#4a4a4a', '#a8a8a8'], mulberry32(98), 0.5, 1.8);
  return [c, cr];
}

// --- harbour water ripple (roughness/height break-up) -----------------------
function rippleCanvas(size = 256) {
  const rnd = mulberry32(113);
  const [c, ctx] = makeCtx(size, size);
  ctx.fillStyle = '#808080';
  ctx.fillRect(0, 0, size, size);
  for (let i = 0; i < 90; i++) {
    const x = rnd() * size, y = rnd() * size, r = 6 + rnd() * 26;
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    const up = rnd() > 0.5;
    g.addColorStop(0, up ? 'rgba(210,210,210,0.16)' : 'rgba(40,40,40,0.16)');
    g.addColorStop(1, 'rgba(128,128,128,0)');
    ctx.fillStyle = g;
    ctx.fillRect(x - r, y - r, r * 2, r * 2);
  }
  return c;
}

// --- skyline window grids ----------------------------------------------------
// Returns { map, emissive }: dark facade albedo + only-lit-windows emissive.
// Extra 5: fine architectural grid — slim mullioned panes, per-floor
// occupancy tiers with short lit clusters, dark parapet rows, varied hues.
function windowPair(seed, accent, cols = 22, rows = 54, size = 0) {
  const rnd = mulberry32(seed);
  const W = size || 256, H = (size || 256) * 2;
  const [c, ctx] = makeCtx(W, H);
  const [ce, ctxe] = makeCtx(W, H);
  ctx.fillStyle = '#080a10';
  ctx.fillRect(0, 0, W, H);
  ctxe.fillStyle = '#000000';
  ctxe.fillRect(0, 0, W, H);
  const cw = W / cols, ch = H / rows;
  const hues = [accent, '#ffaa48', '#ff6e20', '#e03c92', '#c83282'];
  for (let gy = 0; gy < rows; gy++) {
    const tier = gy < 2 ? 0 : gy >= rows - 2 ? 0.22 : rnd() < 0.18 ? 0.04 : rnd() < 0.34 ? 0.6 : 0.21;
    let run = 0;
    for (let gx = 0; gx < cols; gx++) {
      const x = gx * cw + cw * 0.22, y = gy * ch + ch * 0.28;
      const w = cw * 0.56, h = ch * 0.44;
      ctx.globalAlpha = 1; ctxe.globalAlpha = 1;
      ctx.fillStyle = 'rgba(22,26,34,0.5)';   // slim dark mullion frame
      ctx.fillRect(x - 0.6, y - 0.6, w + 1.2, h + 1.2);
      if (run > 0 || rnd() < tier) {          // cluster of 1-4 neighbouring panes
        run = rnd() < 0.26 ? 1 + ((rnd() * 3) | 0) : 0;
        const col = hues[(rnd() * hues.length) | 0];
        const a = 0.3 + rnd() * 0.7;
        ctx.fillStyle = col; ctx.globalAlpha = a; ctx.fillRect(x, y, w, h);
        ctxe.fillStyle = col; ctxe.globalAlpha = a; ctxe.fillRect(x, y, w, h);
      } else run = 0;
    }
  }
  return { map: c, emissive: ce };
}

// --- soft radial glow (steam sprites, lamp halos) ---------------------------
function glowCanvas(size = 128) {
  const [c, ctx] = makeCtx(size, size);
  const g = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  g.addColorStop(0, 'rgba(255,255,255,0.85)');
  g.addColorStop(0.35, 'rgba(255,255,255,0.32)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  return c;
}

// --- night-harbour sky gradient (zenith indigo -> sodium/magenta horizon) ---
function skyCanvas(w = 64, h = 512) {
  const [c, ctx] = makeCtx(w, h);
  const g = ctx.createLinearGradient(0, 0, 0, h);
  g.addColorStop(0.00, '#141c30');
  g.addColorStop(0.42, '#1c2542');
  g.addColorStop(0.68, '#262e50');
  g.addColorStop(0.80, '#342840');
  g.addColorStop(0.88, '#503218');
  g.addColorStop(0.94, '#321a26');
  g.addColorStop(1.00, '#101422');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);
  // faint stars in the upper half
  const rnd = mulberry32(7);
  ctx.fillStyle = 'rgba(220,228,240,0.5)';
  for (let i = 0; i < 90; i++) {
    const y = rnd() * h * 0.5;
    ctx.globalAlpha = 0.12 + rnd() * 0.4 * (1 - y / (h * 0.5));
    ctx.fillRect(rnd() * w, y, 1, 1);
  }
  ctx.globalAlpha = 1;
  return c;
}

// --- cold-blue damp interior concrete/metal wall panels ---------------
function panelCanvas(size = 256) {
  const rnd = mulberry32(211);
  const [c, ctx] = makeCtx(size, size);
  ctx.fillStyle = '#566474';
  ctx.fillRect(0, 0, size, size);
  for (let py = 0; py < 2; py++) for (let px = 0; px < 2; px++) {
    ctx.fillStyle = rnd() > 0.5 ? 'rgba(255,255,255,0.035)' : 'rgba(0,0,0,0.05)';
    ctx.fillRect(px * size / 2, py * size / 2, size / 2, size / 2);
  }
  for (let i = 1; i < 4; i++) {
    ctx.strokeStyle = 'rgba(26,33,42,0.85)'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo((size / 4) * i, 0); ctx.lineTo((size / 4) * i, size); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(0, (size / 4) * i); ctx.lineTo(size, (size / 4) * i); ctx.stroke();
    ctx.strokeStyle = 'rgba(150,168,186,0.30)'; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo((size / 4) * i + 2, 0); ctx.lineTo((size / 4) * i + 2, size); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(0, (size / 4) * i + 2); ctx.lineTo(size, (size / 4) * i + 2); ctx.stroke();
  }
  for (let i = 0; i < 20; i++) {
    const x = 16 + rnd() * (size - 32), y = 16 + rnd() * (size - 32);
    ctx.fillStyle = 'rgba(30,38,48,0.6)';
    ctx.beginPath(); ctx.arc(x, y, 2.6, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = 'rgba(160,178,196,0.4)';
    ctx.beginPath(); ctx.arc(x - 0.8, y - 0.8, 1.1, 0, Math.PI * 2); ctx.fill();
  }
  streaks(ctx, size, size, 30, '#7c8fa4', rnd, 110);
  streaks(ctx, size, size, 18, '#2a3340', rnd, 80);
  speckle(ctx, size, size, 500, ['#66788c', '#46525f', '#7c8fa4', '#3a4551'], rnd, 0.5, 1.7);
  return c;
}

// --- poured concrete floor slabs with expansion joints ---
function floorCanvas(size = 256) {
  const rnd = mulberry32(221);
  const [c, ctx] = makeCtx(size, size);
  ctx.fillStyle = '#4e5a68';
  ctx.fillRect(0, 0, size, size);
  for (let i = 0; i < 22; i++) {
    const g = ctx.createRadialGradient(rnd() * size, rnd() * size, 4, rnd() * size, rnd() * size, 30 + rnd() * 70);
    g.addColorStop(0, rnd() > 0.5 ? 'rgba(120,138,158,0.10)' : 'rgba(20,26,34,0.16)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g; ctx.fillRect(0, 0, size, size);
  }
  ctx.strokeStyle = 'rgba(22,28,36,0.8)'; ctx.lineWidth = 3;
  for (let i = 1; i < 4; i++) {
    ctx.beginPath(); ctx.moveTo((size / 4) * i, 0); ctx.lineTo((size / 4) * i, size); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(0, (size / 2) * i); ctx.lineTo(size, (size / 2) * i); ctx.stroke();
  }
  streaks(ctx, size, size, 26, '#7c8fa4', rnd, 100);
  speckle(ctx, size, size, 560, ['#5c6a7a', '#3e4a57', '#6e7c8c', '#333d49'], rnd, 0.5, 1.8);
  return c;
}

// --- coffered concrete ceiling panels ---
function ceilCanvas(size = 256) {
  const rnd = mulberry32(231);
  const [c, ctx] = makeCtx(size, size);
  ctx.fillStyle = '#46525f';
  ctx.fillRect(0, 0, size, size);
  const cell = size / 2;
  for (let py = 0; py < 2; py++) for (let px = 0; px < 2; px++) {
    ctx.fillStyle = 'rgba(20,26,34,0.30)';
    ctx.fillRect(px * cell + 6, py * cell + 6, cell - 12, cell - 12);
    ctx.fillStyle = 'rgba(130,148,168,0.12)';
    ctx.fillRect(px * cell + 6, py * cell + 6, cell - 12, 4);
  }
  ctx.strokeStyle = 'rgba(22,28,36,0.7)'; ctx.lineWidth = 4;
  for (let i = 0; i <= 2; i++) {
    ctx.beginPath(); ctx.moveTo(i * cell, 0); ctx.lineTo(i * cell, size); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(0, i * cell); ctx.lineTo(size, i * cell); ctx.stroke();
  }
  speckle(ctx, size, size, 380, ['#566474', '#3a4551', '#66788c'], rnd, 0.5, 1.6);
  return c;
}

// --- woven weathered canvas for pilgrim tents ---
function canvasCanvas(size = 256) {
  const rnd = mulberry32(241);
  const [c, ctx] = makeCtx(size, size);
  ctx.fillStyle = '#6b6450';
  ctx.fillRect(0, 0, size, size);
  ctx.strokeStyle = 'rgba(40,36,26,0.25)'; ctx.lineWidth = 1;
  for (let i = 0; i < size; i += 4) {
    ctx.beginPath(); ctx.moveTo(i, 0); ctx.lineTo(i, size); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(0, i); ctx.lineTo(size, i); ctx.stroke();
  }
  for (let i = 0; i < 14; i++) {
    const g = ctx.createRadialGradient(rnd() * size, rnd() * size, 4, rnd() * size, rnd() * size, 24 + rnd() * 50);
    g.addColorStop(0, rnd() > 0.5 ? 'rgba(150,140,110,0.12)' : 'rgba(30,26,18,0.18)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g; ctx.fillRect(0, 0, size, size);
  }
  speckle(ctx, size, size, 300, ['#7a7258', '#565040', '#8a8064'], rnd, 0.5, 1.6);
  return c;
}

// --- dark industrial catwalk grating ------------------------------------
function grateCanvas(size = 128) {
  const [c, ctx] = makeCtx(size, size);
  ctx.fillStyle = '#232a32';
  ctx.fillRect(0, 0, size, size);
  ctx.fillStyle = '#4a5562';
  const bar = size / 8;
  for (let i = 0; i < 8; i++) ctx.fillRect(i * bar, 0, bar * 0.42, size);
  for (let i = 0; i < 4; i++) ctx.fillRect(0, i * bar * 2 + bar * 0.6, size, bar * 0.3);
  const rnd = mulberry32(212);
  speckle(ctx, size, size, 200, ['#5a6470', '#161a20'], rnd, 0.5, 1.3);
  return c;
}

// --- server rack face (albedo + emissive LEDs) --------------------------
function serverCanvases(size = 256) {
  const rnd = mulberry32(213);
  const [c, ctx] = makeCtx(size, size);
  const [ce, ceCtx] = makeCtx(size, size);
  ctx.fillStyle = '#101318';
  ctx.fillRect(0, 0, size, size);
  ceCtx.fillStyle = '#000000';
  ceCtx.fillRect(0, 0, size, size);
  const rows = 8;
  const rh = size / rows;
  for (let r = 0; r < rows; r++) {
    const y = r * rh;
    ctx.fillStyle = r % 2 ? 'rgba(28,32,38,0.6)' : 'rgba(16,19,24,0.6)';
    ctx.fillRect(0, y, size, rh);
    ctx.strokeStyle = 'rgba(6,8,10,0.9)';
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(size, y); ctx.stroke();
    // vent slots
    ctx.fillStyle = 'rgba(6,8,10,0.8)';
    for (let v = 0; v < 6; v++) ctx.fillRect(12 + v * 14, y + rh * 0.3, 8, rh * 0.4);
    // status LEDs
    for (let l = 0; l < 5; l++) {
      const lx = 110 + l * 26, ly = y + rh * 0.5;
      const roll = rnd();
      const col = roll < 0.5 ? '#ffb054' : roll < 0.8 ? '#37c8e8' : '#e03c92';
      if (roll < 0.86) {
        ctx.fillStyle = col;
        ctx.fillRect(lx, ly, 5, 5);
        ceCtx.fillStyle = col;
        ceCtx.fillRect(lx, ly, 5, 5);
      } else {
        ctx.fillStyle = '#1a1e24';
        ctx.fillRect(lx, ly, 5, 5);
      }
    }
  }
  return { map: c, em: ce };
}

// --- worn gunmetal for first-person tool bodies -----------------------
function gunmetalCanvas(size = 128) {
  const [c, ctx] = makeCtx(size, size);
  const rnd = mulberry32(311);
  ctx.fillStyle = '#3a414b'; ctx.fillRect(0, 0, size, size);
  for (let i = 0; i < 260; i++) {
    ctx.fillStyle = rnd() > 0.5 ? 'rgba(255,255,255,0.05)' : 'rgba(0,0,0,0.14)';
    ctx.fillRect(rnd() * size, rnd() * size, 4 + rnd() * 22, 1);
  }
  return c;
}

let _cache = null;
const _regen = [];
const _pairs = [];

// Wrap a texture with its redraw closure and the size its canvas was drawn at,
// so textureMemory can resize every map and skip what is already the right size.
function reg(tex, redraw, size0 = 0) { _regen.push([tex, redraw]); tex.__rs = size0; return tex; }
// A pair shares one generator call: albedo and roughness are drawn together.
function regPair(a, b, gen, size0 = 0) { _pairs.push([a, b, gen]); a.__rs = b.__rs = size0; }

// Build every texture the level needs, once.
export function createTextures(aniso = 4) {
  if (_cache) return _cache;
  const T = {};
  const [mudC, mudR] = mudCanvases();
  T.mud = toTexture(mudC, { repeat: [26, 22], aniso }); T.mudRough = toTexture(mudR, { repeat: [26, 22], srgb: false, aniso });
  regPair(T.mud, T.mudRough, (s) => mudCanvases(s), 512);
  const [seaC, seaR] = seawallCanvases();
  T.seawall = toTexture(seaC, { repeat: [3, 1.4], aniso }); T.seawallRough = toTexture(seaR, { repeat: [3, 1.4], srgb: false, aniso });
  regPair(T.seawall, T.seawallRough, (s) => seawallCanvases(s), 512);
  const [hullC, hullR] = hullCanvases();
  T.hull = toTexture(hullC, { repeat: [2.4, 1], aniso }); T.hullRough = toTexture(hullR, { repeat: [2.4, 1], srgb: false, aniso });
  regPair(T.hull, T.hullRough, (s) => hullCanvases(s), 512);
  const [sheetC] = sheetCanvases();
  T.sheet = reg(toTexture(sheetC, { repeat: [2, 1], aniso }), (s) => sheetCanvases(s)[0], 256);
  const [timberC] = timberCanvases();
  T.timber = reg(toTexture(timberC, { repeat: [1, 1], aniso }), (s) => timberCanvases(s)[0], 256);
  T.chevron = reg(toTexture(chevronCanvas(), { repeat: [1, 1], aniso }), (s) => chevronCanvas(s), 256);
  const [aspC, aspR] = asphaltCanvases();
  T.asphalt = toTexture(aspC, { repeat: [2, 8], aniso }); T.asphaltRough = toTexture(aspR, { repeat: [2, 8], srgb: false, aniso });
  regPair(T.asphalt, T.asphaltRough, (s) => asphaltCanvases(s), 256);
  T.ripple = reg(toTexture(rippleCanvas(), { repeat: [14, 12], srgb: false, aniso }), (s) => rippleCanvas(s), 256);
  const winA = windowPair(101, '#ff8a2a', 22, 54);
  T.winA = toTexture(winA.map, { repeat: [1, 1], aniso }); T.winAEm = toTexture(winA.emissive, { repeat: [1, 1], aniso });
  regPair(T.winA, T.winAEm, (s) => { const p = windowPair(101, '#ff8a2a', 22, 54, s); return [p.map, p.emissive]; }, 256);
  const winB = windowPair(202, '#ff9838', 18, 44);
  T.winB = toTexture(winB.map, { repeat: [1, 1], aniso }); T.winBEm = toTexture(winB.emissive, { repeat: [1, 1], aniso });
  regPair(T.winB, T.winBEm, (s) => { const p = windowPair(202, '#ff9838', 18, 44, s); return [p.map, p.emissive]; }, 256);
  const winC = windowPair(303, '#e03c92', 26, 64);
  T.winC = toTexture(winC.map, { repeat: [1, 1], aniso }); T.winCEm = toTexture(winC.emissive, { repeat: [1, 1], aniso });
  regPair(T.winC, T.winCEm, (s) => { const p = windowPair(303, '#e03c92', 26, 64, s); return [p.map, p.emissive]; }, 256);
  T.panel = reg(toTexture(panelCanvas(), { repeat: [6, 2], aniso }), (s) => panelCanvas(s), 256);
  T.floor = reg(toTexture(floorCanvas(), { repeat: [8, 6], aniso }), (s) => floorCanvas(s), 256);
  T.ceil = reg(toTexture(ceilCanvas(), { repeat: [8, 5], aniso }), (s) => ceilCanvas(s), 256);
  T.canvas = reg(toTexture(canvasCanvas(), { repeat: [2, 2], aniso }), (s) => canvasCanvas(s), 256);
  T.grate = reg(toTexture(grateCanvas(), { repeat: [4, 2], aniso }), (s) => grateCanvas(s), 128);
  const srv = serverCanvases();
  T.server = toTexture(srv.map, { repeat: [1, 1], aniso }); T.serverEm = toTexture(srv.em, { repeat: [1, 1], aniso });
  regPair(T.server, T.serverEm, (s) => { const p = serverCanvases(s); return [p.map, p.em]; }, 256);
  T.glow = reg(toTexture(glowCanvas(), { repeat: [1, 1], aniso }), (s) => glowCanvas(s), 128);
  T.gunmetal = reg(toTexture(gunmetalCanvas(), { repeat: [1, 1], aniso }), (s) => gunmetalCanvas(s), 128);
  T.slitSky = reg(toTexture(slitSkyCanvas(), { repeat: [1, 1], aniso }), (s) => slitSkyCanvas(Math.max(16, s >> 2), s), 256);
  T.slitSky.wrapS = T.slitSky.wrapT = THREE.ClampToEdgeWrapping;
  T.sky = reg(toTexture(skyCanvas(), { repeat: [1, 1], aniso }), (s) => skyCanvas(Math.max(16, s >> 3), s), 512);
  T.sky.wrapS = THREE.ClampToEdgeWrapping;
  T.sky.wrapT = THREE.ClampToEdgeWrapping;
  T.girder = reg(toTexture(girderCanvas(), { repeat: [2, 1], aniso }), (s) => girderCanvas(s), 256);
  T.tentGlow = reg(toTexture(tentGlowCanvas(), { repeat: [1, 1], aniso }), (s) => tentGlowCanvas(s), 128);
  T.tentGlow.wrapS = T.tentGlow.wrapT = THREE.ClampToEdgeWrapping;
  const mkCrt = (node, key) => {
    const t = new THREE.CanvasTexture(crtScreenCanvas(node));
    t.colorSpace = THREE.SRGBColorSpace;
    t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
    t.anisotropy = aniso;
    T[key] = t;
  };
  mkCrt('term_causeway', 'crtCauseway'); mkCrt('term_pump', 'crtPump');
  mkCrt('term_camp', 'crtCamp'); mkCrt('term_gate', 'crtGate');
  T.crt = { term_causeway: T.crtCauseway, term_pump: T.crtPump, term_camp: T.crtCamp, term_gate: T.crtGate };
  attachPBR(T, _regen, _pairs); weather(T, _regen, _pairs); // G3: derived normals, family rough/metal, puddle+stain masks
  T.setAnisotropy = (n) => { for (const k in T) { const x = T[k]; if (x && x.isTexture && x.anisotropy !== n) { x.anisotropy = n; x.needsUpdate = true; } } };
  // G2: texture memory — redraw every map at the tier's canvas size. A pair's
  // generator runs once for both textures, and a texture already drawn at the
  // target size is skipped, so boot never redraws what it just drew.
  T.setResolution = (size, an) => {
    T.setAnisotropy(an);
    for (const [tex, redraw] of _regen) { const want = tex.__rsCap ? Math.min(size, tex.__rsCap) : size; if (tex.__rs !== want) { tex.__rs = want; tex.dispose(); tex.image = redraw(want); tex.needsUpdate = true; } }
    for (const [a, b, gen] of _pairs) { const want = a.__rsCap ? Math.min(size, a.__rsCap) : size; if (a.__rs !== want) {
      a.__rs = b.__rs = want;
      const out = gen(want); a.dispose(); b.dispose();
      a.image = out[0]; a.needsUpdate = true;
      b.image = out[1]; b.needsUpdate = true;
    } }
  };
  _cache = T;
  return T;
}
