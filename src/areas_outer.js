// Areas 2-3: Causeway Checkpoint (open barrier roadway, guardhouse, catwalk)
// and the Pump Gallery (cold corridors, sunken electrified flooded channel,
// breaker alcove). Geometry only — doors, pickups and notes are placed by
// entities.js from level_data.js. Both builders push area light descriptors
// onto world.lightDefs; the world pool assigns the 8 nearest PointLights.
import * as THREE from 'three';
import { wallSegments, tunnel, ramp, frameRamp, frameLedge, flushColumns, flushPosts } from './geom.js';
import { dressCauseway, dressPump } from './props.js';
import { makeLOD, rbox, sbox } from './lod.js';
import { crateStack } from './real_props.js';
import { setLayerTree } from './post.js';
import { checkpointBarriers } from './obstacles.js';

const DECK = 3.2;          // main deck level everywhere past the barrier
const TUN_FLOOR = 1.0;     // lower-route floor tops
const TUN_CEIL = 2.15;     // crouch clearance ceilings

export function buildCauseway(world) {
  const t = world.tex;
  const asphalt = world._mat({ map: t.asphalt, roughnessMap: t.asphaltRough, roughness: 1, metalness: 0.1 });
  const concrete = world._mat({ map: t.panel, roughness: 0.95, metalness: 0.05, color: 0x8f99a3 });
  const steel = world._mat({ map: t.girder, roughness: 0.65, metalness: 0.55 });
  const grate = world._mat({ map: t.grate, roughness: 0.8, metalness: 0.5 });
  const sea = world._seawallMat();

  // --- deck: four segments around the stairwell gap (x 30..34, z -60.2..-58.4)
  const deckBoxes = [
    [42, 0.6, 20.4, 17, 2.9, -48.2],   // south of the gap
    [42, 0.6, 3.8, 17, 2.9, -62.1],    // north of the gap
    [34, 0.6, 1.8, 13, 2.9, -59.3],    // west strip beside the gap
    [4, 0.6, 1.8, 36, 2.9, -59.3],     // east strip beside the gap
  ];
  for (const [w, h, d, x, y, z] of deckBoxes) {
    const m = world._mesh(new THREE.BoxGeometry(w, h, d), asphalt, x, y, z, { receive: true });
    world._collide(m);
  }

  // --- parapets keep the burning skyline visible to the north
  const para = [
    [42, 1.0, 0.5, 17, 3.7, -63.75],
    [0.5, 1.0, 26, -3.75, 3.7, -51],
    [0.5, 1.0, 11.7, 37.75, 3.7, -58.15],
    [0.5, 1.0, 11.7, 37.75, 3.7, -43.85],
  ];
  for (const [w, h, d, x, y, z] of para) world._collide(world._mesh(new THREE.BoxGeometry(w, h, d), sea, x, y, z));
  // header over the pump bulkhead door (x 38, z -51)
  world._collide(world._mesh(new THREE.BoxGeometry(0.6, 0.4, 3.0), steel, 37.75, 6.0, -51));

  // --- guardhouse / toll booth, x 1..9, z -50..-42, code door south, vent west
  world._collide(world._mesh(new THREE.BoxGeometry(8, 3.0, 0.3), concrete, 5, 4.7, -50));
  wallSegments(world, 'z', -42, 1, 9, DECK, 6.2,
    [{ from: 4.2, to: 5.8, y0: DECK, y1: 5.4 }], concrete);
  wallSegments(world, 'x', 1, -50, -42, DECK, 6.2,
    [{ from: -47, to: -45.8, y0: DECK, y1: 4.3 }], concrete);
  world._collide(world._mesh(new THREE.BoxGeometry(0.3, 3.0, 8), concrete, 9, 4.7, -46));
  world._collide(world._mesh(new THREE.BoxGeometry(8.6, 0.3, 8.6), concrete, 5, 6.35, -46));
  const desk = world._mesh(new THREE.BoxGeometry(1.8, 0.75, 0.8), world._mat({ map: t.timber, roughness: 0.95 }), 5, 3.58, -48.3);
  world._collide(desk);

  // --- checkpoint stanchion: camera post + sweep pivot. The beam itself is
  // cam_causeway's cone (security_fx.js); the pivot keeps its syncSweep aligned.
  const post = world._mesh(new THREE.CylinderGeometry(0.09, 0.13, 2.8, 8), steel, 17, 4.6, -47);
  world._collide(post);
  world._mesh(new THREE.BoxGeometry(0.55, 0.35, 0.4), steel, 17, 6.1, -47);
  const sweep = new THREE.Group();
  sweep.position.set(17, 6.0, -47);
  world.scene.add(sweep);
  world._sweep = sweep;
  sweep.rotation.y = Math.PI;   // start aimed North down the checkpoint roadway

  // --- cover barriers, crates, lamp glows
  for (const [bx, bz, w, d, h] of checkpointBarriers) {
    const b = makeLOD(new THREE.Mesh(rbox(w, h, d, 0.05, 2), sea), new THREE.Mesh(sbox(w, h, d), sea), 20);
    b.position.set(bx, DECK + h / 2, bz); world.scene.add(b);
    world._proxy(new THREE.BoxGeometry(w, h, d), b);
  }
  const crate = world._mat({ map: t.timber, roughness: 0.95 });
  for (const [cx, cz, s] of [[30, -44, 1], [31, -44.6, 0.8], [6, -56, 1.1]]) {
    const c = makeLOD(crateStack(s) || new THREE.Mesh(rbox(s, s, s, 0.055, 1), crate), new THREE.Mesh(sbox(s, s, s), crate), 45);
    c.position.set(cx, DECK + s / 2, cz); world.scene.add(c);
    world._proxy(new THREE.BoxGeometry(s, s, s), c);
  }

  // --- overhead catwalk y 6.7, x -4..38 at z -43, reached by a ramp at x 22
  world._collide(world._mesh(new THREE.BoxGeometry(42, 0.2, 1.6), grate, 17, 6.6, -43));
  // north handrail split around the ramp entry so no rail bars the top
  for (const [cx, cl] of [[8.575, 25.15], [30.425, 15.15]]) {
    world._mesh(new THREE.BoxGeometry(cl, 0.07, 0.07), steel, cx, 7.5, -43.75);
  }
  world._mesh(new THREE.BoxGeometry(42, 0.07, 0.07), steel, 17, 7.5, -42.25);
  for (const px of [0, 8, 16, 24, 32]) {
    world._collide(world._mesh(new THREE.BoxGeometry(0.18, 3.3, 0.18), steel, px, 4.85, -43));
  }
  const rampG = ramp(world, 22, DECK, -52.5, 22, 6.7, -44.5, 1.6, grate);
  // Start the landing at the ramp’s crest. Extending it half a metre down
  // the slope makes a 22 cm lip that stops a crouched player.
  world._collide(world._mesh(new THREE.BoxGeometry(1.8, 0.2, 1.1), grate, 22, 6.6, -43.95));
  // --- frame the ramp: solid dark steel stringers, handrails, posts and
  // support bents; the 1.6 m walkable grating stays completely clear
  const tiltG = rampG.children[0];
  const slopeLen = Math.hypot(8.0, 3.5), slabLen = slopeLen + 0.3;
  const rampSteel = world._mat({ color: 0x262d36, roughness: 0.56, metalness: 0.62 });
  for (const sx of [-0.85, 0.85]) {
    world._mesh(new THREE.BoxGeometry(0.12, 0.36, slabLen), rampSteel, sx, -0.02, 0, { parent: tiltG });
    world._mesh(new THREE.BoxGeometry(0.06, 0.06, slopeLen + 0.1), rampSteel, sx, 0.87, 0.15, { parent: tiltG });
    world._mesh(new THREE.BoxGeometry(0.04, 0.04, slopeLen), rampSteel, sx, 0.51, 0.05, { parent: tiltG });
  }
  world._mesh(new THREE.BoxGeometry(1.84, 0.07, 0.24), rampSteel, 22, DECK + 0.035, -52.55);
  for (const lx of [21.12, 22.88]) world._mesh(new THREE.BoxGeometry(0.10, 0.28, 1.6), rampSteel, lx, 6.6, -44.2);
  for (const lx of [21.15, 22.85]) {   // side rails join sloped rails to split catwalk rail
    world._mesh(new THREE.BoxGeometry(0.06, 0.06, 0.95), rampSteel, lx, 7.5, -44.2);
    world._mesh(new THREE.BoxGeometry(0.04, 0.04, 0.95), rampSteel, lx, 7.12, -44.2);
  }
  const rampPosts = new THREE.InstancedMesh(new THREE.BoxGeometry(0.06, 0.92, 0.06), rampSteel, 10);
  let pi = 0;
  for (const px of [21.15, 22.85]) {
    for (const pz of [-52.2, -50.3, -48.4, -46.5, -44.6]) {
      world._dummy.position.set(px, DECK + ((pz + 52.5) / 8.0) * 3.5 + 0.34, pz);
      world._dummy.rotation.set(0, 0, 0);
      world._dummy.updateMatrix();
      rampPosts.setMatrixAt(pi++, world._dummy.matrix);
    }
  }
  world.scene.add(rampPosts);
  for (const px of [21.15, 22.85]) {
    world._collide(world._mesh(new THREE.BoxGeometry(0.14, 1.60, 0.14), rampSteel, px, 4.00, -48.5));
    world._collide(world._mesh(new THREE.BoxGeometry(0.14, 3.35, 0.14), rampSteel, px, 4.875, -43.9));
    world._mesh(new THREE.BoxGeometry(0.28, 0.06, 0.28), rampSteel, px, 3.23, -48.5);
    world._mesh(new THREE.BoxGeometry(0.28, 0.06, 0.28), rampSteel, px, 3.23, -43.9);
  }
  world._mesh(new THREE.BoxGeometry(1.76, 0.14, 0.14), rampSteel, 22, 4.72, -48.5);
  world._mesh(new THREE.BoxGeometry(1.76, 0.14, 0.14), rampSteel, 22, 6.45, -43.9);

  // --- the quiet way up: a ramp in the dark behind the guardhouse, a landing,
  // and splash plates along the catwalk that hide anyone who keeps low
  const quietPosts = [], quietCols = [];
  frameRamp(world, ramp(world, 7.2, DECK, -39.3, -1, 6.7, -39.3, 1.4, grate),
    7.2, DECK, -39.3, -1, 6.7, -39.3, 1.4, { mat: rampSteel, bents: [0.45, 0.88], posts: quietPosts, columns: quietCols });
  world._collide(world._mesh(new THREE.BoxGeometry(2.4, 0.2, 3.7), grate, -2.1, 6.6, -40.4));
  flushColumns(world, quietCols, rampSteel, DECK);
  flushPosts(world, quietPosts, rampSteel);
  for (const [cx, cl] of [[8.575, 25.0], [30.425, 15.0]]) {
    world._collide(world._mesh(new THREE.BoxGeometry(cl, 0.86, 0.05), rampSteel, cx, 7.12, -43.76));
  }

  world.lightDefs.push(
    { x: 17, y: 6.5, z: -55, color: 0x5a8fd0, intensity: 12, distance: 26, area: 'causeway' },
    { x: 5, y: 5.0, z: -46, color: 0xffb066, intensity: 9, distance: 12, area: 'causeway' },
    { x: 17, y: 5.8, z: -47, color: 0xff9a3a, intensity: 8, distance: 14, area: 'causeway' },
    { x: 20, y: 7.9, z: -43, color: 0x6fa8e8, intensity: 6, distance: 12, area: 'causeway' },
    // Extra 12: restrained checkpoint/parapet bulkhead lights — the north
    // lane and west approach were near-black shadow with only 4 lights.
    // Each sits 1.35-2.0 m off its wall/parapet at low intensity: readable
    // guards and facade, no scorched hotspots on the concrete.
    { x: 10.5, y: 5.35, z: -48.6, color: 0xffb066, intensity: 9, distance: 17, area: 'causeway' },
    { x: 13.0, y: 4.9, z: -61.5, color: 0x76aee8, intensity: 11, distance: 20, area: 'causeway' },
    { x: -0.9, y: 5.3, z: -48.0, color: 0xffb066, intensity: 8.5, distance: 16, area: 'causeway' },
  );
  dressCauseway(world);
}

