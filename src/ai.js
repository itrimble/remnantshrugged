// ai.js — M3 NPCs: Sluice Guards and Kneeling Pilgrims. Patrol, sight cones, hearing, combat, search, flee, non-lethal takedowns, camp-violence reaction.
import { lagAim } from './bullets.js';
import { breakPass, guardHolds, watchNoise } from './watch_pass.js';
import * as THREE from 'three';
import { buildCharacterRig, animateCharacter } from './characters.js';
import { buildRoster } from './story_world.js';
import { stepObstacle, floorY } from './obstacles.js';
import { hitBody, startFall, poseFall, FLINCH } from './hit_react.js';
import { harmless } from './aftermath.js';
import { spaceOut, scatter } from './spacing.js';

const DEG = Math.PI / 180;
const EYE = 1.5;
const GUARD_HP = 60;
const PILGRIM_HP = 40;
const CONE_COS = Math.cos(50 * DEG);

const CENTERS = { mudflat: [2, 16], causeway: [17, -51], pump: [62, -51], camp: [110, -51], gate: [156, -51] };

const _a = new THREE.Vector3();
const _b = new THREE.Vector3();
const _bs = new THREE.Sphere();
const _pt = new THREE.Vector3();
const _pt2 = new THREE.Vector3();
const _visorC = new THREE.Color();
const _flashC = new THREE.Color(0xfff2d8);

export class AI {
  constructor(scene, world, fx) {
    this.scene = scene;
    this.world = world;
    this.fx = fx;
    this.npcs = [];
    this.audio = null;   // wired by main (M5 one-shot SFX)
    this.canTalk = null; this.onNpcDeath = null;   // S1 story hooks
    this._state = null;
    this._ui = null;
    this.causewayGrace = false; this.causewayGraceT = 0;
    this._area = 'mudflat';
    this._t = 0;
    for (const r of buildRoster(world)) this._spawn(r);
  }

  _spawn(r) {
    const c = CENTERS[r.area] || [r.x, r.z - 1];
    const baseY = r.y != null ? r.y : (r.area === 'mudflat' ? this.world.groundHeight(r.x, r.z) : 3.2);
    const archetype = r.archetype || (r.faction === 'sluice' ? 'guard' : (r.kneel ? 'ascetic' : 'pilgrim'));
    const npc = {
      id: r.id, name: r.name, role: r.role || '', faction: r.faction, armed: !!r.armed, area: r.area,
      kneel: !!r.kneel, archetype,
      dialogueId: r.dialogueId || null,
      neutralUntilProvoked: !!r.neutralUntilProvoked,
      pos: new THREE.Vector3(r.x, baseY, r.z),
      homePos: new THREE.Vector3(r.x, baseY, r.z),
      baseYaw: r.yaw != null ? r.yaw : Math.atan2(c[0] - r.x, c[1] - r.z),
      yaw: 0,
      hp: r.hp != null ? r.hp : (r.faction === 'sluice' ? GUARD_HP : PILGRIM_HP),
      maxHp: r.hp != null ? r.hp : (r.faction === 'sluice' ? GUARD_HP : PILGRIM_HP),
      state: 'patrol',
      awareness: 0,
      wp: 0,
      pauseT: 0.6 + Math.random() * 1.2,
      lastSeen: new THREE.Vector3(r.x, baseY, r.z),
      wanderTo: null,
      lostT: 0,
      fireCd: 0,
      telegraph: 0,
      fleeT: 0,
      searchT: 0,
      knockHits: 0,
      talking: false,
      flinchT: 0,
      visorMat: null,
      visorBase: 0xe03c92,
      mesh: null,
      rig: null,
      patrol: r.patrol || null,
      onFerry: !!r.onFerry, gone: !!r.initialGone,
    };
    npc.yaw = npc.baseYaw;
    const rig = buildCharacterRig(this.world, { id: npc.id, archetype, kneel: npc.kneel, armed: npc.armed, faction: npc.faction, cast: r.cast, pose: r.pose, bar: r.bar });
    rig.root.position.copy(npc.pos);
    this.scene.add(rig.root);
    npc.rig = rig;
    npc.mesh = rig.root; if (npc.gone) rig.root.visible = false;
    npc.visorMat = rig.visorMat;
    npc.visorBase = rig.visorBase;
    rig.pick.userData.ent = { type: 'npc', npc, label: 'Speak with ' + npc.name + (npc.role ? ' — ' + npc.role : '') };
    this.npcs.push(npc);
  }

