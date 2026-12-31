// aftermath.js: what follows when the player hurts someone who was not fighting.
// state.flags.crime is the record: it is saved, it outlives a restarted area, and
// it is read by the checkpoint, the work orders and the ending.
import * as THREE from 'three';
import { applyDo, applyFx } from './story_engine.js';
import { recordWorkOrder } from './work_orders.js';
import { hash } from './hit_react.js';

const EARSHOT = 45, SIGHT = 40, DESK_WAIT = 7, GUARD_WAIT = 14, SECOND_PAIR = 50;
export const RESPONDERS = ['g_resp1', 'g_resp2', 'g_resp3', 'g_resp4'];
const PLACES = {
  mudflat: 'the mudflat landing', causeway: 'the causeway', pump: 'the pump gallery', camp: 'the turbine hall', gate: 'the gate hall',
};
// Where the Guard can come from: the point furthest from the player, out of sight.
const ENTRIES = {
  mudflat: [[2, 16], [11, -24], [-3, -14], [9, 12], [2, 2]],
  causeway: [[12, -42], [28, -51], [24, -58], [34, -47], [10, -58]],
  pump: [[42, -51], [47.5, -56], [48, -61], [76, -61]],
  camp: [[92, -51], [129, -51], [92, -46], [128, -46]],
  gate: [[141, -51], [168, -62], [168, -40], [144, -62], [146, -40]],
};
const SAID = {
  npc_mara: ['mara', 'Mara Solis', 'I saw that. Everyone on this landing saw that.', 'Put that away before you speak to me.'],
  npc_nadia: ['nadia', 'Nadia Rook', 'Stay away from me. I watched you do it.', 'I\'ve got nothing to say to you.'],
  npc_kestrel: ['kestrel', 'Sgt. Kestrel', 'I heard what you did. Nobody who does that walks through my post.', 'Guns up! He\'s a killer!'],
  npc_vance: ['vance', 'Dr. Vance', 'I heard the shots. Please. Don\'t come any closer.', 'I won\'t tell anyone. Just go.'],
  npc_oake: ['oake', 'Brother Oake', 'There\'s blood on you. They can all see it.', 'We have nothing for you here.'],
  npc_osei: ['osei', 'Corporal Osei', 'Sarge! He\'s killed somebody!', 'Don\'t. Just don\'t.'],
};
const OUT = (n) => n.gone || n.state === 'dead' || n.state === 'unconscious';
const _a = new THREE.Vector3(), _b = new THREE.Vector3();
const eye = (v, p, h = 1.5) => v.set(p.x, p.y + h, p.z);

// Someone who was no threat when the player first hurt them.
export function harmless(npc) {
  return npc.armed ? !!npc.neutralUntilProvoked && !npc.provoked : true;
}

export class Aftermath {
  constructor({ ai, engine, world, fx, state, skills, dialogue, hooks, ui }) {
    Object.assign(this, { ai, engine, world, fx, state, skills, dialogue, hooks });
    this.ui = ui;         // a getter: the screen is built after this
    this.queue = [];      // things that happen a moment later
    this.guardT = 0;
    this.huntT = 0;
    this._pools = [];
    this._poolMat = new THREE.MeshStandardMaterial({
      color: 0x4a0609, roughness: 0.16, metalness: 0, transparent: true, depthWrite: false,
      alphaMap: poolShape(), polygonOffset: true, polygonOffsetFactor: -4,
    });
    this._poolGeo = new THREE.CircleGeometry(0.75, 28).rotateX(-Math.PI / 2);
    for (let i = 0; i < 10; i++) {
      const m = new THREE.Mesh(this._poolGeo, this._poolMat);
      m.visible = i === 0; m.scale.setScalar(0.001); m.userData.noAO = true; m.userData.noShadow = true;   // one is seen by the preload, so nothing compiles later
      world.scene.add(m);
      this._pools.push({ m, npc: null, r: 0 });
    }
  }

  get crime() { return this.state.flags.crime || null; }

  _npc(id) { return this.ai.npcs.find((n) => n.id === id); }
  _voice() { return this.dialogue.voice; }
  _later(t, run) { this.queue.push({ t, run }); }