export function buildPump(world) {
  const t = world.tex;
  const concrete = world._mat({ map: t.panel, roughness: 0.88, metalness: 0.05, color: 0xb8c8da });
  const floorMat = world._mat({ map: t.floor, roughness: 0.68, metalness: 0.08, color: 0xb8c8da });
  const ceilMat = world._mat({ map: t.ceil, roughness: 0.9, metalness: 0.05, color: 0xa8b8ca });
  const steel = world._mat({ map: t.girder, roughness: 0.65, metalness: 0.55 });
  const hull = world._mat({ map: t.hull, roughness: 0.9, metalness: 0.4 });
  const grate = world._mat({ map: t.grate, roughness: 0.8, metalness: 0.5 });

  // --- floor strips around the sunken channel (x 50..78, z -58..-44)
  const strips = [
    [48, 0.6, 6, 62, 2.9, -41],       // south
    [48, 0.6, 6, 62, 2.9, -61],       // north (corridor passes under it)
    [12, 0.6, 14, 44, 2.9, -51],      // west
    [8, 0.6, 14, 82, 2.9, -51],       // east (sluice passage passes under it)
  ];
  for (const [w, h, d, x, y, z] of strips) {
    const m = world._mesh(new THREE.BoxGeometry(w, h, d), floorMat, x, y, z, { receive: true });
    world._collide(m);
  }
  // channel floor + water
  world._collide(world._mesh(new THREE.BoxGeometry(28, 0.5, 14), floorMat, 64, 0.75, -51));
  const water = world._mesh(new THREE.PlaneGeometry(27.6, 13.6), world._mat({
    color: 0x0b202b, roughness: 0.09, metalness: 0.28, emissive: 0x0b3a45,
    emissiveIntensity: 0.3, transparent: true, opacity: 0.93, depthWrite: false,
    normalMap: t.pumpRippleN, normalScale: new THREE.Vector2(0.75, 0.75), userData: { envScale: 2.4 },
  }), 64, 1.35, -51);
  water.rotation.x = -Math.PI / 2;
  world.pumpWater = water;
  // the same water stands in the low passage east of it; a child, so the mirror hides both
  const reach = world._mesh(new THREE.PlaneGeometry(8.2, 1.6), water.material, 17.9, 5.4, 0, { parent: water });
  reach.castShadow = false;

  // --- channel walls; west wall carries the corridor mouth, east the sluice gap
  wallSegments(world, 'z', -43.8, 49.6, 78.4, 0.5, DECK, [], concrete);
  wallSegments(world, 'z', -58.2, 49.6, 78.4, 0.5, DECK, [], concrete);
  wallSegments(world, 'x', 49.8, -58.4, -43.6, 0.5, DECK,
    [{ from: -58, to: -56.8, y0: TUN_FLOOR, y1: TUN_CEIL }], concrete);
  wallSegments(world, 'x', 78.2, -58.4, -43.6, 0.5, DECK,
    [{ from: -57.2, to: -55.6, y0: TUN_FLOOR, y1: 2.6 }], concrete);

  // --- lower sluice passage: channel -> camp, crouch height, floor y 1.0
  tunnel(world, 'x', -56.4, 78.2, 86, TUN_FLOOR, 2.6, 1.6, DECK,
    { floor: concrete, wall: concrete, ceil: concrete });

  // --- causeway->pump lower corridor. The deck gap (x 30..34, z -60.2..-58.4)
  // is an open stairwell shaft: no ceiling over it, a ramp drops from the deck
  // to the corridor floor, and the run turns south at the east landing into the
  // channel's west opening (z -58..-56.8) — no void at either end.
  const tun = { floor: concrete, wall: concrete, ceil: concrete };
  tunnel(world, 'x', -59.3, 26, 30, TUN_FLOOR, 2.6, 1.8, DECK, tun);
  tunnel(world, 'x', -59.3, 34, 44, TUN_FLOOR, 2.6, 1.8, DECK, tun);
  world._collide(world._mesh(new THREE.BoxGeometry(4, 0.4, 1.8), concrete, 32, 0.8, -59.3));
  for (const wz of [-60.35, -58.25]) {
    world._collide(world._mesh(new THREE.BoxGeometry(4, 2.2, 0.3), concrete, 32, 2.1, wz));
  }
  world._collide(world._mesh(new THREE.BoxGeometry(0.4, 2.2, 1.8), concrete, 26, 2.1, -59.3));
  ramp(world, 30, DECK, -59.3, 34, TUN_FLOOR, -59.3, 1.6, concrete);
  // east landing: widens south to line up with the channel opening
  world._collide(world._mesh(new THREE.BoxGeometry(6, 0.4, 3.8), concrete, 47, 0.8, -58.5));
  world._collide(world._mesh(new THREE.BoxGeometry(6, 0.3, 3.8), concrete, 47, 2.75, -58.5));
  world._collide(world._mesh(new THREE.BoxGeometry(6, 2.2, 0.3), concrete, 47, 2.1, -60.35));
  world._collide(world._mesh(new THREE.BoxGeometry(6, 2.2, 0.3), concrete, 47, 2.1, -56.75));
  world._collide(world._mesh(new THREE.BoxGeometry(0.4, 2.2, 1.9), concrete, 43.9, 2.1, -57.55));
  world._collide(world._mesh(new THREE.BoxGeometry(0.4, 2.7, 1.8), concrete, 49.8, 1.85, -59.3));

  // --- shell: ceiling + outer walls with the three west entries punched out
  world._collide(world._mesh(new THREE.BoxGeometry(48, 0.4, 26), ceilMat, 62, 10.2, -51));
  // transverse ceiling ribs so the overhead reads as structure, not a flat slab
  const dm = world._dummy;
  const crib = new THREE.InstancedMesh(new THREE.BoxGeometry(0.35, 0.6, 25.4), steel, 11);
  for (let i = 0; i < 11; i++) {
    dm.position.set(40 + i * 4.4, 9.75, -51);
    dm.rotation.set(0, 0, 0);
    dm.updateMatrix();
    crib.setMatrixAt(i, dm.matrix);
  }
  world.scene.add(crib);
  world._collide(world._mesh(new THREE.BoxGeometry(48, 10.4, 0.5), concrete, 62, 5.2, -38.25));
  world._collide(world._mesh(new THREE.BoxGeometry(48, 10.4, 0.5), concrete, 62, 5.2, -63.75));
  wallSegments(world, 'x', 38, -64, -38, 0, 10.4, [
    { from: -60.2, to: -58.4, y0: TUN_FLOOR, y1: 2.6 },   // lower corridor mouth
    { from: -52.3, to: -49.7, y0: DECK, y1: 5.8 },        // main bulkhead door
    { from: -43.8, to: -42.2, y0: 6.7, y1: 7.9 },         // overhead service duct
  ], concrete);

  // --- upper duct ledges + ramp up to the east duct. Extra 19: Causeway-style
  // dark-steel framing on the bare slab, and a stepped landing under the west
  // duct exit so stealth drops split into two damage-free steps.
  const rampSteel = world._mat({ color: 0x262d36, roughness: 0.56, metalness: 0.62 });
  const pumpPosts = [], pumpCols = [];
  world._collide(world._mesh(new THREE.BoxGeometry(5, 0.2, 1.6), grate, 40.5, 6.6, -43));
  world._collide(world._mesh(new THREE.BoxGeometry(3, 0.2, 1.6), grate, 84.5, 6.6, -43));
  frameRamp(world, ramp(world, 75, DECK, -41.5, 83, 6.7, -43, 1.4, grate),
    75, DECK, -41.5, 83, 6.7, -43, 1.4, { mat: rampSteel, bents: [0.45, 0.88], posts: pumpPosts, columns: pumpCols });
  frameLedge(world, 83.0, 86.0, -43, 6.7, rampSteel, {
    railN: [83.0, 85.8], railS: [83.0, 85.8], posts: pumpPosts, columns: pumpCols,
    colX: [{ x: 83.2, beamY: 6.45 }, { x: 85.65, beamY: 6.45 }] });
  frameLedge(world, 38.2, 43.0, -43, 6.7, rampSteel, {
    railN: [38.2, 43.0], railS: [38.2, 43.0], posts: pumpPosts, columns: pumpCols,
    colX: [{ x: 38.45, beamY: 6.45 }, { x: 42.6, beamY: 6.45 }] });
  world._collide(world._mesh(new THREE.BoxGeometry(2.4, 0.2, 1.6), grate, 44.2, 4.85, -43));
  frameLedge(world, 43.0, 45.4, -43, 4.95, rampSteel, {
    railS: [43.0, 45.4], posts: pumpPosts, columns: pumpCols,
    colX: [{ x: 43.55, beamY: 4.7 }, { x: 45.25, beamY: 4.7 }] });
  flushColumns(world, pumpCols, rampSteel, DECK);
  flushPosts(world, pumpPosts, rampSteel);

  for (const [cx, cl, y] of [[40.6, 4.8, 7.12], [44.2, 2.4, 5.37]]) world._collide(world._mesh(new THREE.BoxGeometry(cl, 0.86, 0.05), rampSteel, cx, y, -43.78));   // splash plates, as on the catwalk outside
  // --- stores stacked along the west patrol, so the way from the duct to the
  // breaker alcove can be crept: tall enough to hide someone low, open at both ends
  const stores = world._mat({ map: t.timber, roughness: 0.95 });
  for (const [cx, cz, s] of [[45.6, -44.7, 1.4], [47.1, -44.6, 1.4], [48.55, -44.7, 1.4], [50.0, -44.6, 1.4], [51.45, -44.7, 1.4], [52.9, -44.6, 1.4], [54.35, -44.7, 1.4]]) {
    const c = makeLOD(crateStack(s) || new THREE.Mesh(rbox(s, s, s, 0.055, 1), stores), new THREE.Mesh(sbox(s, s, s), stores), 45);
    c.position.set(cx, DECK + s / 2, cz); world.scene.add(c);
    world._proxy(new THREE.BoxGeometry(s, s, s), c);
  }

  // --- pump housings, overhead pipes, steam. Extra 28: grounded plinths,
  // belly bands, bolted flange caps, drive tops and sump pipes dropping into
  // the flooded channel; the 12-segment collider proxy is unchanged.
  const darkSteel = world._mat({ color: 0x1c2129, roughness: 0.5, metalness: 0.72 });
  for (const px of [56, 70]) {
    const hsg = world._mesh(new THREE.CylinderGeometry(1.6, 1.6, 3.4, 20), hull, px, 4.9, -41.2);
    world._proxy(new THREE.CylinderGeometry(1.6, 1.6, 3.4, 12), hsg);
    for (const by of [4.35, 5.45]) world._mesh(new THREE.CylinderGeometry(1.635, 1.635, 0.12, 20), darkSteel, px, by, -41.2);
    world._mesh(new THREE.CylinderGeometry(1.74, 1.74, 0.16, 20), concrete, px, 3.28, -41.2);
    world._mesh(new THREE.CylinderGeometry(1.68, 1.68, 0.08, 20), rampSteel, px, 3.40, -41.2);
    for (let b = 0; b < 8; b++) {
      const ba = (b / 8) * Math.PI * 2;
      world._mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.06, 6), darkSteel, px + Math.cos(ba) * 1.70, 3.38, -41.2 + Math.sin(ba) * 1.70);
    }
    world._mesh(new THREE.CylinderGeometry(1.72, 1.72, 0.14, 20), rampSteel, px, 6.60, -41.2);
    for (let b = 0; b < 8; b++) {
      const ba = (b / 8) * Math.PI * 2 + 0.39;
      world._mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.05, 6), darkSteel, px + Math.cos(ba) * 1.60, 6.69, -41.2 + Math.sin(ba) * 1.60);
    }
    world._mesh(new THREE.CylinderGeometry(1.22, 1.54, 0.28, 20), darkSteel, px, 6.81, -41.2);
    world._mesh(new THREE.CylinderGeometry(0.62, 0.68, 0.72, 14), hull, px - 0.35, 7.26, -41.2);
    world._mesh(new THREE.CylinderGeometry(0.30, 0.30, 0.10, 12), darkSteel, px - 0.35, 7.66, -41.2);
    world._mesh(new THREE.CylinderGeometry(0.14, 0.18, 0.22, 10), world.mats.brass, px + 0.55, 7.04, -41.2);
    world._mesh(new THREE.CylinderGeometry(0.26, 0.26, 0.12, 12), darkSteel, px + 1.5, 6.69, -41.2);
    // sump pipes into the flooded channel (>2.5 m walkway headroom at z -42.8..-43.9)
    world._mesh(new THREE.CylinderGeometry(0.28, 0.28, 0.08, 12), rampSteel, px, 5.95, -42.82).rotation.x = Math.PI / 2;
    world._mesh(new THREE.CylinderGeometry(0.2, 0.2, 1.5, 10), hull, px, 5.95, -43.5).rotation.x = Math.PI / 2;
    const elbow = world._mesh(new THREE.TorusGeometry(0.28, 0.2, 8, 10, Math.PI / 2), hull, px, 5.67, -44.17);
    elbow.rotation.y = Math.PI / 2;
    world._mesh(new THREE.CylinderGeometry(0.2, 0.2, 4.67, 10), hull, px, 3.335, -44.45);
    world._mesh(new THREE.CylinderGeometry(0.26, 0.26, 0.07, 12), rampSteel, px, 5.60, -44.45);
    world._mesh(new THREE.CylinderGeometry(0.26, 0.26, 0.07, 12), rampSteel, px, 3.30, -44.45);
    world._mesh(new THREE.CylinderGeometry(0.30, 0.30, 0.12, 12), darkSteel, px, 1.35, -44.45);
    for (const cy of [2.6, 1.8]) world._mesh(new THREE.BoxGeometry(0.12, 0.12, 0.46), darkSteel, px, cy, -44.24);
    // secondary submerged sump stub at px - 0.75
    world._mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.06, 10), rampSteel, px - 0.75, 2.25, -44.02).rotation.x = Math.PI / 2;
    world._mesh(new THREE.CylinderGeometry(0.13, 0.13, 0.5, 8), hull, px - 0.75, 2.25, -44.21).rotation.x = Math.PI / 2;
    world._mesh(new THREE.SphereGeometry(0.14, 8, 6), hull, px - 0.75, 2.25, -44.42);
    world._mesh(new THREE.CylinderGeometry(0.13, 0.13, 1.3, 8), hull, px - 0.75, 1.62, -44.42);
  }
  for (const pz of [-47, -55]) {
    const pipe = world._mesh(new THREE.CylinderGeometry(0.3, 0.3, 46, 10), hull, 62, 8.6, pz);
    pipe.rotation.z = Math.PI / 2;
    world._proxy(new THREE.CylinderGeometry(0.3, 0.3, 46, 10), pipe);
  }
  world.atmo.steamSpot(new THREE.Vector3(52, 1.3, -45.5));
  world.atmo.steamSpot(new THREE.Vector3(75, 3.3, -40));

  // --- electrified arcs across the flooded channel (hidden once B-2 flips):
  // five jagged bolt stations, each with two deterministic variants that snap
  // between paths; station 2 radiates from the B-2 cable's water entry point.
  const arcGroup = new THREE.Group();
  let arcSeed = 97;
  const rndA = () => (arcSeed = (arcSeed * 16807) % 2147483647) / 2147483647;
  const boltGeo = (x0, y0, z0, x1, y1, z1, n, amp, lift) => {
    const pts = [new THREE.Vector3(x0, y0, z0)];
    for (let i = 1; i < n; i++) {
      const t = i / n;
      pts.push(new THREE.Vector3(
        x0 + (x1 - x0) * t + (rndA() - 0.5) * amp,
        Math.max(1.38, y0 + (y1 - y0) * t + Math.sin(t * Math.PI) * lift + (rndA() - 0.5) * amp * 0.55),
        z0 + (z1 - z0) * t + (rndA() - 0.5) * amp));
    }
    pts.push(new THREE.Vector3(x1, y1, z1));
    const path = new THREE.CurvePath();
    for (let i = 0; i < pts.length - 1; i++) path.add(new THREE.LineCurve3(pts[i], pts[i + 1]));
    return new THREE.TubeGeometry(path, 22, 0.018, 4, false);
  };
  const stations = [
    [52.5, 1.40, -56.8, 56.8, 1.52, -45.2],   // west span
    [62.0, 1.48, -46.6, 66.2, 1.42, -53.6],   // B-2 cable entry radial
    [59.6, 1.38, -44.8, 64.2, 1.50, -57.0],   // centre span
    [67.6, 1.42, -56.4, 73.2, 1.56, -45.6],   // east span
    [70.8, 1.44, -44.6, 75.0, 1.40, -55.8],   // far-east span
  ];
  const glowSpot = [[56.8, 1.40, -45.2], [62, 1.42, -46.6], [64.2, 1.40, -56.6], [73.2, 1.40, -45.6], null];
  stations.forEach(([x0, y0, z0, x1, y1, z1], i) => {
    const mat = new THREE.MeshBasicMaterial({ color: 0x37c8e8 });
    const lift = i === 1 ? 0.34 : 0.10 + rndA() * 0.12;
    const variant = (j) => {
      const g = new THREE.Group();
      g.add(new THREE.Mesh(boltGeo(x0, y0, z0, x1, y1, z1, 10 + (i & 1) * 2, 0.5 + rndA() * 0.3, lift), mat));
      if (j === 0 && i !== 1) {   // short jagged fork off the midpoint, four stations
        const fx = (x0 + x1) / 2, fz = (z0 + z1) / 2;
        g.add(new THREE.Mesh(boltGeo(fx, y0 + 0.1, fz, fx + (rndA() - 0.5) * 3, 1.38, fz + (rndA() - 0.5) * 3, 5, 0.3, 0), mat));
      }
      g.visible = j === 0;
      return g;
    };
    const a = variant(0), b = variant(1);
    arcGroup.add(a, b);
    let glow = null;
    if (glowSpot[i]) {   // flat water-hugging radial glow; never clips the water plane
      const gs = i === 1 ? 2.6 : (i === 2 ? 2.1 : 1.8);
      glow = new THREE.Mesh(new THREE.PlaneGeometry(gs, gs), new THREE.MeshBasicMaterial({
        map: t.glow, color: 0x37c8e8, transparent: true, opacity: 0.34,
        blending: THREE.AdditiveBlending, depthWrite: false,
        polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
      }));
      glow.rotation.x = -Math.PI / 2;
      glow.position.set(glowSpot[i][0], 1.37, glowSpot[i][2]);
      arcGroup.add(glow);
    }
    world.atmo.arc(mat, 0x37c8e8, 11 + i * 1.7, [a, b], glow);
  });
  world.scene.add(arcGroup);
  world._arcGroup = arcGroup;
  setLayerTree(arcGroup, 2);

  const chanLight = { x: 64, y: 2.4, z: -51, color: 0x37c8e8, intensity: 14, distance: 22, area: 'pump' };
  world.lightDefs.push(
    { x: 44, y: 6.5, z: -45, color: 0x6fa8e8, intensity: 13, distance: 26, area: 'pump' },
    { x: 50, y: 6.5, z: -41, color: 0x6fa8e8, intensity: 11, distance: 24, area: 'pump' },
    { x: 74, y: 6.5, z: -61, color: 0x6fa8e8, intensity: 14, distance: 28, area: 'pump' },
    { x: 82, y: 6.5, z: -51, color: 0x6fa8e8, intensity: 15, distance: 28, area: 'pump' },
    { x: 62, y: 5.2, z: -40.5, color: 0xffb066, intensity: 20, distance: 16, area: 'pump' },
    { x: 42.5, y: 5.0, z: -41.5, color: 0xffb066, intensity: 16, distance: 15, area: 'pump' },
    chanLight,
  );
  world._pumpChannelLight = chanLight;
  dressPump(world);
}
