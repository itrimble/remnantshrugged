// settings.js — G2: the one settings schema. Presets are strict cost steps from
// shadow map size to render scale; everything else (texture memory, sharpening,
// dynamic resolution, FOV, frame cap, CRT, audio, input) sits beside the preset
// and survives a preset change. Pure data and validation — applying it live is
// engine.setGraphics, and persistence is rs_settings_v1 with the legacy 'med' map.
export const SETTINGS_KEY = 'rs_settings_v1';

export const PRESETS = {
  low: {
    shadowSize: 512, shadowFrustum: 28, shafts: false, ao: false, aoSamples: 8, aoScale: 0.75,
    bloom: false, smaa: false, samples: 0, drawDistance: 140,
    rain: 150, rainClutter: 'low', reflections: 'off', renderScale: 0.65, lightPool: 4,
  },
  medium: {
    shadowSize: 1024, shadowFrustum: 36, shafts: true, ao: true, aoSamples: 8, aoScale: 0.5,
    bloom: true, smaa: true, samples: 0, drawDistance: 220,
    rain: 350, rainClutter: 'medium', reflections: 'low', renderScale: 0.85, lightPool: 6,
  },
  high: {
    shadowSize: 2048, shadowFrustum: 44, shafts: true, ao: true, aoSamples: 16, aoScale: 0.75,
    bloom: true, smaa: true, samples: 2, drawDistance: 360,
    rain: 550, rainClutter: 'high', reflections: 'medium', renderScale: 1.0, lightPool: 8,
  },
  ultra: {
    shadowSize: 4096, shadowFrustum: 52, shafts: true, ao: true, aoSamples: 24, aoScale: 1.0,
    bloom: true, smaa: true, samples: 4, drawDistance: 600,
    rain: 700, rainClutter: 'ultra', reflections: 'high', renderScale: 1.25, lightPool: 8,
  },
};

// Texture memory is its own axis: canvas size and anisotropy together.
export const TEXTURE_TIERS = {
  low: { size: 128, aniso: 2 }, medium: { size: 256, aniso: 8 },
  high: { size: 512, aniso: 16 }, ultra: { size: 1024, aniso: 16 },
};
export const REFLECTION_TIERS = { off: 0, low: 0.45, medium: 0.85, high: 1.15 };
export const FPS_CAPS = [0, 30, 60, 120];
export const CLUTTER_TIERS = ['low', 'medium', 'high', 'ultra'];

const BOOLS = ['ao', 'bloom', 'smaa', 'mist', 'dof', 'shafts', 'dynamicRes', 'crt', 'invertY', 'rumble', 'aimAssist', 'shareChoices'];
const NUMS = ['samples', 'shadowSize', 'shadowFrustum', 'aoSamples', 'aoScale', 'pixelCap',
  'anisotropy', 'exposure', 'rain', 'renderScale', 'drawDistance', 'sharpening', 'fov',
  'fpsCap', 'volume', 'voices', 'sensitivity', 'lightPool', 'aspect'];
const ENUMS = ['textureMemory', 'rainClutter', 'reflections'];

export function defaults() {
  return Object.assign({
    preset: 'high', textureMemory: 'high', sharpening: 0.15, dynamicRes: false,
    fov: 74, fpsCap: 0, crt: false, volume: 0.7, voices: 1, sensitivity: 1, invertY: false, rumble: true, aimAssist: true,
    pixelCap: 2, exposure: 1.15, mist: true, dof: true, anisotropy: 16, aspect: 0, shareChoices: false,
  }, PRESETS.high);
}

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const round2 = (v) => Math.round(v * 100) / 100;

