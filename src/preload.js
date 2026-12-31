// preload.js — G2: upload every texture and compile every shader program behind
// the loading screen — all five areas, every tool, every combat effect and
// every quality variant — so nothing compiles during play. Runs once at boot,
// after the saved settings have applied (so textures are already at their tier
// size). Everything it changes is restored, and temporary targets are disposed.
import * as THREE from 'three';

export function preload(engine, fx, onDone) {
  let done = false;
  let timer = null;
  const finish = () => { if (!done) { done = true; if (timer) clearTimeout(timer); onDone(); } };
  const r = engine.renderer, scene = engine.scene, cam = engine.camera, post = engine.post;
  const tmpRT = [];
  const saved = Object.assign({}, engine.settings);
  const visFlags = [];
  const lodFlags = [];
  let cleaned = false;
  let savedMask = cam.layers.mask;

  // G2: every hidden or culled object joins the compile pass (viewmodels,
  // markers, security beams, warmup fx), then its exact flags come back.
  const hideShow = (on) => {
    if (on) {
      // G2: scene only — the camera and the viewmodels parented to it are
      // already in the scene graph; a second pass would re-save the modified
      // flags and leave every viewmodel visible after the restore.
      scene.traverse((o) => {
        visFlags.push([o, o.visible, o.frustumCulled]);
        o.visible = true;
        o.frustumCulled = false;
        // G3: freeze LOD switching so both levels of every LOD render and
        // compile behind the loading screen instead of popping in during play.
        if (o.isLOD) { lodFlags.push([o, o.autoUpdate]); o.autoUpdate = false; }
      });
    } else {
      for (const [o, v, f] of visFlags) { o.visible = v; o.frustumCulled = f; }
      visFlags.length = 0;
      for (const [o, a] of lodFlags) o.autoUpdate = a;
      lodFlags.length = 0;
    }
  };

  const cleanup = () => {
    if (cleaned) return;
    cleaned = true;
    cam.layers.mask = savedMask;
    const warm = warmRef;
    if (warm) {
      scene.remove(warm);
      warm.traverse((o) => {
        if (o.geometry) { try { o.geometry.dispose(); } catch (e) { /* gone */ } }
        if (o.material) { try { o.material.dispose(); } catch (e) { /* gone */ } }
      });
    }
    hideShow(false);
    try { post.applySettings(saved); } catch (e) { /* renderer lost */ }
    for (const t of tmpRT) { try { t.dispose(); } catch (e) { /* gone */ } }
  };

  let warmRef = null;
  try {
    // 1. Upload every texture: the shared set plus one-offs on scene materials.
    for (const k in engine.tex) {
      const t = engine.tex[k];
      if (t && t.isTexture) { try { r.initTexture(t); } catch (e) { /* blocked context */ } }
    }
    if (engine.tex.crt) for (const k in engine.tex.crt) {
      const t = engine.tex.crt[k];
      if (t && t.isTexture) { try { r.initTexture(t); } catch (e) { /* blocked */ } }
    }
    if (engine.post && engine.post._luts) for (const k in engine.post._luts) {
      try { r.initTexture(engine.post._luts[k]); } catch (e) { /* blocked */ }
    }
    const seen = new Set();
    scene.traverse((o) => {
      const m = o.material;
      if (!m) return;
      for (const mat of (Array.isArray(m) ? m : [m])) {
        for (const k of ['map', 'emissiveMap', 'roughnessMap', 'metalnessMap', 'bumpMap', 'normalMap', 'alphaMap']) {
          const t = mat[k];
          if (t && t.isTexture && !seen.has(t)) { seen.add(t); try { r.initTexture(t); } catch (e) { /* blocked */ } }
        }
      }
    });

    // 2. Warmup group: every dynamic CombatFX material/geometry family.
    if (fx && fx.buildWarmupGroup) { warmRef = fx.buildWarmupGroup(); scene.add(warmRef); }
    hideShow(true);

    // 3. Compile scene materials against the linear target the post chain
    // actually renders into — with reflections bound and with them off, so
    // both program variants exist before the first frame.
    const rt = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType });
    tmpRT.push(rt);
    r.setRenderTarget(rt);
    // G2: bind the environment explicitly for the first pass, so a boot with
    // saved reflections 'off' still precompiles the reflection-enabled
    // variants; the second pass compiles them off, and the boot state is
    // restored exactly afterwards.
    const prevEnv = scene.environment;
    scene.environment = engine._envTex || prevEnv;
    const jobs = [];
    // Extra 8: layer-1 viewmodel and layer-2 FX materials must compile behind
    // the loading screen too, so the camera mask opens for the compile pass.
    cam.layers.mask = savedMask | (1 << 1) | (1 << 2);
    const p1 = r.compileAsync(scene, cam);
    if (p1 && typeof p1.then === 'function') jobs.push(p1);
    scene.environment = null;
    const p2 = r.compileAsync(scene, cam);
    if (p2 && typeof p2.then === 'function') jobs.push(p2);
    scene.environment = prevEnv;
    r.setRenderTarget(null);

    Promise.all(jobs).catch(() => {}).then(() => {
      if (done) return; // the safety net already finished: a late render must never touch live settings
      try {
        // 4. One frame with everything visible: post passes, shadow depth and
        // the warmup fx all compile here, behind the cover.
        // the conversation blur has to compile here too, not at the first hello
        post.focus = cam.position.clone();
        post.applySettings(Object.assign({}, saved, { renderScale: 0.5, ao: true, mist: true, dof: true, shafts: true, reflections: 'medium' }));
        post.render();
        post.focus = null;
        hideShow(false);
        // 5. The remaining quality variants: only post pass materials can be
        // new now, so they render at half scale with the world hidden as usual.
        const variants = [
          { ao: true, aoSamples: 8, aoScale: 0.5, mist: true, bloom: true, smaa: true, sharpening: 0.15 },
          { ao: true, aoSamples: 16, aoScale: 0.75 },
          { ao: true, aoSamples: 24, aoScale: 1.0, samples: 2 },
          { ao: false, shafts: false, mist: false, bloom: false, smaa: false, sharpening: 0, samples: 4 },
        ];
        for (const v of variants) {
          post.applySettings(Object.assign({}, saved, v, { renderScale: 0.5 }));
          post.render();
        }
      } catch (e) { /* the safety net below still finishes the boot */ }
      cleanup();
      finish();
    });
  } catch (e) {
    cleanup();
    finish();
  }
  // Safety net: never leave the loading cover up if compile never resolves.
  timer = setTimeout(() => { cleanup(); finish(); }, 8000);
}
