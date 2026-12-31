// security_fx.js — device visual detail and state-driven sync, split out of
// security.js to keep it under the line cap. Emissive meshes, additive sprites
// and module-level scratch only: zero PointLights, zero per-frame allocations.
import * as THREE from 'three';

const _v = new THREE.Vector3();

export function glowSprite(world, color, scale) {
  const s = new THREE.Sprite(new THREE.SpriteMaterial({
    map: world.atmo.tex.glow, color, transparent: true, opacity: 0.32,
    depthWrite: false, blending: THREE.AdditiveBlending,
  }));
  s.scale.set(scale, scale, 1);
  return s;
}

// ---- camera cones: one shared frustum, alpha map and compiled program ----
let _coneAlpha = null;
let _coneGeo = null;

// 128x128 luminance bake: soft apex entry, (1-y)^2 length taper to exact zero
// at the open mouth, seamless circumferential mist breakup. flipY=true means
// canvas py 0 (y=0) lands on v=1, the lens apex.
function getConeAlphaMap() {
  if (_coneAlpha) return _coneAlpha;
  const w = 128, h = 128;
  const cv = document.createElement('canvas');
  cv.width = w; cv.height = h;
  const ctx = cv.getContext('2d');
  const img = ctx.createImageData(w, h), d = img.data;
  const ss = (x) => { const t = Math.max(0, Math.min(1, x / 0.06)); return t * t * (3 - 2 * t); };
  let i = 0;
  for (let py = 0; py < h; py++) {
    const y = py / (h - 1);
    const tip = 0.5 + 0.5 * ss(y);
    const len = (1 - y) * (1 - y);
    for (let px = 0; px < w; px++) {
      const u = px / w;
      const mist = 0.88 + 0.12 * (0.5 + 0.5 * Math.sin(u * Math.PI * 6 + y * 2.4) * Math.cos(u * Math.PI * 10 - y * 1.6));
      const v = Math.round(255 * Math.min(1, tip * len * mist));
      d[i++] = v; d[i++] = v; d[i++] = v; d[i++] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  _coneAlpha = new THREE.CanvasTexture(cv);
  _coneAlpha.wrapS = THREE.RepeatWrapping;
  _coneAlpha.wrapT = THREE.ClampToEdgeWrapping;
  return _coneAlpha;
}

// Open-ended frustum: the 0.06 m top radius matches the lens sphere so there is
// no degenerate-apex UV pinch, and view-angle edge fade keeps the silhouette
// borders soft from every angle. One geometry, one alphaMap, one program.
export function createCameraCone(color) {
  if (!_coneGeo) {
    _coneGeo = new THREE.CylinderGeometry(0.06, 1.9, 6.5, 24, 1, true);
    _coneGeo.translate(0, -3.25, 0);
    _coneGeo.rotateX(-1.05);
  }
  const mat = new THREE.MeshBasicMaterial({
    color: new THREE.Color(color), alphaMap: getConeAlphaMap(), transparent: true, opacity: 0.17,
    depthWrite: false, side: THREE.FrontSide, blending: THREE.AdditiveBlending,
  });
  mat.onBeforeCompile = (sh) => {
    sh.vertexShader = 'varying vec3 vConeN;\nvarying vec3 vConeView;\n' + sh.vertexShader
      .replace('#include <project_vertex>',
        '#include <project_vertex>\n  vConeN = normalMatrix * normal;\n  vConeView = -mvPosition.xyz;');
    sh.fragmentShader = 'varying vec3 vConeN;\nvarying vec3 vConeView;\n' + sh.fragmentShader
      .replace('#include <alphamap_fragment>',
        '#include <alphamap_fragment>\n  float coneEdge = clamp(dot(normalize(vConeN), normalize(vConeView)), 0.0, 1.0);\n  diffuseColor.a *= coneEdge * coneEdge;');
  };
  mat.customProgramCacheKey = () => 'rs-cone-fade-v1';
  const cone = new THREE.Mesh(_coneGeo, mat);
  cone.position.set(0, 0, 0.2);
  cone.layers.set(2);
  return cone;
}

export function detailDevice(dev, world) {
  // Extra 21: camera, turret and drone meshes are built whole by
  // security_meshes.js, so the only detail left to add here is the tripwire
  // emitter caps and beam glow.
  if (dev.kind !== 'tripwire') return;
    dev.capMats = dev.emitterPos.map((ep) => {
      const cap = new THREE.Mesh(new THREE.SphereGeometry(0.055, 8, 6),
        new THREE.MeshBasicMaterial({ color: 0xff3050 }));
      cap.position.set(ep.x, ep.y + 0.52, ep.z);
      cap.userData.noAO = true;
      world.scene.add(cap);
      return cap.material;
    });
    dev.beamGlow = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.09, dev.z1 - dev.z0),
      new THREE.MeshBasicMaterial({
        color: 0xff3050, transparent: true, opacity: 0.22,
        depthWrite: false, blending: THREE.AdditiveBlending,
      }));
    dev.beamGlow.position.copy(dev.beam.position);
    dev.beamGlow.layers.set(2);
    world.scene.add(dev.beamGlow);
}

