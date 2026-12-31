// skills.js — M4: eight buyable skills and eight charge-draining rider implants.
// Skills live in state.skills (ranks 0..4), bought with points from skill chits.
// Riders are booleans in state.riders that drain state.charge while lit. This
// module also owns breath, the Second Look see-through markers and the Ballast
// lift-carry-throw crate cycle. Emissive meshes only, no PointLights.
import * as THREE from 'three';
import { fmtFor } from './prompts.js';
import { isAwake, WAKES } from './wake.js';
import { headUnder } from './water.js';
import { ports } from './adjuster/ports.js';

// per-frame scratch: the held-crate look direction and the projectile wall test
const _dir = new THREE.Vector3();
const _sph = new THREE.Sphere();

export const SKILL_DEFS = {
  sidearms: { name: 'Sidearms', desc: 'Steadier aim, faster reloads and more damage with the rivet pistol.' },
  longArms: { name: 'Long Arms', desc: 'Steadier aim, faster reloads and more damage with the line rifle and the survey rifle.' },
  heavyTools: { name: 'Heavy Tools', desc: 'More damage with the pry bar and the flare mortar. The mortar also reloads faster and sways less.' },
  locks: { name: 'Locks', desc: 'Open code locks without the code: the guardhouse at rank 1, the turbine hall bulkhead at 2, the blast door at 3. Rank 4 opens Calder strongboxes.' },
  wiring: { name: 'Wiring', desc: 'Shocks hurt less and charge cells give more. Rank 1 lifts live leads. Rank 2 turns a turret to your side at its kill-switch.' },
  systems: { name: 'Systems', desc: 'Get into terminals without a code. Rank 2 also turns the gate hall turret and drone to your side. Rank 3 reaches every machine from any terminal. Rank 4 makes cameras mark people for you.' },
  swimming: { name: 'Swimming', desc: 'Wade faster, and hold your breath longer in smoke and under water.' },
  fieldwork: { name: 'Fieldwork', desc: 'Quieter steps, softer falls, more health from med kits, and longer stuns when you use the baton on machines.' },
};

export const RIDER_DEFS = {
  surefoot: { name: 'Surefoot', drain: 6, short: 'run faster, jump higher', desc: 'Run almost half as fast again and jump higher.' },
  hush: { name: 'Hush', drain: 5, short: 'silent steps', desc: 'Your steps make no sound, and guards have to be 15% closer to see you.' },
  tidelung: { name: 'Tidelung', drain: 4, short: 'breathe in smoke, wade fast', desc: 'Breathe in smoke, wade at full speed, and take half the shock from live water.' },
  secondLook: { name: 'Second Look', drain: 10, short: 'see people through walls', desc: 'See people, devices and terminals through walls.' },
  ballast: { name: 'Ballast', drain: 6, short: 'lift heavy crates', desc: 'Lift, carry and throw heavy crates.' },
  mend: { name: 'Mend', drain: 8, short: 'heal over time', desc: 'Heals you, 6 health a second, until you are full.' },
  steady: { name: 'Steady', drain: 5, short: 'steady aim', desc: 'Your aim sways 65% less and kicks half as much.' },
  bulwark: { name: 'Bulwark', drain: 7, short: 'take less damage', desc: 'Cuts the damage to your health by 55%. Each hit also costs charge: a quarter of its damage.' },
};
export const RIDER_ORDER = ports;

// which skill scales which tool's damage / reload time
const DMG_SKILL = {
  rivet_pistol: 'sidearms', line_rifle: 'longArms', survey_rifle: 'longArms',
  pry_bar: 'heavyTools', flare_mortar: 'heavyTools',
};

export class Skills {
  constructor(scene, engine, world, fx) {
    this.scene = scene;
    this.engine = engine;
    this.world = world;
    this.fx = fx;
    this.ai = null;
    this.security = null;
    this.items = null;
    this.entities = null;
    this.onDamage = null;   // (amount, msg) -> main damagePlayer
    this.onTint = null;     // (bool) -> second-look overlay
    this.audio = null;      // wired by main (M5 one-shot SFX)
    this.onRider = null;    // (id) -> the arm's move, set by main
    this.onCycle = null;    // field selection only, the pack has its own reader
    this.breath = 100;
    this._dmgT = 0;
    this._idle = 0;
    this.held = null;       // crate entry currently carried
    this._proj = null;      // thrown-crate projectile
    this.markers = [];
    this._buildMarkers();
  }

