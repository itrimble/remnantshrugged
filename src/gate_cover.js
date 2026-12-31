// gate_cover.js — Extra 24: grounded waist-high relay plinth / conduit cover
// bays flanking the Gate Hall floor trenches. The bays give crouched players
// solid LOS cover and block enemy bolts while a standing shooter (eye 4.75 m)
// sees and fires over the 1.16 m tops. Build-time only; one axis-aligned
// collider box per bay so movement, projectiles and CombatFX.hasLOS all honor
// them. Zero PointLights; status bars are emissive layer-2 meshes.
import * as THREE from 'three';
import { makeLOD, rbox, sbox } from './lod.js';
import { cableChase, relayBays, terminalRail } from './obstacles.js';

const DECK = 3.2;

export function buildGateCoverBays(world) {
  const baseMat = world._mat({ map: world.tex.girder, roughness: 0.72, metalness: 0.5, color: 0x39404a });
  const coreMat = world._mat({ map: world.tex.girder, roughness: 0.62, metalness: 0.55, color: 0x4a525c });
  const capMat = world._mat({ color: 0x262d36, roughness: 0.56, metalness: 0.62 });
  const paint = world._mat({ color: 0xf3b63d, emissive: 0x633a05, roughness: 0.66 });
  for (const run of [cableChase, terminalRail]) {
    const [x, z, width, depth, height] = run;
    const casing = new THREE.BoxGeometry(width, height, depth);
    world._mesh(casing, baseMat, x, DECK + height / 2, z);
    for (const y of [0.18, 0.88]) {
      const trim = run === terminalRail && y > 0.5 ? paint : capMat;
      world._mesh(new THREE.BoxGeometry(width, 0.08, depth + 0.06), trim, x, DECK + y, z);
    }
    const chase = new THREE.Mesh(casing);
    chase.position.set(x, DECK + height / 2, z);
    chase.userData.surface = 'steel';
    world.colliders.push(chase);
  }
  const rackMat = world._mat({
    map: world.tex.server, emissiveMap: world.tex.serverEm, emissive: 0xffffff,
    emissiveIntensity: 1.1, roughness: 0.6, metalness: 0.4,
  });
  for (const [cx, cz, wx, dz] of relayBays) {
    const wide = wx >= dz;   // broad faces look along the long axis
    // grounded base plinth, flush on the deck
    world._mesh(new THREE.BoxGeometry(wx, 0.14, dz), baseMat, cx, DECK + 0.07, cz);
    // chamfered armored relay core (rbox near / sbox far)
    const core = makeLOD(new THREE.Mesh(rbox(wx - 0.16, 0.86, dz - 0.16, 0.04, 2), coreMat),
      new THREE.Mesh(sbox(wx - 0.16, 0.86, dz - 0.16), coreMat), 16);
    core.position.set(cx, DECK + 0.57, cz);
    world.scene.add(core);
    // recessed server relay bays seated on both broad faces (Z faces when
    // the bay is long in X, X faces otherwise), flush against the core
    const racks = Math.ceil(dz / 3);
    for (const s of [-1, 1]) for (let i = 0; i < racks; i++) {
      const panel = world._mesh(
        wide ? new THREE.BoxGeometry(wx - 0.62, 0.5, 0.03) : new THREE.BoxGeometry(0.03, 0.5, dz / racks - 0.62),
        rackMat,
        wide ? cx : cx + s * (wx / 2 - 0.08), DECK + 0.62,
        wide ? cz + s * (dz / 2 - 0.08) : cz - dz / 2 + (i + 0.5) * dz / racks);
      panel.userData.noAO = true;
    }
    // dark-steel conduit cap (top 4.36) + protective end bumpers (4.38)
    world._mesh(new THREE.BoxGeometry(wx, 0.16, dz), capMat, cx, DECK + 1.08, cz);
    for (const s of [-1, 1]) {
      world._mesh(
        wide ? new THREE.BoxGeometry(0.12, 0.18, dz) : new THREE.BoxGeometry(wx, 0.18, 0.12),
        capMat,
        wide ? cx + s * (wx / 2 - 0.06) : cx, DECK + 1.09,
        wide ? cz : cz + s * (dz / 2 - 0.06));
    }
    // floor-anchored rubber conduit feed stubs at the corners
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
      world._mesh(new THREE.CylinderGeometry(0.05, 0.06, 0.22, 7), world.mats.rubber,
        cx + sx * (wx / 2 - 0.2), DECK + 0.1, cz + sz * (dz / 2 - 0.2));
    }
    // thin status bars on both broad faces (layer 2, emissive 1.25 <= 1.3)
    const barMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(0x35e0e0).multiplyScalar(1.25) });
    for (const s of [-1, 1]) {
      const bar = world._mesh(
        wide ? new THREE.BoxGeometry(wx * 0.5, 0.03, 0.02) : new THREE.BoxGeometry(0.02, 0.03, dz * 0.5),
        barMat,
        wide ? cx : cx + s * (wx / 2 - 0.075), DECK + 0.92,
        wide ? cz + s * (dz / 2 - 0.075) : cz);
      bar.layers.set(2);
      bar.userData.noAO = true;
    }
    // one solid collider box per bay: y 3.20..4.36
    const proxy = new THREE.Mesh(new THREE.BoxGeometry(wx, 1.16, dz));
    proxy.position.set(cx, DECK + 0.58, cz);
    proxy.userData.surface = 'steel'; world.colliders.push(proxy);
  }
}
