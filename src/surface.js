// surface.js — what a floor or a wall is made of. The answer comes from the
// texture on the solid thing that was touched; sounds/bank.json says what each
// name sounds like. Anything unknown is concrete, on purpose.
import * as THREE from 'three';

const DEFAULT = 'concrete';
const BY_TEXTURE = {
  mud: 'mud', seawall: 'concrete', asphalt: 'concrete', floor: 'concrete', ceil: 'concrete', panel: 'steel',
  hull: 'steel', sheet: 'steel', girder: 'steel', chevron: 'steel', grate: 'grate', timber: 'timber', canvas: 'cloth',
};
const _rc = new THREE.Raycaster();
const _down = new THREE.Vector3(0, -1, 0);
const _o = new THREE.Vector3();
const _hits = [];

export class Surfaces {
  constructor(world, entities) {
    this.world = world;
    this.entities = entities;
    this.byMap = new Map();
    for (const k in BY_TEXTURE) if (world.tex[k]) this.byMap.set(world.tex[k], BY_TEXTURE[k]);
    for (const m of world.colliders) m.updateWorldMatrix(true, false);
  }

  nameOf(mesh) {
    const u = mesh.userData;
    if (u.surface) return u.surface;
    let from = mesh;
    if (mesh.visual) { from = null; mesh.visual.traverse((o) => { if (!from && o.material && !Array.isArray(o.material)) from = o; }); }
    const m = from && from.material;
    let name = DEFAULT;
    if (m) {
      if (m.map && this.byMap.has(m.map)) name = this.byMap.get(m.map);
      else if (m.metalness > 0.4) name = 'steel';
    }
    return (u.surface = name);
  }

  _cast(from, dir, far) {
    _rc.set(from, dir); _rc.near = 0; _rc.far = far;
    _hits.length = 0;
    _rc.intersectObjects(this.world.colliders, false, _hits);
    return _hits[0] || null;
  }

  // Under someone's feet.
  floor(pos) {
    if (this.world.isWading(pos)) return 'water';
    const h = this._cast(_o.set(pos.x, pos.y + 0.5, pos.z), _down, 1.4);
    return h ? this.nameOf(h.object) : DEFAULT;
  }

  // What a round flying from `from` along `dir` struck `dist` metres away.
  // `solid` is false for a door or a crate, which move, so nothing is drawn on them.
  struck(from, dir, dist, out = {}) {
    const w = this.world, y = from.y + dir.y * dist;
    out.normal = out.normal || new THREE.Vector3();
    out.dist = dist; out.solid = true;
    // the water comes first when the shot goes down into it
    const level = this.waterAt(from.x + dir.x * dist, from.z + dir.z * dist);
    if (level !== null && dir.y < -0.01 && from.y > level && y < level) {
      out.dist = (level - from.y) / dir.y; out.surface = 'water'; out.normal.set(0, 1, 0); out.solid = false;
      return out;
    }
    const h = this._cast(from, dir, dist + 0.4);
    if (h && h.distance > dist - 0.2) {
      out.surface = this.nameOf(h.object);
      out.normal.copy(h.face.normal).transformDirection(h.object.matrixWorld);
      if (out.normal.dot(dir) > 0) out.normal.negate();
      return out;
    }
    out.solid = false; out.surface = 'steel'; out.normal.copy(dir).negate();
    _o.copy(from).addScaledVector(dir, dist);
    for (const c of (this.entities && this.entities.crates) || []) if (c.group.position.distanceTo(_o) < 1.1) out.surface = 'timber';
    return out;
  }

  waterAt(x, z) {
    const w = this.world;
    if (x > 50 && x < 78 && z > -58 && z < -44) return w.pumpWater ? w.pumpWater.position.y : null;
    return z > -36 && x < 40 && w.groundHeight(x, z) < w.waterLevel ? w.waterLevel : null;
  }
}