  // ---------- the moment itself ----------
  // Called by ai.damageNpc for every wound.
  hurt(npc, killed) {
    if (!npc.wronged) return;
    const st = this.state, f = st.flags;
    if (npc.wounded && !killed) return;          // already counted
    npc.wounded = true;
    const c = f.crime || (f.crime = { dead: [], hurt: 0, wanted: false, suspended: false, areas: {} });
    c.areas[npc.area] = true;
    if (killed) c.dead.push({ id: npc.id, name: npc.name, area: npc.area }); else c.hurt++;
    c.wanted = true;
    const saw = this._witnesses(npc);
    for (const n of saw) this._frighten(n);
    this._shouts(saw, killed);
    if (killed) {
      recordWorkOrder(st, 'INCIDENT · ' + npc.name + ', ' + PLACES[npc.area] + ' · NO CLAIM ATTACHED · ATTRIBUTED I. VARGA');
      const ui = this.ui(); if (ui) ui.updateWorkOrder(st);
      const nth = c.dead.length;
      if (nth <= 2) this._later(DESK_WAIT, () => this._desk(nth));
    }
    this._warnCheckpoint();
    if (!(this.guardT > 0)) this.guardT = GUARD_WAIT;
  }

  _witnesses(victim) {
    const out = [];
    eye(_a, victim.pos);
    for (const n of this.ai.npcs) {
      if (n === victim || n.area !== victim.area || OUT(n) || RESPONDERS.includes(n.id)) continue;
      const d = n.pos.distanceTo(victim.pos);
      if (d < 14 || (d < SIGHT && this.fx.hasLOS(eye(_b, n.pos), _a))) { n.saw = true; out.push(n); }
    }
    return out.sort((p, q) => p.pos.distanceTo(victim.pos) - q.pos.distanceTo(victim.pos));
  }

  // The unarmed run, then hide, and do not come out again.
  _frighten(n) {
    if (n.armed) return;
    n.hide = true;
    n.state = 'flee';
    n.fleeT = 5 + (hash(n.id) % 100) / 20;
  }

  _shouts(saw, killed) {
    const v = this._voice(); if (!v) return;
    const near = saw.filter((n) => !n.armed && !SAID[n.id]).slice(0, 3);
    const lines = killed ? ['shot', 'help', 'down'] : ['run', 'down', 'saw'];
    near.forEach((n, i) => this._later(0.35 + i * 1.1, () => { if (!OUT(n)) v.bark(voiceOf(n) + '_' + lines[i], n.pos); }));
    const named = saw.find((n) => SAID[n.id]);
    if (named) this._later(near.length ? 3.6 : 1.1, () => this._says(named, 0));
    const guard = saw.find((n) => n.armed && n.faction === 'sluice');
    if (guard) this._later(2.4, () => { if (!OUT(guard)) v.bark(voiceOf(guard) + '_radio', guard.pos); });
  }

  _says(n, which) {
    const s = SAID[n.id];
    if (!s || OUT(n)) return;
    const v = this._voice(), ui = this.ui();
    if (v) v.bark(s[0] + (which ? '_again' : '_saw'), n.pos);
    if (ui) ui.toast(s[1] + ': “' + s[2 + which] + '”', true);
  }

  // ---------- Calder and the Guard ----------
  _desk(nth) {
    const st = this.state, c = this.crime;
    if (!c || (st.story && st.story.defied === 'yes')) return;      // no riders, no line
    if (nth > 1) {
      this.suspend();
      this.ui()?.toast('Your implants go dark.', true);
    }
    this.dialogue.radio.announce(nth > 1 ? 'desk_more' : 'desk_death', nth > 1
      ? 'That\'s another one, Mr. Varga. Your licence is suspended. Calder will not be covering this.'
      : 'Mr. Varga, this is the Solis desk. We have a death on your route with no claim attached. We\'ve had to tell the Guard where you are.');
  }

  suspend() {
    const st = this.state;
    this.crime.suspended = true;
    for (const id of Object.keys(st.riders)) if (st.riders[id]) this.skills.toggleRider(st, id, null);
    for (const id of Object.keys(st.riders)) st.riders[id] = false;
  }

