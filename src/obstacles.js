// obstacles.js — Extra 11: static interior navigation obstacles for NPC and
// drone pathing, so patrolling / chasing / fleeing bodies slide around walls,
// drums, housings and the flooded channel instead of walking through them.
// Zero dependencies and zero per-call allocations: every obstacle is a flat
// tuple ([0, x0, x1, z0, z1] for an AABB, [1, cx, cz, r] for a circle) scanned
// with indexed for loops; the contact normal lives in module scratch, not an
// object. floorY keeps NPCs glued to the deck (and Oake's dais top).
export const BOUNDS = {
  mudflat: [-25, 25, -28, 20],
  causeway: [-3, 37, -63, -39],
  pump: [39, 85, -63, -39],
  camp: [87, 133, -65, -37],
  gate: [135, 177, -67, -35],
};

// Use the same footprints for rendering, ray hits and the patrol's path.
export const checkpointBarriers = [
  [8, -55, 2.4, 0.5, 1.1],
  [24, -52, 2.4, 0.5, 1.1],
  [28, -58.5, 2.4, 0.5, 1.1],
  // The back and side of the outdoor terminal. Open toward the catwalk.
  [15.1, -46.8, 3.0, 0.5, 1.24],
  [18.55, -46.8, 2.3, 0.5, 1.24],
  [19.95, -44.95, 0.5, 4.2, 1.24],
];

// [cx, cz, w_x, d_z] footprint of each relay bay
export const relayBays = [
  [145.2, -55.8, 1.0, 2.6],   // west-inner transverse, north of the trenches
  [145.2, -46.2, 1.0, 2.6],   // west-inner transverse, south of the trenches
  // Osei's side of the balcony. Leave the main doors and the landing open.
  [139.45, -44.4, 0.72, 8.6],
  [145.15, -41.1, 0.72, 7.6], // return to the feeder, inside the guard's turn at x=146
  [153.5, -60.0, 2.6, 0.86],  // mid-aisle longitudinal, north conduit run
  [153.5, -42.0, 2.6, 0.86],  // mid-aisle longitudinal, south conduit run
  [161.0, -64.8, 2.4, 0.86],  // east-outer longitudinal, north patrol gap
  [161.0, -37.2, 2.4, 0.86],  // east-outer longitudinal, south patrol gap
  // The quiet way along the south wall. The feeder below joins these cabinets.
  [147.6, -37.4, 2.6, 0.86],
  [151.0, -37.4, 2.6, 0.86],
  [154.4, -37.4, 2.6, 0.86],
  [157.7, -37.4, 2.6, 0.86],
  [164.2, -37.2, 2.4, 0.86],
  [167.4, -37.2, 2.4, 0.86],
  [165.2, -46.4, 0.86, 2.6],  // and one to stop behind before the shrine's blind side
  [160.8, -46.8, 5.0, 0.86], // a last screen south of the ledger, clear of the drone's patrol
];

// A continuous steel cable chase backs the gaps. Both ends stay open.
export const cableChase = [156.8, -37.3, 23.2, 0.24, 1.08];
// The shrine plinth stops at boot height. A low lip on the service side
// shields the crouched approach without obscuring the ledger above it.
export const terminalRail = [158.5, -48.94, 7.2, 0.12, 1.03];
// Between the dropped chit and the west patrol. Leave the bulkhead lane open.
export const westStarters = [42.85, -47.5, 0.68, 4.96, 1.19];

