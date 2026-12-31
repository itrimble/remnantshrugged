// Items: M3 tools, limited carrying space, first-person viewmodels, aim steadiness,
// reload and the fire/swing/throw dispatch. Carry weights live in level_data ITEMS.
import { showScope } from './scope.js';
import { shake, fmtFor } from './prompts.js';
import * as THREE from 'three';
import { ITEMS } from './level_data.js';
import { rayHitsBoxes } from './combat_fx.js';
import { buildViewmodels, VM_DEFAULT, VM_POSES, MUZZLE } from './viewmodels.js';
import { FirstPerson } from './rider_moves.js';
import { TILT } from './hands.js';

export const MAX_CARRY = 16;

const DEG = Math.PI / 180;
const _dir = new THREE.Vector3();
const _right = new THREE.Vector3();
const _up = new THREE.Vector3();
const _org = new THREE.Vector3();
const _end = new THREE.Vector3();
const _ray = new THREE.Ray();

// Behaviour per tool. reach/dmg/noise in metres, rate/cool/reload in seconds.
const EJECTS = ['rivet_pistol', 'line_rifle', 'survey_rifle'];
export const TOOL_DEFS = {
  pry_bar: { melee: true, reach: 2.2, dmg: 28, noise: 12, skill: 'heavyTools', cool: 0.5 },
  shock_baton: { melee: true, reach: 2.2, nonlethal: true, stun: 12, noise: 4, skill: 'fieldwork', cool: 0.45 },
  rivet_pistol: { gun: true, semi: true, dmg: 30, headMult: 2, mag: 8, reserve: 24, noise: 18, reload: 1.3, rate: 0.24, spread: 1.0, skill: 'sidearms' },
  line_rifle: { gun: true, auto: true, dmg: 16, mag: 24, reserve: 72, noise: 28, reload: 1.7, rate: 0.125, spread: 1.9, climb: 0.55, skill: 'longArms' },
  survey_rifle: { gun: true, semi: true, dmg: 75, headMult: 2, mag: 4, reserve: 12, noise: 28, reload: 2.0, rate: 1.1, spread: 0.35, adsFov: 22, scope: true, skill: 'longArms' },
  flare_mortar: { gun: true, semi: true, shell: true, mag: 1, reserve: 4, noise: 36, reload: 2.2, rate: 2.2, adsFov: 50, skill: 'heavyTools' },
  foam_canister: { throw: 'foam', cool: 0.9 },
  smoke_canister: { throw: 'smoke', cool: 0.9 },
  jammer_pod: { throw: 'jammer', cool: 0.9 },
};