  update(dt, engine, state, ui) {
    this._state = state;
    this._ui = ui;
    this._area = engine.areaId;
    this._t += dt;
    if (!engine.active || engine.paused || ui.modal || ui.menu) return;
    const player = engine.position; spaceOut(this.npcs, this._area, dt, this.world);
    for (const npc of this.npcs) {
      if (npc.area !== this._area || npc.gone) continue;
      if (npc.state === 'dead') { poseFall(npc, dt); continue; }
      if (npc.state === 'unconscious') continue;
      if (npc.faction === 'pilgrim' && !npc.armed) { this._civilian(npc, dt, engine); continue; }
      this._think(npc, dt, engine, state, ui, player);
    }
  }

  _civilian(npc, dt, engine) {
    if (this._state && this._state.flags.campViolence && npc.state === 'patrol') {
      npc.state = 'flee';
      npc.fleeT = 8;
    }
    if (npc.state === 'flee') this._flee(npc, dt, engine);
    this._pose(npc, dt, engine.position);
  }

  _think(npc, dt, engine, state, ui, player) {
    const seen = this._perceive(npc, engine, player);
    if (seen !== null) {
      npc.awareness = Math.min(1, npc.awareness + dt * (1.9 - seen / 30) * (engine.crouchActive ? Math.min(1, Math.max(0.3, 1.25 - seen / 14)) : 1));   // someone low and far off takes longer to make out
      npc.lastSeen.set(player.x, npc.pos.y, player.z);
      npc.lostT = 0;
      if (npc.awareness >= 1) this._goAlert(npc);
      else if (npc.awareness > 0.35 && npc.state === 'patrol') { npc.state = 'suspicious'; npc.pauseT = 3; }
    } else {
      npc.awareness = Math.max(0, npc.awareness - dt * 0.45);
    }
    switch (npc.state) {
      case 'patrol': this._patrol(npc, dt); break;
      case 'suspicious': this._suspicious(npc, dt); break;
      case 'alert': this._alert(npc, dt, engine, state, ui, player, seen); break;
      case 'search': this._search(npc, dt); break;
      case 'flee': this._flee(npc, dt, engine); break; case 'cower': if (!npc.hide && (npc.fleeT -= dt) <= 0) npc.state = 'patrol'; break;
    }
    this._pose(npc, dt, player);
  }

  _pose(npc, dt, player) {
    npc.mesh.position.copy(npc.pos);
    npc.mesh.rotation.y = npc.yaw; if (npc.flinchT > 0) npc.flinchT = Math.max(0, npc.flinchT - dt);
    if (npc.visorMat) {
      const alert = npc.state === 'alert';
      const col = _visorC.setHex(alert ? 0xff3864 : (npc.awareness > 0.35 ? 0xffb040 : (npc.visorBase || 0xe03c92)));
      const k = npc.flinchT > 0 ? 4.2 : (alert ? (npc.telegraph > 0 ? 3.4 : 2.2) : (npc.awareness > 0.35 ? 1.7 : 1.0));
      if (npc.flinchT > 0) col.lerp(_flashC, 0.65);
      npc.visorMat.color.copy(col).multiplyScalar(k);
    }
    animateCharacter(npc.rig, npc, dt, this._t, player);
  }

