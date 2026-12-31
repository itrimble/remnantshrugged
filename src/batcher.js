// batcher.js — Static geometry batching per area bucket (runs AFTER Octree
// colliders are built and BEFORE AreaCuller snapshots buckets). Merges only
// plain static direct-child Meshes of world.scene that share the exact same
// Material reference, layer mask, shadow flags, and vertex attribute layout.
// Never touches LODs, InstancedMeshes, Groups, dynamic/power/sweep meshes, or
// anything carrying userData.noBatch / userData.dynamic.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const _box = new THREE.Box3();
const _ctr = new THREE.Vector3();
const _sz = new THREE.Vector3();
const _normMat = new THREE.Matrix3();

function areaKey(x, z) {
  if (x > 134) return 'gate';
  if (x > 86) return 'camp';
  if (x > 38) return 'pump';
  if (z < -38) return 'causeway';
  return 'mudflat';
}

function attrSig(geo) {
  const keys = Object.keys(geo.attributes).sort();
  return keys.map((k) => k + ':' + geo.attributes[k].itemSize).join('|');
}

function isBatchCandidate(obj, skip) {
  if (!obj.isMesh || obj.isInstancedMesh || obj.isSkinnedMesh) return false;
  if (skip.has(obj) || obj.userData.noBatch || obj.userData.dynamic || obj.userData.noAO) return false;
  if (obj.children && obj.children.length > 0) return false;
  if (Array.isArray(obj.material) || !obj.material) return false;
  const m = obj.material;
  if (m.transparent || m.blending !== THREE.NormalBlending) return false;
  const g = obj.geometry;
  if (!g || !g.attributes.position || !g.attributes.normal) return false;
  // Require non-extreme bounds (skip giant sky/ground/far planes)
  _box.setFromObject(obj);
  if (_box.isEmpty()) return false;
  _box.getSize(_sz);
  if (_sz.x > 30 || _sz.z > 30 || _sz.y > 30) return false;
  return true;
}

function bakeGeometry(mesh) {
  let g = mesh.geometry.clone();
  if (g.index) g = g.toNonIndexed();
  g.applyMatrix4(mesh.matrixWorld);
  // Keep geometry normals unit length (applyMatrix4 handles normalMatrix)
  if (!g.attributes.normal) g.computeVertexNormals();
  // Ensure consistent attribute set (strip unused extra attributes like tangent)
  for (const k of Object.keys(g.attributes)) {
    if (k !== 'position' && k !== 'normal' && k !== 'uv' && k !== 'uv1') {
      g.deleteAttribute(k);
    }
  }
  return g;
}

export function batchStaticWorld(world) {
  const skip = new Set([
    world._dome, world.pumpWater, world._arcGroup, world._sweep,
    world.gangway?.group, ...(world._noBatch || []),
  ]);
  world.scene.updateMatrixWorld(true);

  const groups = new Map();
  let scanned = 0;

  for (const obj of world.scene.children) {
    if (!isBatchCandidate(obj, skip)) continue;
    scanned++;
    _box.setFromObject(obj);
    _box.getCenter(_ctr);
    const ak = areaKey(_ctr.x, _ctr.z);
    // Keep doorway seam meshes unmerged so culling never clips a shared seam
    if (Math.abs(_ctr.x - 38) < 3.5 || Math.abs(_ctr.x - 86) < 3.5 || Math.abs(_ctr.x - 134) < 3.5 || (ak !== 'pump' && ak !== 'camp' && ak !== 'gate' && Math.abs(_ctr.z + 38) < 5)) {
      continue;
    }
    const sig = attrSig(obj.geometry);
    const key = [
      ak, obj.material.uuid, obj.castShadow ? 1 : 0, obj.receiveShadow ? 1 : 0,
      obj.layers.mask, obj.renderOrder, sig,
    ].join('#');
    let list = groups.get(key);
    if (!list) { list = []; groups.set(key, list); }
    list.push(obj);
  }

  let mergedFrom = 0;
  let batchesCreated = 0;
  const created = [];

  for (const list of groups.values()) {
    if (list.length < 2) continue;
    const geos = [];
    let ok = true;
    for (let i = 0; i < list.length; i++) {
      try {
        geos.push(bakeGeometry(list[i]));
      } catch {
        ok = false;
        break;
      }
    }
    if (!ok) {
      for (const g of geos) g.dispose();
      continue;
    }
    const ref = list[0];
    let merged = null;
    try {
      merged = mergeGeometries(geos, false);
    } catch {
      merged = null;
    }
    for (const g of geos) g.dispose();
    if (!merged) continue;
    merged.computeBoundingSphere();
    merged.computeBoundingBox();

    const batch = new THREE.Mesh(merged, ref.material);
    batch.name = 'batch_' + batchesCreated;
    batch.castShadow = ref.castShadow;
    batch.receiveShadow = ref.receiveShadow;
    batch.layers.mask = ref.layers.mask;
    batch.renderOrder = ref.renderOrder;
    world.scene.add(batch);
    created.push(batch);

    for (const obj of list) world.scene.remove(obj);
    mergedFrom += list.length;
    batchesCreated++;
  }

  return { scanned, mergedFrom, batchesCreated, savedDrawCalls: mergedFrom - batchesCreated };
}
