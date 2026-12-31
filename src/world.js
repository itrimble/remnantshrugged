// World: Saltgate at night, low tide. All five areas build here; collision proxies stay separate from visual meshes.
import * as THREE from 'three';
import { Atmosphere } from './atmosphere.js';
import { LightingRig } from './lighting.js';
import { buildCauseway, buildPump } from './areas_outer.js';
import { buildCamp, buildGate } from './areas_inner.js';
import { buildSkyline } from './skyline.js';
import { createMaterialLibrary, enhanceMaterial, bakeShoreAlphaMap } from './materials.js';
import { buildClutter } from './clutter.js'; import { crateStack } from './real_props.js'; import { dressMudflat } from './props.js';
import { groundPier, groundCauseway } from './shore_works.js';
import { gangway } from './opening/plank.js';
import { makeLOD, rbox, rcyl, scyl } from './lod.js';
import { batchStaticWorld } from './batcher.js';
import { AreaCuller } from './culling.js';

export const AREA_IDS = ['mudflat', 'causeway', 'pump', 'camp', 'gate'];
export const WATER_LEVEL = 0.16;

export function groundHeight(x, z) {
  let h = 0.14 * Math.sin(x * 0.11) * Math.cos(z * 0.13) + 0.10 * Math.sin((x + z) * 0.07);
  // flat-topped raised bank at the spawn point
  const dSpawn = Math.hypot(x - 2, z - 16);
  h += 0.55 * Math.min(1, Math.max(0, (9 - dSpawn) / 5.5));
  // sunken ferry channel (shallow wading water pools here)
  const dChan = Math.hypot((x + 16) / 9, (z + 8) / 6);
  h -= 0.22 * Math.max(0, 1 - dChan);
  return h;
}

export class World {
  constructor(scene, tex) {
    this.scene = scene;
    this.tex = tex; this.mats = createMaterialLibrary(tex);
    this.colliders = [];
    this.sun = null;
    this.waterLevel = WATER_LEVEL;
    this.groundHeight = groundHeight;
    this._dummy = new THREE.Object3D(); this.atmo = new Atmosphere(scene, tex);
    this.lightDefs = []; this.anchors = {};
    this._buildLights();
    this._buildSky();
    this._buildGround();
    buildSkyline(this);
    this._buildBarrier();
    this._buildCauseway();
    this._buildFerry();
    this._buildPier();
    this._buildShoreProps();
    this._buildPerimeter(); dressMudflat(this);
    buildCauseway(this);
    buildPump(this);
    buildCamp(this);
    buildGate(this); for (const d of this.lightDefs) d.areaIdx = Math.max(0, AREA_IDS.indexOf(d.area || this.areaAt(d)));
    this._shadowize();
    this._buildSpawns(); this.clutter = buildClutter(this);
    this.batchStats = batchStaticWorld(this);
    this.culler = new AreaCuller(this);
  }

  _mat(opts) { return enhanceMaterial(new THREE.MeshStandardMaterial(opts), this.tex); }

  _mesh(geo, mat, x, y, z, { cast = false, receive = false, parent = null } = {}) {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    m.castShadow = cast;
    m.receiveShadow = receive;
    (parent || this.scene).add(m);
    return m;
  }

  _collide(mesh) { this.colliders.push(mesh); return mesh; }

  _shadowize() {
    const sz = new THREE.Vector3(), ctr = new THREE.Vector3(), bb = new THREE.Box3();
    this.scene.updateMatrixWorld(true);
    this.scene.traverse((o) => {
      if (!o.isMesh || o.userData.noAO || o.userData.noShadow || !(o.layers.mask & 1)) return;
      o.receiveShadow = true;
      if (o.isInstancedMesh) return;
      bb.setFromObject(o); bb.getSize(sz); bb.getCenter(ctr);
      o.castShadow = sz.y > 1.2 && !(sz.y < 1.5 && ctr.y > 5);
    });
  }

  _proxy(geo, visual) {
    visual.updateWorldMatrix(true, false);
    const p = new THREE.Mesh(geo); p.visual = visual;   // what it looks like, for surface.js
    visual.matrixWorld.decompose(p.position, p.quaternion, p.scale);
    this.colliders.push(p);
    return p;
  }

  _seawallMat() {
    return this._mat({ map: this.tex.seawall, roughnessMap: this.tex.seawallRough, roughness: 1, metalness: 0.05, color: 0x9aa2aa });
  }

