// Shared geometry helpers for the M2 area builders: segmented walls with
// doorway/duct openings, crouch tunnels and walkable ramps, so areas_outer and
// areas_inner stay declarative and every opening lines up exactly.
import * as THREE from 'three';

// A wall runs along `axis` ('x' or 'z') at the fixed coordinate `at`, from
// `from` to `to` in the varying coordinate, spanning `y0`..`y1`. Openings are
// { from, to, y0, y1 } rectangles punched out in wall-face coordinates.
export function wallSegments(world, axis, at, from, to, y0, y1, openings, mat, opts = {}) {
  const thick = opts.thick ?? 0.4;
  const slab = (f, t, ya, yb) => {
    if (t - f < 0.01 || yb - ya < 0.01) return;
    const geo = axis === 'z'
      ? new THREE.BoxGeometry(t - f, yb - ya, thick)
      : new THREE.BoxGeometry(thick, yb - ya, t - f);
    const m = world._mesh(geo, mat,
      axis === 'z' ? (f + t) / 2 : at,
      (ya + yb) / 2,
      axis === 'z' ? at : (f + t) / 2, opts);
    if (opts.collide !== false) world._collide(m);
  };
  const sorted = [...openings].sort((a, b) => a.from - b.from);
  let cursor = from;
  for (const o of sorted) {
    slab(cursor, o.from, y0, y1);      // solid pier before the opening
    slab(o.from, o.to, y0, o.y0);     // sill under it
    slab(o.from, o.to, o.y1, y1);     // header over it
    cursor = Math.max(cursor, o.to);
  }
  slab(cursor, to, y0, y1);           // solid pier after the last opening
}

// Crouch tunnel: floor top `fy`, ceiling underside `cy`, running along `axis`
// from `from` to `to`, `width` wide, centred on the cross coordinate `at`.
// Side walls rise to `wy`.
export function tunnel(world, axis, at, from, to, fy, cy, width, wy, mats) {
  const len = to - from;
  const mid = (from + to) / 2;
  const f = world._mesh(
    axis === 'z' ? new THREE.BoxGeometry(width, 0.4, len) : new THREE.BoxGeometry(len, 0.4, width),
    mats.floor, axis === 'z' ? at : mid, fy - 0.2, axis === 'z' ? mid : at, { receive: true });
  world._collide(f);
  const c = world._mesh(
    axis === 'z' ? new THREE.BoxGeometry(width, 0.3, len) : new THREE.BoxGeometry(len, 0.3, width),
    mats.ceil, axis === 'z' ? at : mid, cy + 0.15, axis === 'z' ? mid : at);
  world._collide(c);
  const wallH = wy - fy;
  for (const s of [-1, 1]) {
    const off = (width / 2 + 0.15) * s;
    const geo = axis === 'z'
      ? new THREE.BoxGeometry(0.3, wallH, len)
      : new THREE.BoxGeometry(len, wallH, 0.3);
    const m = world._mesh(geo, mats.wall,
      axis === 'z' ? at + off : mid,
      (fy + wy) / 2,
      axis === 'z' ? mid : at + off);
    world._collide(m);
  }
}

// Walkable ramp slab between two surface points, built from a yaw group and a
// tilt group.
export function ramp(world, x0, y0, z0, x1, y1, z1, width, mat) {
  const dx = x1 - x0, dy = y1 - y0, dz = z1 - z0;
  const horiz = Math.hypot(dx, dz);
  const len = Math.hypot(horiz, dy) + 0.3;
  const yawG = new THREE.Group();
  yawG.position.set((x0 + x1) / 2, (y0 + y1) / 2 - 0.14, (z0 + z1) / 2);
  yawG.rotation.y = Math.atan2(dx, dz);
  world.scene.add(yawG);
  const tiltG = new THREE.Group();
  tiltG.rotation.x = -Math.atan2(dy, horiz);
  yawG.add(tiltG);
  const m = world._mesh(new THREE.BoxGeometry(width, 0.28, len), mat, 0, 0, 0, { receive: true, parent: tiltG });
  world._proxy(new THREE.BoxGeometry(width, 0.28, len), m);
  return yawG;
}

// Extra 19: shared industrial framing for interior ramps and elevated
// walkways — dark-steel stringers, open two-bar handrails with instanced
// posts, and instanced floor-to-deck support columns with baseplates, in
// the Causeway ramp's style. Framing is non-colliding so walkable routes
// stay clear; columns get invisible collider proxies because
// Octree.fromGraphNode skips InstancedMesh.