export class Items {
  constructor(scene, engine, world, fx) {
    this.scene = scene;
    this.engine = engine;
    this.world = world;
    this.fx = fx;
    this.ai = null;         // wired by main.js
    this.security = null;   // wired by main.js
    this.skills = null;     // wired by main.js (M4)
    this.stowT = 0; this.stowed = false; this._last = null;   // put away by hand, and what it was
    this.equipped = -1;     // inventory index of the equipped tool/throwable
    this.audio = null;       // wired by main (M5 one-shot SFX)
    this.aiming = false;
    this.cool = 0;
    this.reloadT = this.reloadTotal = 0;
    this.recoil = 0;        // degrees of climb, decays
    this.kick = 0;
    this.swingT = 0;
    this.bob = 0;
    this._t = 0;
    this._adsT = 0;
    this._mouseFire = false;
    this._mouseAim = false;
    this._fireEdge = false;
    this._synthPrevFire = false;
    this._synthPrevReload = false;
    this._ui = null;
    this.vms = buildViewmodels(engine.camera, world);
    this.arms = new FirstPerson(engine.camera);
    this.drawT = 0; this._swayX = 0; this._swayY = 0;
    this._lastYaw = 0; this._lastPitch = 0;
    this._bindMouse();
  }
  // ---------- inventory ----------
  carryWeight(state) {
    let w = 0;
    for (const e of state.inventory) w += (e.weight || 0) * (e.count || 1);
    return w;
  }
  canCarry(state, id) {
    const meta = ITEMS[id];
    if (!meta) return true;
    const w = meta.weight || 0;
    return w === 0 || this.carryWeight(state) + w <= MAX_CARRY;
  }
  // Called by entities on F. Returns false when the pack is full or a
  // duplicate tool yields no rounds, which leaves the pickup in the world.
  pickup(def, state, ui) {
    const id = def.item, td = TOOL_DEFS[id] || {};
    const owned = state.inventory.find((e) => e.kind === 'tool' && e.id === id);
    if (owned) {
      // duplicate gun: rounds strip into the carried weapon weight-free
      let spare = owned.ammo && td.mag ? td.mag : 0;
      for (const e of state.inventory) if (e.kind === 'ammo' && e.for === id) spare += (e.count || 1) * (e.amount || 0);
      if (spare <= 0) return false;
    } else if (!this.canCarry(state, id)) {
      ui.toast(fmtFor(this.engine, 'Your pack is full. Drop something first ({inventory}).'), true);
      return false;
    }
    this.addPickup(def, state, ui);
    return true;
  }
  _nextSlot(state) {
    const used = new Set(state.inventory.map((e) => e.slot).filter((v) => v != null));
    for (let i = 0; i < 9; i++) if (!used.has(i)) return i;
    return state.inventory.length;
  }
  addPickup(def, state, ui) {
    const id = def.item;
    const meta = ITEMS[id] || { name: id, kind: 'tool', weight: 1 };
    if (meta.kind === 'tool') {
      // merge any stored ammunition for this tool into the reserve
      let merged = 0;
      for (let i = state.inventory.length - 1; i >= 0; i--) {
        const e = state.inventory[i];
        if (e.kind === 'ammo' && e.for === id) {
          merged += (e.count || 1) * (e.amount || 0);
          state.inventory.splice(i, 1);
        }
      }
      const td = TOOL_DEFS[id] || {};
      const owned = state.inventory.find((e) => e.kind === 'tool' && e.id === id);
      if (owned) {
        const gained = (owned.ammo && td.mag ? td.mag : 0) + merged; if (owned.ammo && td.mag) owned.ammo.reserve += gained;
        ui.toast(gained ? 'Taken: ' + meta.name + '. Its ' + gained + ' rounds go to the one you already carry.' : 'You already carry a ' + meta.name.toLowerCase() + '.');
        return;
      }
      const entry = { id, name: meta.name, kind: 'tool', weight: meta.weight || 1, slot: this._nextSlot(state), ammo: { mag: td.mag || 0, reserve: (td.reserve || 0) + merged } };
      state.inventory.push(entry);
      if (!this.stowed && !this.activeTool(state)) { this.equipped = state.inventory.length - 1; this.drawT = 0.22; }
      ui.toast(merged > 0 ? 'Taken: ' + meta.name + '. The ' + merged + ' rounds in your pack go with it.' : 'Taken: ' + meta.name + '.');
      return;
    }
    if (meta.kind === 'ammo') {
      const owned = state.inventory.find((e) => e.id === meta.for);
      if (owned && owned.ammo) {
        owned.ammo.reserve += meta.amount || 0;
        ui.toast('Taken: ' + meta.name + '. Added to the ' + ITEMS[meta.for].name.toLowerCase() + '.');
        return;
      }
      const existing = state.inventory.find((e) => e.id === id);
      if (existing) existing.count = (existing.count || 1) + 1;
      else state.inventory.push({ id, name: meta.name, kind: 'ammo', weight: 0, count: 1, for: meta.for, amount: meta.amount });
      ui.toast('Taken: ' + meta.name + '. You have no weapon that fires these yet.');
      return;
    }
    if (meta.kind === 'throw') {
      const existing = state.inventory.find((e) => e.id === id);
      if (existing) {
        existing.count = (existing.count || 1) + 1;
        ui.toast('Taken: ' + meta.name + ' x' + existing.count + '.');
        return;
      }
      const entry = { id, name: meta.name, kind: 'throw', weight: meta.weight || 1, count: 1, slot: this._nextSlot(state) };
      state.inventory.push(entry);
      if (!this.stowed && !this.activeTool(state)) { this.equipped = state.inventory.length - 1; this.drawT = 0.22; }
      ui.toast('Taken: ' + meta.name + '.');
      return;
    }
    // key / skill / use — chits also pay the points they carry
    if (meta.kind === 'skill' && this.skills) this.skills.addPoints(state, 2);
    state.inventory.push({ id, name: meta.name, kind: meta.kind, weight: meta.weight || 0, heal: meta.heal, charge: meta.charge });
    ui.toast('Taken: ' + meta.name + '.');
  }
  consumeAt(state, index) {
    state.inventory.splice(index, 1);
    if (this.equipped === index) this.equipped = -1;
    else if (this.equipped > index) this.equipped--;
    this.reloadT = this.reloadTotal = 0;
  }
  dropItem(state, index) {
    const entry = state.inventory[index];
    if (!entry) return null;
    if (entry.kind === 'key' || entry.kind === 'skill') return null;
    this.consumeAt(state, index);
    return entry;
  }
  activeTool(state) {
    if (this.equipped < 0 || this.equipped >= state.inventory.length) { this.equipped = -1; return null; }
    const entry = state.inventory[this.equipped];
    if (!entry || (entry.kind !== 'tool' && entry.kind !== 'throw')) { this.equipped = -1; return null; }
    return entry;
  }
  equipBySlot(slot, state, keep) {
    const entry = state.inventory.find((e) => e.slot === slot && (e.kind === 'tool' || e.kind === 'throw'));
    if (!entry) return false;
    if (!keep && this.activeTool(state) === entry && this.stowT <= 0) return this.toggleHands(state);   // the same number again puts it away
    return this.equipByIndex(state.inventory.indexOf(entry), state);
  }
  equipByIndex(index, state) {
    const entry = state.inventory[index];
    if (!entry || (entry.kind !== 'tool' && entry.kind !== 'throw')) return false;
    this.equipped = index; this.reloadT = this.reloadTotal = 0; this.drawT = 0.22; this.stowT = 0; this.stowed = false;
    return true;
  }
  // Lower what he is holding and leave his hands empty, or bring it back up.
  toggleHands(state) {
    const held = this.activeTool(state);
    if (held && this.stowT <= 0) { this._last = held; this.reloadT = this.reloadTotal = 0; this.stowT = 0.22; this.stowed = true; if (this.audio) this.audio.own('pick.weapon', { gain: 0.5 }); return true; }
    let i = state.inventory.indexOf(this._last); if (i < 0) i = state.inventory.findIndex((e) => e.kind === 'tool' || e.kind === 'throw');
    if (!this.equipByIndex(i, state)) return false;
    if (this.audio) this.audio.own('pick.weapon', { gain: 0.5 }); return true;
  }
  cycleTool(dir, state) {
    const slots = [];
    state.inventory.forEach((e, i) => { if (e.kind === 'tool' || e.kind === 'throw') slots.push(i); });
    if (!slots.length) { this.equipped = -1; return; }
    let cur = slots.indexOf(this.equipped);
    if (cur >= 0 && (cur + dir < 0 || cur + dir >= slots.length)) { if (this.stowT <= 0) this.toggleHands(state); return; }   // past either end: empty hands
    this.equipByIndex(slots[cur < 0 ? (dir > 0 ? 0 : slots.length - 1) : cur + dir], state);
  }
  cancelSway() { this.drawT = 0; this._swayX = this._swayY = 0; this._lastYaw = this.engine.yaw; this._lastPitch = this.engine.pitch; }
  toolLine(state) {
    const tool = this.activeTool(state);
    if (!tool) return 'EMPTY HANDS';
    const def = TOOL_DEFS[tool.id];
    const name = (ITEMS[tool.id] ? ITEMS[tool.id].name : tool.id).toUpperCase();
    if (this.reloadT > 0) return name + ' · RELOADING ' + Math.round((1 - this.reloadT / Math.max(0.001, this.reloadTotal)) * 100) + '%';
    if (def && def.gun && tool.ammo) return name + ' · ' + tool.ammo.mag + '/' + tool.ammo.reserve;
    if (def && def.throw) return name + ' x' + (tool.count || 1);
    return name;
  }