  // ---------- skills ----------
  lvl(state, key) { return (state.skills && state.skills[key]) || 0; }

  addPoints(state, n) { state.flags.skillPoints = (state.flags.skillPoints || 0) + n; }

  rankCost(lvl) { return lvl < 2 ? 1 : 2; }

  buy(state, key) {
    const lvl = this.lvl(state, key);
    if (lvl >= 4) return 'max';
    const pts = state.flags.skillPoints || 0;
    const cost = this.rankCost(lvl);
    if (pts < cost) return 'poor';
    state.flags.skillPoints = pts - cost;
    state.skills[key] = lvl + 1;
    return 'ok';
  }

  dmgMult(state, toolId) {
    const sk = DMG_SKILL[toolId];
    if (!sk) return 1;
    return 1 + (DMG_SKILL[toolId] === 'heavyTools' ? 0.15 : 0.10) * this.lvl(state, sk);
  }

  reloadMult(state, toolId) {
    const sk = DMG_SKILL[toolId];
    if (!sk) return 1;
    return 1 - 0.10 * this.lvl(state, sk);
  }

  stunSecs(state) { return 12 + this.lvl(state, 'fieldwork') * 2; }
  healAmount(state) { return 30 + this.lvl(state, 'fieldwork') * 10; }
  chargeAmount(state) { return 35 + this.lvl(state, 'wiring') * 10; }
  fallMult(state) { return 1 - 0.18 * this.lvl(state, 'fieldwork'); }
  noiseMult(state) { return 1 - 0.10 * this.lvl(state, 'fieldwork'); }

  shockMult(state) {
    return (1 - 0.20 * this.lvl(state, 'wiring')) * (this.riderOn(state, 'tidelung') ? 0.5 : 1);
  }

  knockMult(state) { return this.riderOn(state, 'ballast') ? 0.5 : 1; }

  // ---------- riders ----------
  // What V would switch on, and what that is for.
  chosenLine(state) {
    if (state.flags.crime && state.flags.crime.suspended) return 'LOCKED: licence suspended';
    if (!isAwake(state, state.flags.primedRider || 'surefoot')) return 'ASLEEP';
    const d = RIDER_DEFS[state.flags.primedRider || 'surefoot'];
    return d.name.toUpperCase() + ' off: ' + d.short;
  }

  // Shown once Mara has explained the job, until the first one is switched on.
  lesson(state) {
    const id = state.flags.primedRider || 'surefoot';
    if (state.flags.usedImplant || !isAwake(state, id) || state.story.defied === 'yes' || state.flags.crime?.suspended) return '';
    if (id !== 'surefoot') return 'Press {rider} to switch ' + RIDER_DEFS[id].name + ' on. Press it again to save charge.';
    return 'Your arm holds eight implants called riders. Press {rider} to run faster and jump higher with Surefoot. Press it again to save charge.';
  }

  riderOn(state, id) { return !(state.story && state.story.defied === 'yes') && !!state.riders[id]; }

  activeRiders(state) { return RIDER_ORDER.filter((id) => state.riders[id]); }

  // G2: cached on the rider mask and the rounded breath figure, so the HUD's
  // per-frame read builds nothing when neither changed.
  riderLine(state) {
    if (state.story && state.story.defied === 'yes') return 'OFFLINE';
    let mask = 0;
    for (let i = 0; i < RIDER_ORDER.length; i++) if (state.riders[RIDER_ORDER[i]]) mask |= 1 << i;
    const br = this.breath < 100 ? Math.round(this.breath) : -1;
    const key = mask * 1000 + br;
    if (this._lineKey === key) return this._line;
    let line = '';
    for (let i = 0; i < RIDER_ORDER.length; i++) {
      if (mask & (1 << i)) line += (line ? ' + ' : '') + RIDER_DEFS[RIDER_ORDER[i]].name.toUpperCase();
    }
    if (!line) line = '—';
    else if (line.indexOf(' + ') < 0) line += ' ON: ' + RIDER_DEFS[RIDER_ORDER.find((id) => state.riders[id])].short;
    if (br >= 0) line += ' · BRTH ' + br;
    this._lineKey = key; this._line = line;
    return line;
  }

