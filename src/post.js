// PostPipeline (G1): the whole presentation chain in one place so engine.js
// stays under the line cap. One multisampled HDR target carries the world
// through soft GTAO contact shading, distance+height mist, layer-2 FX and the
// layer-1 viewmodel, then restrained bloom, ACES+sRGB output and SMAA. Every
// pass before the bloom is needsSwap=false so the scene's MSAA colour and depth
// survive intact; AO, mist and FX never touch the tool in your hand.
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { GTAOPass } from 'three/addons/postprocessing/GTAOPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { SMAAPass } from 'three/addons/postprocessing/SMAAPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { LUTPass } from 'three/addons/postprocessing/LUTPass.js';
import { createAreaLUTs } from './luts.js';
import { Pass, FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import { defaults as settingsDefaults } from './settings.js';
import { ShaftPass, FocusPass, WaterMirror } from './cinematic.js';
import { Sight } from './adjuster/sight.js';

export const LAYER_WORLD = 0;
export const LAYER_VIEWMODEL = 1;
export const LAYER_FX = 2;

// Put obj and every descendant exclusively on one render layer.
export function setLayerTree(obj, layer) {
  obj.traverse((o) => o.layers.set(layer));
}

const VS = 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }';

// G2: render-scale sharpening, applied after SMAA on the encoded image.
const SharpenShader = {
  uniforms: {
    tDiffuse: { value: null },
    uAmount: { value: 0.15 },
    uTexel: { value: new THREE.Vector2(1 / 1024, 1 / 1024) },
  },
  vertexShader: VS,
  fragmentShader: `
    uniform sampler2D tDiffuse; uniform float uAmount; uniform vec2 uTexel;
    varying vec2 vUv;
    void main() {
      vec4 c = texture2D(tDiffuse, vUv);
      vec3 nb = texture2D(tDiffuse, vUv + vec2(uTexel.x, 0.0)).rgb
              + texture2D(tDiffuse, vUv - vec2(uTexel.x, 0.0)).rgb
              + texture2D(tDiffuse, vUv + vec2(0.0, uTexel.y)).rgb
              + texture2D(tDiffuse, vUv - vec2(0.0, uTexel.y)).rgb;
      vec3 s = c.rgb + (c.rgb - nb * 0.25) * (uAmount * 2.0);
      gl_FragColor = vec4(clamp(s, 0.0, 1.0), c.a);
    }`,
};

// G2: with AO off the GBuffer and MistPass are skipped, so a persistent
// FogExp2 (density 0 while the mist pass runs) carries the distance mist.
const FOG_DENSITY = 0.011;

// Per-area AO strength. The open mudflat has few ground contacts, so its AO needs
// more intensity and reach to read; the built-up areas keep the tuned default.
const AO_DEFAULT = { i: 0.9, fade: [28, 55], floor: 0.35 };
const AO_AREA = {
  mudflat: { i: 2.0, fade: [45, 95], floor: 0.28 },
};

// Shared depth->view-position reconstruction (mirrors GTAOShader.getViewPosition).
const RECON = `
uniform mat4 uProjInv;
uniform mat4 uCamWorld;
vec3 viewPos(vec2 uv, float depth) {
  vec4 clip = vec4(uv * 2.0 - 1.0, depth * 2.0 - 1.0, 1.0);
  vec4 v = uProjInv * clip;
  return v.xyz / v.w;
}`;