  _perceive(npc, engine, player) {
    // Neutral contacts never shoot on sight; unprovoked officers and
    // truce-bound sluice guards hold fire until provoked.
    if (this._state && this._state.flags && this._state.flags._dbgGhost) return null;
    if (npc.faction === 'neutral') return null;
    if (npc.neutralUntilProvoked && !npc.provoked) return null;
    if (npc.faction === 'pilgrim' && !(this._state && this._state.flags.campViolence)) return null;
    if (npc.faction === 'sluice' && guardHolds(this, npc.area)) return null;
    const dx = player.x - npc.pos.x, dz = player.z - npc.pos.z;
    const dist = Math.hypot(dx, dz);
    let range = engine.crouchActive ? 13 : 18;
    if (npc.area === 'causeway' && Math.hypot(player.x - 17, player.z + 47) < 9) range += 5;
    if (this._state && this._state.riders.hush) range *= 0.85;
    if (npc.area === 'gate' && this._state && this._state.flags.gateAlerted) range *= 1.3;
    if (dist > range) return null;
    const dot = (Math.sin(npc.yaw) * dx + Math.cos(npc.yaw) * dz) / Math.max(0.001, dist);
    if (dot < CONE_COS) return null;
    _a.set(player.x, player.y + (engine.crouchActive ? 0.8 : 1.25), player.z);
    _b.set(npc.pos.x, npc.pos.y + EYE, npc.pos.z);
    if (!this.fx.hasLOS(_b, _a)) return null;
    return dist;
  }

  _step(npc, dx, dz, speed, dt) {
    let sp = speed;
    if (this.fx.isFoamed(npc.pos)) sp *= 0.25;   // foam roots them in place
    const ox = npc.pos.x, oz = npc.pos.z;
    npc._slide = stepObstacle(npc.pos, npc.area, dx, dz, sp * dt, 0.45, npc._slide);
    if (!npc.onFerry) npc.pos.y = floorY(npc.area, npc.pos.x, npc.pos.z, this.world);
    const mx = npc.pos.x - ox, mz = npc.pos.z - oz;
    npc.yaw = (mx * mx + mz * mz > 1e-6) ? Math.atan2(mx, mz) : Math.atan2(dx, dz);
  }

  _moveToward(npc, tx, tz, speed, dt) {
    const dx = tx - npc.pos.x, dz = tz - npc.pos.z;
    const d = Math.hypot(dx, dz);
    if (d < 0.05) return false;
    this._step(npc, dx / d, dz / d, speed, dt);
    return true;
  }

  _patrol(npc, dt) {
    if (!npc.patrol) {
      npc.yaw = npc.baseYaw + Math.sin(this._t * 0.5 + npc.pos.x) * 0.35;  // idle scan
      return;
    }
    if (npc.pauseT > 0) { npc.pauseT -= dt; return; }
    const [tx, tz] = npc.patrol[npc.wp];
    const dx = tx - npc.pos.x, dz = tz - npc.pos.z;
    const d = Math.hypot(dx, dz);
    if (d < 0.25) {
      npc.wp = (npc.wp + 1) % npc.patrol.length;
      npc.pauseT = 0.8 + Math.random() * 1.6;
      return;
    }
    const rush = npc.area === 'gate' && this._state && this._state.flags.gateAlerted ? 2.0 : 1.5;
    this._step(npc, dx / d, dz / d, rush, dt);
  }

  _suspicious(npc, dt) {
    if (npc.lastSeen.distanceTo(npc.pos) > 0.7) {
      this._moveToward(npc, npc.lastSeen.x, npc.lastSeen.z, 1.7, dt);
      return;
    }
    npc.pauseT -= dt;
    if (npc.pauseT <= 0) {
      npc.state = 'patrol';
      npc.awareness = Math.min(npc.awareness, 0.3);
    }
  }

