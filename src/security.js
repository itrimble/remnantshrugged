// security.js — M3 security devices: three sweeping cameras, two tripwire
// beams, one fixed turret and one walking barrier drone. Everything is
// emissive-mesh (no PointLights), every device can be avoided, disabled
// (weapons, baton stun, jammer, foam) or hacked later via disableDevice /
// setFriendly. Devices only tick while they are in the player's area.
import { lagAim } from './bullets.js';
import { crossing } from './watch_pass.js';
import * as THREE from 'three';
import { detailDevice, applyDeviceVisualState } from './security_fx.js';
import { buildCameraMesh, buildTurretMesh, buildDroneMesh } from './security_meshes.js';
import { stepObstacle } from './obstacles.js';

const DEG = Math.PI / 180;

const _a = new THREE.Vector3();
const _b = new THREE.Vector3();
const _bs = new THREE.Sphere();
const _pt = new THREE.Vector3();

export class Security {
  constructor(scene, world, fx, ai) {
    this.scene = scene;
    this.world = world;
    this.fx = fx;
    this.ai = ai;
    this.devices = [];
    this.boxes = [];        // live Box3 list; main merges into engine.dynamicBoxes
    this._boxPool = [];     // recycled Box3s, one per slot, never aliased
    this.hooks = {};        // { damagePlayer(amount, msg, pos) } set by main
    this.skills = null;     // wired by main (wiring >= 2 rewires the kill-switch)
    this.t = 0;
    this.elapsed = 0;
    this._state = null;
    this._ui = null;
    this._build();
  }

  _build() {
    // Extra 21: every camera gets an intentional baseYaw and a bounded sweep
    // arc over its actual chokepoint — causeway checkpoint lane (synced with
    // world._sweep), pump entrance/channel, gate central nave. Only the head
    // pans; the mounting bracket never moves.
    this._camera('cam_causeway', 'causeway', 17, 5.9, -47, 0xffd9a0,
      { syncSweep: true, baseYaw: Math.PI, sweepArc: 0.95, sweepSpeed: 0.45, phase: 0 });
    this._camera('cam_pump', 'pump', 49.75, 7.2, -44.2, 0x6fa8e8,
      { syncSweep: false, baseYaw: -2.95, sweepArc: 0.90, sweepSpeed: 0.45, phase: 0 });
    this._camera('cam_gate', 'gate', 141, 7.6, -46, 0x6fa8e8,
      { syncSweep: false, baseYaw: 2.05, sweepArc: 0.65, sweepSpeed: 0.45, phase: 0 });
    this._tripwire('tw_pump', 'pump', 58.5, -43.5, -38.5);
    this._tripwire('tw_gate', 'gate', 153, -53.5, -48.5);
    this._turret('turret_gate', 'gate', 154, -55.5);
    this._drone('drone_gate', 'gate', [[148, -44], [168, -44], [168, -58], [148, -58]]);
    for (const d of this.devices) detailDevice(d, this.world);
  }

  _camera(id, area, x, y, z, color, cfg) {
    const m = buildCameraMesh(this.world, { x, y, z, color, syncSweep: cfg.syncSweep, baseYaw: cfg.baseYaw });
    this.devices.push({
      kind: 'camera', id, area, pos: new THREE.Vector3(x, y, z),
      mount: m.mount, head: m.head, cone: m.cone,
      lensMat: m.lensMat, ledMat: m.ledMat, lensHalo: m.lensHalo,
      syncSweep: cfg.syncSweep, baseYaw: cfg.baseYaw,
      sweepArc: cfg.sweepArc, sweepSpeed: cfg.sweepSpeed, phase: cfg.phase,
      yaw: cfg.baseYaw,
      hp: 25, dead: false, disabledUntil: 0, alarmCd: 0, alerted: false, alertT: 0,
    });
  }

