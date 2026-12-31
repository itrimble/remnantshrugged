// cinematic.js: air, water and lens. Light shafts from the key light and the
// lamps, mirror reflections on the two stretches of water, and the shallow
// focus used while somebody is talking. post.js owns when each one runs.
import * as THREE from 'three';
import { Pass, FullScreenQuad } from 'three/addons/postprocessing/Pass.js';

const VS = 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';
const RECON = `
uniform mat4 uProjInv; uniform sampler2D tDepth; varying vec2 vUv;
vec3 viewPos(vec2 uv) {
  vec4 v = uProjInv * vec4(vec3(uv, texture2D(tDepth, uv).x) * 2.0 - 1.0, 1.0);
  return v.xyz / v.w;
}
float hash(vec2 p) { return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715)))); }`;

// How thick the air is: the key light's shafts, and the glow round each lamp.
const AIR = {
  mudflat: [0.0009, 0.0008], causeway: [0.0008, 0.0008], pump: [0.0060, 0.0011], camp: [0.0036, 0.0007], gate: [0.0050, 0.0009],
};
const LAMPS = 8;

// Marches each view ray through the key light's shadow map at half size, so
// light only shows in the air it really reaches. Lamps have an exact formula.
export class ShaftPass extends Pass {
  constructor(gtao, camera) {
    super();
    this.needsSwap = false; this.gtao = gtao; this.camera = camera; this.world = null;
    this.rt = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, depthBuffer: false });
    const vecs = (C) => Array.from({ length: LAMPS }, () => new C());
    this.march = new THREE.ShaderMaterial({
      defines: { LAMPS },
      uniforms: {
        tDepth: { value: null }, uProjInv: { value: new THREE.Matrix4() }, uCamWorld: { value: new THREE.Matrix4() },
        tShadow: { value: null }, uShadow: { value: new THREE.Matrix4() }, uKey: { value: new THREE.Color() },
        uKeyDir: { value: new THREE.Vector3() }, uSide: { value: new THREE.Vector3() }, uUp: { value: new THREE.Vector3() }, uTime: { value: 0 }, uAir: { value: new THREE.Vector2() },
        uLampPos: { value: vecs(THREE.Vector4) }, uLampCol: { value: vecs(THREE.Color) },
      },
      vertexShader: VS,
      fragmentShader: RECON + `
        #include <packing>
        uniform mat4 uCamWorld; uniform mat4 uShadow; uniform sampler2D tShadow;
        uniform vec3 uKey; uniform vec3 uKeyDir; uniform vec2 uAir;
        uniform vec4 uLampPos[LAMPS]; uniform vec3 uLampCol[LAMPS];
        const int STEPS = 18;
        uniform vec3 uSide; uniform vec3 uUp; uniform float uTime;
        // gaps in the cloud, or between roof slats: long soft columns along the light
        float gaps(vec3 p) {
          float a = dot(p, uSide), b = dot(p, uUp);
          float n = sin(a * 0.62 + sin(b * 0.23) * 1.7 + uTime * 0.04) + sin(b * 0.51 + sin(a * 0.31) * 1.3) + 0.45 * sin(a * 2.3 + b * 0.9 - uTime * 0.03);
          return 0.06 + 4.5 * smoothstep(1.15, 1.95, n);
        }
        void main() {
          vec3 eye = uCamWorld[3].xyz;
          vec3 ray = (uCamWorld * vec4(viewPos(vUv), 1.0)).xyz - eye;
          float len = length(ray); ray /= max(len, 0.001);
          float reach = min(len, 42.0), stride = reach / float(STEPS), lit = 0.0;
          float at = stride * hash(gl_FragCoord.xy);
          for (int i = 0; i < STEPS; i++) {
            vec4 s = uShadow * vec4(eye + ray * at, 1.0); s.xyz /= s.w;
            float inside = step(0.0, s.x) * step(s.x, 1.0) * step(0.0, s.y) * step(s.y, 1.0);
            float open = step(s.z - 0.002, unpackRGBAToDepth(texture2D(tShadow, s.xy)));
            lit += mix(1.0, open, inside) * gaps(eye + ray * at) * exp(-at * 0.03);
            at += stride;
          }
          // forward scattering: brighter when looking towards the light
          float c = dot(ray, uKeyDir), phase = 0.55 + 1.6 * pow(max(c, 0.0), 4.0);
          vec3 sum = uKey * lit * stride * phase * uAir.x;
          for (int i = 0; i < LAMPS; i++) {
            vec3 q = eye - uLampPos[i].xyz;
            float b = dot(ray, q), h = sqrt(max(dot(q, q) - b * b, 0.0) + 0.04);
            float glow = (atan((len + b) / h) - atan(b / h)) / h;
            sum += uLampCol[i] * glow * smoothstep(uLampPos[i].w, 0.0, h) * uAir.y;
          }
          gl_FragColor = vec4(sum, 1.0);
        }`,
      depthTest: false, depthWrite: false,
    });
    this.blend = new THREE.ShaderMaterial({
      uniforms: { tAir: { value: this.rt.texture }, uTexel: { value: new THREE.Vector2() } },
      vertexShader: VS,
      fragmentShader: `
        uniform sampler2D tAir; uniform vec2 uTexel; varying vec2 vUv;
        void main() {
          vec3 s = vec3(0.0);
          for (int x = -1; x <= 2; x++) for (int y = -1; y <= 2; y++) s += texture2D(tAir, vUv + (vec2(x, y) - 0.5) * uTexel).rgb;
          gl_FragColor = vec4(s / 16.0, 0.0);
        }`,
      depthTest: false, depthWrite: false, transparent: true,
      blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor,
    });
    this.quad = new FullScreenQuad(this.march);
  }
  setSize(w, h) {
    this.rt.setSize(Math.ceil(w / 2), Math.ceil(h / 2));
    this.blend.uniforms.uTexel.value.set(1 / this.rt.width, 1 / this.rt.height);
  }
  render(renderer, writeBuffer, readBuffer) {
    const rig = this.world && this.world.lighting, map = rig && rig.key.shadow.map;
    if (!map) return;
    const u = this.march.uniforms, air = AIR[rig.area] || AIR.mudflat;
    u.tDepth.value = this.gtao.normalRenderTarget.depthTexture;
    u.uProjInv.value.copy(this.camera.projectionMatrixInverse);
    u.uCamWorld.value.copy(this.camera.matrixWorld);
    u.tShadow.value = map.texture; u.uShadow.value.copy(rig.key.shadow.matrix);
    u.uKey.value.copy(rig.key.color).multiplyScalar(rig.key.intensity);
    u.uKeyDir.value.copy(rig.key.position).sub(rig.key.target.position).normalize();
    u.uSide.value.set(0, 1, 0).cross(u.uKeyDir.value).normalize(); u.uUp.value.copy(u.uKeyDir.value).cross(u.uSide.value);
    u.uTime.value = performance.now() / 1000;
    u.uAir.value.set(air[0], air[1]);
    for (let i = 0; i < LAMPS; i++) {
      const l = this.world._pool[i];
      u.uLampPos.value[i].set(l.position.x, l.position.y, l.position.z, l.distance || 1);
      // slot 7 is the portrait light during a conversation: it has no lamp
      u.uLampCol.value[i].copy(l.color).multiplyScalar(this.focused && i === 7 ? 0 : l.intensity);
    }
    const old = renderer.autoClear;
    renderer.autoClear = false;
    this.quad.material = this.march; renderer.setRenderTarget(this.rt); this.quad.render(renderer);
    this.quad.material = this.blend; renderer.setRenderTarget(readBuffer); this.quad.render(renderer);
    renderer.autoClear = old;
  }
}