  // '' calm, 'low' amber, 'dry' crimson — drives the TOOL readout color
  toolTone(state) {
    const tool = this.activeTool(state);
    if (!tool) return '';
    const def = TOOL_DEFS[tool.id];
    if (!def || !def.gun || !tool.ammo) return '';
    if (tool.ammo.mag <= 0) return 'dry';
    return tool.ammo.mag <= Math.max(1, Math.ceil(def.mag * 0.25)) ? 'low' : '';
  }

  spread01(state) {
    const tool = this.activeTool(state);
    const def = tool ? TOOL_DEFS[tool.id] : null;
    if (!def || !def.gun) return 0.1;
    const f = this._steady(def, this.engine, state);
    return Math.min(1, 0.12 + (def.spread || 1) * 0.16 * f + this.recoil * 0.05);
  }
  _steady(def, engine, state) {
    if (!def || !def.skill) return 1;
    const skill = (state.skills && state.skills[def.skill]) || 0;
    const steady = this.skills && this.skills.riderOn(state, 'steady') ? 0.35 : 1;
    return (1 - Math.min(4, skill) * 0.18) * (engine.crouchActive ? 0.6 : 1) * (this.aiming ? 0.35 : 1) * steady;
  }
  // ---------- reload ----------
  reload(engine, state, ui) {
    const tool = this.activeTool(state);
    if (!tool) return;
    const def = TOOL_DEFS[tool.id];
    if (!def || !def.gun || !tool.ammo) return;
    if (this.reloadT > 0 || tool.ammo.mag >= def.mag || tool.ammo.reserve <= 0) return;
    const mult = this.skills ? this.skills.reloadMult(state, tool.id) : 1;
    this.reloadT = this.reloadTotal = def.reload * mult;
    if (this.audio) this.audio.reload();
  }