  _buildLights() {
    this.lighting = new LightingRig(this.scene);
    this.sun = this.lighting.key;
    this.hemi = this.lighting.hemi;
    // Fixed pool of 8 point lights: light count never changes (no recompiles).
    this._pool = [];
    this._poolCap = 8;
    for (let i = 0; i < 8; i++) {
      const l = new THREE.PointLight(0xffffff, 0, 10, 1.4);
      l.layers.enable(1); l.layers.enable(2);
      this.scene.add(l);
      this._pool.push(l);
    }
    this._lDist = new Float64Array(64); this._lIdx = new Int32Array(64);
    this._lSlot = new Int32Array(8).fill(-1); this._lIn = new Uint8Array(64);
    this._lAs = new Uint8Array(64); this._lWant = new Int32Array(8);
    this.lightDefs.push(
      { x: -12.6, y: 3.1, z: 2.2, color: 0xffa040, intensity: 7, distance: 11, area: 'mudflat' },
      { x: -11.4, y: 3.3, z: 2.4, color: 0xffa040, intensity: 8, distance: 11, area: 'mudflat' },
      { x: 1, y: 2.85, z: -7, color: 0xff9a3a, intensity: 7, distance: 13, area: 'mudflat' },
      { x: 3.4, y: groundHeight(3.4, 10.8) + 2.4, z: 10.8, color: 0xffa040, intensity: 11, distance: 15, area: 'mudflat' },
      { x: -7.2, y: 2.8, z: 6.8, color: 0x6fa8e8, intensity: 7, distance: 13, area: 'mudflat' },
      { x: 1.5, y: 8.2, z: -31.5, color: 0x6ea4e2, intensity: 20, distance: 28, area: 'mudflat' },
      { x: 12, y: 9.8, z: -31.8, color: 0xff78b8, intensity: 16, distance: 24, area: 'mudflat' },
      { x: 25, y: 8.2, z: -31.5, color: 0x6ea4e2, intensity: 20, distance: 28, area: 'mudflat' },
    );
    this.atmo.lampPost(3.4, groundHeight(3.4, 10.8), 10.8, 0xffa040); this.atmo.lampPost(-7.2, groundHeight(-7.2, 6.8), 6.8, 0x6fa8e8);
  }

  _updateLightPool(playerPos, dt) {
    const defs = this.lightDefs;
    if (!defs.length) return;
    const n = Math.min(defs.length, this._lDist.length);
    const py = playerPos.y + 1.5;
    // rank by area gap (dominates) then 3D distance: insertion sort, no allocs
    const dist = this._lDist, idx = this._lIdx, curA = AREA_IDS.indexOf(this.areaAt(playerPos));
    for (let i = 0; i < n; i++) {
      const d = defs[i];
      const dx = d.x - playerPos.x, dy = d.y - py, dz = d.z - playerPos.z;
      dist[i] = Math.abs(d.areaIdx - curA) * 1e6 + dx * dx + dy * dy + dz * dz;
      idx[i] = i;
    }
    for (let i = 1; i < n; i++) {
      const ki = idx[i], di = dist[ki];
      let j = i - 1;
      while (j >= 0 && dist[idx[j]] > di) { idx[j + 1] = idx[j]; j--; }
      idx[j + 1] = ki;
    }
    // stable assignment: staying descriptors keep their slot; newcomers ramp dark
    const inTop = this._lIn, used = this._lAs, want = this._lWant, top = Math.min(n, this._pool.length, this._poolCap); inTop.fill(0); used.fill(0);
    for (let i = 0; i < top; i++) inTop[idx[i]] = 1;
    for (let s = 0; s < this._pool.length; s++) {
      const cur = this._lSlot[s];
      want[s] = -1;
      if (cur >= 0 && inTop[cur] && !used[cur]) { want[s] = cur; used[cur] = 1; }
    }
    for (let i = 0; i < top; i++) {
      if (used[idx[i]]) continue;
      for (let s = 0; s < this._pool.length; s++) if (want[s] === -1) { want[s] = idx[i]; used[idx[i]] = 1; break; }
    }
    const k = dt > 0 ? Math.min(1, dt * 5) : 1;
    for (let s = 0; s < this._pool.length; s++) {
      const l = this._pool[s];
      const di = want[s];
      if (di !== this._lSlot[s]) {
        this._lSlot[s] = di;
        if (di >= 0) l.intensity = 0;
      }
      if (di >= 0) {
        const d = defs[di];
        l.position.set(d.x, d.y, d.z);
        l.color.setHex(d.color);
        l.distance = d.distance;
        l.intensity += (d.intensity - l.intensity) * k;
      } else {
        l.intensity += (0 - l.intensity) * k;
      }
    }
  }