// ---- Grounded GTAO: soft contact shading, never dirty, never on FX/viewmodel ----
class GroundedGTAOPass extends GTAOPass {
  constructor(scene, camera, w, h, ao, pd) {
    super(scene, camera, w, h, undefined, ao, pd);
    this.needsSwap = false;
    this.aoEnabled = true;
    this.blendIntensity = 0.9;
    this.blendMaterial.dispose();
    this.blendMaterial = new THREE.ShaderMaterial({
      uniforms: {
        tDiffuse: { value: null }, tDepth: { value: null },
        uProjInv: { value: new THREE.Matrix4() },
        uIntensity: { value: 0.6 }, uAoFloor: { value: 0.35 },
        uFade: { value: new THREE.Vector2(28, 55) },
      },
      vertexShader: VS,
      fragmentShader: RECON + `
        uniform sampler2D tDiffuse; uniform sampler2D tDepth;
        uniform float uIntensity; uniform float uAoFloor; uniform vec2 uFade;
        varying vec2 vUv;
        void main() {
          float d = texture2D(tDepth, vUv).x;
          if (d >= 0.9999) { gl_FragColor = vec4(1.0); return; }
          float dist = length(viewPos(vUv, d));
          float ao = texture2D(tDiffuse, vUv).r;
          float fade = 1.0 - smoothstep(uFade.x, uFade.y, dist);
          float shaded = max(pow(max(ao, 0.001), uIntensity), uAoFloor);
          float m = mix(1.0, shaded, fade);
          gl_FragColor = vec4(vec3(m), 1.0);
        }`,
      blending: THREE.CustomBlending,
      blendSrc: THREE.DstColorFactor, blendDst: THREE.ZeroFactor,
      blendEquation: THREE.AddEquation,
      depthTest: false, depthWrite: false, transparent: true,
    });
  }

  // Hide anything that must not receive AO: points, lines, sprites, noAO tags,
  // and transparent / additive / depth-write-off materials (rain, glow, FX).
  _hidden = [];
  overrideVisibility() {
    this.scene.traverseVisible((o) => {
      const m = o.material;
      const effect = m && !Array.isArray(m) && (m.transparent || m.depthWrite === false ||
        m.blending === THREE.AdditiveBlending || m.blending === THREE.CustomBlending);
      if (effect || o.isPoints || o.isLine || o.isSprite || o.userData.noAO) {
        this._hidden.push(o);
        o.visible = false;
      }
    });
  }
  restoreVisibility() {
    for (const o of this._hidden) o.visible = true;
    this._hidden.length = 0;
  }

  render(renderer, writeBuffer, readBuffer) {
    // GBuffer (depth+normals) every frame so MistPass has depth even with AO off.
    this.overrideVisibility();
    try {
      this.renderOverride(renderer, this.normalMaterial, this.normalRenderTarget, 0x7777ff, 1.0);
    } finally {
      this.restoreVisibility();
    }
    if (!this.aoEnabled) return;
    const g = this.gtaoMaterial.uniforms;
    g.cameraNear.value = this.camera.near; g.cameraFar.value = this.camera.far;
    g.cameraProjectionMatrix.value.copy(this.camera.projectionMatrix);
    g.cameraProjectionMatrixInverse.value.copy(this.camera.projectionMatrixInverse);
    g.cameraWorldMatrix.value.copy(this.camera.matrixWorld);
    this.renderPass(renderer, this.gtaoMaterial, this.gtaoRenderTarget, 0xffffff, 1.0);
    this.pdMaterial.uniforms.cameraProjectionMatrixInverse.value.copy(this.camera.projectionMatrixInverse);
    this.renderPass(renderer, this.pdMaterial, this.pdRenderTarget, 0xffffff, 1.0);
    // Multiplicative blend straight onto readBuffer (no buffer copy, depth intact).
    const u = this.blendMaterial.uniforms;
    u.tDiffuse.value = this.pdRenderTarget.texture;
    u.tDepth.value = this.normalRenderTarget.depthTexture;
    u.uProjInv.value.copy(this.camera.projectionMatrixInverse);
    u.uIntensity.value = this.blendIntensity;
    const old = renderer.autoClear;
    renderer.autoClear = false;
    renderer.setRenderTarget(readBuffer);
    this.fsQuad.material = this.blendMaterial;
    this.fsQuad.render(renderer);
    renderer.autoClear = old;
  }
}