export function flushPosts(world, posts, mat) {
  if (!posts.length) return;
  const im = new THREE.InstancedMesh(new THREE.BoxGeometry(0.06, 0.92, 0.06), mat, posts.length);
  for (let i = 0; i < posts.length; i++) {
    world._dummy.position.set(posts[i][0], posts[i][1], posts[i][2]);
    world._dummy.rotation.set(0, 0, 0);
    world._dummy.scale.set(1, 1, 1);
    world._dummy.updateMatrix();
    im.setMatrixAt(i, world._dummy.matrix);
  }
  world.scene.add(im);
  world._dummy.scale.set(1, 1, 1);
  world._dummy.rotation.set(0, 0, 0);
}

export function flushColumns(world, columns, mat, floorY = 3.2) {
  if (!columns.length) return;
  const im = new THREE.InstancedMesh(new THREE.BoxGeometry(0.14, 1, 0.14), mat, columns.length);
  const bp = new THREE.InstancedMesh(new THREE.BoxGeometry(0.28, 0.06, 0.28), mat, columns.length);
  for (let i = 0; i < columns.length; i++) {
    const h = columns[i].topY - floorY;
    world._dummy.position.set(columns[i].x, floorY + h / 2, columns[i].z);
    world._dummy.rotation.set(0, 0, 0);
    world._dummy.scale.set(1, h, 1);
    world._dummy.updateMatrix();
    im.setMatrixAt(i, world._dummy.matrix);
    world._dummy.position.set(columns[i].x, floorY + 0.03, columns[i].z);
    world._dummy.scale.set(1, 1, 1);
    world._dummy.updateMatrix();
    bp.setMatrixAt(i, world._dummy.matrix);
    const proxy = new THREE.Mesh(new THREE.BoxGeometry(0.14, h, 0.14));
    proxy.position.set(columns[i].x, floorY + h / 2, columns[i].z);
    proxy.userData.surface = 'steel'; world.colliders.push(proxy);
  }
  world.scene.add(im, bp);
  world._dummy.scale.set(1, 1, 1);
  world._dummy.rotation.set(0, 0, 0);
}

// Open two-bar handrail along an axis-aligned span at deck level; vertical
// post positions (~2 m apart, ends included) go to postList for one
// per-area InstancedMesh.
export function addOpenRail(world, axis, at, from, to, deckY, mat, postList) {
  const len = to - from, mid = (from + to) / 2;
  for (const [y, w] of [[deckY + 0.85, 0.06], [deckY + 0.47, 0.04]]) {
    world._mesh(axis === 'x' ? new THREE.BoxGeometry(len, w, w) : new THREE.BoxGeometry(w, w, len),
      mat, axis === 'x' ? mid : at, y, axis === 'x' ? at : mid);
  }
  const n = Math.max(1, Math.round(len / 2));
  for (let i = 0; i <= n; i++) {
    const p = from + (len * i) / n;
    postList.push(axis === 'x' ? [p, deckY + 0.46, at] : [at, deckY + 0.46, p]);
  }
}

// Rectangular elevated ledge (runs along x, 1.6 m wide): dark-steel edge
// stringers, open handrails on the requested sides, column pairs with
// transverse crossbeams. topY is the walking surface.
export function frameLedge(world, x0, x1, zC, topY, mat, opts) {
  const len = x1 - x0, mid = (x0 + x1) / 2;
  const colZ = opts.colZ ?? 0.7;
  for (const s of [-1, 1]) world._mesh(new THREE.BoxGeometry(len, 0.28, 0.10), mat, mid, topY - 0.1, zC + s * 0.75);
  if (opts.railN) addOpenRail(world, 'x', zC - 0.75, opts.railN[0], opts.railN[1], topY, mat, opts.posts);
  if (opts.railS) addOpenRail(world, 'x', zC + 0.75, opts.railS[0], opts.railS[1], topY, mat, opts.posts);
  for (const c of opts.colX || []) {
    const topYc = c.topY ?? topY - 0.24;
    for (const s of [-1, 1]) opts.columns.push({ x: c.x, z: zC + s * colZ, topY: topYc });
    world._mesh(new THREE.BoxGeometry(0.14, 0.14, 1.76), mat, c.x, c.beamY, zC);
  }
  for (const b of opts.beams || []) world._mesh(new THREE.BoxGeometry(0.14, 0.14, 1.76), mat, b.x, b.y, zC);
}