  toggleRider(state, id, ui) {
    if (state.story && state.story.defied === 'yes') {
      if (this.audio) this.audio.own('rider.denied');
      if (ui) ui.toast('Your implants are dead. Calder switched them off.', true);
      return;
    }
    if (state.flags.crime && state.flags.crime.suspended && !state.riders[id]) {
      if (this.audio) this.audio.own('rider.denied');
      if (ui) ui.toast('Your licence is suspended. Calder has locked your implants.', true);
      return;
    }
    if (!isAwake(state, id) && !state.riders[id]) {
      if (this.audio) this.audio.own('rider.denied');
      if (ui) ui.toast(RIDER_DEFS[id].name + ' is asleep. ' + WAKES[id].hint, true);
      return;
    }
    if (!state.riders[id]) {
      if (state.charge <= 1) { if (this.audio) this.audio.own('rider.denied'); if (ui) ui.toast('Not enough charge to run an implant. A charge cell refills it.', true); return; }
      state.riders[id] = true;
      if (this.audio) this.audio.rider(true);
      if (this.onRider) this.onRider(id, true);
      else if (ui) ui.toast(RIDER_DEFS[id].name + ' ON: ' + RIDER_DEFS[id].short + '. Uses charge until you switch it off.');
    } else {
      state.riders[id] = false;
      if (this.audio) this.audio.rider(false);
      if (id === 'ballast' && this.held) this.setDown(state, null);
      if (this.onRider) this.onRider(id, false);
      else if (ui) ui.toast(RIDER_DEFS[id].name + ' off.');
    }
    state.flags.usedImplant = true;
  }

  primeRider(state, id) { state.flags.primedRider = id; if (this.audio) this.audio.own('rider.prime'); }

  cyclePrime(state, dir, ui) {
    const list = RIDER_ORDER.filter((id) => isAwake(state, id));
    if (!list.length) { if (ui) ui.toast('Your implants are asleep.', true); return; }
    const i = list.indexOf(state.flags.primedRider || 'surefoot');
    const id = list[(i + dir + list.length) % list.length];
    this.primeRider(state, id);
    if (this.onCycle && state.story?.defied !== 'yes' && !state.flags.crime?.suspended) this.onCycle(id);
    else if (ui) ui.toast('Implant chosen: ' + RIDER_DEFS[id].name + ', ' + RIDER_DEFS[id].short + '.');
  }

  moveMods(state) {
    // G2: reused across frames — the engine reads the mods inside the same step.
    const m = this._mods || (this._mods = { speedMult: 1, jumpMult: 1, wadeDrag: null });
    m.speedMult = 1; m.jumpMult = 1; m.wadeDrag = null;
    if (this.riderOn(state, 'surefoot')) { m.speedMult = 1.45; m.jumpMult = 1.18; }
    if (this.riderOn(state, 'tidelung')) m.wadeDrag = 1.0;
    else {
      const swim = this.lvl(state, 'swimming');
      if (swim > 0) m.wadeDrag = Math.min(0.95, 0.55 + swim * 0.10);
    }
    return m;
  }

  // ---------- ballast crate ----------
  isHoldingCrate() { return !!this.held; }

  crateAction(entry, state, ui) {
    if (this.held === entry) { this.setDown(state, ui); return; }
    if (this.held) return;
    if (!this.riderOn(state, 'ballast')) { ui.toast(isAwake(state, 'ballast') ? 'Too heavy. Switch Ballast on first.' : 'Too heavy to lift.'); return; }
    this.held = entry; if (this.audio) this.audio.at('crate.lift', entry.group.position);
    ui.toast(fmtFor(this.engine, 'You lift the crate. {interact} puts it down, {fire} throws it.'));
  }

  setDown(state, ui) {
    if (!this.held) return;
    const e = this.held;
    this.held = null;
    // set it down at the player's feet, not back at its old home spot
    const dir = _dir;
    this.engine.camera.getWorldDirection(dir);
    dir.y = 0;
    if (dir.lengthSq() < 0.001) dir.set(0, 0, -1);
    dir.normalize();
    e.group.position.copy(this.engine.position).addScaledVector(dir, 1.6);
    e.group.position.y = this.engine.position.y + 0.55;
    e.group.rotation.set(0, 0, 0);
    e.home.copy(e.group.position);
    if (this.audio && ui) this.audio.at('crate.set', e.group.position);
    if (ui) ui.toast('You put the crate down.');
  }

  throwCrate(engine, state, ui) {
    if (!this.held) return;
    const e = this.held;
    this.held = null;
    const dir = _dir;
    engine.camera.getWorldDirection(dir);
    this._proj = {
      mesh: e.group, entry: e,
      pos: engine.camera.position.clone().addScaledVector(dir, 0.7),
      vel: dir.clone().multiplyScalar(14).add(new THREE.Vector3(0, 2.2, 0)),
      life: 2.2,
    };
    if (this.audio) this.audio.throwWhoosh();
  }