  _alert(npc, dt, engine, state, ui, player, seen) {
    npc.fireCd = Math.max(0, npc.fireCd - dt);
    if (seen === null) {
      npc.telegraph = 0;
      npc.lostT += dt;
      if (npc.lostT > 4) { npc.state = 'search'; npc.searchT = 8; npc.wanderTo = null; }
      return;
    }
    npc.lostT = 0;
    npc.yaw = Math.atan2(player.x - npc.pos.x, player.z - npc.pos.z);
    if (npc.armed && npc.hp < npc.maxHp * 0.25) { npc.state = 'flee'; npc.fleeT = 6; return; }
    if (!npc.armed) return;
    const dist = Math.hypot(player.x - npc.pos.x, player.z - npc.pos.z);
    if (dist > 11) this._moveToward(npc, player.x, player.z, 1.9, dt);
    else if (dist < 5) this._moveToward(npc, npc.pos.x * 2 - player.x, npc.pos.z * 2 - player.z, 1.6, dt);
    // Re-aim after moving: _step points yaw along the slide, which would swing a
    // guard sliding a channel rim or barrier 90 degrees off the player and drop
    // _perceive to seen === null for the 4 s search timeout.
    npc.yaw = Math.atan2(player.x - npc.pos.x, player.z - npc.pos.z);
    if (npc.telegraph > 0) {
      npc.telegraph -= dt;
      if (npc.telegraph <= 0) this._fire(npc, engine, state, ui);
    } else if (npc.fireCd <= 0) {
      npc.telegraph = (npc.area === 'gate' && state.flags.gateAlerted) ? 0.35 : 0.5;
      npc.fireCd = 0.85;
    }
  }

  _fire(npc, engine, state, ui) {
    _a.set(npc.pos.x, npc.pos.y + EYE, npc.pos.z);
    lagAim(_a, engine, 0.95, 42, 95, _b).sub(_a).normalize();
    const muzzle = npc.rig.muzzle ? npc.rig.muzzle.getWorldPosition(_bs.center) : null; this.fx.muzzleFlash(muzzle || _a, 0xffb870);
    this.fx.fireBolt(_a, _b, {
      speed: 95, dmg: 8, hostile: true, muzzle, sfx: 'rifle.line.fire',
      msg: npc.faction === 'sluice' ? 'A Sluice Guard shoots you.' : npc.faction === 'calder' ? 'One of Mara\'s men shoots you.' : 'One of the hall\'s watch shoots you.',
    });
    if (npc.area === 'camp') this._campViolence(state, ui, npc.pos);
  }

  _search(npc, dt) {
    npc.searchT -= dt;
    if (npc.searchT <= 0) { npc.state = 'patrol'; npc.awareness = 0; npc.wanderTo = null; return; }
    if (npc.lastSeen.distanceTo(npc.pos) > 0.8) {
      this._moveToward(npc, npc.lastSeen.x, npc.lastSeen.z, 2.1, dt);
      return;
    }
    if (!npc.wanderTo || npc.pos.distanceTo(npc.wanderTo) < 0.5) {
      const a = Math.random() * Math.PI * 2;
      npc.wanderTo = new THREE.Vector3(npc.lastSeen.x + Math.cos(a) * 4, npc.pos.y, npc.lastSeen.z + Math.sin(a) * 4);
    }
    this._moveToward(npc, npc.wanderTo.x, npc.wanderTo.z, 1.8, dt);
  }

  _flee(npc, dt, engine) {
    npc.fleeT -= dt;
    if (npc.scatterGone && (npc.fleeT <= 0 || npc.pos.x < 89.5 || npc.pos.x > 130.5 || npc.pos.z < -63 || npc.pos.z > -39)) { npc.gone = true; npc.mesh.visible = false; return; }
    if (npc.fleeT <= 0) { npc.state = npc.hide ? 'cower' : 'suspicious'; npc.pauseT = 2.5; npc.awareness = 0.4; return; }
    let ax = npc.pos.x - engine.position.x;
    let az = npc.pos.z - engine.position.z;
    const al = Math.hypot(ax, az);
    if (al < 0.01) { ax = 1; az = 0; } else { ax /= al; az /= al; }
    ({ ax, az } = scatter(npc, ax, az));
    const fr = npc.onFerry ? 0.5 : 0, ox = npc.pos.x + ax * 6 - npc.homePos.x, oz = npc.pos.z + az * 6 - npc.homePos.z, ol = Math.hypot(ox, oz), k = fr && ol > fr ? fr / ol : 1;
    this._moveToward(npc, npc.homePos.x + ox * k, npc.homePos.z + oz * k, 3.1, dt);
  }

