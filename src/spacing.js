// spacing.js: people keep out of each other. Anyone away from their own place
// (running, hiding, searching, walking a round) steps aside; people at their
// post, on the ferry or kneeling at a lever are never pushed off it.
import { stepObstacle, floorY } from './obstacles.js';

const ROOM = 0.8;        // metres between two people; the kneeling rows sit 0.95 apart
const SHUFFLE = 2.2;     // how fast they make room, metres a second

const turnOf = (id) => { let h = 0; for (let i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) | 0; return (h >>> 0) % 1000 / 1000; };

// Everybody runs a slightly different way, or they all pick the same corner.
export function scatter(npc, ax, az) {
  if (npc.turn === undefined) npc.turn = (turnOf(npc.id) - 0.5) * 1.5;
  const c = Math.cos(npc.turn), s = Math.sin(npc.turn);
  npc.ax = ax * c - az * s; npc.az = ax * s + az * c;
  return npc;
}

const loose = (n) => !n.onFerry && Math.abs(n.pos.x - n.homePos.x) + Math.abs(n.pos.z - n.homePos.z) > 0.3;

function nudge(n, dx, dz, step, area, world) {
  stepObstacle(n.pos, area, dx, dz, step, 0.45);
  n.pos.y = floorY(area, n.pos.x, n.pos.z, world);
}

export function spaceOut(npcs, area, dt, world) {
  for (let i = 0; i < npcs.length; i++) {
    const a = npcs[i];
    if (a.area !== area || a.gone || a.state === 'dead' || a.state === 'unconscious' || !loose(a)) continue;
    for (let j = 0; j < npcs.length; j++) {
      const b = npcs[j];
      if (b === a || b.area !== area || b.gone || b.state === 'dead' || b.state === 'unconscious') continue;
      let dx = a.pos.x - b.pos.x, dz = a.pos.z - b.pos.z;
      const d = Math.sqrt(dx * dx + dz * dz);
      if (d >= ROOM) continue;
      if (d < 0.02) { const t = turnOf(a.id) * 6.283 + (i < j ? 0 : 3.14); dx = Math.cos(t); dz = Math.sin(t); } else { dx /= d; dz /= d; }
      nudge(a, dx, dz, Math.min(ROOM - d, SHUFFLE * dt), area, world);
    }
  }
}