// Shallow focus: sharp at one distance, blurred behind it and a little in front.
export class FocusPass extends Pass {
  constructor(gtao, camera) {
    super();
    this.gtao = gtao; this.camera = camera; this.enabled = false;
    this.material = new THREE.ShaderMaterial({
      uniforms: {
        tDiffuse: { value: null }, tDepth: { value: null }, uProjInv: { value: new THREE.Matrix4() },
        uFocus: { value: 2 }, uAmount: { value: 0 }, uAspect: { value: 1.6 },
      },
      vertexShader: VS,
      fragmentShader: RECON + `
        uniform sampler2D tDiffuse; uniform float uFocus; uniform float uAmount; uniform float uAspect;
        const int TAPS = 36;
        float blurAt(vec2 uv) {
          float d = -viewPos(uv).z;
          return uAmount * max(smoothstep(uFocus + 0.35, uFocus + 5.0, d), 0.5 * smoothstep(uFocus - 0.3, uFocus - 1.2, d));
        }
        void main() {
          float mine = blurAt(vUv), total = 1.0, turn = hash(gl_FragCoord.xy) * 6.2832;
          vec3 sum = texture2D(tDiffuse, vUv).rgb;
          if (mine > 0.02) for (int i = 0; i < TAPS; i++) {
            float r = sqrt((float(i) + 0.5) / float(TAPS)), a = float(i) * 2.39996 + turn;
            vec2 uv = vUv + vec2(cos(a) / uAspect, sin(a)) * r * mine * 0.013;
            // a sharp neighbour must not smear into the blurred background
            float w = smoothstep(0.0, 0.35, blurAt(uv) / mine);
            vec3 c = texture2D(tDiffuse, uv).rgb;
            w *= 1.0 + min(dot(c, vec3(0.33)), 4.0);
            sum += c * w; total += w;
          }
          gl_FragColor = vec4(sum / total, 1.0);
        }`,
      depthTest: false, depthWrite: false,
    });
    this.quad = new FullScreenQuad(this.material);
  }
  setSize(w, h) { this.material.uniforms.uAspect.value = w / h; }
  render(renderer, writeBuffer, readBuffer) {
    const u = this.material.uniforms;
    u.tDiffuse.value = readBuffer.texture;
    u.tDepth.value = this.gtao.normalRenderTarget.depthTexture;
    u.uProjInv.value.copy(this.camera.projectionMatrixInverse);
    renderer.setRenderTarget(this.renderToScreen ? null : writeBuffer);
    this.quad.render(renderer);
  }
}