  // Word reaches the checkpoint first. No deal, no grace, no truce.
  _warnCheckpoint() {
    const f = this.state.flags;
    f.causewayTruce = false; f.sluiceTruce = false; f.kestrelHostile = true;
    this.ai.causewayGrace = false; this.ai.causewayGraceT = 0;
    for (const id of ['npc_kestrel', 'npc_osei']) { const n = this._npc(id); if (n) n.provoked = true; }
  }

  // Anyone who saw it, or was told, will not deal with the player.
  // Brother Oake still hands over the pass, so the shift can always be finished.
  refuses(npc) {
    const c = this.crime;
    if (!c || !npc || !(npc.saw || npc.wounded || (npc.faction === 'sluice' && npc.armed))) return false;
    const st = this.state;
    if (npc.id === 'npc_oake' && !st.inventory.some((i) => i.id === 'gate_pass') && !(st.story && st.story.oake)) {
      applyDo({ oake: 'threat', alert: 'yes' }, st, this.hooks);
      applyFx(['give gate_pass', 'camp scatters'], st, this.hooks);
      if (this.hooks.onStoryChange) this.hooks.onStoryChange();
      const v = this._voice(), ui = this.ui();
      if (v) v.bark('oake_pass', npc.pos);
      if (ui) ui.toast('Brother Oake: “Take the pass. Take it, and get out of here.”', true);
      return true;
    }
    this._says(npc, 1);
    if (npc.armed) this.ai._goAlert(npc);
    return true;
  }

  _send() {
    const area = this.state.area, p = this.engine.position;
    const free = RESPONDERS.map((id) => this._npc(id)).filter((n) => n && n.gone && n.state !== 'dead').slice(0, 2);
    if (!free.length) return false;
    const spot = ENTRIES[area].map(([x, z]) => {
      const d = Math.hypot(x - p.x, z - p.z);
      _a.set(x, p.y + 1.5, z);
      return { x, z, k: (d > 45 ? 45 : d) + (d > 12 && !this.fx.hasLOS(_a, eye(_b, p)) ? 40 : 0) };
    }).sort((q, r) => r.k - q.k)[0];
    free.forEach((n, i) => {
      n.area = area; n.gone = false; n.mesh.visible = true;
      n.hp = n.maxHp; n.knockHits = 0; n.wounded = false;
      const y = area === 'mudflat' ? this.world.groundHeight(spot.x + i * 1.3, spot.z) : 3.2;
      n.pos.set(spot.x + i * 1.3, y, spot.z); n.homePos.copy(n.pos);
      n.mesh.position.copy(n.pos); n.mesh.rotation.set(0, n.yaw, 0);
      this._point(n);
    });
    const ui = this.ui(), v = this._voice();
    if (ui) ui.toast('The Sluice Guard is here for you.', true);
    if (v) { const n = free[0]; this._later(1, () => { if (!OUT(n)) v.bark(voiceOf(n) + '_him', n.pos, true); }); }
    return true;
  }

  _point(n) {
    const p = this.engine.position;
    n.lastSeen.set(p.x, n.pos.y, p.z);
    if (n.state !== 'alert') { n.state = 'search'; n.searchT = 8; n.wanderTo = null; }
  }

  // ---------- every frame of play ----------
  update(dt) {
    this._bleed(dt);
    const c = this.crime;
    for (let i = this.queue.length - 1; i >= 0; i--) {
      const q = this.queue[i];
      if ((q.t -= dt) <= 0) { this.queue.splice(i, 1); q.run(); }
    }
    if (!c || !c.wanted) return;
    const area = this.state.area;
    if (area !== this._area) {                   // a new place: the word got there first
      this._area = area;
      this._warnCheckpoint();
      this.guardT = GUARD_WAIT;
      for (const id of RESPONDERS) { const n = this._npc(id); if (n && !OUT(n) && n.area !== area) { n.gone = true; n.mesh.visible = false; } }
      const k = this._npc(area === 'causeway' ? 'npc_kestrel' : area === 'gate' ? 'npc_osei' : '');
      if (k && !OUT(k)) this._later(1.5, () => { this._says(k, 0); this.ai._goAlert(k); });
    }
    const here = RESPONDERS.map((id) => this._npc(id)).filter((n) => n && n.area === area && !n.gone);
    const up = here.filter((n) => !OUT(n));
    if (this.guardT > 0) {
      this.guardT -= dt;
      if (this.guardT <= 0 && !up.length) this._send();
    } else if (!up.length) this.guardT = SECOND_PAIR;
    this.huntT -= dt;
    if (this.huntT <= 0) {
      this.huntT = 2.5;
      for (const n of up) {
        if (n.state !== 'alert') this._point(n);
        else if (!n.challenged) { n.challenged = true; const v = this._voice(); if (v) v.bark(voiceOf(n) + (n.id === 'g_resp1' || n.id === 'g_resp3' ? '_drop' : '_dead'), n.pos, true); }
      }
    }
  }