  emitNoise(pos, radius, kind) {
    if (!this._state) return;
    watchNoise(this, kind, pos);
    const damp = this.fx.isFoamed(pos) ? 0.5 : 1;
    for (const npc of this.npcs) {
      if (npc.area !== this._area || npc.gone || (npc.faction === 'sluice' && guardHolds(this, npc.area))) continue;
      if (npc.state === 'dead' || npc.state === 'unconscious' || (npc.neutralUntilProvoked && !npc.provoked)) continue;
      if (npc.faction === 'neutral') {
        if (kind === 'gunshot') { npc.state = npc.dialogueId ? 'cower' : 'flee'; npc.fleeT = 8; }  // people with a part to play duck where they are
        continue;
      }
      if (npc.faction === 'pilgrim' && (!npc.armed || !this._state.flags.campViolence)) continue;
      const d = Math.hypot(pos.x - npc.pos.x, pos.z - npc.pos.z);
      let r = radius * damp;
      _a.set(npc.pos.x, npc.pos.y + EYE, npc.pos.z);
      if (!this.fx.hasLOS(_a, pos)) r *= 0.5;   // muffled through walls
      if (d > r) continue;
      if (kind === 'gunshot' && d < r * 0.8) this._calmToAlert(npc, pos);
      else this._calmToSuspicious(npc, pos);
    }
  }

  alertArea(area, pos) {
    if (this.fx.isJammed(pos)) return;   // radio callouts die inside a jammer field
    if (guardHolds(this, area)) return;
    for (const npc of this.npcs) {
      if (npc.area !== area || npc.gone || npc.state === 'dead' || npc.state === 'unconscious') continue;
      if (npc.neutralUntilProvoked && !npc.provoked) continue;
      if ((npc.faction === 'sluice' || npc.armed) && npc.pos.distanceTo(pos) < 25) this._calmToAlert(npc, pos);
    }
  }

  _calmToAlert(npc, pos) {
    if (npc.state === 'dead' || npc.state === 'unconscious' || npc.state === 'alert') return;
    npc.state = 'alert';
    npc.awareness = 1;
    npc.lastSeen.set(pos.x, npc.pos.y, pos.z);
  }

  _calmToSuspicious(npc, pos) {
    if (npc.state === 'dead' || npc.state === 'unconscious' || npc.state === 'alert') return;
    npc.state = 'suspicious';
    npc.pauseT = 3;
    npc.awareness = Math.max(npc.awareness, 0.5);
    npc.lastSeen.set(pos.x, npc.pos.y, pos.z);
  }

  _goAlert(npc) {
    if (npc.gone || npc.state === 'alert') return;
    if (this.audio) this.audio.alert(npc.faction === 'sluice' ? 'radio' : 'see');
    npc.state = 'alert';
    npc.awareness = 1;
    npc.lostT = 0;
    if (npc.faction === 'sluice' && npc.armed && !this.fx.isJammed(npc.pos)) {
      for (const other of this.npcs) {
        if (other === npc || other.area !== npc.area || other.faction !== 'sluice' || !other.armed) continue;
        if (other.neutralUntilProvoked && !other.provoked) continue;
        if (other.state === 'dead' || other.state === 'unconscious' || other.state === 'alert') continue;
        if (other.pos.distanceTo(npc.pos) < 12) {
          other.state = 'alert';
          other.awareness = 1;
          other.lastSeen.copy(npc.lastSeen);
        }
      }
    }
  }

  _campViolence(state, ui, fromPos) {
    if (!state || state.flags.campViolence) return;
    state.flags.campViolence = true;
    for (const npc of this.npcs) {
      if (npc.area !== 'camp' || npc.gone || npc.state === 'dead' || npc.state === 'unconscious' || npc.faction !== 'pilgrim') continue;
      if (!npc.armed) { npc.state = 'flee'; npc.fleeT = 6 + Math.random() * 4; npc.hide = true; }
      else {
        npc.state = 'alert';
        npc.awareness = 1;
        npc.lastSeen.set(fromPos ? fromPos.x : npc.pos.x, npc.pos.y, fromPos ? fromPos.z : npc.pos.z);
      }
    }
    if (ui) ui.toast('The Kneeling scatter, and the hall\'s watch raise their rifles.', true);
  }