  _buildSky() {
    const dome = new THREE.Mesh(
      new THREE.SphereGeometry(320, 32, 16),
      new THREE.MeshBasicMaterial({ map: this.tex.sky, side: THREE.BackSide, fog: false })
    );
    dome.userData.noAO = true;
    this._dome = dome;
    this.scene.add(dome);
    const far = new THREE.Mesh(
      new THREE.PlaneGeometry(560, 260),
      this._mat({ color: 0x060a12, roughness: 0.42, metalness: 0.22 })
    );
    far.rotation.x = -Math.PI / 2;
    far.position.set(0, -0.45, -155);
    this.scene.add(far);
  }

  _buildGround() {
    const geo = new THREE.PlaneGeometry(150, 130, 72, 64);
    geo.rotateX(-Math.PI / 2);
    const pos = geo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      pos.setY(i, groundHeight(pos.getX(i), pos.getZ(i)));
    }
    geo.computeVertexNormals();
    const ground = new THREE.Mesh(geo, this._mat({
      map: this.tex.mud, roughnessMap: this.tex.mudRough, roughness: 1, metalness: 0.02, userData: { envScale: 0.3 },
    }));
    ground.receiveShadow = true;
    this.scene.add(ground);
    this._collide(ground);

    const water = new THREE.Mesh(new THREE.PlaneGeometry(150, 130), this._mat({
      color: 0x070d16, roughness: 0.11, metalness: 0.24, userData: { envScale: 2.2 },
      transparent: true, opacity: 0.88, normalMap: this.tex.rippleN, normalScale: new THREE.Vector2(0.45, 0.45),
      alphaMap: bakeShoreAlphaMap(groundHeight, WATER_LEVEL), depthWrite: false,
    }));
    water.rotation.x = -Math.PI / 2;
    water.position.set(0, WATER_LEVEL, 0);
    this.scene.add(water);
    this.water = water;
  }

  _buildBarrier() {
    const seaMat = this._seawallMat(); const wallMat = this._mat({ map: this.tex.seawall, roughnessMap: this.tex.seawallRough, color: 0xbcc6d0, roughness: 0.92, metalness: 0.06 });
    // main Saltgate barrier, segmented around the sluice aperture
    const segs = [
      [16, 16, 3.5, 2, 8, -36.5],     // left of the aperture
      [26, 16, 3.5, 27, 8, -36.5],    // right of the aperture
      [4, 3.2, 3.5, 12, 1.6, -36.5],  // under it (deck level)
      [4, 8.6, 3.5, 12, 11.7, -36.5], // above it
    ];
    for (const [bw, bh, bd, bx, by, bz] of segs) {
      this._collide(this._mesh(new THREE.BoxGeometry(bw, bh, bd), wallMat, bx, by, bz, { receive: true }));
    }
    // hazard-frame portal around the aperture
    const chev = this._mat({ map: this.tex.chevron, roughness: 0.8 });
    this._collide(this._mesh(new THREE.BoxGeometry(0.5, 4.6, 0.3), chev, 9.75, 5.3, -34.6));
    this._collide(this._mesh(new THREE.BoxGeometry(0.5, 4.6, 0.3), chev, 14.25, 5.3, -34.6));
    this._mesh(new THREE.BoxGeometry(5, 0.5, 0.3), chev, 12, 7.65, -34.6);
    // pulsing magenta seam over the lintel
    const seam = this._mesh(new THREE.BoxGeometry(4.4, 0.14, 0.12),
      new THREE.MeshBasicMaterial({ color: new THREE.Color(0xe03c92).multiplyScalar(1.6) }), 12, 8.15, -34.5);
    this.atmo.pulse(seam.material, 0xe03c92, 0.9, 0.4);
    // low rubble breakwater closing the left side; skyline reads over it
    const mound = this._mesh(new THREE.BoxGeometry(44, 3.2, 3), seaMat, -26, 1.2, -36.5, { receive: true });
    this._collide(mound);
    const ribs = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 13, 1.5),
      this._mat({ map: this.tex.seawall, roughnessMap: this.tex.seawallRough, color: 0xd2dce8, roughness: 0.84, metalness: 0.08 }), 10);
    const d = this._dummy;
    let ri = 0;
    for (let i = 0; i < 11; i++) {
      if (i === 4) continue; // aperture column stays clear
      d.position.set(-4 + i * 4, 6.5, -34.3);
      d.rotation.set(0, 0, 0);
      d.updateMatrix();
      ribs.setMatrixAt(ri++, d.matrix);
    }
    ribs.castShadow = true;
    this.scene.add(ribs);
    // pulsing beacons on the barrier corners
    this.atmo.beacon(null, -5, 16.8, -36, 0xe03c92, 1.7);
    this.atmo.beacon(null, 38, 16.8, -36, 0xe03c92, 2.3);
    // cable-tray halo: machine-as-saint ring above the sluice aperture
    const segGeo = new THREE.BoxGeometry(0.55, 0.2, 0.2);
    const halo = new THREE.InstancedMesh(segGeo,
      this._mat({ map: this.tex.sheet, roughness: 0.6, metalness: 0.6, emissive: 0x5e1a42, emissiveIntensity: 0.7 }), 18);
    for (let i = 0; i < 18; i++) {
      const a = (i / 18) * Math.PI * 2;
      d.position.set(12 + Math.cos(a) * 2.3, 12.0 + Math.sin(a) * 2.3, -33.8);
      d.rotation.set(0, 0, a + Math.PI / 2);
      d.updateMatrix();
      halo.setMatrixAt(i, d.matrix);
    }
    this.scene.add(halo);
    // votive rack right of the portal: leg-grounded, flush to the barrier
    const votGeo = new THREE.SphereGeometry(0.09, 8, 6);
    const votMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(0xffa040).multiplyScalar(2.4) });
    const vot = new THREE.InstancedMesh(votGeo, votMat, 4);
    const pilGeo = new THREE.CylinderGeometry(0.035, 0.05, 0.34, 6);
    const pilMat = this._mat({ color: 0x2a2e34, roughness: 0.6, metalness: 0.6, emissive: 0x33150a, emissiveIntensity: 0.5 });
    const pil = new THREE.InstancedMesh(pilGeo, pilMat, 4);
    for (let i = 0; i < 4; i++) {
      const vx = 14.9 + i * 0.5;
      d.rotation.set(0, 0, 0);
      d.position.set(vx, 3.86, -33.35); d.updateMatrix();
      vot.setMatrixAt(i, d.matrix);
      d.position.set(vx, 3.68, -33.35); d.updateMatrix();
      pil.setMatrixAt(i, d.matrix);
    }
    this.scene.add(vot, pil);
    this._mesh(new THREE.BoxGeometry(2, 0.12, 0.3),
      this._mat({ map: this.tex.sheet, roughness: 0.7, metalness: 0.5 }), 15.5, 3.45, -33.35);
    for (const lx of [14.8, 16.2]) this._mesh(new THREE.BoxGeometry(0.08, 0.2, 0.24), pilMat, lx, 3.3, -33.35);
  }

  // ---------- causeway, bulkhead, cable-tray halo ----------
  _buildCauseway() {
    const asphalt = this._mat({ map: this.tex.asphalt, roughnessMap: this.tex.asphaltRough, roughness: 1, metalness: 0.1 });
    const rampG = new THREE.Group();
    rampG.position.set(12, 1.419, -15.75);
    rampG.rotation.x = 0.1244;
    this.scene.add(rampG);
    const ramp = this._mesh(new THREE.BoxGeometry(5, 0.5, 24.7), asphalt, 0, 0, 0, { receive: true, parent: rampG });
    this._proxy(new THREE.BoxGeometry(5, 0.5, 24.7), ramp);
    for (const sx of [-2.7, 2.7]) {
      const curb = this._mesh(new THREE.BoxGeometry(0.4, 0.35, 24.7),
        this._seawallMat(), sx, 0.42, 0, { parent: rampG });
      this._proxy(new THREE.BoxGeometry(0.4, 0.35, 24.7), curb);
    }
    // top platform
    const plat = this._mesh(new THREE.BoxGeometry(9, 0.6, 7), asphalt, 12, 2.9, -31.5, { receive: true });
    this._collide(plat);
    const d = this._dummy;
    const bolGeo = new THREE.CylinderGeometry(0.18, 0.22, 0.95, 10);
    const bolMat = this._seawallMat();
    const bol = new THREE.InstancedMesh(bolGeo, bolMat, 12);
    let bi = 0;
    for (const side of [-2.7, 2.7]) {
      for (let k = 0; k < 6; k++) {
        const z = -6 - k * 4.4;
        const topY = 0.138 + ((-3.5 - z) / 24.5) * 3.062; // corrected ramp top at z
        d.position.set(12 + side, topY + 0.42, z);
        d.rotation.set(0, 0, 0);
        d.updateMatrix();
        bol.setMatrixAt(bi, d.matrix);
        const proxy = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.95, 0.5));
        proxy.position.copy(d.position);
        this.colliders.push(proxy);
        bi++;
      }
    }
    bol.castShadow = true;
    this.scene.add(bol);
    const markMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(0x6fa8e8).multiplyScalar(1.3) });
    const markGeo = new THREE.SphereGeometry(0.07, 8, 6);
    for (let k = 0; k < 4; k++) {
      const z = -8 - k * 5.5;
      const y = 0.138 + ((-3.5 - z) / 24.5) * 3.062 + 0.44;
      for (const sx of [-2.7, 2.7]) {
        this._mesh(markGeo, markMat, 12 + sx, y, z);
      }
    }
    for (const [lx, lz, ly] of [[8.6, -6, 0], [15.4, -30, 3.2]]) this.atmo.lampPost(lx, ly, lz, 0x9fc4ff, 3.4);
    groundCauseway(this, rampG);
  }

  _buildFerry() {
    const ferry = new THREE.Group();
    ferry.position.set(-16, 1.0, -7);
    ferry.rotation.set(0.02, 0.45, 0.13);
    this.ferry = ferry; this.scene.add(ferry);

    const hull = this._mesh(new THREE.BoxGeometry(6.4, 2.6, 22),
      this._mat({ map: this.tex.hull, roughnessMap: this.tex.hullRough, roughness: 0.9, metalness: 0.35 }),
      0, 0, 0, { cast: true, receive: true, parent: ferry });
    this._proxy(new THREE.BoxGeometry(6.4, 2.6, 22), hull);

    const cabin = this._mesh(new THREE.BoxGeometry(5.0, 2.3, 6.5),
      this._mat({ map: this.tex.sheet, roughness: 0.7, metalness: 0.5 }),
      0, 2.45, -3.5, { cast: true, parent: ferry });
    this._proxy(new THREE.BoxGeometry(5.0, 2.3, 6.5), cabin);

    const funnel = this._mesh(new THREE.CylinderGeometry(0.6, 0.72, 2.8, 10),
      this._mat({ map: this.tex.hull, roughness: 0.9, metalness: 0.35 }),
      0, 4.3, -6.2, { cast: true, parent: ferry });
    this._proxy(new THREE.CylinderGeometry(0.6, 0.72, 2.8, 10), funnel);

    // glowing portholes on the shore-facing side and stern
    const portMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(0xffb054).multiplyScalar(2.2) });
    this.atmo.flicker(portMat, new THREE.Color(0xffb054));
    const portGeo = new THREE.CircleGeometry(0.17, 10);
    for (let i = 0; i < 5; i++) {
      const p = this._mesh(portGeo, portMat, 3.21, 0.35, -6 + i * 3, { parent: ferry });
      p.rotation.y = Math.PI / 2;
    }
    for (let i = 0; i < 3; i++) {
      this._mesh(portGeo, portMat, -1.4 + i * 1.4, 0.35, 11.01, { parent: ferry });
    }
    // deck lamps
    for (const sx of [-2.85, 2.85]) {
      this._mesh(new THREE.CylinderGeometry(0.05, 0.06, 1.05, 6),
        this._mat({ color: 0x22262c, roughness: 0.8 }), sx, 1.825, 2.0, { parent: ferry });
      this._mesh(new THREE.SphereGeometry(0.12, 8, 6), portMat, sx, 2.40, 2.0, { parent: ferry });
    }
    // deck rails
    const railMat = this._mat({ color: 0x2a2e34, roughness: 0.7, metalness: 0.5 });
    for (const sx of [-3.0, 3.0]) {
      this._mesh(new THREE.BoxGeometry(0.06, 0.06, 19), railMat, sx, 2.15, 0, { parent: ferry });
    }
    // name board on the cabin brow: face-on to the landing and clear of the
    // gangplank boarding path
    const signTex = this._signTexture('OSMERE FERRY 04');
    this._mesh(new THREE.BoxGeometry(4.4, 0.92, 0.12),
      this._mat({ map: signTex, roughness: 0.8, emissiveMap: signTex, emissive: 0xffe8cc, emissiveIntensity: 0.24 }), 0.15, 4.62, -0.35, { parent: ferry });

    ferry.updateWorldMatrix(true, false);
    const a = new THREE.Vector3(-7.2, groundHeight(-7.2, 8.2) + 0.04, 8.2); // anchored in the mudflat
    const b = new THREE.Vector3(0, 1.24, 10.95).applyMatrix4(ferry.matrixWorld); // stern deck edge
    const mid = a.clone().add(b).multiplyScalar(0.5);
    const dir = b.clone().sub(a);
    const horiz = Math.hypot(dir.x, dir.z);
    const len = dir.length() + 0.5;
    const yawG = new THREE.Group();
    yawG.position.copy(mid);
    yawG.rotation.y = Math.atan2(dir.x, dir.z);
    this.scene.add(yawG);
    const tiltG = new THREE.Group();
    tiltG.rotation.x = -Math.atan2(dir.y, horiz);
    yawG.add(tiltG);
    this.gangway = gangway(this, tiltG, len);
    const mark=this.gangway.board.localToWorld(new THREE.Vector3(-.84,.38,.025));
    this.atmo.lampPost(mark.x,mark.y-.45,mark.z,0xe8b377,.89);
    this.lightDefs.push({x:mark.x,y:mark.y+.55,z:mark.z,color:0xffb268,intensity:3.8,distance:4,area:'mudflat'});
    for (const sx of [-0.72, 0.72]) {
      this._mesh(new THREE.BoxGeometry(0.05, 0.5, len),
        this._mat({ color: 0x2a2e34, roughness: 0.7, metalness: 0.5 }), sx, 0.3, 0, { parent: tiltG });
    }

    // steam vent position at the funnel
    ferry.updateWorldMatrix(true, false);
    this.atmo.steamSpot(new THREE.Vector3(0, 5.9, -6.2).applyMatrix4(ferry.matrixWorld));
    this.atmo.steamSpot(new THREE.Vector3(4.5, 0.3, -34.6)); // sluice vent at the barrier
  }

  _signTexture(text) {
    const c = document.createElement('canvas');
    c.width = 512; c.height = 128;
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#14181e';
    ctx.fillRect(0, 0, 512, 128);
    ctx.strokeStyle = 'rgba(233,228,214,0.5)';
    ctx.lineWidth = 3;
    ctx.strokeRect(8, 8, 496, 112);
    ctx.fillStyle = '#e9e4d6';
    ctx.font = '54px Georgia, serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, 256, 68);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 4;
    return t;
  }

  // ---------- service pier with crouch-under pipe gantry ----------
  _buildPier() {
    const concrete = this._seawallMat();
    const deck = this._mesh(new THREE.BoxGeometry(4.2, 0.3, 10.5), concrete, 1, 0.8, -7, { receive: true });
    this._collide(deck);
    // access ramp: top surface flush from the mudflat (y -0.012 at z 0.8)
    // up to the deck top (y 0.95 at z -1.75); pipe clearance above unchanged
    const rampG = new THREE.Group();
    rampG.position.set(1, 0.369, -0.475);
    rampG.rotation.x = 0.3605;
    this.scene.add(rampG);
    const ramp = this._mesh(new THREE.BoxGeometry(2.4, 0.2, 2.73), concrete, 0, 0, 0, { receive: true, parent: rampG });
    this._proxy(new THREE.BoxGeometry(2.4, 0.2, 2.73), ramp);
    // gantry: posts, crossbeam, two pipes to duck under
    const steel = this._mat({ map: this.tex.sheet, roughness: 0.65, metalness: 0.55 });
    for (const px of [-0.9, 2.9]) {
      const post = this._mesh(new THREE.BoxGeometry(0.25, 2.2, 0.25), steel, px, 2.05, -7, { cast: true });
      this._collide(post);
    }
    const beam = this._mesh(new THREE.BoxGeometry(4.2, 0.22, 0.3), steel, 1, 3.05, -7, { cast: true });
    this._collide(beam);
    const pipeGeo = new THREE.CylinderGeometry(0.22, 0.22, 4.6, 10);
    for (const pz of [-6.6, -7.4]) {
      const pipe = this._mesh(pipeGeo, this._mat({ map: this.tex.hull, roughness: 0.9, metalness: 0.4 }), 1, 2.37, pz, { cast: true });
      pipe.rotation.z = Math.PI / 2;
      this._proxy(pipeGeo, pipe);
    }
    // sodium lamp hung from the crossbeam
    this._mesh(new THREE.SphereGeometry(0.1, 8, 6),
      new THREE.MeshBasicMaterial({ color: new THREE.Color(0xff9a3a).multiplyScalar(1.6) }), 1, 2.85, -7);
    this.atmo.halo(1, 2.85, -7, 0xff9a3a, 1.5, 0.3);
    groundPier(this);
  }

  // ---------- shore props: crates, stepping-stone pilings ----------
  _buildShoreProps() {
    const timber = this._mat({ map: this.tex.timber, roughness: 0.95 });
    const crateGeo = new THREE.BoxGeometry(0.95, 0.95, 0.95);
    const spots = [[-4, 8], [-2.8, 9.2], [5, 10], [-5.2, 11.5]];
    for (const [cx, cz] of spots) {
      const c = makeLOD(crateStack(0.95) || new THREE.Mesh(rbox(0.95, 0.95, 0.95, 0.055, 1), timber), new THREE.Mesh(crateGeo, timber), 45);
      c.position.set(cx, groundHeight(cx, cz) + 0.48, cz); c.rotation.y = (cx * 7 + cz * 3) % 1;
      this.scene.add(c); this._proxy(crateGeo, c);
    }
    // stacked crate
    const top = makeLOD(crateStack(0.95) || new THREE.Mesh(rbox(0.95, 0.95, 0.95, 0.055, 1), timber), new THREE.Mesh(crateGeo, timber), 45);
    top.position.set(-3.4, groundHeight(-3.4, 8.6) + 1.43, 8.6); this.scene.add(top); this._proxy(crateGeo, top);
    // stepping-stone pilings through the channel
    const pilGeo = new THREE.CylinderGeometry(0.5, 0.58, 1.5, 9);
    const pilMat = this._mat({ map: this.tex.timber, roughness: 0.95 });
    for (const [px, pz] of [[-6.5, 2.5], [-8.5, 0.8], [-10.5, -1]]) {
      const p = makeLOD(new THREE.Mesh(rcyl(0.54, 1.5, 16), pilMat), new THREE.Mesh(scyl(0.54, 1.5, 8), pilMat), 24);
      p.position.set(px, 0.3, pz); this.scene.add(p); this._proxy(pilGeo, p);
    }
  }

  // ---------- perimeter containment ----------
  _buildPerimeter() {
    const sea = this._seawallMat();
    const south = this._mesh(new THREE.BoxGeometry(78, 5.5, 2), sea, -4, 2.75, 23, { receive: true });
    const west = this._mesh(new THREE.BoxGeometry(2, 5.5, 62), sea, -41, 2.75, -7, { receive: true });
    const east = this._mesh(new THREE.BoxGeometry(2, 5.5, 62), sea, 33, 2.75, -7, { receive: true });
    this._collide(south); this._collide(west); this._collide(east);
  }

  setRainCount(n) {
    this.atmo.setRainCount(n);
  }

  setClutterLevel(tier) { this.atmo.setClutterLevel(tier); this.clutter.setTier(tier); }

  // G2: draw distance — the far plane, and a sky dome shrunk to fit it that
  // rides with the player so short distances never clip the sky away.
  setDrawDistance(far, camera) {
    camera.far = far;
    camera.updateProjectionMatrix();
    if (this._dome) this._dome.scale.setScalar(Math.min(320, far * 0.85) / 320);
  }

  setLightPool(n) { this._poolCap = Math.max(0, Math.min(8, n | 0)); }

  // G2: reflections tier — bind or unbind the PMREM environment and scale how
  // strongly every standard material uses it.
  setReflections(envTex, intensity) {
    this.scene.environment = intensity > 0 ? envTex : null;
    this.scene.traverse((o) => {
      const m = o.material;
      if (m && !Array.isArray(m) && m.envMapIntensity !== undefined) m.envMapIntensity = Math.max(intensity * (m.userData.envScale || 1), 0.001);
    });
  }

  // ---------- spawns + hints ----------
  _buildSpawns() {
    const V = (x, y, z) => new THREE.Vector3(x, y, z);
    this.spawns = {
      mudflat: { pos: V(2, groundHeight(2, 16) + 0.06, 16), yaw: 0 },
      causeway: { pos: V(12, 3.26, -42), yaw: -0.35 },
      pump: { pos: V(42, 3.26, -51), yaw: -Math.PI / 2 },
      camp: { pos: V(91, 3.26, -51), yaw: -Math.PI / 2 },
      gate: { pos: V(140, 3.26, -51), yaw: -Math.PI / 2 },
    };
    this.hints = [
      { x: 1, z: -5, r: 5.5, tpl: 'Crouch under the pipe gantry — {crouch}' },
      { x: -8, z: 3, r: 6, tpl: 'Wade through the shallows — the lit gangplank leads up on to the ferry' },
      { x: 12, z: -30, r: 5, tpl: 'Open the sluice gate with {interact} — the causeway checkpoint is on the other side' },
      { x: 44, z: -51, r: 5, tpl: 'The water in the channel is live while Breaker B-2 is in — the breaker is in the south alcove' },
    ];
  }

  areaAt(pos) {
    if (pos.x > 134) return 'gate';
    if (pos.x > 86) return 'camp';
    if (pos.x > 38) return 'pump';
    if (pos.z < -38) return 'causeway';
    return 'mudflat';
  }

  isWading(pos) {
    if (pos.y < 1.7) {
      if (pos.x > 50 && pos.x < 78 && pos.z > -58 && pos.z < -44) return true;
      if (pos.x >= 78 && pos.x < 86 && pos.z > -57.2 && pos.z < -55.6) return true;
    }
    if (pos.y > this.waterLevel + 0.25) return false;
    return this.groundHeight(pos.x, pos.z) < this.waterLevel;
  }

  isElectrified(pos, flags) {
    if (flags && flags.pumpPowerOff) return false;
    if (pos.y > 1.8) return false;
    if (pos.x > 49.5 && pos.x < 78.5 && pos.z > -58.5 && pos.z < -43.5) return true;
    if (pos.x >= 78 && pos.x < 86.5 && pos.z > -57.5 && pos.z < -55.3) return true;
    return false;
  }

  setPumpPower(off) {
    if (this._arcGroup) this._arcGroup.visible = !off;
    if (this.pumpWater) this.pumpWater.material.emissiveIntensity = off ? 0.05 : 0.3;
    if (this._pumpChannelLight) this._pumpChannelLight.intensity = off ? 2.5 : 14;
  }

  hintAt(x, z) {
    for (const h of this.hints) {
      if (Math.hypot(x - h.x, z - h.z) < h.r) return h;
    }
    return null;
  }

  snapLights(playerPos) { this._updateLightPool(playerPos, 0); }

  update(dt, elapsed, playerPos) {
    // water shimmer: mudflat bump, mudflat scrolling normals, pump channel current
    this.tex.ripple.offset.set(elapsed * 0.006, elapsed * 0.004);
    this.tex.rippleN.offset.set(elapsed * 0.008, elapsed * 0.005); this.tex.pumpRippleN.offset.set(elapsed * 0.014, -elapsed * 0.006);
    if (this._dome) this._dome.position.set(playerPos.x, 0, playerPos.z);
    // a >6 m jump (teleport, load, boot) snaps the pool instead of ramping
    this._lastPP = this._lastPP || new THREE.Vector3();
    const jumped = this._lastPP.distanceToSquared(playerPos) > 36; this._lastPP.copy(playerPos);
    this._updateLightPool(playerPos, jumped ? 0 : dt);
    const curArea = this.areaAt(playerPos);
    if (this.culler) this.culler.update(curArea);
    this.lighting.apply(curArea, playerPos, jumped ? 0 : dt, jumped);
    if (this._sweep) this._sweep.rotation.y = Math.PI + Math.sin(elapsed * 0.45) * 0.95;
    this.atmo.update(dt, elapsed, playerPos);
  }
}
