// save.js — M5: localStorage persistence for the autosave, manual save/load
// and settings. Every access is try/caught: blocked or full storage just means
// the game runs without saves, never a crash. Snapshots are plain JSON of the
// canonical state plus the positions and statuses of every mutable entity.
import { layOut } from './hit_react.js';
import * as THREE from 'three';
import { applyDeviceVisualState } from './security_fx.js';
import { createStoryState, sync as syncStory } from './story_engine.js';
import { saveSettings as storeSettings, loadSettings as readSettings } from './settings.js';

const KEYS = { auto: 'rs_save_auto_v1', manual: 'rs_save_manual_v1' };
const DOOR_STATUS = { locked: 0xe03c92, ready: 0xffb054, open: 0x7fe08a };

export class SaveManager {
  constructor() {
    this.enabled = this._probe();
  }

  _probe() {
    try {
      localStorage.setItem('rs_probe_v1', '1');
      localStorage.removeItem('rs_probe_v1');
      return true;
    } catch (e) {
      return false;
    }
  }

  _key(kind) { return kind === 'manual' ? KEYS.manual : KEYS.auto; }

  // ---------- capture ----------
  capture(ctx) {
    const { engine, entities, ai, security, items, skills, state } = ctx;
    const clone = (o) => JSON.parse(JSON.stringify(o));
    return {
      version: 1,
      savedAt: Date.now(),
      kind: 'auto',
      area: state.area,
      objective: state.objective,
      ending: state.ending || null,
      health: state.health,
      charge: state.charge,
      breath: skills ? skills.breath : 100,
      player: {
        x: engine.position.x, y: engine.position.y, z: engine.position.z,
        yaw: engine.yaw, pitch: engine.pitch, crouchActive: !!engine.crouchActive,
      },
      inventory: clone(state.inventory),
      flags: clone(state.flags),
      causewayGrace: !!ai.causewayGrace, causewayGraceT: ai.causewayGrace ? Math.max(0, ai.causewayGraceT || 0) : 0,
      story: clone(state.story || {}),
      storyDone: clone(state.storyDone || []),
      workOrders: clone(state.workOrders || []), activeWorkOrder: state.activeWorkOrder || null,
      skills: clone(state.skills),
      riders: clone(state.riders),
      equipped: items ? items.equipped : -1,
      doors: entities.doors.map((d) => ({ id: d.def.id, unlocked: d.unlocked, target: d.target, openAmt: d.openAmt })),
      takenPickups: entities.items.filter((i) => i.type === 'pickup' && i.taken).map((i) => i.def.id),
      switches: entities.items.filter((i) => i.type === 'switch').map((s) => ({ id: s.def.id, thrown: !!s.thrown })),
      crates: entities.crates.map((c) => ({ id: c.def.id, x: c.group.position.x, y: c.group.position.y, z: c.group.position.z })),
      npcs: ai.npcs.map((n) => ({
        id: n.id, area: n.area, provoked: !!n.provoked, x: n.pos.x, y: n.pos.y, z: n.pos.z, yaw: n.yaw, hp: n.hp,
        state: n.state, awareness: n.awareness, knockHits: n.knockHits || 0, wp: n.wp || 0, gone: !!n.gone,
        scatterGone: !!n.scatterGone, hide: !!n.hide, saw: !!n.saw, wronged: !!n.wronged, wounded: !!n.wounded,
      })),
      devices: security.devices.map((d) => ({
        id: d.id, hp: d.hp, dead: !!d.dead, disarmed: !!d.disarmed, friendly: !!d.friendly,
        x: d.pos.x, z: d.pos.z, wp: d.wp || 0,
      })),
    };
  }

  write(kind, ctx) {
    if (!this.enabled) return false;
    try {
      const snap = this.capture(ctx);
      snap.kind = kind;
      localStorage.setItem(this._key(kind), JSON.stringify(snap));
      return true;
    } catch (e) {
      return false;
    }
  }

  read(kind) {
    if (!this.enabled) return null;
    try {
      const raw = localStorage.getItem(this._key(kind));
      if (!raw) return null;
      const snap = JSON.parse(raw);
      return snap && snap.version === 1 ? snap : null;
    } catch (e) {
      return null;
    }
  }

  latest() {
    const a = this.read('auto');
    const m = this.read('manual');
    if (a && m) return m.savedAt >= a.savedAt ? { kind: 'manual', snap: m } : { kind: 'auto', snap: a };
    if (a) return { kind: 'auto', snap: a };
    if (m) return { kind: 'manual', snap: m };
    return null;
  }