  _tripwire(id, area, x, z0, z1) {
    const emitterMat = this.world._mat({ color: 0x2a2e34, roughness: 0.6, metalness: 0.6 });
    const emitterPos = [new THREE.Vector3(x, 3.2, z0), new THREE.Vector3(x, 3.2, z1)];
    const emitters=[];
    for (const ep of emitterPos) {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.5, 0.16), emitterMat);
      post.position.set(ep.x, ep.y + 0.25, ep.z);
      emitters.push(post);
      this.scene.add(post);
    }
    const beam = new THREE.Mesh(new THREE.BoxGeometry(0.025, 0.025, z1 - z0),
      new THREE.MeshBasicMaterial({ color: new THREE.Color(0xff3050).multiplyScalar(2.2), transparent: true, opacity: 0.85 }));
    beam.position.set(x, 3.95, (z0 + z1) / 2);
    this.scene.add(beam);
    beam.layers.set(2);
    this.devices.push({
      kind: 'tripwire', id, area, x, z0, z1,
      pos: new THREE.Vector3(x, 3.2, (z0 + z1) / 2),
      mid: new THREE.Vector3(x, 3.6, (z0 + z1) / 2),
      emitterPos, emitters, beam, beamMat: beam.material,
      hp: 10, dead: false, disarmed: false, disabledUntil: 0, cooldown: 0, alarmCd: 0, alerted: false, alertT: 0,
    });
  }

  _turret(id, area, x, z) {
    const baseYaw = Math.atan2(156 - x, -51 - z);
    const m = buildTurretMesh(this.world, x, z, baseYaw);
    this.devices.push({
      kind: 'turret', id, area, pos: new THREE.Vector3(x, 3.2, z),
      head: m.head, barrels: m.barrels, laserMat: m.laserMat,
      opticMat: m.opticMat, rearMat: m.rearMat, mesh: m.mesh,
      baseYaw, yaw: 0, recoil: 0,
      hp: 80, dead: false, disabledUntil: 0, lockT: 0, fireCd: 0, burst: 0, burstCd: 0, alarmCd: 0,
    });
  }

  _drone(id, area, waypoints) {
    // face waypoint 1 at spawn (drone_gate: due east, Math.PI / 2)
    const initialYaw = Math.atan2(waypoints[1][0] - waypoints[0][0], waypoints[1][1] - waypoints[0][1]);
    const m = buildDroneMesh(this.world, waypoints[0][0], waypoints[0][1], initialYaw);
    this.devices.push({
      kind: 'drone', id, area, pos: new THREE.Vector3(waypoints[0][0], 3.2, waypoints[0][1]),
      waypoints: waypoints.map(([x, z]) => new THREE.Vector3(x, 3.2, z)),
      wp: 0, mesh: m.mesh, bodyGroup: m.bodyGroup, legJoints: m.legJoints,
      visorMat: m.visorMat, mastMat: m.mastMat, lastSeen: new THREE.Vector3(),
      hp: 110, dead: false, disabledUntil: 0, state: 'patrol', fireCd: 0, lostT: 0, alarmCd: 0,
    });
  }

  update(dt, elapsed, engine, state, ui) {
    this._state = state;
    this._ui = ui;
    this.t += dt;
    this.elapsed = elapsed;
    this._rebuildBoxes();
    if (!engine.active || engine.paused || ui.modal || ui.menu) return;
    const area = engine.areaId;
    for (const dev of this.devices) {
      if (dev.area !== area) continue;
      dev.alarmCd = Math.max(0, (dev.alarmCd || 0) - dt);
      if (dev.alertT > 0) { dev.alertT -= dt; if (dev.alertT <= 0) dev.alerted = false; }
      if (dev.kind === 'camera') this._updateCamera(dev, dt, engine, state, ui);
      else if (dev.kind === 'tripwire') this._updateTripwire(dev, dt, engine, state, ui);
      else if (dev.kind === 'turret') this._updateTurret(dev, dt, engine, state, ui);
      else if (dev.kind === 'drone') this._updateDrone(dev, dt, engine, state, ui);
      applyDeviceVisualState(dev, this, engine, dt);
    }
  }

  _powered(dev) {
    return !dev.dead && !dev.friendly && !crossing(this._state, dev.area) && this.t >= dev.disabledUntil
      && !this.fx.isJammed(dev.pos);
  }

  _updateCamera(dev, dt, engine, state, ui) {
    const powered = this._powered(dev) && !this.fx.isFoamed(dev.pos);
    if (powered) {
      // only the head pans while powered; dead/jammed cameras hold their yaw
      if (dev.syncSweep && this.world._sweep) {
        dev.yaw = this.world._sweep.rotation.y;
        dev.head.rotation.y = dev.yaw - dev.baseYaw;
      } else {
        const pan = Math.sin(this.elapsed * dev.sweepSpeed + dev.phase) * dev.sweepArc;
        dev.head.rotation.y = pan;
        dev.yaw = dev.baseYaw + pan;
      }
    }
    dev.cone.visible = powered;
    dev.lensMat.color.setHex(powered ? (dev.alerted ? 0xff3050 : 0x35e0e0) : 0x14181e);
    if (powered) dev.lensMat.color.multiplyScalar(2);
    if (!powered || (state.flags && state.flags._dbgGhost)) return;
    const p = engine.position;
    const dx = p.x - dev.pos.x, dz = p.z - dev.pos.z;
    const dist = Math.hypot(dx, dz);
    if (dist > 16) return;
    const dot = (Math.sin(dev.yaw) * dx + Math.cos(dev.yaw) * dz) / Math.max(0.001, dist);
    if (dot < Math.cos(32 * DEG)) return;
    dev.head.getWorldPosition(_a);
    _b.set(p.x, p.y + (engine.crouchActive ? 0.8 : 1.25), p.z);
    if (!this.fx.hasLOS(_a, _b)) return;
    if (dev.kind === 'camera' && dev.area === 'causeway' && this.ai && (this.ai.causewayGrace || (state.flags && state.flags.causewayTruce))) return;
    this._alarm(dev, engine, state, ui);
  }

  _updateTripwire(dev, dt, engine, state, ui) {
    if (dev.disarmed || dev.dead || dev.friendly || crossing(state, dev.area)) { dev.beam.visible = false; return; }
    const offline = this.t < dev.disabledUntil || this.fx.isJammed(dev.mid) || this.fx.isFoamed(dev.mid);
    dev.beam.visible = !offline;
    if (offline) return;
    dev.cooldown = Math.max(0, dev.cooldown - dt);
    const p = engine.position;
    if (Math.abs(p.x - dev.x) < 0.3 && p.z > dev.z0 && p.z < dev.z1
        && p.y > 2.6 && p.y < 3.95 && dev.cooldown <= 0 && !engine.invulnerable && !(state.flags && state.flags._dbgGhost)) {
      dev.cooldown = 2;
      if (this.hooks.damagePlayer) this.hooks.damagePlayer(12, 'You walk into a tripwire. It burns your leg and sets off the alarm.', p);
      this.fx.spark(_a.set(p.x, p.y + 1.1, p.z), 0xff3050, 8);
      this._alarm(dev, engine, state, ui);
    }
  }

  _updateTurret(dev, dt, engine, state, ui) {
    if (dev.friendly && !dev.dead && this.t >= dev.disabledUntil && !this.fx.isJammed(dev.pos)) {
      this._friendlyFire(dev, dt, state, ui, false);
      return;
    }
    const powered = this._powered(dev) && !this.fx.isFoamed(dev.pos);
    if (!powered) {
      // dark turret: laser out, head holds its angle — no sweep while jammed or foamed
      dev.laserMat.opacity = 0;
      dev.lockT = 0; dev._lockStage = 0;
      dev.burst = 0;
      return;
    }
    const p = engine.position;
    const dx = p.x - dev.pos.x, dz = p.z - dev.pos.z;
    const dist = Math.hypot(dx, dz);
    let seen = false;
    if (dist < 20 && !(state.flags && state.flags._dbgGhost)) {
      const yaw = dev.head.rotation.y;
      const dot = (Math.sin(yaw) * dx + Math.cos(yaw) * dz) / Math.max(0.001, dist);
      if (dot > Math.cos(60 * DEG)) {
        _a.set(dev.pos.x, dev.pos.y + 1.4, dev.pos.z);
        _b.set(p.x, p.y + (engine.crouchActive ? 0.8 : 1.25), p.z);
        seen = this.fx.hasLOS(_a, _b);
      }
    }
    dev.fireCd = Math.max(0, dev.fireCd - dt);
    if (seen) {
      dev.lockT += dt; if (this.audio) this.audio.secLock(dev);
      dev.yaw = Math.atan2(dx, dz);
      dev.head.rotation.y = dev.yaw;
      dev.laserMat.opacity = Math.min(0.85, dev.lockT * 1.2);
      if (dev.lockT >= (dev.id === 'turret_gate' && state.flags && state.flags.gateAlerted ? 0.45 : 0.7) && dev.burst <= 0 && dev.fireCd <= 0) { dev.burst = 3; dev.burstCd = 0; }
    } else {
      dev.lockT = Math.max(0, dev.lockT - dt * 2);
      if (dev.lockT <= 0) dev._lockStage = 0;
      dev.laserMat.opacity = 0;
      dev.head.rotation.y = dev.baseYaw + Math.sin(this.t * 0.4) * 0.5;
    }
    if (dev.burst > 0) {
      dev.burstCd -= dt;
      if (dev.burstCd <= 0) {
        dev.burst--;
        dev.burstCd = 0.12; dev._fired = true; if (this.audio) this.audio.secShot('turret', dev.pos);
        _a.set(dev.pos.x + Math.sin(dev.yaw) * 0.4, dev.pos.y + 1.4, dev.pos.z + Math.cos(dev.yaw) * 0.4);
        lagAim(_a, engine, 0.95, 46, 100, _b).sub(_a).normalize();
        this.fx.fireBolt(_a, _b, { speed: 100, dmg: 10, hostile: true,
          msg: () => dev.friendly || dev.dead ? 'A turret round already in flight hits you.' : 'The turret hits you.' });
        if (dev.burst <= 0) dev.fireCd = 1.6;
      }
    }
  }

  _friendlyFire(dev, dt, state, ui, stun) {
    dev.fireCd = Math.max(0, dev.fireCd - dt);
    const t = this.ai ? this.ai.nearestHostile(dev.pos, dev.area, 20) : null;
    if (dev.kind === 'turret') {
      dev.laserMat.color.setHex(0x7fe08a);
      dev.laserMat.opacity = t ? 0.5 : 0;
    } else dev.visorMat.color.setHex(0x7fe08a).multiplyScalar(2);
    if (!t) { if (dev.kind === 'drone') dev.mesh.position.copy(dev.pos); return; }
    if (dev.kind === 'turret') dev.head.rotation.y = Math.atan2(t.pos.x - dev.pos.x, t.pos.z - dev.pos.z);
    else dev.mesh.rotation.y = Math.atan2(t.pos.x - dev.pos.x, t.pos.z - dev.pos.z);
    if (dev.fireCd > 0) return;
    dev.fireCd = 1.1;
    _a.set(dev.pos.x, dev.pos.y + 1.2, dev.pos.z);
    _b.set(t.pos.x, t.pos.y + 1.1, t.pos.z);
    this.fx.tracer(_a, _b, stun ? 0x86b8ff : undefined); if (this.audio) this.audio.secShot(dev.kind, dev.pos);
    this.ai.damageNpc(t, stun ? 8 : 14, { lethal: !stun, fromPos: dev.pos, how: stun ? 'shock_baton' : 'bullet', state, ui });
  }

  _updateDrone(dev, dt, engine, state, ui) {
    if (dev.friendly && !dev.dead && this.t >= dev.disabledUntil && !this.fx.isJammed(dev.pos)) {
      this._friendlyFire(dev, dt, state, ui, true);
      return;
    }
    const powered = this._powered(dev);
    dev.visorMat.color.setHex(powered ? 0x6fa8e8 : 0x14181e);
    if (!powered) return;
    dev.visorMat.color.multiplyScalar(2);
    const p = engine.position;
    const dx = p.x - dev.pos.x, dz = p.z - dev.pos.z;
    const dist = Math.hypot(dx, dz);
    let seen = false;
    if (dist < 16 && !this.fx.isFoamed(dev.pos) && !(state.flags && state.flags._dbgGhost)) {
      const yaw = dev.mesh.rotation.y;
      const dot = (Math.sin(yaw) * dx + Math.cos(yaw) * dz) / Math.max(0.001, dist);
      if (dot > Math.cos(55 * DEG)) {
        _a.set(dev.pos.x, dev.pos.y + 0.9, dev.pos.z);
        _b.set(p.x, p.y + (engine.crouchActive ? 0.8 : 1.25), p.z);
        seen = this.fx.hasLOS(_a, _b);
      }
    }
    dev.fireCd = Math.max(0, dev.fireCd - dt);
    if (seen) {
      if (dev.state !== 'chase' && this.audio) this.audio.secAlarm('drone', dev.pos);
      dev.state = 'chase';
      dev.lostT = 0;
      dev.lastSeen.set(p.x, 3.2, p.z);
    } else if (dev.state === 'chase') {
      dev.lostT += dt;
      if (dev.lostT > 5) dev.state = 'patrol';
    }
    if (dev.state === 'patrol') {
      const target = dev.waypoints[dev.wp];
      const tx = target.x - dev.pos.x, tz = target.z - dev.pos.z;
      const d = Math.hypot(tx, tz);
      if (d < 0.3) dev.wp = (dev.wp + 1) % dev.waypoints.length;
      else this._droneStep(dev, tx / d, tz / d, dev.id === 'drone_gate' && state.flags && state.flags.gateAlerted ? 2.6 : 2.0, dt);
    } else {
      // chase: home on the live position while seen, else last seen, closing to ~4.5 m
      const gx = seen ? p.x : dev.lastSeen.x;
      const gz = seen ? p.z : dev.lastSeen.z;
      const tx = gx - dev.pos.x, tz = gz - dev.pos.z;
      const d = Math.hypot(tx, tz);
      if (d > 4.5) this._droneStep(dev, tx / d, tz / d, 3.2, dt);
    }
    // firing is independent of the movement branch above
    if (seen && dist < 14 && dev.fireCd <= 0) {
      dev.fireCd = 1.2; dev._fireAt = this.t; dev._fired = true; if (this.audio) this.audio.secShot('drone', dev.pos);
      for (let i = 0; i < 2; i++) {
        _a.set(dev.pos.x, dev.pos.y + 0.9, dev.pos.z);
        _b.set(p.x + (Math.random() - 0.5) * 0.6, p.y + 0.95, p.z + (Math.random() - 0.5) * 0.6).sub(_a).normalize();
        this.fx.fireBolt(_a, _b, { speed: 40, dmg: 6, hostile: true, color: 0x86b8ff, stun: true,
          msg: () => dev.friendly || dev.dead ? 'A stun round already in flight hits you.' : 'The barrier drone hits you with a stun round.' });
      }
    }
    dev.mesh.position.copy(dev.pos);
  }

  _droneStep(dev, dx, dz, speed, dt) {
    const ox = dev.pos.x, oz = dev.pos.z;
    dev._slide = stepObstacle(dev.pos, dev.area, dx, dz, speed * dt, 0.55, dev._slide);
    const mx = dev.pos.x - ox, mz = dev.pos.z - oz;
    dev.mesh.rotation.y = (mx * mx + mz * mz > 1e-6) ? Math.atan2(mx, mz) : Math.atan2(dx, dz);
  }

  _alarm(dev, engine, state, ui) {
    if (dev.alarmCd > 0) return;
    dev.alarmCd = 6; if (this.audio) this.audio.secAlarm(dev.kind, dev.pos);
    dev.alerted = true;
    dev.alertT = 3;
    if (this.ai) this.ai.alertArea(dev.area, engine.position);
    for (const other of this.devices) {
      if (other === dev || other.area !== dev.area || other.kind !== 'drone' || other.dead) continue;
      other.state = 'chase';
      other.lostT = 0;
      other.lastSeen.set(engine.position.x, 3.2, engine.position.z);
    }
  }

  // ---------- hits & damage ----------
  hitCheck(ray, maxDist) {
    let best = null;
    for (const dev of this.devices) {
      if (dev.dead) continue;
      let spheres = null;
      if (dev.kind === 'camera') {
        dev.head.getWorldPosition(_a);
        spheres = [[_a.x, _a.y, _a.z, 0.36]];
      }
      else if (dev.kind === 'turret') spheres = [
        [dev.pos.x, dev.pos.y + 0.9, dev.pos.z, 0.55],
        [dev.pos.x, dev.pos.y + 1.4, dev.pos.z, 0.3]];
      else if (dev.kind === 'drone') spheres = [[dev.pos.x, dev.pos.y + 0.85, dev.pos.z, 0.6]];
      else if (dev.kind === 'tripwire' && !dev.disarmed) spheres = dev.emitterPos.map((ep) => [ep.x, ep.y + 0.25, ep.z, 0.3]);
      if (!spheres) continue;
      for (const [sx, sy, sz, r] of spheres) {
        _bs.center.set(sx, sy, sz);
        _bs.radius = r;
        const hit = ray.intersectSphere(_bs, _pt);
        if (hit) {
          const d = ray.origin.distanceTo(hit);
          if (d <= maxDist && (!best || d < best.dist)) best = { dev, point: hit.clone(), dist: d };
        }
      }
    }
    return best;
  }

  damageDevice(dev, dmg, opts = {}) {
    const ui = opts.ui || this._ui;
    const fromPos = opts.fromPos || null;
    if (!dev || dev.dead) return;
    if (dev.area === 'causeway' && this.ai) { this.ai.causewayGrace = false; this.ai.causewayGraceT = 0; }
    if (this.t < dev.disabledUntil && (opts.lethal === false || dmg < 25)) return;
    let amount = dmg;
    if (dev.kind === 'turret' && fromPos) {
      // weak from behind: the rear plate is unarmoured
      const dx = fromPos.x - dev.pos.x, dz = fromPos.z - dev.pos.z;
      const dl = Math.max(0.001, Math.hypot(dx, dz));
      const dot = (Math.sin(dev.head.rotation.y) * dx + Math.cos(dev.head.rotation.y) * dz) / dl;
      if (dot < -0.2) amount *= 1.5;
    }
    dev.hp -= amount;
    this.fx.spark(_a.set(dev.pos.x, dev.pos.y + 1, dev.pos.z), 0xffc46a, 6);
    if (dev.hp > 0) return;
    if (dev.kind === 'camera') {
      dev.dead = true;
      dev.cone.visible = false;
      dev.lensMat.color.setHex(0x14181e);
      if (ui) ui.toast('The camera is destroyed.');
    } else if (dev.kind === 'tripwire') {
      dev.disarmed = true;
      dev.beam.visible = false;
      if (ui) ui.toast('The tripwire is destroyed.');
    } else if (dev.kind === 'turret') {
      dev.dead = true;
      dev.head.rotation.x = 0.5;
      dev.laserMat.opacity = 0;
      if (ui) ui.toast('The turret staggers, sparks and dies.');
    } else if (dev.kind === 'drone') {
      dev.dead = true;
      dev.mesh.rotation.z = 0.9;
      dev.mesh.position.y = dev.pos.y - 0.25;
      dev.visorMat.color.setHex(0x14181e);
      if (ui) ui.toast('The barrier drone folds its legs and goes dark.');
    }
    applyDeviceVisualState(dev, this, null, 0);
    if (this.audio) this.audio.secPower('down', dev.pos);
  }

  stunDevice(dev, secs) {
    if (!dev || dev.dead) return;
    if (dev.area === 'causeway' && this.ai) { this.ai.causewayGrace = false; this.ai.causewayGraceT = 0; }
    dev.disabledUntil = this.t + secs; if (this.audio) this.audio.secPower('stun', dev.pos);
    this.fx.spark(_a.set(dev.pos.x, dev.pos.y + 1, dev.pos.z), 0x9ad8ff, 8);
    if (this._ui) this._ui.toast('The device shorts out. It will be off for ' + secs + ' seconds.');
  }

  // M4 hacking hooks.
  getDevice(id) { return this.devices.find((d) => d.id === id) || null; }

  // Systems 4: is a camera on the player's side working in this area?
  watching(area) {
    for (const d of this.devices) if (d.kind === 'camera' && d.friendly && d.area === area && !d.dead && this.t >= d.disabledUntil && !this.fx.isJammed(d.pos)) return true;
    return false;
  }

  disableDevice(id) { return this.setDisabled(id); }

  setDisabled(id) {
    const dev = this.getDevice(id);
    if (!dev) return false;
    dev.dead = true;
    dev.disarmed = true;
    if (dev.cone) dev.cone.visible = false;
    if (dev.beam) dev.beam.visible = false;
    applyDeviceVisualState(dev, this, null, 0);
    if (this.audio) this.audio.secPower('down', dev.pos);
    return true;
  }

  watching(area) {
    for (const d of this.devices) {
      if (d.kind === 'camera' && d.area === area && d.friendly && !d.dead &&
          this.t >= d.disabledUntil && !this.fx.isJammed(d.pos) && !this.fx.isFoamed(d.pos)) return true;
    }
    return false;
  }

  setFriendly(id) {
    const dev = this.devices.find((d) => d.id === id);
    if (!dev) return false;
    dev.friendly = true;
    applyDeviceVisualState(dev, this, null, 0);
    if (this.audio) this.audio.secPower('friendly', dev.pos);
    return true;
  }

  getInteractables() {
    const out = [];
    for (const dev of this.devices) {
      if (dev.kind === 'tripwire') {
        dev.emitterPos.forEach((ep, i) => {
          const pick = new THREE.Mesh(new THREE.BoxGeometry(0.55, 1.0, 0.55),
            new THREE.MeshBasicMaterial({ visible: false }));
          pick.position.set(ep.x, ep.y + 0.5, ep.z);
          this.scene.add(pick);
          const ent = {
            type: 'sec', label: 'Disarm tripwire', dev,
            act: (engine, state, ui) => {
              if (dev.disarmed) { ui.toast('Already disarmed.'); return; }
              dev.disarmed = true;
              dev.beam.visible = false;
              state.flags['disarm_' + dev.id] = true;
              applyDeviceVisualState(dev, this, null, 0);
              if (this.audio) this.audio.secPower('disarm', dev.pos);
              ui.toast('Tripwire disarmed.');
            },
          };
          pick.userData.ent = ent;
          out.push({ pick, active: () => !dev.disarmed, ent });
        });
      } else if (dev.kind === 'turret') {
        const pick = new THREE.Mesh(new THREE.BoxGeometry(0.6, 1.2, 0.6),
          new THREE.MeshBasicMaterial({ visible: false }));
        const back = dev.baseYaw + Math.PI;
        pick.position.set(dev.pos.x + Math.sin(back) * 0.55, dev.pos.y + 0.6, dev.pos.z + Math.cos(back) * 0.55);
        this.scene.add(pick);
        const ent = {
          type: 'sec', label: 'Turret kill-switch', dev,
          act: (engine, state, ui) => {
            if (dev.dead) { ui.toast('The turret is already off.'); return; }
            if (this.skills && this.skills.lvl(state, 'wiring') >= 2) {
              dev.friendly = true;
              state.flags['rewire_' + dev.id] = true;
              applyDeviceVisualState(dev, this, null, 0);
              if (this.audio) this.audio.secPower('friendly', dev.pos);
              ui.toast('You rewire the kill-switch. The turret is on your side now.');
              return;
            }
            dev.dead = true;
            dev.head.rotation.x = 0.5;
            dev.laserMat.opacity = 0;
            state.flags['killswitch_' + dev.id] = true;
            applyDeviceVisualState(dev, this, null, 0);
            if (this.audio) this.audio.secPower('down', dev.pos);
            ui.toast('You flip the kill-switch. The turret shuts down for good.');
          },
        };
        pick.userData.ent = ent;
        out.push({ pick, active: () => !dev.dead, ent });
      }
    }
    return out;
  }

  _rebuildBoxes() {
    this.boxes.length = 0;
    for (const dev of this.devices) {
      if (dev.dead) continue;
      if (dev.kind === 'tripwire' && !dev.disarmed) {
        for (const ep of dev.emitterPos) this._pushBox(ep.x, dev.pos.y, ep.z, 0.34, 0.75);
      } else if (dev.kind === 'turret') {
        this._pushBox(dev.pos.x, dev.pos.y, dev.pos.z, 0.75, 1.15);
      } else if (dev.kind === 'drone') {
        this._pushBox(dev.pos.x, dev.pos.y, dev.pos.z, 0.95, 1.15);
      }
    }
  }

  _pushBox(x, y, z, w, h) {
    const i = this.boxes.length;
    const box = this._boxPool[i] || (this._boxPool[i] = new THREE.Box3());
    box.min.set(x - w / 2, y, z - w / 2);
    box.max.set(x + w / 2, y + h, z + w / 2);
    this.boxes.push(box);
  }

  // ---------- resets ----------
  resetAreaAlerts(area) {
    for (const dev of this.devices) {
      if (dev.area !== area) continue;
      dev.alerted = false;
      dev.alarmCd = 0;
      if (dev.kind === 'drone') { dev.state = 'patrol'; dev.lostT = 0; }
      if (dev.kind === 'turret') { dev.lockT = 0; dev.burst = 0; }
    }
  }

  // Full restore on death respawn: dead devices come back, tripwires re-arm.
  resetArea(area) {
    for (const dev of this.devices) {
      if (dev.area !== area) continue;
      dev.dead = false;
      dev.disabledUntil = 0;
      dev.disarmed = false;
      dev.alerted = false;
      dev.alarmCd = 0;
      dev.lockT = 0;
      dev.fireCd = 0;
      dev.burst = 0; dev._lockStage = 0;
      dev.hp = dev.kind === 'turret' ? 80 : dev.kind === 'drone' ? 110 : dev.kind === 'camera' ? 25 : 10;
      if (dev.kind === 'turret') { dev.head.rotation.set(0, dev.baseYaw, 0); dev.laserMat.opacity = 0; }
      if (dev.kind === 'camera') { dev.head.rotation.set(0, 0, 0); dev.yaw = dev.baseYaw; }
      if (dev.kind === 'drone') {
        dev.mesh.rotation.z = 0;
        dev.mesh.position.y = dev.pos.y;
        dev.state = 'patrol';
        dev.wp = 0;
      }
      applyDeviceVisualState(dev, this, null, 0);
    }
  }
}
