// culling.js — Zero-allocation 5-area visibility culling for Saltgate.
// Keeps only the current area and its immediate neighbours visible each frame,
// so distant rooms (e.g. Pump/Camp/Gate while on Mudflat) cost zero draw calls
// with zero doorway pop-in. Large spanning geometry, sky, water, skyline and
// instanced cross-area sets stay in the always-visible bucket.
import * as THREE from 'three';

const AREA_IDX = { mudflat: 0, causeway: 1, pump: 2, camp: 3, gate: 4 };
const _box = new THREE.Box3();
const _ctr = new THREE.Vector3();
const _sz = new THREE.Vector3();

function areaIndexForCenter(x, z) {
  if (x > 134) return 4;
  if (x > 86) return 3;
  if (x > 38) return 2;
  if (z < -38) return 1;
  return 0;
}

export class AreaCuller {
  constructor(world) {
    this.world = world;
    this.buckets = [[], [], [], [], []];
    this.alwaysCount = 0;
    this.culledCount = 0;
    this._lastIdx = -1;
    this._forceAll = false;
    this._build();
  }

  _build() {
    const w = this.world;
    w.scene.updateMatrixWorld(true);
    for (const obj of w.scene.children) {
      if (obj === w._dome || obj.isLight || obj.isCamera || obj.isPoints) continue;
      if (obj.isInstancedMesh || obj.userData.noCull || obj.userData.dynamic) {
        this.alwaysCount++;
        continue;
      }
      if (!obj.isMesh && !obj.isGroup && !obj.isLOD) continue;
      // Compute bounding box safely; skip empty or spanning (> 36 m) geometry
      _box.makeEmpty();
      _box.setFromObject(obj);
      if (_box.isEmpty()) {
        this.alwaysCount++;
        continue;
      }
      _box.getSize(_sz);
      if (_sz.x > 36 || _sz.z > 36 || _sz.y > 40) {
        this.alwaysCount++;
        continue;
      }
      _box.getCenter(_ctr);
      const bi = areaIndexForCenter(_ctr.x, _ctr.z);
      // Keep doorway boundary meshes always visible so cross-border views stay solid
      if (Math.abs(_ctr.x - 38) < 4 || Math.abs(_ctr.x - 86) < 4 || Math.abs(_ctr.x - 134) < 4 || (bi <= 1 && Math.abs(_ctr.z + 38) < 6)) {
        this.alwaysCount++;
        continue;
      }
      // Do not capture meshes that are explicitly managed by world power/sweep logic
      if (obj === w._arcGroup || obj === w._sweep || obj === w.pumpWater || obj === w.gangway?.group) {
        this.alwaysCount++;
        continue;
      }
      this.buckets[bi].push(obj);
    }
  }

  setForceAll(on) {
    if (this._forceAll === on) return;
    this._forceAll = on;
    this._lastIdx = -1;
    if (on) {
      for (let b = 0; b < 5; b++) {
        const list = this.buckets[b];
        for (let i = 0; i < list.length; i++) list[i].visible = true;
      }
      this.culledCount = 0;
    }
  }

  update(areaId) {
    if (this._forceAll) return;
    const idx = AREA_IDX[areaId];
    if (idx === undefined || idx === this._lastIdx) return;
    this._lastIdx = idx;
    let hidden = 0;
    for (let b = 0; b < 5; b++) {
      const show = Math.abs(b - idx) <= 1;
      const list = this.buckets[b];
      for (let i = 0; i < list.length; i++) list[i].visible = show;
      if (!show) hidden += list.length;
    }
    this.culledCount = hidden;
  }

  stats() {
    return {
      buckets: this.buckets.map((b) => b.length),
      always: this.alwaysCount,
      culled: this.culledCount,
    };
  }
}
