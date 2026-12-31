// strongbox.js: three Calder strongboxes that only a Locks 4 pick can open. What
// is inside goes into the pack; anything that doesn't fit waits in the box. Which
// are open, and what is left in them, live in state.flags, so saves carry them.
import * as THREE from 'three';
import { ITEMS } from './level_data.js';
import { labelTexture } from './papers.js';

const F = 3.2, RANK = 4, OPEN = -1.75;
// [id, area, x, z, turn, what is inside]; each stands with its back to a wall
export const STRONGBOXES = [
  ['pump', 'pump', 58, -62.9, 0, ['charge_cell', 'charge_cell', 'med_kit']],
  ['camp', 'camp', 105, -64.9, 0, ['charge_cell', 'med_kit', 'jammer_pod']],
  ['gate', 'gate', 158, -67.2, 0, ['charge_cell', 'med_kit', 'med_kit']],
];
const SILENT = { toast() {} };

class Strongbox {
  constructor([id, area, x, z, turn, holds], world, entities, state) {
    Object.assign(this, { id, area, holds, entities, state });
    const g = this.group = new THREE.Group(), steel = world._mat({ color: 0x3b444c, roughness: 0.5, metalness: 0.7 }), dark = world._mat({ color: 0x14171b, roughness: 0.9, metalness: 0.2 }), brass = world._mat({ color: 0x9a7a3c, roughness: 0.35, metalness: 0.85 });
    const part = (w, h, d, m, px, py, pz, to = g) => { const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); o.position.set(px, py, pz); o.castShadow = o.receiveShadow = true; to.add(o); return o; };
    part(0.8, 0.05, 0.5, steel, 0, 0.025, 0); part(0.8, 0.42, 0.04, steel, 0, 0.25, 0.23); part(0.8, 0.42, 0.04, steel, 0, 0.25, -0.23);
    part(0.04, 0.42, 0.42, steel, 0.38, 0.25, 0); part(0.04, 0.42, 0.42, steel, -0.38, 0.25, 0); part(0.72, 0.02, 0.42, dark, 0, 0.06, 0);
    part(0.12, 0.14, 0.03, brass, 0, 0.36, 0.262); part(0.02, 0.05, 0.005, dark, 0, 0.355, 0.279);
    const lid = this.lid = new THREE.Group(); lid.position.set(0, 0.46, -0.25); g.add(lid);
    part(0.84, 0.06, 0.54, steel, 0, 0.03, 0.25, lid);
    for (const s of [-0.3, 0.3]) { part(0.05, 0.012, 0.55, brass, s, 0.064, 0.25, lid); part(0.05, 0.42, 0.012, brass, s, 0.25, 0.255); }
    const plate = new THREE.Mesh(new THREE.PlaneGeometry(0.34, 0.12), world._mat({ map: labelTexture('CALDER MUTUAL', 'ADJUSTER STORES', '#ddd6c2', '#2b2620'), roughness: 0.6 }));
    plate.position.set(0, 0.17, 0.252); g.add(plate);
    g.position.set(x, F, z); g.rotation.y = turn; world.scene.add(g);
    const pick = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.75, 0.7), new THREE.MeshBasicMaterial({ visible: false }));
    pick.position.set(x, F + 0.36, z); pick.rotation.y = turn; world.scene.add(pick);
    this.ent = pick.userData.ent = { type: 'sec', label: () => this.label(), act: (engine, st, ui) => this.act(st, ui) };
    entities.secTargets.push({ pick, active: () => this.left().length > 0, ent: this.ent });
    this.sync();
  }

  get open() { return !!this.state.flags['box_' + this.id]; }
  left() { return this.state.flags['boxleft_' + this.id] || (this.open ? [] : this.holds); }
  able() { const s = this.entities.skills; return !!s && s.lvl(this.state, 'locks') >= RANK; }

  label() {
    if (this.open) return this.left().length ? 'Take what is left in the strongbox' : 'Empty strongbox';
    return this.able() ? 'Pick the Calder strongbox' : 'Calder strongbox (needs Locks rank ' + RANK + ')';
  }

  act(state, ui) {
    const audio = this.entities.audio, first = !this.open;
    if (first && !this.able()) { if (audio) audio.locked(this.group.position); ui.toast('It has no keypad, only a good lock. You need Locks rank ' + RANK + ' to pick it.'); return; }
    const items = this.entities.skills.items, got = [], left = [];
    for (const id of this.left()) {
      if (!items.canCarry(state, id)) { left.push(id); continue; }
      items.addPickup({ item: id }, state, SILENT); got.push(ITEMS[id].name.toLowerCase());
    }
    state.flags['box_' + this.id] = true; state.flags['boxleft_' + this.id] = left;
    if (audio) { if (first) audio.doorUnlock(); else audio.uiConfirm(); }
    const names = [...new Set(got)].map((n) => { const c = got.filter((x) => x === n).length; return c > 1 ? c + ' ' + n + 's' : n; });
    ui.toast((first ? 'You pick the lock. ' : '') + (got.length ? 'Taken: ' + names.join(', ') + '.' : '') + (left.length ? (got.length ? ' ' : '') + 'Your pack is full, so the rest stays in the box.' : ''), true);
  }

  sync() { this.lid.rotation.x = this.open ? OPEN : 0; }

  update(dt) {
    const to = this.open ? OPEN : 0, d = to - this.lid.rotation.x;
    if (d) this.lid.rotation.x += Math.sign(d) * Math.min(Math.abs(d), 3.5 * dt);
  }
}

export const buildStrongboxes = (world, entities, state) => STRONGBOXES.map((b) => new Strongbox(b, world, entities, state));