  _finishReload(state) {
    const tool = this.activeTool(state);
    if (!tool || !tool.ammo) return;
    const def = TOOL_DEFS[tool.id];
    if (!def) return;
    const take = Math.min(def.mag - tool.ammo.mag, tool.ammo.reserve);
    tool.ammo.mag += take;
    tool.ammo.reserve -= take;
    if (take > 0 && this.audio) this.audio.reloadDone();
  }
  // ---------- firing dispatch ----------
  _use(tool, def, engine, state, ui) {
    if (def.melee) this._melee(tool, def, engine, state, ui);
    else if (def.shell) this._shell(tool, def, engine, state, ui);
    else if (def.throw) this._throwItem(tool, def, engine, state, ui);
    else this._gun(tool, def, engine, state, ui);
  }
  _raycast(engine, maxD) {
    // returns the nearest world occlusion distance (or maxD)
    const occ = engine.octree ? engine.octree.rayIntersect(_ray) : null;
    if (occ) maxD = Math.min(maxD, occ.distance);
    const dh = rayHitsBoxes(_org, _dir, maxD, (this.fx.entities && this.fx.entities.doorBoxes) || []);
    if (dh !== null) maxD = Math.min(maxD, dh);
    return maxD;
  }
  _melee(tool, def, engine, state, ui) {
    if (this.audio) this.audio.tool(tool.id);
    this.cool = def.cool;
    this.swingT = 1;
    this.kick = 0.6; if (this.feel) this.feel.kick(0.02, 0.3, 0.008);
    const cam = engine.camera;
    cam.getWorldDirection(_dir);
    _org.copy(cam.position).addScaledVector(_dir, 0.2);
    _ray.origin.copy(_org);
    _ray.direction.copy(_dir);
    const maxD = this._raycast(engine, def.reach);
    let best = null;
    if (this.ai) {
      const h = this.ai.hitCheck(_ray, maxD);
      if (h) best = { dist: h.dist, kind: 'npc', hit: h };
    }
    if (this.security) {
      const h = this.security.hitCheck(_ray, maxD);
      if (h && (!best || h.dist < best.dist)) best = { dist: h.dist, kind: 'dev', hit: h };
    }
    _end.copy(_org).addScaledVector(_dir, best ? best.dist : maxD);
    if (best && best.kind === 'npc') {
      this.ai.damageNpc(best.hit.npc, (def.dmg || 0) * (this.skills ? this.skills.dmgMult(state, tool.id) : 1), { lethal: !def.nonlethal, fromPos: engine.position, how: tool.id, state, ui });
      if (def.nonlethal) this.fx.spark(_end, 0x86b8ff, 9);
      ui.hitmarker(best.hit.npc.state === 'dead' ? 'kill' : def.nonlethal ? 'stun' : 'hit');
    } else if (best && best.kind === 'dev') {
      if (def.nonlethal) this.security.stunDevice(best.hit.dev, this.skills ? this.skills.stunSecs(state) : (def.stun || 12));
      else this.security.damageDevice(best.hit.dev, (def.dmg || 20) * (this.skills ? this.skills.dmgMult(state, tool.id) : 1), { lethal: true, fromPos: engine.position, state, ui });
      this.fx.spark(_end, def.nonlethal ? 0x86b8ff : 0xffc46a, 8); this._clang(def);
      ui.hitmarker();
    } else if (maxD < def.reach) {
      // Extra 23: world sparks + surface clank only on actual solid contact
      _end.addScaledVector(_dir, -0.05);
      this.fx.spark(_end, def.nonlethal ? 0x86b8ff : 0xffc46a, 6, 0.4); this._clang(def);
    }
    if (this.ai) this.ai.emitNoise(engine.position, def.noise, 'melee');
  }
  // a bar or a baton meeting something hard
  _clang(def) {
    if (!this.audio) return;
    if (def.nonlethal) { this.audio.at('baton.impact', _end); this.audio.at('baton.discharge', _end, { gain: -4 }); } else this.audio.at('pry.contact', _end);
  }
  _gun(tool, def, engine, state, ui) {
    const ammo = tool.ammo;
    if (ammo.mag <= 0) {
      if (ammo.reserve > 0) { this.reload(engine, state, ui); return; }
      this.cool = 0.4;
      if (this.audio) this.audio.dryFire();
      shake('fire', engine);
      ui.toast('Empty. You have no rounds left.');
      return;
    }
    if (!state.flags._dbgAmmo) ammo.mag--;
    if (this.audio) this.audio.tool(tool.id);
    engine.rumble('shot');
    this.cool = def.rate;
    this.kick = 1; if (this.feel) this.feel.kick(0.028 + (def.climb || 0.8) * 0.012, 0.45, 0.01);
    const climb = (def.climb || 0.8) * (this.skills && this.skills.riderOn(state, 'steady') ? 0.5 : 1);
    this.recoil = Math.min(6, this.recoil + climb);
    const cam = engine.camera;
    cam.getWorldDirection(_dir);
    const f = this._steady(def, engine, state);
    const spr = (def.spread || 1) * DEG * f * (this.aiming ? 0.5 : 1);
    if (spr > 0) {
      _right.set(Math.cos(engine.yaw), 0, -Math.sin(engine.yaw));
      _up.set(0, 1, 0);
      _dir.addScaledVector(_right, (Math.random() + Math.random() - 1) * spr)
        .addScaledVector(_up, (Math.random() + Math.random() - 1) * spr)
        .normalize();
    }
    _org.copy(cam.position).addScaledVector(_dir, 0.25);
    _ray.origin.copy(_org);
    _ray.direction.copy(_dir);
    const maxRange = 80;
    const maxD = this._raycast(engine, maxRange);
    let best = null;
    if (this.ai) {
      const h = this.ai.hitCheck(_ray, maxD);
      if (h) best = { dist: h.dist, kind: 'npc', hit: h };
    }
    if (this.security) {
      const h = this.security.hitCheck(_ray, maxD);
      if (h && (!best || h.dist < best.dist)) best = { dist: h.dist, kind: 'dev', hit: h };
    }
    _end.copy(_org).addScaledVector(_dir, best ? best.dist : maxD);
    cam.updateMatrixWorld(); this.vms[tool.id].localToWorld(_org.set(...MUZZLE[tool.id]));   // the end of the barrel in his hands
    const eye = cam.position.clone().addScaledVector(_dir, 0.25), way = _dir.clone(), b = this.fx.bullets, at = _end.clone(), far = maxD;
    // the round is seen to travel; the hit was settled when he fired
    this.fx.tracer(_org, _end, undefined, !best && maxD < maxRange ? () => b.strike(eye, way, far)
      : best && best.kind === 'dev' ? () => { this.fx.spark(at, 0xffc46a, 10); if (this.audio) this.audio.at('impact.metal', at); } : null);
    this.fx.muzzleFlash(_org, 0xffb870, 0.34);
    if (EJECTS.includes(tool.id)) b.eject(eye.clone().addScaledVector(_right.set(Math.cos(engine.yaw), 0, -Math.sin(engine.yaw)), 0.13).addScaledVector(way, 0.25).setY(eye.y - 0.1), _right, _up.set(0, 1, 0), engine.position.y, this.world.isWading(engine.position));
    if (best && best.kind === 'npc') {
      const mult = (best.hit.headshot ? (def.headMult || 1) : 1) * (this.skills ? this.skills.dmgMult(state, tool.id) : 1);
      this.ai.damageNpc(best.hit.npc, def.dmg * mult, { lethal: true, fromPos: engine.position, point: best.hit.point, how: 'bullet', state, ui });
      ui.hitmarker(best.hit.npc.state === 'dead' ? 'kill' : best.hit.headshot ? 'crit' : 'hit');
    } else if (best && best.kind === 'dev') {
      this.security.damageDevice(best.hit.dev, def.dmg * (this.skills ? this.skills.dmgMult(state, tool.id) : 1), { lethal: true, fromPos: engine.position, state, ui });
      ui.hitmarker();
    }
    if (this.ai) this.ai.emitNoise(engine.position, def.noise, 'gunshot');
  }