  // Short status tag for the menus: 'PUMP · AUTO', 'GATE · MANUAL', 'EMPTY'.
  meta(kind) {
    let snap = null;
    if (kind === 'latest') {
      const l = this.latest();
      snap = l ? l.snap : null;
    } else {
      snap = this.read(kind);
    }
    if (!snap) return 'EMPTY';
    return String(snap.area || 'mudflat').toUpperCase() + ' · ' + String(snap.kind || 'AUTO').toUpperCase();
  }

  // ---------- settings (G2: the schema in settings.js owns format + migration) ----------
  saveSettings(s) {
    return this.enabled ? storeSettings(s) : false;
  }

  loadSettings() {
    return this.enabled ? readSettings() : null;
  }

  // ---------- restore ----------
  restore(snap, ctx) {
    if (!snap) return false;
    const { engine, world, entities, ai, security, items, skills, state, fx } = ctx;
    if (fx) fx.clear();
    ai.causewayGrace = !!snap.causewayGrace; ai.causewayGraceT = typeof snap.causewayGraceT === 'number' ? snap.causewayGraceT : 0;
    if (skills) {
      skills.held = null;
      skills._proj = null;
      skills.breath = typeof snap.breath === 'number' ? snap.breath : 100;
    }
    if (items) {
      items.equipped = typeof snap.equipped === 'number' ? snap.equipped : -1;
      items._last = null; items.stowT = 0; items.stowed = items.equipped < 0 && (snap.inventory || []).some((e) => e.kind === 'tool' || e.kind === 'throw');   // put away stays put away in a save, never in a new game
      items.cool = 0;
      items.reloadT = 0;
      items.reloadTotal = 0;
      items.recoil = 0;
      items.aiming = false;
      items._adsT = 0;
      items.cancelSway();
    }
    state.area = snap.area || 'mudflat';
    state.health = snap.health;
    state.charge = snap.charge;
    state.ending = snap.ending || null;
    state.objective = snap.objective || state.objective;
    // deep-clone: gameplay must never mutate a stored snapshot (the boot
   // snapshot would corrupt Begin New Shift / Play Again)
    state.inventory = JSON.parse(JSON.stringify(snap.inventory || []));
    state.flags = JSON.parse(JSON.stringify(snap.flags || {}));
    state.story = Object.assign(createStoryState(snap.area || 'mudflat'), snap.story || {});
    state.storyDone = JSON.parse(JSON.stringify(snap.storyDone || []));
    state.workOrders = JSON.parse(JSON.stringify(snap.workOrders || []));
    state.activeWorkOrder = snap.activeWorkOrder || null;
    if (snap.skills) Object.assign(state.skills, snap.skills);
    if (snap.riders) Object.assign(state.riders, snap.riders);

    // doors: snap panel positions and status bars to the saved state
    for (const d of entities.doors) {
      const s = (snap.doors || []).find((x) => x.id === d.def.id);
      if (!s) continue;
      d.unlocked = s.unlocked;
      d.target = s.target;
      d.openAmt = s.target;
      d.panels.forEach((p, i) => {
        const base = d.base[i];
        if (d.def.slide === 'y') p.position.y = base.y + d.openAmt * d.def.travel;
        else if (d.def.slide === 'x2') p.position.x = base.x + (i === 0 ? -1 : 1) * d.openAmt * d.def.travel;
        else p.position.x = base.x + d.openAmt * d.def.travel;
      });
      d.barMat.color.setHex(!d.unlocked ? DOOR_STATUS.locked : (d.openAmt > 0.5 ? DOOR_STATUS.open : DOOR_STATUS.ready));
    }

    // pickups: taken stay gone, untaken come back
    const taken = new Set(snap.takenPickups || []);
    for (const it of entities.items) {
      if (it.type !== 'pickup') continue;
      const gone = taken.has(it.def.id);
      if (gone && !it.taken) {
        it.taken = true;
        if (it.group.parent) it.group.parent.remove(it.group);
      } else if (!gone && it.taken) {
        it.taken = false;
        if (!it.group.parent) entities.scene.add(it.group);
      }
    }

    // switches, then the pump power follows the saved flag
    for (const s of entities.items) {
      if (s.type !== 'switch') continue;
      const sv = (snap.switches || []).find((x) => x.id === s.def.id);
      if (sv) s.thrown = sv.thrown;
    }
    world.setPumpPower(state.story.b2 === 'cut' || state.story.b2 === 'iso' || !!state.flags.pumpPowerOff);

    // crates
    for (const c of entities.crates) {
      const sv = (snap.crates || []).find((x) => x.id === c.def.id);
      if (!sv) continue;
      c.group.position.set(sv.x, sv.y, sv.z);
      c.home.set(sv.x, sv.y, sv.z);
      c.group.rotation.set(0, 0, 0);
    }

    // npcs: transform, vitals and state; transients cleared
    for (const n of ai.npcs) {
      const sv = (snap.npcs || []).find((x) => x.id === n.id);
      if (!sv) continue;
      if (sv.area) n.area = sv.area;
      n.hide = !!sv.hide; n.saw = !!sv.saw; n.wronged = !!sv.wronged; n.wounded = !!sv.wounded; n.scatterGone = !!sv.scatterGone; n.provoked = !!sv.provoked;
      n.pos.set(sv.x, sv.y, sv.z);
      n.yaw = sv.yaw;
      n.hp = sv.hp;
      n.state = sv.state;
      n.awareness = sv.awareness || 0;
      n.knockHits = sv.knockHits || 0;
      n.wp = sv.wp || 0;
      n.telegraph = 0; n.flinchT = 0;
      n.fireCd = 0;
      n.lostT = 0;
      n.wanderTo = null;
      n.fleeT = 0;
      n.searchT = 0;
      n.pauseT = 0;
      n.talking = false;
      n.gone = !!sv.gone;
      if (n.mesh) n.mesh.visible = !n.gone;
      if (n.rig) { n.rig._lx = null; n.rig._lz = null; n.rig.walk = 0; }
      n.mesh.position.copy(n.pos);
      n.mesh.rotation.set(0, n.yaw, 0);
      if (n.state === 'dead') {
        n.fallT = 0; layOut(n);
      } else if (n.state === 'unconscious') {
        n.mesh.rotation.z = Math.PI / 2;
        n.mesh.position.y = n.pos.y + 0.25;
      }
    }

    // security devices: state, visuals and transients cleared
    for (const d of security.devices) {
      const sv = (snap.devices || []).find((x) => x.id === d.id);
      if (!sv) continue;
      d.hp = sv.hp;
      d.dead = sv.dead;
      d.disarmed = sv.disarmed;
      d.friendly = sv.friendly;
      d.disabledUntil = 0;
      d.alerted = false;
      d.lockT = 0; d._lockStage = 0;
      d.burst = 0;
      if (d.kind === 'drone') {
        d.pos.set(sv.x, 3.2, sv.z);
        d.mesh.position.copy(d.pos);
        d.mesh.position.y = d.pos.y;
        d.mesh.rotation.z = d.dead ? 0.9 : 0;
        d.state = 'patrol';
        d.lostT = 0;
        d.fireCd = 0;
        d.wp = sv.wp || 0;
        d.visorMat.color.setHex(d.dead ? 0x14181e : (d.friendly ? 0x7fe08a : 0x6fa8e8));
        if (!d.dead) d.visorMat.color.multiplyScalar(2);
      } else if (d.kind === 'turret') {
        d.head.rotation.x = d.dead ? 0.5 : 0;
        d.laserMat.color.setHex(d.friendly ? 0x7fe08a : 0xff3050);
        if (!d.friendly) d.laserMat.color.multiplyScalar(2);
        d.laserMat.opacity = 0;
        d.fireCd = 0;
        d.burstCd = 0;
      } else if (d.kind === 'camera') {
        if (d.cone) d.cone.visible = !d.dead;
        if (d.lensMat) {
          d.lensMat.color.setHex(d.friendly ? 0x7fe08a : 0x35e0e0);
          d.lensMat.color.multiplyScalar(2);
        }
      } else if (d.kind === 'tripwire') {
        if (d.beam) d.beam.visible = !d.dead && !d.disarmed && !d.friendly;
      }
      applyDeviceVisualState(d, security, null, 0);
    }

    // player: teleport resets velocity and pitch, then we restore the rest
    const p = snap.player || { x: 2, y: 1, z: 16, yaw: 0 };
    engine.teleport(new THREE.Vector3(p.x, p.y, p.z), p.yaw || 0);
    engine.pitch = p.pitch || 0;
    engine.crouchActive = !!p.crouchActive;
    engine.crouchAmt = engine.crouchActive ? 1 : 0;
    engine.areaId = state.area;
    world.atmo.setOutdoor(state.area === 'mudflat' || state.area === 'causeway');
    engine._updateCapsule();
    engine._syncCamera(0);
    world.snapLights(engine.position);
    if (world.lighting) world.lighting.apply(state.area, engine.position, 0, true);
    if (ctx.ui) ctx.ui.setPrompt(null);
    if (ctx.feel) ctx.feel.reset();
    syncStory(state);
    if (ctx.dialogue) ctx.dialogue.reset();
    if (ctx.endings) ctx.endings.reset();
    // S2: the physical world reconciles with the restored story last
    if (ai.aftermath) ai.aftermath.loaded();
    if (ctx.storyWorld) ctx.storyWorld.sync(state);
    state.guards = ai.getStates();
    return true;
  }
}