// Mirror image for flat water: the scene drawn again from below the surface,
// small and every third frame, then bent by the ripples in the water shader.
const WIDTH = { off: 0, low: 0, medium: 512, high: 896 };
export class WaterMirror {
  constructor() {
    this.rt = new THREE.WebGLRenderTarget(512, 320, { type: THREE.HalfFloatType });
    this.cam = new THREE.PerspectiveCamera();
    this.shared = { tMirror: { value: this.rt.texture }, uMirror: { value: new THREE.Matrix4() }, uTime: { value: 0 } };
    this.waters = []; this.frame = 0;
    this._plane = new THREE.Plane(); this._clip = new THREE.Vector4(); this._q = new THREE.Vector4();
    this._n = new THREE.Vector3(); this._p = new THREE.Vector3(); this._flip = new THREE.Matrix4();
  }
  add(mesh, areas) {
    if (!mesh) return;
    const on = { value: 0 }, shared = this.shared;
    this.waters.push({ mesh, areas, on });
    mesh.material.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, shared, { uMirrorOn: on });
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWaterPos;')
        .replace('#include <project_vertex>', '#include <project_vertex>\nvWaterPos = (modelMatrix * vec4(transformed, 1.0)).xyz;');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
        varying vec3 vWaterPos; uniform sampler2D tMirror; uniform mat4 uMirror; uniform float uMirrorOn; uniform float uTime;`)
        .replace('#include <opaque_fragment>', `
        if (uMirrorOn > 0.0) {
          vec2 p = vWaterPos.xz;
          vec2 bend = vec2(sin(p.y * 5.1 + uTime * 1.3) + sin(p.x * 3.3 - p.y * 7.7 + uTime * 1.9), sin(p.x * 4.3 - uTime * 1.1) + sin(p.x * 8.9 + p.y * 2.7 + uTime * 1.6));
          vec4 m = uMirror * vec4(vWaterPos, 1.0);
          vec2 at = m.xy / m.w + bend * vec2(0.0035, 0.008) + (vec4(normal, 0.0) * viewMatrix).xz * 0.05;
          vec3 seen = texture2D(tMirror, at).rgb * 0.5 + texture2D(tMirror, at + vec2(0.0, 0.007)).rgb * 0.25 + texture2D(tMirror, at - vec2(0.0, 0.007)).rgb * 0.25;
          float facing = clamp(normalize(cameraPosition - vWaterPos).y, 0.0, 1.0);
          outgoingLight = mix(outgoingLight, seen, uMirrorOn * (0.22 + 0.74 * pow(1.0 - facing, 2.5)));
        }
        #include <opaque_fragment>`);
    };
    mesh.material.customProgramCacheKey = () => 'water-mirror';
    mesh.material.needsUpdate = true;
  }
  render(renderer, scene, camera, area, tier, aspect, time) {
    this.shared.uTime.value = time;
    const w = WIDTH[tier] || 0;
    let hit = null;
    for (const v of this.waters) {
      const use = w > 0 && !hit && v.areas.includes(area) && camera.position.y > v.mesh.position.y + 0.05;
      v.on.value = use ? 1 : 0;
      if (use) hit = v.mesh;
    }
    if (!hit || this.frame++ % 3) return;
    const h = Math.round(w / aspect);
    if (this.rt.width !== w || this.rt.height !== h) this.rt.setSize(w, h);
    const y = hit.position.y, c = this.cam;
    camera.updateMatrixWorld();
    // mirror the view in the water, then flip it back so faces keep their winding
    c.matrixAutoUpdate = false;
    c.matrix.copy(this._flip.set(1, 0, 0, 0, 0, -1, 0, 2 * y, 0, 0, 1, 0, 0, 0, 0, 1)).multiply(camera.matrixWorld).multiply(this._flip.makeScale(1, -1, 1));
    c.matrixWorld.copy(c.matrix); c.matrixWorldInverse.copy(c.matrix).invert();
    c.matrixWorldAutoUpdate = false;
    c.projectionMatrix.copy(camera.projectionMatrix);
    this.shared.uMirror.value.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1).multiply(c.projectionMatrix).multiply(c.matrixWorldInverse);
    // near plane laid along the surface, so nothing under water is drawn
    this._plane.setFromNormalAndCoplanarPoint(this._n.set(0, 1, 0), this._p.set(0, y - 0.02, 0)).applyMatrix4(c.matrixWorldInverse);
    const e = c.projectionMatrix.elements, k = this._clip.set(this._plane.normal.x, this._plane.normal.y, this._plane.normal.z, this._plane.constant);
    const q = this._q.set((Math.sign(k.x) + e[8]) / e[0], (Math.sign(k.y) + e[9]) / e[5], -1, (1 + e[10]) / e[14]);
    k.multiplyScalar(2 / k.dot(q));
    e[2] = k.x; e[6] = k.y; e[10] = k.z + 1; e[14] = k.w;
    c.projectionMatrixInverse.copy(c.projectionMatrix).invert();
    const auto = renderer.shadowMap.autoUpdate;
    renderer.shadowMap.autoUpdate = false;
    const shown = this.waters.map((v) => v.mesh.visible);     // no water may look into its own mirror
    for (const v of this.waters) v.mesh.visible = false;
    renderer.setRenderTarget(this.rt); renderer.clear(); renderer.render(scene, c); renderer.setRenderTarget(null);
    renderer.shadowMap.autoUpdate = auto;
    this.waters.forEach((v, i) => { v.mesh.visible = shown[i]; });
  }
}