  _shell(tool, def, engine, state, ui) {
    const ammo = tool.ammo;
    if (ammo.mag <= 0) {
      if (ammo.reserve > 0) { this.reload(engine, state, ui); return; }
      this.cool = 0.5;
      if (this.audio) this.audio.dryFire();
      shake('fire', engine);
      ui.toast('No flare shells left.');
      return;
    }
    if (!state.flags._dbgAmmo) ammo.mag--;
    if (this.audio) this.audio.tool(tool.id);
    engine.rumble('shot');
    this.cool = def.rate;
    this.kick = 1.4; if (this.feel) this.feel.kick(0.05, 0.55, 0.012);
    const cam = engine.camera;
    cam.getWorldDirection(_dir);
    _org.copy(cam.position).addScaledVector(_dir, 0.4);
    this.fx.fireShell(_org, _dir, { onExplode: (pt) => this._flareBlast(pt, engine, state, ui) });
    this.fx.spark(_org, 0xff8a2a, 4);
    if (this.ai) this.ai.emitNoise(engine.position, def.noise, 'gunshot');
  }

  _flareBlast(pt, engine, state, ui) {
    if (this.audio) this.audio.explosion(pt.clone());
    const R = 4.5;
    const mult = this.skills ? this.skills.dmgMult(state, 'flare_mortar') : 1;
    if (this.ai) {
      for (const npc of this.ai.npcs) {
        if (npc.gone || npc.state === 'dead' || npc.state === 'unconscious') continue;
        const d = npc.pos.distanceTo(pt);
        if (d < R) this.ai.damageNpc(npc, (d < 1.4 ? 95 : 55) * mult, { lethal: true, fromPos: engine.position, state, ui });
      }
    }
    if (this.security) {
      for (const dev of this.security.devices) {
        if (dev.dead || this.security.t < dev.disabledUntil) continue;
        if (dev.pos.distanceTo(pt) < R) this.security.damageDevice(dev, 999, { lethal: true, fromPos: engine.position, state, ui });
      }
    }
  }