const box = ([x, z, w, d]) => [0, x - w / 2, x + w / 2, z - d / 2, z + d / 2];
const OBSTACLES = {
  causeway: [
    [0, 0.85, 9.15, -50.15, -41.85],   // guardhouse walls (x 1..9, z -50..-42)
    ...checkpointBarriers.map(box),
    [0, 29.5, 30.5, -44.5, -43.5],     // deck crates
    [0, 30.6, 31.4, -45.0, -44.2],
    [0, 5.45, 6.55, -56.55, -55.45],
    [0, 30.0, 34.0, -60.2, -58.4],     // open culvert stairwell shaft
    [0, 21.1, 22.9, -52.5, -48.4],     // lower catwalk ramp slab
    [1, 17.0, -47.0, 0.25],            // checkpoint camera stanchion
    [1, 17.0, -50.4, 0.26],            // toll-barrier hinge housing
  ],
  pump: [
    box(westStarters),
    [0, 50.0, 78.0, -58.0, -44.0],     // sunken flooded channel (28 x 14)
    [1, 56.0, -41.2, 1.6],             // pump housings
    [1, 70.0, -41.2, 1.6],
    [1, 40.0, -62.5, 0.45],            // corner maintenance drums
    [1, 84.0, -62.5, 0.45],
    [0, 42.6, 45.5, -43.9, -42.1],     // west stepped duct landing (Extra 19)
    [0, 75.0, 81.5, -43.1, -40.7],     // east lower ramp (Extra 19)
    [1, 60.15, -41.95, 0.52],          // G3 cable drum beside Vance (Extra 20)
  ],
  camp: [
    [1, 99.0, -59.5, 3.5],             // turbine drums + concrete base
    [1, 121.0, -59.5, 3.5],
    [1, 110.0, -51.0, 2.6],            // Brother Oake's dais
    [0, 115.5, 116.5, -44.5, -43.5],   // crate shrines (1 x 1)
    [0, 103.5, 104.5, -58.5, -57.5],
    [0, 125.5, 126.5, -47.5, -46.5],
    [0, 88.0, 94.0, -57.0, -55.5],     // open sluice-stair floor gap
    [0, 128.0, 132.0, -60.75, -59.25], // open cable-trench floor gap
    [0, 86.2, 91.3, -43.9, -42.1],     // west upper/stepped duct landing (Extra 19)
    [0, 113.0, 119.5, -40.85, -39.15], // lower ramp (Extra 19)
  ],
  gate: [
    [0, 157.0, 163.0, -53.0, -49.0],   // central server shrine plinth (6 x 4)
    [0, 134.0, 138.0, -60.75, -59.25], // open cable-trench ramp gap
    [1, 161.0, -42.0, 0.34],           // arc-coil bases
    [1, 161.0, -60.0, 0.34],
    [1, 154.0, -55.5, 0.45],           // fixed turret base
    [0, 138.8, 143.5, -39.5, -36.3],   // lower ramp (Extra 19)
    ...relayBays.map(box),
    box(cableChase),
    box(terminalRail),
  ],
};

// module scratch: pushout result + contact normal (no per-call allocation)
let _rx = 0, _rz = 0, _rnx = 0, _rnz = 0, _rhit = false, _ridx = -1;

function pushOut(obs, radius, px, pz, ox, oz) {
  _rhit = false; _ridx = -1;
  for (let i = 0; i < obs.length; i++) {
    const o = obs[i];
    if (o[0] === 0) {
      const x0 = o[1], x1 = o[2], z0 = o[3], z1 = o[4];
      const cx = px < x0 ? x0 : (px > x1 ? x1 : px);
      const cz = pz < z0 ? z0 : (pz > z1 ? z1 : pz);
      const vx = px - cx, vz = pz - cz;
      const d2 = vx * vx + vz * vz;
      if (d2 > 1e-12 && d2 < radius * radius) {
        const d = Math.sqrt(d2);
        _rnx = vx / d; _rnz = vz / d;
        px = cx + _rnx * radius; pz = cz + _rnz * radius;
        _rhit = true; _ridx = i;
      } else if (d2 <= 1e-12) {
        // centre inside the raw box: eject along the least-penetrating face
        const dl = px - x0, dr = x1 - px, db = pz - z0, dt = z1 - pz;
        let m = dl, nx = -1, nz = 0;
        if (dr < m) { m = dr; nx = 1; nz = 0; }
        if (db < m) { m = db; nx = 0; nz = -1; }
        if (dt < m) { m = dt; nx = 0; nz = 1; }
        px += nx * (m + radius); pz += nz * (m + radius);
        _rnx = nx; _rnz = nz; _rhit = true; _ridx = i;
      }
    } else {
      const cx = o[1], cz = o[2], cr = o[3];
      const rr = cr + radius;
      const sx = ox - cx, sz = oz - cz;
      const s2 = sx * sx + sz * sz;
      const ux = px - cx, uz = pz - cz;
      const d2 = ux * ux + uz * uz;
      // started within the pushout ring and stepping outward: let it walk free
      if (s2 < rr * rr && d2 > s2) continue;
      if (d2 < rr * rr) {
        const d = Math.sqrt(d2);
        if (d > 1e-8) { _rnx = ux / d; _rnz = uz / d; } else { _rnx = 1; _rnz = 0; }
        px = cx + _rnx * rr; pz = cz + _rnz * rr;
        _rhit = true; _ridx = i;
      }
    }
  }
  _rx = px; _rz = pz;
}