// ---- Mist: exponential distance fog + low-lying height fog, off the sky ----
class MistPass extends Pass {
  constructor(gtao, camera) {
    super();
    this.needsSwap = false;
    this.gtao = gtao;
    this.camera = camera;
    this.material = new THREE.ShaderMaterial({
      uniforms: {
        tDepth: { value: null },
        uProjInv: { value: new THREE.Matrix4() }, uCamWorld: { value: new THREE.Matrix4() },
        uMistColor: { value: new THREE.Color(0x09101c) },
        uHeightBase: { value: 0.4 }, uHeightFalloff: { value: 0.18 }, uHeightStrength: { value: 0.32 },
        uDistFalloff: { value: 0.021 }, uDistStrength: { value: 0.85 }, uMaxMist: { value: 0.72 },
        uFar: { value: new THREE.Color(0x16294a) },
      },
      vertexShader: VS,
      fragmentShader: RECON + `
        uniform sampler2D tDepth; uniform vec3 uMistColor;
        uniform float uHeightBase; uniform float uHeightFalloff; uniform float uHeightStrength;
        uniform float uDistFalloff; uniform float uDistStrength; uniform float uMaxMist; uniform vec3 uFar;
        varying vec2 vUv;
        void main() {
          float d = texture2D(tDepth, vUv).x;
          if (d >= 0.9999) discard;
          vec3 vp = viewPos(vUv, d);
          float dist = length(vp);
          float wy = (uCamWorld * vec4(vp, 1.0)).y;
          float near = smoothstep(1.2, 4.5, dist);
          float height = exp(-max(0.0, wy - uHeightBase) * uHeightFalloff);
          float fog = near * clamp(uDistStrength * (1.0 - exp(-dist * uDistFalloff)) + uHeightStrength * height, 0.0, 1.0);
          // distant buildings sink into a faint blue haze, thinner higher up
          float far = smoothstep(40.0, 190.0, dist);
          float haze = far * (0.5 + 0.35 * exp(-max(0.0, wy) * 0.03));
          gl_FragColor = vec4(mix(uMistColor, uFar, far), max(min(fog, uMaxMist), haze));
        }`,
      depthTest: false, depthWrite: false, transparent: true, blending: THREE.NormalBlending,
    });
    this.fsQuad = new FullScreenQuad(this.material);
  }
  setMist(m) {
    const u = this.material.uniforms;
    u.uMistColor.value.copy(m.color);
    u.uHeightBase.value = m.heightBase;
    u.uHeightFalloff.value = m.heightFalloff;
    u.uMaxMist.value = m.maxMist;
    u.uDistFalloff.value = m.distFalloff;
  }
  render(renderer, writeBuffer, readBuffer) {
    const u = this.material.uniforms;
    u.tDepth.value = this.gtao.normalRenderTarget.depthTexture;
    u.uProjInv.value.copy(this.camera.projectionMatrixInverse);
    u.uCamWorld.value.copy(this.camera.matrixWorld);
    const old = renderer.autoClear;
    renderer.autoClear = false;
    renderer.setRenderTarget(readBuffer);
    this.fsQuad.render(renderer);
    renderer.autoClear = old;
  }
}

// ---- Layer-2 FX (rain, glow, steam, cones, arcs, tracers) depth-tested over the world ----
class OverlayFXPass extends Pass {
  constructor(scene, camera) { super(); this.needsSwap = false; this.scene = scene; this.camera = camera; }
  render(renderer, writeBuffer, readBuffer) {
    const old = renderer.autoClear, mask = this.camera.layers.mask;
    renderer.autoClear = false;
    this.camera.layers.set(LAYER_FX);
    renderer.setRenderTarget(readBuffer);
    renderer.render(this.scene, this.camera);
    this.camera.layers.mask = mask;
    renderer.autoClear = old;
  }
}