  _throwItem(tool, def, engine, state, ui) {
    if (!state.flags._dbgAmmo) {
      tool.count = (tool.count || 1) - 1;
      if (tool.count <= 0) {
        const idx = state.inventory.indexOf(tool);
        if (idx >= 0) this.consumeAt(state, idx);
      }
    }
    this.cool = def.cool;
    const cam = engine.camera;
    cam.getWorldDirection(_dir);
    _org.copy(cam.position).addScaledVector(_dir, 0.4);
    this.fx.throwCanister(_org, _dir, def.throw, {
      onLand: (pt) => { if (this.ai) this.ai.emitNoise(pt, 9, 'throw'); },
    });
    if (this.ai) this.ai.emitNoise(engine.position, 6, 'throw');
  }
  // ---------- input ----------
  _bindMouse() {
    const cv = this.engine.canvas;
    cv.addEventListener('mousedown', (e) => {
      if (!this.engine.active || this.engine.paused) return;
      const ui = this._ui;
      if (ui && (ui.modal || ui.menu)) return;
      // Extra 16: an unlocked canvas click recaptures mouse look instead of
      // firing the equipped tool into whatever stands in front of the player.
      if (document.pointerLockElement !== cv) {
        if (e.button === 0 || e.button === 2) this.engine.requestLock();
        return;
      }
      if (e.button === 0) { this._mouseFire = true; this._fireEdge = true; }
      else if (e.button === 2) this._mouseAim = true;
    });
    window.addEventListener('mouseup', (e) => {
      if (e.button === 0) this._mouseFire = false;
      else if (e.button === 2) this._mouseAim = false;
    });
    cv.addEventListener('contextmenu', (e) => e.preventDefault());
  }
  // ---------- per-frame ----------
  update(dt, engine, state, ui) {
    this._ui = ui;
    this._uiState = state;
    this._t += dt;
    const cam = engine.camera;
    const live = engine.active && !engine.paused && !ui.modal && !ui.menu;
    if (!live) {
      // ease the field of view back to base while a modal or the pause owns
      // the screen, so closing the ledger never leaves a zoomed scope behind
      const base = engine.portraitFov || engine.baseFov || 74;
      if (Math.abs(cam.fov - base) > 0.1) {
        cam.fov += (base - cam.fov) * Math.min(1, 8 * dt);
        cam.updateProjectionMatrix();
      }
      this._mouseFire = this._mouseAim = false;
      this._fireEdge = false;
      this.drawT = 0; this._swayX = this._swayY = 0;
      this._lastYaw = engine.yaw; this._lastPitch = engine.pitch;
      return;
    }
    let edge = this._fireEdge;
    this._fireEdge = false;
    let held = this._mouseFire;
    const pad = engine._pad;
    const syn = engine.synthetic;
    this.aiming = this._mouseAim;
    if (pad && pad.active) {
      if (pad.just.R2) edge = true;
      if (pad.down.R2) held = true;
      if (pad.down.L2) this.aiming = true;
    }
    if (syn) {
      const sf = !!(syn.fire || syn.useTool);
      if (sf && !this._synthPrevFire) edge = true;
      if (sf) held = true;
      this._synthPrevFire = sf;
      if (syn.aim) this.aiming = true;
      if (syn.reload && !this._synthPrevReload) this.reload(engine, state, ui);
      this._synthPrevReload = !!syn.reload;
      if (typeof syn.selectSlot === 'number' && syn.selectSlot !== this._synthSlot) this.equipBySlot(syn.selectSlot - 1, state, true);
      this._synthSlot = syn.selectSlot;
    } else { this._synthPrevFire = this._synthPrevReload = false; }
    this.cool = Math.max(0, this.cool - dt);
    if (this.reloadT > 0) {
      this.reloadT -= dt;
      if (this.reloadT <= 0) this._finishReload(state);
    }
    this.recoil = Math.max(0, this.recoil - dt * 2.4);
    this.kick = Math.max(0, this.kick - dt * 6);
    // draw raise + look-lag sway on the viewmodel (damped, ADS-attenuated)
    this.drawT = Math.max(0, this.drawT - dt);
    if (this.stowT > 0 && (this.stowT -= dt) <= 0) { this.stowT = 0; this.equipped = -1; }
    let dyaw = engine.yaw - this._lastYaw, dpit = engine.pitch - this._lastPitch;
    this._lastYaw = engine.yaw; this._lastPitch = engine.pitch;
    if (dyaw > Math.PI) dyaw -= Math.PI * 2; else if (dyaw < -Math.PI) dyaw += Math.PI * 2;
    const sw = this.aiming ? 0.25 : 1;
    this._swayX += (Math.max(-0.2, Math.min(0.2, -dyaw)) * 0.5 * sw - this._swayX) * Math.min(1, dt * 10);
    this._swayY += (Math.max(-0.2, Math.min(0.2, dpit)) * 0.4 * sw - this._swayY) * Math.min(1, dt * 10);
    if (this.swingT > 0) this.swingT = Math.max(0, this.swingT - dt / 0.3);
    // fire (suppressed while a Ballast crate is held: the fire edge hurls it)
    const holding = this.skills && this.skills.isHoldingCrate();
    const tool = holding ? null : this.activeTool(state);
    const def = tool ? TOOL_DEFS[tool.id] : null;
    if (holding && edge) { this.skills.throwCrate(engine, state, ui); return; }
    if (tool && def && this.cool <= 0 && this.reloadT <= 0 && this.stowT <= 0) {
      if ((def.auto ? held : edge)) this._use(tool, def, engine, state, ui);
    }
    // ADS blend + FOV
    const gunAiming = this.aiming && def && def.gun;
    this._adsT += ((gunAiming ? 1 : 0) - this._adsT) * Math.min(1, 9 * dt);
    const base = engine.baseFov || 74;
    const targetFov = (gunAiming ? Math.min(def.adsFov || 58, base - 2) : base) + (!gunAiming && this.feel ? this.feel.fovOffset : 0);
    if (Math.abs(cam.fov - targetFov) > 0.05) {
      cam.fov += (targetFov - cam.fov) * Math.min(1, 10 * dt);
      cam.updateProjectionMatrix();
    }
    this._viewmodel(tool, def, engine, dt);
    const scoped = showScope(!!(gunAiming && def.scope && this._adsT > 0.86 && this.reloadT <= 0 && engine.active && !engine.cameraOverride));
    if (scoped) this.vms[tool.id].visible = false;
    if (scoped || !engine.active || engine.cameraOverride) this.arms.hide();
    else this.arms.update(dt, tool ? this.vms[tool.id] : null, tool && tool.id, this, holding, state);
  }

