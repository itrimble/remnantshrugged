// luts.js — G3: four gentle display-referred grade LUTs, one per mood. All four are
// 16x16x16 RGBA8 Data3DTextures with identical format and filtering, so swapping
// between areas never triggers a shader recompile — only a uniform texture swap.
import * as THREE from 'three';

const SIZE = 16;
const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);
const sm = (a, b, x) => { const t = clamp01((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const luma = (r, g, b) => 0.2126 * r + 0.7152 * g + 0.0718 * b;

function makeLUT(fn) {
  const data = new Uint8Array(SIZE * SIZE * SIZE * 4);
  let i = 0;
  // x = red (fastest), y = green, z = blue — the layout texture() samples in.
  for (let b = 0; b < SIZE; b++) for (let g = 0; g < SIZE; g++) for (let r = 0; r < SIZE; r++) {
    const o = fn(r / (SIZE - 1), g / (SIZE - 1), b / (SIZE - 1));
    data[i++] = Math.round(clamp01(o[0]) * 255);
    data[i++] = Math.round(clamp01(o[1]) * 255);
    data[i++] = Math.round(clamp01(o[2]) * 255);
    data[i++] = 255;
  }
  const tex = new THREE.Data3DTexture(data, SIZE, SIZE, SIZE);
  tex.format = THREE.RGBAFormat;
  tex.type = THREE.UnsignedByteType;
  tex.minFilter = tex.magFilter = THREE.LinearFilter;
  tex.generateMipmaps = false;
  tex.unpackAlignment = 1;
  tex.needsUpdate = true;
  return tex;
}

export function createAreaLUTs() {
  return {
    // mudflat + causeway: deep-indigo night shadows with the toe detail kept,
    // a subtle warm sodium kiss in the highlights.
    outdoor: makeLUT((r, g, b) => {
      const l = luma(r, g, b);
      const sh = sm(0.45, 0.04, l), hi = sm(0.62, 0.95, l);
      return [r - 0.010 * sh + 0.014 * hi, g - 0.004 * sh + 0.006 * hi, b + 0.045 * sh + 0.020 * hi];
    }),
    // pump: damp slate-teal midtones, clean shadow separation, amber accents kept.
    pump: makeLUT((r, g, b) => {
      const l = luma(r, g, b);
      const sh = sm(0.40, 0.04, l);
      const mid = sm(0.14, 0.48, l) * (1 - sm(0.56, 0.86, l));
      return [r - 0.014 * mid, g + 0.020 * mid + 0.008 * sh, b + 0.016 * mid + 0.020 * sh];
    }),
    // camp: warm ochre-amber candlelit midtones, softly cooled deep-vault shadows.
    camp: makeLUT((r, g, b) => {
      const l = luma(r, g, b);
      const deep = sm(0.30, 0.0, l);
      const mid = sm(0.12, 0.46, l) * (1 - sm(0.58, 0.88, l));
      return [r + 0.030 * mid - 0.012 * deep, g + 0.016 * mid, b - 0.018 * mid + 0.028 * deep];
    }),
    // gate: vaulted cobalt-slate shadows, crisp neutral-cool steel midtones,
    // a subtle magenta-rose highlight lift echoing the Tally shrine.
    gate: makeLUT((r, g, b) => {
      const l = luma(r, g, b);
      const sh = sm(0.42, 0.04, l);
      const mid = sm(0.16, 0.50, l) * (1 - sm(0.60, 0.88, l));
      const hi = sm(0.64, 0.95, l);
      return [r + 0.016 * hi, g - 0.004 * hi + 0.004 * mid, b + 0.028 * sh + 0.010 * mid + 0.020 * hi];
    }),
  };
}