export function stepObstacle(pos, area, dx, dz, stepDist, radius, slide = 0) {
  const b = BOUNDS[area];
  const ox = pos.x, oz = pos.z;
  let px = ox + dx * stepDist, pz = oz + dz * stepDist;
  if (b) {
    if (px < b[0]) px = b[0]; else if (px > b[1]) px = b[1];
    if (pz < b[2]) pz = b[2]; else if (pz > b[3]) pz = b[3];
  }
  const obs = OBSTACLES[area];
  let s = slide;
  if (!obs) { pos.x = px; pos.z = pz; return 0; }
  pushOut(obs, radius, px, pz, ox, oz);
  px = _rx; pz = _rz;
  // Tangential slide around whatever we hit. The sign s commits to one side of
  // the contact normal and is held (returned) until contact clears or the agent
  // stops pushing in, so a body never flips across a wall face at frame rate.
  // The slide is a signed projection onto that tangent, topped up to a steady
  // 0.85 * stepDist, so wide faces (Pump channel, Causeway guardhouse) keep a
  // constant slide speed instead of stalling when |tangent| is small.
  if (_rhit && stepDist > 0) {
    const dot = dx * _rnx + dz * _rnz;
    if (dot < 0) {
      if (s === 0) {
        const dt = dx * (-_rnz) + dz * _rnx;   // which way the desired lean points
        s = dt >= 0 ? 1 : -1;
      }
      const tx = -_rnz * s, tz = _rnx * s;     // committed unit tangent
      const along = (px - ox) * tx + (pz - oz) * tz;
      if (along < stepDist * 0.85) {
        const add = stepDist * 0.85 - along;
        px += tx * add;
        pz += tz * add;
      }
    } else s = 0;
  } else s = 0;
  // two more pushout + clamp passes so the slide can't bury us elsewhere
  for (let k = 0; k < 2; k++) {
    if (b) {
      if (px < b[0]) px = b[0]; else if (px > b[1]) px = b[1];
      if (pz < b[2]) pz = b[2]; else if (pz > b[3]) pz = b[3];
    }
    pushOut(obs, radius, px, pz, ox, oz);
    px = _rx; pz = _rz;
  }
  // pinned (barely moved — against BOUNDS or an interior concave corner such as
  // the Causeway ramp + cover-barrier L): commit the other way next frame
  if (s !== 0 && stepDist > 0 && Math.hypot(px - ox, pz - oz) < stepDist * 0.15) s = -s;
  pos.x = px; pos.z = pz;
  return s;
}

export function floorY(area, x, z, world) {
  if (area === 'mudflat') return world.groundHeight(x, z);
  if (area === 'camp') {
    const dx = x - 110, dz = z + 51;
    if (dx * dx + dz * dz < 6.25) return 3.7;   // Oake's dais top (r 2.5)
  }
  return 3.2;
}