// ---- Layer-1 viewmodel: clearDepth so the tool never clips, always crisp, no AO/mist ----
class ViewmodelPass extends Pass {
  constructor(scene, camera) { super(); this.needsSwap = false; this.scene = scene; this.camera = camera; }
  render(renderer, writeBuffer, readBuffer) {
    const old = renderer.autoClear, mask = this.camera.layers.mask;
    renderer.autoClear = false;
    renderer.setRenderTarget(readBuffer);
    renderer.clearDepth();
    // Keep both hands in a narrow window. Widen just this draw around the
    // centre of the sights. The world, crosshair and aiming ray stay put.
    const camera = this.camera, zoom = camera.zoom;
    const halfWidth = 1 / camera.projectionMatrix.elements[0];
    const narrow = halfWidth < .89;
    camera.layers.set(LAYER_VIEWMODEL);
    if (narrow) {
      camera.zoom *= halfWidth / .89;
      camera.updateProjectionMatrix();
    }
    try {
      renderer.render(this.scene, camera);
    } finally {
      if (narrow) {
        camera.zoom = zoom;
        camera.updateProjectionMatrix();
      }
      camera.layers.mask = mask;
      renderer.autoClear = old;
    }
  }
}

export class PostPipeline {
  constructor(renderer, scene, camera, world) {
    this.renderer = renderer; this.scene = scene; this.camera = camera; this.world = world;
    this._cssW = 1; this._cssH = 1; this._curSamples = -1; this.composer = null;
    this.settings = settingsDefaults();
    this.scene.fog = new THREE.FogExp2(0x09101c, 0);
    this._stats = { drawCalls: 0, triangles: 0, textures: 0, programs: 0, pixels: 0, passes: 0 };
  }

  _buildPasses() {
    const w = Math.max(1, this._cssW), h = Math.max(1, this._cssH);
    const ao = { radius: 2.6, distanceExponent: 1.25, thickness: 1.7, distanceFallOff: 0.8, scale: this.settings.aoScale, samples: this.settings.aoSamples, screenSpaceRadius: false };
    const pd = { lumaPhi: 10, depthPhi: 2, normalPhi: 3, radius: 6, radiusExponent: 2, rings: 2, samples: this.settings.aoSamples };
    this.renderPass = new RenderPass(this.scene, this.camera);
    this.gtao = new GroundedGTAOPass(this.scene, this.camera, w, h, ao, pd);
    this.mist = new MistPass(this.gtao, this.camera);
    this.shafts = new ShaftPass(this.gtao, this.camera);
    this.focusPass = new FocusPass(this.gtao, this.camera);
    this.fxPass = new OverlayFXPass(this.scene, this.camera);
    this.sight = new Sight(this.camera);
    this.vmPass = new ViewmodelPass(this.scene, this.camera);
    this.bloom = new UnrealBloomPass(new THREE.Vector2(w, h), 0.28, 0.35, 1.05);
    this.output = new OutputPass();
    // G3: one gentle display-referred grade per mood; all four LUTs share format
    // and filtering, so area swaps never recompile — only a texture uniform swap.
    this._luts = createAreaLUTs();
    this.lut = new LUTPass({ lut: this._luts.outdoor, intensity: 0.38 });
    this.smaa = new SMAAPass(w, h);
    this.sharpen = new ShaderPass(SharpenShader);
    for (const p of [this.renderPass, this.gtao, this.mist, this.shafts, this.fxPass, this.sight, this.vmPass, this.focusPass, this.bloom, this.output, this.lut, this.smaa, this.sharpen]) this.composer.addPass(p);
    this.applySettings(this.settings);
  }

  applySize() {
    const st = this.settings;
    // G2: render scale times the device ratio (capped at 1.5), clamped and
    // additionally capped by the legacy pixelCap key.
    const raw = st.renderScale * Math.min(window.devicePixelRatio || 1, 1.5);
    const dpr = Math.min(2, Math.max(0.5, raw), st.pixelCap || 2);
    const samples = Math.min(st.samples, this.renderer.capabilities.maxSamples || 0);
    this.renderer.setPixelRatio(dpr);
    this.renderer.setSize(this._cssW, this._cssH);
    const bw = Math.max(1, Math.round(this._cssW * dpr)), bh = Math.max(1, Math.round(this._cssH * dpr));
    if (this.sharpen) this.sharpen.uniforms.uTexel.value.set(1 / bw, 1 / bh);
    if (!this.composer) {
      const rt = new THREE.WebGLRenderTarget(bw, bh, { type: THREE.HalfFloatType, samples });
      this.composer = new EffectComposer(this.renderer, rt);
      this._buildPasses();
    } else if (samples !== this._curSamples) {
      const rt = new THREE.WebGLRenderTarget(bw, bh, { type: THREE.HalfFloatType, samples });
      this.composer.reset(rt);
    }
    this.composer.setPixelRatio(dpr);
    this.composer.setSize(this._cssW, this._cssH);
    this._curSamples = samples;
    this.camera.aspect = this._cssW / this._cssH;
    this.camera.updateProjectionMatrix();
  }