  resetOnRestart(state) {
    this.setDown(state, null);
    if (this._proj) { this._proj.mesh.position.copy(this._proj.entry.home); this._proj = null; }
    this.breath = 100;
    this._dmgT = 0;
  }

  // ---------- second look markers ----------
  _buildMarkers() {
    const geo = new THREE.OctahedronGeometry(0.3);
    for (let i = 0; i < 24; i++) {
      const mat = new THREE.MeshBasicMaterial({ color: 0xff5aa0, wireframe: true, depthTest: false, transparent: true, opacity: 0.9 });
      const m = new THREE.Mesh(geo, mat);
      m.renderOrder = 999;
      m.visible = false;
      this.scene.add(m);
      this.markers.push(m);
    }
  }

  _putMarker(i, x, y, z, color) {
    const ms = this.markers;
    if (i >= ms.length) return i;
    const m = ms[i];
    m.visible = true;
    m.position.set(x, y, z);
    m.material.color.setHex(color);
    return i + 1;
  }

  // G2: indexed loops and a method, not a per-frame closure or iterator.
  _updateMarkers(state) {
    const on = this.riderOn(state, 'secondLook');
    const sight = this.engine.post.sight;
    const live = on && !this.engine.cameraOverride && !this.engine.paused;
    sight.begin(live);
    if (this.onTint) this.onTint(live);
    let i = 0;
    const ms = this.markers, area = this.engine.areaId;
    if (on || this.security?.watching(area)) {
      if (this.ai) {
        const npcs = this.ai.npcs;
        for (let k = 0; k < npcs.length; k++) {
          const n = npcs[k];
          if (n.area !== area || n.gone) continue;
          if (live) sight.mark(n.mesh, n.state === 'dead' ? sight.still : sight.people);
          else if (!on && n.state !== 'dead') i = this._putMarker(i, n.pos.x, n.pos.y + 1.6, n.pos.z, 0x6fd3c8);
        }
      }
      if (live && this.security) {
        const devs = this.security.devices;
        for (let k = 0; k < devs.length; k++) {
          const d = devs[k];
          if (d.area !== area || d.dead) continue;
          if (d.emitters) {
            for (const post of d.emitters) sight.mark(post, sight.hardware);
            if (!d.disarmed) sight.mark(d.beam, sight.hardware, true);
          } else sight.mark(d.mesh || d.mount, sight.hardware);
        }
      }
      if (live && this.entities) {
        const its = this.entities.items;
        for (let k = 0; k < its.length; k++) {
          const t = its[k];
          if ((t.type === 'terminal' && t.def.id === 'term_' + area) || (area==='gate' && t.def.ledger)) sight.mark(t.group, sight.control);
        }
      }
    }
    for (; i < ms.length; i++) ms[i].visible = false;
  }