  _isBehind(npc, fromPos) {
    const dx = fromPos.x - npc.pos.x, dz = fromPos.z - npc.pos.z;
    const dl = Math.max(0.001, Math.hypot(dx, dz));
    return (Math.sin(npc.yaw) * dx + Math.cos(npc.yaw) * dz) / dl < -0.25;
  }

  damageNpc(npc, amount, opts = {}) {
    const state = opts.state || this._state;
    const ui = opts.ui || this._ui;
    const fromPos = opts.fromPos || null;
    const lethal = opts.lethal !== false;
    if (!npc || npc.gone || npc.state === 'dead' || npc.state === 'unconscious') return;
    breakPass(state, ui);
    if (this.foley) this.foley.hurt(npc, opts.how, lethal && npc.hp <= amount, opts.point);
    npc.wronged = npc.wronged || harmless(npc); npc.flinchT = FLINCH; if (npc.neutralUntilProvoked) npc.provoked = true;
    if (npc.faction === 'sluice' && npc.area === 'gate' && state && state.flags.sluiceTruce) state.flags.sluiceTruce = false;
    // attacking a Causeway guard breaks the Kestrel stand-down and the entry grace
    if (npc.area === 'causeway') { this.causewayGrace = false; this.causewayGraceT = 0; if (npc.faction === 'sluice' && state && state.flags.causewayTruce) state.flags.causewayTruce = false; }
    if (opts.point) _a.copy(opts.point); else _a.set(npc.pos.x, npc.pos.y + 1.2, npc.pos.z);
    if (lethal) {
      npc.hp -= amount;
      this.fx.blood(_a, fromPos);
      if (npc.faction === 'pilgrim') this._campViolence(state, ui, fromPos || npc.pos);
      if (npc.hp <= 0) {
        npc.hp = 0;
        npc.state = 'dead';
        this._consequences(npc, state);
        const said = this.onNpcDeath && this.onNpcDeath(npc, state) === true;
        startFall(npc); if (this.aftermath) this.aftermath.hurt(npc, true);
        if (!said && ui) ui.toast(npc.faction === 'sluice'
          ? 'The Sluice Guard is dead.'
          : npc.faction === 'neutral' || npc.faction === 'calder'
            ? npc.name + ' is dead. Nothing in the ledger is worth this.'
            : 'One of the Kneeling is dead. The hall will remember this.');
      } else if (npc.faction === 'neutral') {
        this._consequences(npc, state);
        npc.state = 'flee';
        npc.fleeT = 8;
      } else if (npc.armed && npc.hp < npc.maxHp * 0.25) {
        this._consequences(npc, state);
        npc.state = 'flee';
        npc.fleeT = 6;
      } else {
        this._consequences(npc, state);
        this._calmToAlert(npc, fromPos || npc.pos);
      }
      if (npc.hp > 0 && this.aftermath) this.aftermath.hurt(npc, false);
    } else {
      npc.knockHits++;
      this.fx.spark(_a, 0x9ad8ff, 5);
      if (npc.faction === 'pilgrim') this._campViolence(state, ui, fromPos || npc.pos);
      if (npc.faction === 'neutral') {
        // unarmed contacts break away and run rather than fight back
        this._consequences(npc, state);
        npc.state = 'flee';
        npc.fleeT = 8;
        if (ui) ui.toast('They break away and run. People will hear about this.');
        return;
      }
      this._consequences(npc, state);
      const behind = fromPos ? this._isBehind(npc, fromPos) : false;
      const unaware = npc.awareness < 0.35 || npc.state === 'patrol';
      const need = behind || unaware ? 1 : 2;
      if (npc.knockHits >= need) {
        npc.state = 'unconscious';
        npc.mesh.rotation.z = Math.PI / 2;
        npc.mesh.position.y = npc.pos.y + 0.25;
        if (ui) ui.toast('You knock them out quietly. They will wake up sore.');
      } else {
        if (ui) ui.toast('They stagger. One more hit will knock them out.');
        this._calmToAlert(npc, fromPos || npc.pos);
      }
    }
  }

