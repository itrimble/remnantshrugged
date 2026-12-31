// extras.js: the people who fill the world. The turbine hall holds the forty
// the script describes: eight at the turbines' own levers (story_props.js) and
// these 32 in rows behind them, all rocking together; the docks and the pump gallery have their night crews.
import * as THREE from 'three';
import { PUMP_FREQ } from './characters.js';

const DECK = 3.2;
const STEP = 0.95;
// one row: first person's x, how many, z, and places to leave empty (furniture)
const ROWS = [
  { x: 94.8, n: 9, z: -53.4, gap: 5 },
  { x: 95.8, n: 7, z: -51.2 },
  { x: 116.9, n: 9, z: -53.4 },
  { x: 117.9, n: 7, z: -51.2 },
];
const WORK = [
  ['mudflat', 'Ferry Hand', 'crew1', -10.6, 9.6, 0.9, 'talk'],
  ['mudflat', 'Ferry Hand', 'crew4', -9.6, 10.5, -2.3, 'listen'],
  ['mudflat', 'Salvager', 'wood', 9.5, 4.5, -2.0, 'look'],
  ['causeway', 'Dockhand', 'crew2', 3.4, -60.4, 1.4, 'talk'],
  ['causeway', 'Dockhand', 'crew3', 4.7, -60.2, -1.7, 'listen'],
  ['causeway', 'Dockhand', 'crew1', 20.4, -61.6, 0.2, 'look'],
  ['pump', 'Pump Hand', 'crew3', 72.4, -41.2, -1.57, 'work'],
  ['pump', 'Pump Hand', 'crew2', 81.4, -46.2, 0.5, 'talk'],
  ['pump', 'Pump Hand', 'crew4', 82.1, -45.0, -2.6, 'listen'],
];
const CROWD = 16;

export function buildExtras(world) {
  const out = [];
  WORK.forEach(([area, name, cast, x, z, yaw, pose], i) => out.push({
    id: `x_${area}${i}`, area, faction: 'neutral', armed: false, name, cast, x, z, yaw, pose,
  }));
  const steel = world._mat({ map: world.tex.girder, roughness: 0.45, metalness: 0.75 });
  let k = 0;
  ROWS.forEach((row, r) => {
    const len = (row.n + (row.gap === undefined ? 0 : 1)) * STEP;
    const bar = new THREE.Group();
    bar.position.set(row.x + len / 2 - STEP / 2, DECK, row.z - 0.62);
    const rail = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.024, len, 8), steel);
    rail.rotation.z = Math.PI / 2; rail.position.y = 0.62;
    bar.add(rail);
    for (let i = 0; i <= 4; i++) {
      const lever = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.62, 0.05), steel);
      lever.position.set((i / 4 - 0.5) * (len - 0.1), 0.31, 0);
      bar.add(lever);
    }
    bar.traverse((o) => { if (o.isMesh) o.castShadow = true; });
    world.scene.add(bar);
    for (let i = 0, seat = 0; i < row.n; i++, seat++) {
      if (seat === row.gap) seat++;
      out.push({
        id: `p_row${r}_${i}`, area: 'camp', faction: 'pilgrim', armed: false, name: 'Kneeling Pilgrim',
        cast: 'crowd' + (k++ * 7 % CROWD), x: row.x + seat * STEP, z: row.z, yaw: Math.PI, kneel: true, bar,
      });
    }
  });
  return out;
}

// -1 (pulled back) to 1 (pushed forward); everyone shares the one rhythm.
export const stroke = (t) => Math.sin(t * PUMP_FREQ);