  // ---------- per-frame ----------
  update(dt, engine, state, ui) {
    // back at the title: no markers, no tint, no drain at all
    if (!engine.active) {
      engine.post.sight.begin(false);
      if (this.onTint) this.onTint(false);
      for (const m of this.markers) m.visible = false;
      return;
    }
    // S2 defied: the riders are dead — everything switches off, nothing regens
    const defied = !!(state.story && state.story.defied === 'yes');
    if (defied) {
      for (const id of RIDER_ORDER) state.riders[id] = false;
      if (this.held) this.setDown(state, null);
    }
    // paused or modalled: no drain, no breath, no projectiles — Second Look
    // markers still track the world so they update live
    const frozen = engine.paused || !!ui.modal || !!ui.menu;
    if (frozen) { this._updateMarkers(state); return; }
    if (state.flags && state.flags._dbgCharge) {
      state.charge = 100;
      this.breath = 100;
      this._dmgT = 0;
      this._updateMarkers(state);
      return;
    }
    // every lit rider drains charge; a dry meter kills them all at once
    let any = false;
    for (const id of RIDER_ORDER) {
      if (!state.riders[id]) continue;
      any = true;
      state.charge -= RIDER_DEFS[id].drain * dt;
    }
    if (any) this._idle = 0; else this._idle += dt;
    if (state.charge <= 0) {
      state.charge = 0;
      if (any) {
        for (const id of RIDER_ORDER) state.riders[id] = false;
        if (this.audio) this.audio.ridersOff();
        if (this.held) this.setDown(state, null);
        ui.toast('Out of charge: every implant switches off. A charge cell refills it.', true);
      }
    } else if (!any && this._idle > 3 && state.charge < 25 && !defied) {
      state.charge = Math.min(25, state.charge + 2.5 * dt);
    }
    if (state.riders.mend && state.health < 100) {
      state.health = Math.min(100, state.health + 6 * dt);
      if (state.health >= 100) state.riders.mend = false;
    }
    // breath: smoke, or a head under water, drains it; clear air restores it
    const p = engine.position;
    const wet = headUnder(this.world, engine.areaId, p, engine.camera.position.y);
    const smoky = this.fx.smokeZones.some((z) => p.distanceTo(z.pos) < z.radius * z.growth + 0.4);
    if ((wet || smoky) && !this.riderOn(state, 'tidelung')) {
      const rate = 10 * (1 - 0.15 * Math.min(4, this.lvl(state, 'swimming')));
      if (this.breath >= 100) ui.toast(wet ? 'Your head is under water. You are holding your breath.' : 'Smoke. You are holding your breath.', true);
      this.breath = Math.max(0, this.breath - rate * dt);
    } else {
      this.breath = Math.min(100, this.breath + 28 * dt);
    }
    if (this.breath <= 0) {
      this._dmgT += dt;
      if (this._dmgT >= 1.5) {
        this._dmgT = 0;
        if (this.onDamage) this.onDamage(5, wet ? 'You are out of breath, and under water.' : 'You are out of breath, and breathing smoke.');
      }
    } else this._dmgT = 0;
    // a held crate rides in front of the camera
    if (this.held) {
      const dir = _dir;
      engine.camera.getWorldDirection(dir);
      this.held.group.position.copy(engine.camera.position).addScaledVector(dir, 1.35);
      this.held.group.position.y -= 0.42;
      this.held.group.rotation.set(0, engine.yaw, 0);
    }
    this._updateProjectiles(dt, engine, state, ui);
    this._updateMarkers(state);
  }

  _updateProjectiles(dt, engine, state, ui) {
    const pr = this._proj;
    if (!pr) return;
    pr.life -= dt;
    pr.vel.y -= 16 * dt;
    pr.pos.addScaledVector(pr.vel, dt);
    pr.mesh.position.copy(pr.pos);
    // mid-flight: a live person or device in the flight path takes the hit directly
    let direct = null;
    if (this.ai) {
      for (const npc of this.ai.npcs) {
        if (npc.gone || npc.state === 'dead' || npc.state === 'unconscious') continue;
        if (npc.pos.distanceTo(pr.pos) < 1.3) { direct = { kind: 'npc', ref: npc }; break; }
      }
    }
    if (!direct && this.security) {
      for (const dev of this.security.devices) {
        if (dev.dead) continue;
        if (dev.pos.distanceTo(pr.pos) < 1.3) { direct = { kind: 'dev', ref: dev }; break; }
      }
    }
    _sph.set(pr.pos, 0.45);
    const wall = engine.octree && engine.octree.sphereIntersect(_sph);
    if (!direct && !wall && pr.life > 0) return;
    this.fx.bullets.puff(pr.pos, null, 0x57534c, 1.1, 0.5, 0.9); if (this.audio) this.audio.at('crate.impact', pr.pos);
    if (this.ai) this.ai.emitNoise(pr.pos, 16, 'impact');
    if (direct) {
      if (direct.kind === 'npc') this.ai.damageNpc(direct.ref, 45, { lethal: true, fromPos: pr.pos, state, ui });
      else this.security.damageDevice(direct.ref, 50, { lethal: true, fromPos: pr.pos, state, ui });
    } else {
      // wall or timeout: splash whatever is near the impact point
      if (this.ai) {
        for (const npc of this.ai.npcs) {
          if (npc.gone || npc.state === 'dead' || npc.state === 'unconscious') continue;
          if (npc.pos.distanceTo(pr.pos) < 2.2) {
            this.ai.damageNpc(npc, 45, { lethal: true, fromPos: pr.pos, state, ui });
          }
        }
      }
      if (this.security) {
        for (const dev of this.security.devices) {
          if (dev.dead) continue;
          if (dev.pos.distanceTo(pr.pos) < 2.2) {
            this.security.damageDevice(dev, 50, { lethal: true, fromPos: pr.pos, state, ui });
          }
        }
      }
    }
    pr.entry.home.copy(pr.pos);
    this._proj = null;
  }
}