// Fill gaps from the defaults, then clamp every key into its legal range.
export function validate(s) {
  const d = defaults();
  for (const k in d) if (s[k] === undefined) s[k] = d[k];
  if (!PRESETS[s.preset]) s.preset = 'high';
  if (!TEXTURE_TIERS[s.textureMemory]) s.textureMemory = 'high';
  if (!(s.reflections in REFLECTION_TIERS)) s.reflections = 'medium';
  if (CLUTTER_TIERS.indexOf(s.rainClutter) < 0) s.rainClutter = 'high';
  if (FPS_CAPS.indexOf(s.fpsCap) < 0) s.fpsCap = 0;
  s.fov = Math.round(clamp(s.fov, 60, 110));
  s.sharpening = round2(clamp(s.sharpening, 0, 1));
  s.renderScale = round2(clamp(s.renderScale, 0.25, 2));
  s.drawDistance = Math.round(clamp(s.drawDistance, 80, 800));
  s.shadowSize = clamp(Math.round(s.shadowSize / 256) * 256, 256, 8192);
  s.shadowFrustum = Math.round(clamp(s.shadowFrustum, 16, 80));
  s.aoSamples = Math.round(clamp(s.aoSamples, 1, 32));
  s.aoScale = round2(clamp(s.aoScale, 0.1, 2));
  s.samples = Math.round(clamp(s.samples, 0, 8));
  s.rain = Math.round(clamp(s.rain, 0, 700));
  s.lightPool = Math.round(clamp(s.lightPool, 0, 8));
  s.pixelCap = round2(clamp(s.pixelCap, 0.5, 4));
  s.exposure = round2(clamp(s.exposure, 0.4, 2.5));
  s.anisotropy = Math.round(clamp(s.anisotropy, 1, 16));
  s.volume = round2(clamp(s.volume, 0, 1));
  s.voices = round2(clamp(s.voices, 0, 1));
  s.sensitivity = round2(clamp(s.sensitivity, 0.5, 2));
  s.aspect = typeof s.aspect === 'number' && s.aspect >= 0 && s.aspect <= 32 / 9 ? s.aspect : 0;
  s.dynamicRes = !!s.dynamicRes;
  s.crt = !!s.crt;
  s.invertY = !!s.invertY;
  s.rumble = s.rumble !== false;
  s.aimAssist = s.aimAssist !== false;
  s.mist = s.mist !== false;
  s.dof = s.dof !== false;
  s.shafts = !!s.shafts;
  s.ao = !!s.ao;
  s.bloom = !!s.bloom;
  s.smaa = !!s.smaa;
  s.shareChoices = !!s.shareChoices;
  return s;
}

// Merge a partial (preset first, then explicit overrides) onto state, validate.
export function apply(state, partial) {
  const p = partial || {};
  if (typeof p.preset === 'string') {
    const key = p.preset === 'med' ? 'medium' : p.preset;
    if (PRESETS[key]) Object.assign(state, PRESETS[key], { preset: key });
  }
  for (const k of BOOLS) if (typeof p[k] === 'boolean') state[k] = p[k];
  for (const k of NUMS) if (typeof p[k] === 'number' && isFinite(p[k])) state[k] = p[k];
  for (const k of ENUMS) if (typeof p[k] === 'string') state[k] = p[k];
  // Texture memory carries its own anisotropy unless the caller overrides it.
  if (typeof p.textureMemory === 'string' && typeof p.anisotropy !== 'number') {
    const t = TEXTURE_TIERS[p.textureMemory === 'med' ? 'medium' : p.textureMemory];
    if (t) state.anisotropy = t.aniso;
  }
  return validate(state);
}

// Legacy saves stored { quality: 'med'|... }; map them onto the new schema.
export function migrate(old) {
  if (!old || typeof old !== 'object') return null;
  const s = Object.assign({}, old);
  if (s.preset === undefined && s.quality !== undefined) {
    const key = s.quality === 'med' ? 'medium' : s.quality;
    s.preset = PRESETS[key] ? key : 'high';
    if (!('shadowSize' in s)) Object.assign(s, PRESETS[s.preset]);
    delete s.quality;
  }
  if (s.preset === 'med') s.preset = 'medium';
  return s;
}

export function loadSettings() {
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    if (!raw) return null;
    return migrate(JSON.parse(raw));
  } catch (e) { return null; }
}

export function saveSettings(s) {
  try { localStorage.setItem(SETTINGS_KEY, JSON.stringify(s)); return true; }
  catch (e) { return false; }
}