  // Restarting an area is another go at it, not an undoing of it.
  restart() {
    this.queue.length = 0;
    for (const id of RESPONDERS) { const n = this._npc(id); if (n && n.state !== 'dead') { n.gone = true; n.mesh.visible = false; n.challenged = false; } }
    if (this.crime) { this.guardT = GUARD_WAIT; this._warnCheckpoint(); }
  }
  loaded() { this.queue.length = 0; this.guardT = this.crime ? GUARD_WAIT : 0; this._area = undefined; }

  // ---------- blood on the ground ----------
  _bleed(dt) {
    let k = 0;
    for (const n of this.ai.npcs) {
      if (n.state !== 'dead' || n.gone || n.area !== this.state.area || !n.rig || k >= this._pools.length) continue;
      const p = this._pools[k++];
      if (p.npc !== n) { p.npc = n; p.r = n.fallT > 0 ? 0 : 1; p.m.rotation.y = hash(n.id) % 6; }
      if (!(n.fallT > 0)) p.r = Math.min(1, p.r + dt / 14);
      const at = n.rig.person && n.rig.person.spine;
      if (at) at.getWorldPosition(_a); else _a.copy(n.pos);
      p.m.visible = p.r > 0;
      p.m.position.set(_a.x, n.pos.y + 0.012, _a.z);
      p.m.scale.setScalar(Math.max(0.001, 0.25 + 0.75 * Math.sqrt(p.r)));
    }
    for (; k < this._pools.length; k++) { const p = this._pools[k]; if (p.npc) { p.npc = null; p.m.visible = false; } }
  }
}

function voiceOf(n) {
  const f = !!(n.rig && n.rig.person && n.rig.person.sex === 'f');
  return (n.faction === 'sluice' ? 'g' : 'c') + (f ? 'f' : 'm');
}

// An uneven edge: overlapping soft circles.
function poolShape() {
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const g = c.getContext('2d');
  g.fillStyle = '#000'; g.fillRect(0, 0, 128, 128);
  g.filter = 'blur(2px)'; g.fillStyle = '#fff';
  for (const [x, y, r] of [[64, 62, 34], [44, 70, 22], [84, 74, 24], [78, 42, 20], [52, 44, 18], [66, 92, 16], [100, 60, 10], [28, 58, 9]]) { g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); }
  return new THREE.CanvasTexture(c);
}

// ---------- the ending ----------
export function recordPara(crime) {
  if (!crime || !crime.dead.length) return null;
  const d = crime.dead, places = d.map((x) => x.name + ', ' + PLACES[x.area]);
  if (d.length === 1) return 'There is one more entry, and the Tally did not write it. ' + places[0] + '. Cause: killed by the adjuster. No order asked you to do that one. The Guard has your name, and it is the only name on the page.';
  const list = places.length > 4 ? places.slice(0, 4).join('; ') + '; and ' + (places.length - 4) + ' more' : places.join('; ');
  return 'There are ' + d.length + ' more entries, and the Tally did not write them. ' + list + '. Cause: the adjuster, every time. Calder struck your licence off before the tide turned, and for once the form was accurate.';
}
export const recordRow = (crime) => (!crime ? null : ['On your record', (crime.dead.length ? crime.dead.length + ' killed who were no threat' : 'Nobody killed')
  + (crime.hurt ? ' · ' + crime.hurt + ' hurt' : '') + (crime.suspended ? ' · licence suspended' : '')]);