  // Attacking a named contact sets the flags dialogues and epilogues read.
  _consequences(npc, state) {
    if (!state || !npc.dialogueId) return;
    const f = state.flags;
    if (npc.id === 'npc_mara') { if (npc.state === 'dead') f.killedMara = true; else f.maraHostile = true; }
    else if (npc.id === 'npc_nadia') f.nadiaHostile = true;
    else if (npc.id === 'npc_kestrel') f.kestrelHostile = true;
    else if (npc.id === 'npc_vance') f.vanceHostile = true;
  }

  // Talkable contacts: alive, conscious, calm, and not made hostile.
  getTalkTargets() {
    const out = [];
    for (const npc of this.npcs) {
      if (!npc.dialogueId || !npc.rig) continue;
      const active = () => {
        if (npc.gone) return false;
        if (npc.state === 'dead' || npc.state === 'unconscious') return false;
        if (npc.state === 'alert' || npc.state === 'flee') return false;
        if (this.canTalk && npc.dialogueId && !this.canTalk(npc.dialogueId)) return false;
        return true;
      };
      out.push({ pick: npc.rig.pick, active, ent: npc.rig.pick.userData.ent });
    }
    return out;
  }

  hitCheck(ray, maxDist) {
    let best = null;
    for (const npc of this.npcs) {
      if (npc.gone || npc.state === 'dead' || npc.state === 'unconscious') continue;
      const real = hitBody(npc, ray, maxDist);
      if (real) { if (!best || real.dist < best.dist) best = real; continue; }
      // a near miss still counts: these two spheres are a little wider than the body
      const bodyY = npc.kneel ? 0.55 : 0.95;
      _bs.center.set(npc.pos.x, npc.pos.y + bodyY, npc.pos.z);
      _bs.radius = npc.kneel ? 0.4 : 0.45;
      const pb = ray.intersectSphere(_bs, _pt);
      if (pb) {
        const d = ray.origin.distanceTo(pb);
        if (d <= maxDist && (!best || d < best.dist)) best = { npc, point: pb.clone(), dist: d, headshot: false };
      }
      const headY = npc.kneel ? 0.95 : 1.62;
      _bs.center.set(npc.pos.x, npc.pos.y + headY, npc.pos.z);
      _bs.radius = 0.23;
      const ph = ray.intersectSphere(_bs, _pt2);
      if (ph) {
        const d = ray.origin.distanceTo(ph);
        if (d <= maxDist && (!best || d < best.dist)) best = { npc, point: ph.clone(), dist: d, headshot: true };
      }
    }
    return best;
  }

  getPlayerExposure() {
    let worst = 0; this.maxAwareness = 0;
    for (const npc of this.npcs) {
      if (npc.area !== this._area || npc.gone) continue;
      if (npc.state === 'dead' || npc.state === 'unconscious') continue;
      if (npc.faction === 'pilgrim' && !npc.armed) continue;
      this.maxAwareness = Math.max(this.maxAwareness, Math.min(1, npc.awareness));
      if (npc.state === 'alert') { worst = 3; continue; }
      if (npc.awareness > 0.6) worst = Math.max(worst, 2);
      else if (npc.awareness > 0.25 || npc.state === 'suspicious' || npc.state === 'search') worst = Math.max(worst, 1);
    }
    if (worst >= 3) return 'alert';
    return ['hidden', 'caution', 'seen'][Math.min(2, worst)];
  }