  resize(w, h) { this._cssW = Math.max(1, w); this._cssH = Math.max(1, h); this.applySize(); }

  // G2: take the full validated settings object and apply it live. Preset and
  // override merging happens in settings.apply; this only pushes the result into
  // the chain. AO off skips the GBuffer and mist pass entirely (fog covers it).
  applySettings(s) {
    const oldSamples = this.settings.samples, oldScale = this.settings.renderScale, oldCap = this.settings.pixelCap;
    Object.assign(this.settings, s);
    const st = this.settings;
    this._baseScale = st.renderScale; // G2: dynamic-res recovers toward the user's target
    this.renderer.toneMappingExposure = st.exposure;
    if (this.gtao) {
      this.gtao.enabled = !!(st.ao || st.shafts);   // either one needs the depth picture
      this.gtao.aoEnabled = !!st.ao;
      this.gtao.blendIntensity = 0.9;
      this.gtao.updateGtaoMaterial({ samples: st.aoSamples, scale: st.aoScale });
      this.gtao.updatePdMaterial({ samples: st.aoSamples });
    }
    if (this.mist) this.mist.enabled = st.mist !== false && this.gtao.enabled;
    if (this.shafts) this.shafts.enabled = !!st.shafts;
    if (this.bloom) { this.bloom.enabled = !!st.bloom; this.bloom.strength = 0.28; this.bloom.radius = 0.35; this.bloom.threshold = 1.05; }
    if (this.smaa) this.smaa.enabled = !!st.smaa;
    if (this.sharpen) { this.sharpen.enabled = st.sharpening > 0; this.sharpen.uniforms.uAmount.value = st.sharpening; }
    if (st.samples !== oldSamples || st.renderScale !== oldScale || st.pixelCap !== oldCap) this._needSize = true;
    return this.settings;
  }

  render() {
    this.renderer.info.reset();
    this.camera.layers.set(LAYER_WORLD);
    if (this._needSize) { this.applySize(); this._needSize = false; }
    const lit = this.world && this.world.lighting;
    const aoA = AO_AREA[(lit && lit.area) || ''] || AO_DEFAULT;
    if (this.gtao && this.gtao.blendMaterial) {
      this.gtao.blendIntensity = aoA.i;
      const u = this.gtao.blendMaterial.uniforms;
      u.uFade.value.set(aoA.fade[0], aoA.fade[1]);
      u.uAoFloor.value = aoA.floor;
    }
    if (lit && lit.mist && this.mist) this.mist.setMist(lit.mist);
    if (this.lut) {
      const a = (lit && lit.area) || '';
      this.lut.lut = this._luts[a === 'pump' || a === 'camp' || a === 'gate' ? a : 'outdoor'];
    }
    // G2: AO off skips GBuffer + mist, so FogExp2 carries the distance mist
    // instead; density 0 while the mist pass runs keeps the look identical.
    if (this.scene.fog) {
      const fogMist = !(this.gtao && this.gtao.enabled) && this.settings.mist !== false;
      this.scene.fog.density = fogMist ? FOG_DENSITY : 0;
      if (lit && lit.mist) this.scene.fog.color.copy(lit.mist.color);
    }
    this._lens();
    // Reflections, normals, colour and first-person tools show one pose.
    // Update the skeletons once, then restore Three's policy for other draws.
    const auto = this.scene.matrixWorldAutoUpdate;
    if (auto) this.scene.updateMatrixWorld();
    this.scene.matrixWorldAutoUpdate = false;
    try {
      if (this.world && this.world.water) {
        if (!this.mirror) {
          this.mirror = new WaterMirror();
          this.mirror.add(this.world.water, ['mudflat', 'causeway']);
          this.mirror.add(this.world.pumpWater, ['pump']);
        }
        this.mirror.render(this.renderer, this.scene, this.camera, lit.area, this.settings.reflections, this._cssW / this._cssH, performance.now() / 1000);
      }
      this.composer.render();
    } finally {
      this.scene.matrixWorldAutoUpdate = auto;
    }
    const info = this.renderer.info;
    this._stats.drawCalls = info.render.calls;
    this._stats.triangles = info.render.triangles;
    this._stats.textures = info.memory.textures;
    this._stats.programs = info.programs ? info.programs.length : 0;
    const ps = this.composer.passes;
    let np = 0;
    for (let i = 0; i < ps.length; i++) if (ps[i].enabled) np++;
    this._stats.passes = np;
    this._stats.pixels = this._estimatePixels();
  }