// Per-frame visual sync plus the gated ambient tick. dt = 0 snaps to the exact
// state (used by setDisabled / setFriendly / resetArea / save restore).
export function applyDeviceVisualState(dev, sec, engine, dt) {
  const t = sec.t;
  const probe = dev.kind === 'tripwire' ? dev.mid : dev.pos;
  const jam = sec.fx.isJammed(probe);
  const foam = sec.fx.isFoamed(probe);
  const powered = !dev.dead && sec.t >= dev.disabledUntil && !jam;
  const dist = engine ? Math.hypot(engine.position.x - dev.pos.x, engine.position.z - dev.pos.z) : 99;
  let moving = false;
  const spark = jam && dt > 0 && t - (dev._sparkAt || 0) > 0.75;
  if (spark) dev._sparkAt = t;
  if (dev.kind === 'camera') {
    const on = powered && !foam;
    const alerted = dev.alerted && on;
    const lensCol = !powered || foam ? 0x14181e : dev.friendly ? 0x7fe08a : alerted ? 0xff3050 : 0x35e0e0;
    dev.lensMat.color.setHex(lensCol);
    if (on && !dev.dead) dev.lensMat.color.multiplyScalar(2);
    const coneCol = dev.friendly ? 0x7fe08a : alerted ? 0xff3050 : dev.syncSweep ? 0xffb040 : 0x6fa8e8;
    dev.cone.visible = on && !dev.friendly;
    dev.cone.material.color.setHex(coneCol);
    dev.cone.material.opacity = dev.dead || jam || foam ? 0
      : alerted ? 0.30 * (0.65 + 0.35 * Math.sin(t * 24)) : 0.17 * (0.85 + 0.15 * Math.sin(t * 3));
    dev.head.rotation.x = dev.dead ? 0.45 : jam ? 0.25 : 0;
    dev.ledMat.color.setHex(!powered || foam ? 0x14181e : dev.friendly ? 0x7fe08a : alerted ? 0xff3050 : 0x35e0e0);
    dev.lensHalo.visible = on;
    if (on) dev.lensHalo.material.color.setHex(lensCol);
    if (spark) sec.fx.spark(dev.pos, 0x9ad8ff, 3);
  } else if (dev.kind === 'tripwire') {
    const armed = powered && !dev.disarmed && !dev.friendly && !foam;
    const capCol = dev.dead || dev.disarmed ? 0x2a2e34 : dev.friendly ? 0x7fe08a : jam || foam ? 0xffb040 : 0xff3050;
    const pulse = armed ? 1.6 + 0.6 * Math.sin(t * 5) : (jam || foam) && Math.sin(t * 31) > 0 ? 1.8 : 1;
    for (const cm of dev.capMats) cm.color.setHex(capCol).multiplyScalar(pulse);
    const beamOn = armed;
    dev.beam.visible = beamOn;
    dev.beamGlow.visible = beamOn;
    if (beamOn) {
      dev.beamMat.opacity = 0.7 + 0.2 * Math.sin(t * 6);
      dev.beamGlow.material.opacity = 0.16 + 0.08 * Math.sin(t * 6);
    }
    if (spark) sec.fx.spark(dev.mid, 0x9ad8ff, 3);
  } else if (dev.kind === 'turret') {
    if (dev.dead) { dev.head.rotation.x = 0.5; dev.laserMat.opacity = 0; }
    const dark = !powered || foam;
    const flick = 0.75 + 0.25 * Math.sin(t * (8 + dev.lockT * 30));
    dev.opticMat.color.setHex(dark ? 0x14181e : dev.friendly ? 0x7fe08a : 0xff3050);
    if (!dark) dev.opticMat.color.multiplyScalar((0.8 + dev.lockT * 2.2) * flick);
    dev.rearMat.color.setHex(dark ? 0x2a2e34 : dev.friendly ? 0x7fe08a : 0xff3050);
    if (!dark && dev.friendly) dev.rearMat.color.multiplyScalar(1.6);
    if (dt > 0 && dev._fired) {
      dev._fired = false;
      dev.recoil = 1;
      _v.set(dev.pos.x + Math.sin(dev.head.rotation.y) * 0.55, dev.pos.y + 1.4, dev.pos.z + Math.cos(dev.head.rotation.y) * 0.55);
      sec.fx.muzzleFlash(_v, 0xffc46a);
    }
    dev.recoil = Math.max(0, dev.recoil - (dt || 0) * 8);
    dev.barrels.position.z = -dev.recoil * 0.09;
    if (spark) sec.fx.spark(dev.pos, 0x9ad8ff, 3);
  } else {
    moving = powered && !dev.friendly;
    const vcol = !powered || foam ? 0x14181e : dev.friendly ? 0x7fe08a
      : dev.state === 'chase' ? (dev._fireAt && t - dev._fireAt < 0.5 ? 0xff3050 : 0xffb040) : 0x6fa8e8;
    dev.visorMat.color.setHex(vcol);
    if (vcol !== 0x14181e) dev.visorMat.color.multiplyScalar(2);
    dev.mastMat.color.setHex(vcol === 0x14181e ? 0x2a2e34 : vcol);
    // Extra 21 gait: diagonal trot — hips swing ±0.28 rad, knees flex up to
    // 0.34 rad through the swing phase; feet stay planted when stopped or
    // snapped (dt === 0).
    for (const j of dev.legJoints) {
      const ph = t * 8.5 + j.phase;
      const hipWant = moving ? Math.sin(ph) * 0.28 : 0;
      const kneeWant = moving ? Math.max(0, Math.sin(ph + Math.PI * 0.5)) * 0.34 : 0;
      if (dt > 0 && moving) {
        j.hip.rotation.x += (hipWant - j.hip.rotation.x) * Math.min(1, dt * 14);
        j.knee.rotation.x += (kneeWant - j.knee.rotation.x) * Math.min(1, dt * 14);
      } else {
        j.hip.rotation.x = 0;
        j.knee.rotation.x = 0;
      }
    }
    dev.bodyGroup.position.y = moving && dt > 0 ? Math.sin(t * 17) * 0.025 : 0;
    if (dt > 0 && dev._fired) {
      dev._fired = false;
      _v.set(dev.pos.x, dev.pos.y + 0.9, dev.pos.z);
      sec.fx.muzzleFlash(_v, 0x6fa8e8);
    }
    if (spark) sec.fx.spark(dev.pos, 0x9ad8ff, 3);
  }
  // distance-gated ambient servo / footstep ticks, never during pause or restore
  const every = dev.kind === 'drone' ? 0.55 : dev.kind === 'tripwire' ? 2.2 : 1.4;
  if (engine && dt > 0 && sec.audio && powered && !foam && dist < 14 && t - (dev._tickAt || 0) > every
      && !(dev.kind === 'tripwire' && dev.disarmed) && (dev.kind !== 'drone' || moving)) {
    dev._tickAt = t;
    sec.audio.secAmbientTick(dev.kind, dist);
  }
}