// Frame a ramp slab from ramp(): stringers, two-bar handrails, instanced
// posts, a foot threshold plate and bent support columns + crossbeams down
// to the deck. trimTopPos/trimTopNeg shorten one side's rails/stringer so a
// diagonal ramp terminates flush with the receiving deck edge.
export function frameRamp(world, rampG, x0, y0, z0, x1, y1, z1, width, opts = {}) {
  const mat = opts.mat || world._mat({ color: 0x262d36, roughness: 0.56, metalness: 0.62 });
  const tiltG = rampG.children[0];
  const dx = x1 - x0, dy = y1 - y0, dz = z1 - z0;
  const horiz = Math.hypot(dx, dz);
  const slopeLen = Math.hypot(horiz, dy);
  const slabLen = slopeLen + 0.3;
  const sx = width / 2 + 0.05;
  const colX = (t, s) => x0 + t * dx + s * sx * (dz / horiz);
  const colZ = (t, s) => z0 + t * dz - s * sx * (dx / horiz);
  for (const s of [-1, 1]) {
    const trim = s > 0 ? (opts.trimTopPos || 0) : (opts.trimTopNeg || 0);
    world._mesh(new THREE.BoxGeometry(0.12, 0.36, slabLen - trim), mat, s * sx, -0.02, -trim / 2, { parent: tiltG });
    world._mesh(new THREE.BoxGeometry(0.06, 0.06, slopeLen + 0.1 - trim), mat, s * sx, 0.87, 0.15 - trim / 2, { parent: tiltG });
    world._mesh(new THREE.BoxGeometry(0.04, 0.04, slopeLen - trim), mat, s * sx, 0.51, 0.05 - trim / 2, { parent: tiltG });
    for (const t of [0.06, 0.28, 0.5, 0.72, 0.92]) {
      if (trim > 0 && t > 0.9) continue;
      opts.posts.push([colX(t, s), y0 + t * dy + 0.34, colZ(t, s)]);
    }
  }
  const th = world._mesh(new THREE.BoxGeometry(width + 0.24, 0.07, 0.24), mat,
    x0 - (0.05 * dx) / horiz, y0 + 0.035, z0 - (0.05 * dz) / horiz);
  th.rotation.y = rampG.rotation.y;
  for (const t of opts.bents || []) {
    const surfY = y0 + t * dy, bx = x0 + t * dx, bz = z0 + t * dz;
    const beam = world._mesh(new THREE.BoxGeometry(width + 0.16, 0.14, 0.14), mat, bx, surfY - 0.27, bz);
    beam.rotation.y = rampG.rotation.y;
    for (const s of [-1, 1]) opts.columns.push({ x: colX(t, s), z: colZ(t, s), topY: surfY - 0.2 });
  }
}

// The ferry lies over on one side, so a flat ramp always buries a corner in the
// deck. This one is twisted: level on the mud, and square to the stern edge at the top.
export function buildGangplank(world, ferry, groundHeight) {
  const W = 0.75, DECK = 1.3, STERN = 11.0, REACH = 6.7;
  const at = (x, y, z) => new THREE.Vector3(x, y, z).applyMatrix4(ferry.matrixWorld);
  const top = [at(-W, DECK, STERN), at(W, DECK, STERN)];
  const out = at(0, DECK, STERN + 1).sub(at(0, DECK, STERN)).setY(0).normalize().multiplyScalar(REACH);
  const foot = top.map((p) => { const f = p.clone().add(out); f.y = groundHeight(f.x, f.z) + 0.05; return f; });
  const _a = new THREE.Vector3(), _b = new THREE.Vector3();
  // across: 0 to 1 over the width; along: 0 at the mud, 1 at the deck
  const place = (across, along, lift, v) => {
    _a.lerpVectors(foot[0], foot[1], across); _b.lerpVectors(top[0], top[1], across);
    return v.lerpVectors(_a, _b, along).setY(v.y + lift);
  };
  const slab = (x0, x1, y0, y1) => {
    const g = new THREE.BoxGeometry(1, 1, 1, 1, 1, 10), p = g.attributes.position, v = new THREE.Vector3();
    for (let i = 0; i < p.count; i++) {
      place(p.getX(i) < 0 ? x0 : x1, 0.5 - p.getZ(i), p.getY(i) < 0 ? y0 : y1, v);
      p.setXYZ(i, v.x, v.y, v.z);
    }
    g.computeVertexNormals();
    return g;
  };
  const T = world.tex, bed = slab(0, 1, -0.14, 0);
  const plank = world._mesh(bed, world._mat({ map: T.asphalt, roughnessMap: T.asphaltRough, roughness: 1, metalness: 0.1 }), 0, 0, 0, { receive: true });
  world._proxy(bed, plank);
  const rail = world._mat({ color: 0x2a2e34, roughness: 0.7, metalness: 0.5 });
  world._mesh(slab(0, 0.035, -0.16, 0.34), rail, 0, 0, 0);
  world._mesh(slab(0.965, 1, -0.16, 0.34), rail, 0, 0, 0);
  // the hinged plate that covers the joint, lying flat on the deck
  world._mesh(new THREE.BoxGeometry(1.5, 0.02, 0.36), rail, 0, DECK + 0.01, STERN - 0.17, { parent: ferry });
  return { foot, top };
}