  // `focus` is the point a conversation is centred on, or null. The blur eases in
  // and out, and the pass is skipped altogether once it has gone.
  _lens() {
    const p = this.focusPass, u = p.material.uniforms, want = this.focus && this.settings.dof ? 1 : 0;
    const now = performance.now(), dt = Math.min(0.25, (now - (this._lensAt || now)) / 1000); this._lensAt = now;
    u.uAmount.value += (want - u.uAmount.value) * (1 - Math.exp(-7 * dt));   // same speed at any frame rate
    p.enabled = this.gtao.enabled && u.uAmount.value > 0.02;
    this.shafts.world = this.world; this.shafts.focused = !!this.focus;
    if (this.focus) u.uFocus.value = Math.max(0.4, this.focus.distanceTo(this.camera.position) - 0.1);
  }

  _estimatePixels() {
    const rt = this.composer.readBuffer, w = rt.width, h = rt.height;
    let px = w * h;
    if (this.gtao.enabled) px += (this.gtao.aoEnabled ? 4 : 1) * w * h;
    if (this.mist.enabled) px += w * h;
    if (this.shafts.enabled) px += Math.round(w * h * 1.25);
    if (this.focusPass.enabled) px += w * h;
    if (this.fxPass.enabled) px += w * h;
    if (this.sight.enabled) px += w * h + this.sight.exposure.width * this.sight.exposure.height;
    if (this.vmPass.enabled) px += w * h;
    if (this.bloom.enabled) px += Math.round(w * h * 1.5);
    if (this.output.enabled) px += w * h;
    if (this.lut && this.lut.enabled) px += w * h;
    if (this.smaa.enabled) px += w * h * 3;
    if (this.sharpen && this.sharpen.enabled) px += w * h;
    return px;
  }

  // G2: dynamic resolution — drop the render scale when frames run long, climb
  // back slowly. frameMs is the smoothed frame time, budgetMs the target.
  updateDynamicRes(frameMs, budgetMs) {
    if (!this.settings.dynamicRes || !isFinite(frameMs) || !isFinite(budgetMs) || budgetMs <= 0) return false;
    this._drN = (this._drN || 0) + 1;
    if (this._drN < 30) return false;
    this._drN = 0;
    let s = this.settings.renderScale;
    if (frameMs > budgetMs * 1.2 && s > 0.5) {
      this.settings.renderScale = Math.round((s - 0.05) * 100) / 100;
      this._needSize = true;
      return true;
    }
    if (frameMs < budgetMs * 0.85 && s < (this._baseScale || 1.5)) {
      this._drUp = (this._drUp || 0) + 1;
      if (this._drUp >= 4) {
        this._drUp = 0;
        this.settings.renderScale = Math.round((s + 0.05) * 100) / 100;
        this._needSize = true;
        return true;
      }
    } else this._drUp = 0;
    return false;
  }

  getStats() { return Object.assign({}, this._stats); }
}