  reviveArea(area) {
    const s = this._state && this._state.story;
    for (const npc of this.npcs) {
      if (npc.area !== area || npc.gone) continue;
      if ((npc.state !== 'dead' && npc.state !== 'unconscious') || (npc.state === 'dead' && npc.wronged)) continue;
      const fk = { npc_mara: 'mara', npc_nadia: 'nadia', npc_kestrel: 'kestrel', npc_vance: 'vance', npc_oake: 'oake' }[npc.id]; if (fk && s && s[fk] === 'dead') continue;
      npc.state = 'patrol';
      npc.hp = npc.maxHp; npc.knockHits = 0;
      npc.pos.copy(npc.homePos);
      npc.yaw = npc.baseYaw;
      npc.wp = 0; npc.flinchT = 0; npc.wanderTo = null;
      npc.fleeT = npc.searchT = npc.telegraph = npc.fireCd = 0;
      npc.lastSeen.copy(npc.homePos);
      if (npc.rig) { npc.rig.walk = 0; npc.rig._lx = npc.rig._lz = null; }
      npc.mesh.rotation.set(0, npc.yaw, 0);
      npc.mesh.position.copy(npc.pos);
    }
    this.resetAreaAlerts(area);
  }

  resetAreaAlerts(area) {
    for (const npc of this.npcs) {
      if (npc.area !== area) continue;
      if (npc.state === 'dead' || npc.state === 'unconscious') continue;
      npc.state = npc.hide ? 'cower' : 'patrol';
      npc.awareness = (npc.area === 'gate' && this._state && this._state.flags.gateAlerted) ? 0.45 : 0;
      npc.lostT = 0;
      npc.telegraph = 0;
      npc.fireCd = 0;
      npc.wanderTo = null; npc.flinchT = 0;
      npc.lastSeen.set(npc.pos.x, npc.pos.y, npc.pos.z);
    }
  }

  triggerCampViolence(state, ui, fromPos) { this._campViolence(state, ui, fromPos); }

  scatterCamp(state, ui) {   // S2 'camp scatters': Oake (dialogueId) stays present
    if (!state || state.flags.campScattered) return;
    state.flags.campScattered = true;
    for (const npc of this.npcs) {
      if (npc.area !== 'camp' || npc.faction !== 'pilgrim' || npc.dialogueId) continue;
      if (npc.state === 'dead' || npc.state === 'unconscious' || npc.gone) continue;
      npc.state = 'flee'; npc.fleeT = 10; npc.scatterGone = true;
    }
    if (ui) ui.toast('The rhythm stops. The Kneeling run for the edges of the hall.', true);
  }

  nearestHostile(pos, area, range) {
    if (guardHolds(this, area)) return null;
    let best = null;
    let bd = range;
    for (const npc of this.npcs) {
      if (npc.area !== area || npc.faction !== 'sluice' || npc.gone) continue;
      if (npc.state === 'dead' || npc.state === 'unconscious') continue;
      if (npc.neutralUntilProvoked && !npc.provoked) continue;
      const d = npc.pos.distanceTo(pos);
      if (d < bd) { bd = d; best = npc; }
    }
    return best;
  }

  // G2: double-buffered snapshots — a frame allocates nothing; gone NPCs drop out.
  getStates() {
    if (!this._snaps) this._snaps = [[], []];
    this._snapI = this._snapI ? 0 : 1;
    const buf = this._snaps[this._snapI];
    let k = 0;
    for (let i = 0; i < this.npcs.length; i++) {
      const n = this.npcs[i];
      if (n.gone) continue;
      let s = buf[k];
      if (!s) s = buf[k] = { id: '', name: '', faction: '', area: '', state: '', hp: 0, awareness: 0, armed: false, pos: { x: 0, y: 0, z: 0 } };
      s.id = n.id; s.name = n.name; s.faction = n.faction; s.area = n.area;
      s.state = n.state;
      s.hp = Math.max(0, Math.round(n.hp));
      s.awareness = Math.round(n.awareness * 100) / 100;
      s.armed = n.armed;
      s.pos.x = Math.round(n.pos.x * 10) / 10;
      s.pos.y = n.pos.y;
      s.pos.z = Math.round(n.pos.z * 10) / 10;
      k++;
    }
    buf.length = k;
    return buf;
  }
}