  _viewmodel(tool, def, engine, dt) {
    for (const id in this.vms) this.vms[id].visible = !!tool && id === tool.id && engine.active;
    if (!tool || !engine.active) return;
    const vm = this.vms[tool.id];
    if (!vm) return;
    const pose = VM_POSES[tool.id];
    const hip = pose ? pose[0] : VM_DEFAULT;
    const ads = pose && pose[1] ? pose[1] : hip;
    const a = this._adsT;
    const raise = this.stowT > 0 ? this.stowT / 0.22 : this.drawT > 0 ? (1 - this.drawT / 0.22) : 1;
    const hs = Math.hypot(engine.velocity.x, engine.velocity.z);
    if (engine.grounded) this.bob += hs * dt * 1.6;
    const moveK = Math.min(1, hs / 5.6);
    const bobY = Math.sin(this.bob * 2) * 0.011 * moveK;
    const bobX = Math.cos(this.bob) * 0.008 * moveK;
    const steady = this._steady(def, engine, this._uiState || { skills: {} });
    const swayX = Math.sin(this._t * 1.7) * 0.006 * steady;
    const swayY = Math.sin(this._t * 2.6) * 0.0045 * steady;
    vm.position.set(
      hip[0] + (ads[0] - hip[0]) * a + bobX + swayX + this._swayX * 0.3,
      hip[1] + (ads[1] - hip[1]) * a + bobY + swayY + this._swayY * 0.2 - (1 - raise) * 0.3,
      hip[2] + (ads[2] - hip[2]) * a + this.kick * 0.055
    );
    let rx = this.kick * 0.12 + (TILT[tool.id] || 0);
    if (this.swingT > 0) {
      const s = 1 - this.swingT;
      rx += -1.15 + 1.75 * Math.sin(Math.PI * Math.min(1, s * 1.15));
    }
    let roll = 0;
    if (this.reloadT > 0 && this.reloadTotal > 0) {
      const prog = 1 - this.reloadT / this.reloadTotal;
      const dip = Math.sin(Math.PI * prog);
      if (tool.id === 'rivet_pistol') {
        // Bring the grip in to meet the support hand, keeping a straight wrist.
        const lift = dip * dip;
        rx += .29 * lift;
        roll = -.57 * lift;
        vm.position.x -= .032 * lift;
        vm.position.y += .036 * lift;
        vm.position.z += .026 * lift;
      } else {
        rx -= .55 * dip;
        vm.position.y -= .05 * dip;
      }
    }
    const flask = tool.id === 'smoke_canister' || tool.id === 'foam_canister' || tool.id === 'jammer_pod';
    if (!this.aiming && !this.reloadT && !this.swingT) {
      const startle = this.arms?.kick() || 0;
      vm.position.y -= .019 * startle;
      vm.position.x += .013 * startle;
      roll += .09 * startle;
    }
    vm.rotation.set(rx, flask ? .24 : 0, roll + (flask ? .035 : 0));
  }
}
