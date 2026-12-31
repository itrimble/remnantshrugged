// foley.js — listens to the world and gives it its sounds: a foot coming down,
// a latch going home, a body reaching the floor, a guard changing his mind,
// a machine running. It only watches. It never changes the game, and guards do
// not hear any of it (see ai.emitNoise for what they do hear).
const NEAR = 30;                                // metres; people further off are not listened to
const STEP = { walk: 0.74, run: 1.15 };         // metres a person covers per footfall
const CALM = ['patrol', 'cower'];

export class Foley {
  constructor({ audio, surfaces, engine, world, entities, ai, security, skills, state, isLive }) {
    Object.assign(this, { audio, surfaces, engine, world, entities, ai, security, skills, state, isLive });
    this.sfx = audio.sfx;
    this._npc = new Map(); this._door = new Map(); this._dev = new Map();
    this.quiet = true;                          // the next look only remembers, it plays nothing
    this._gear = 0;
  }

  // After a load, a restart or a jump: whatever is different now did not just happen.
  resync() { this.quiet = true; this.sfx.stopAll(); }

  _step(set) { const b = this.sfx.bank; return b ? b.surfaces.step[set] || b.surfaces.default : 'concrete'; }

  // His own feet, on the low point of each stride of the camera.
  _feet() {
    const e = this.engine, hs = Math.hypot(e.velocity.x, e.velocity.z), feel = e.feel;
    const beat = Math.floor(feel.bobPhase / Math.PI + 0.5), stepped = beat !== this._beat;
    this._beat = beat;
    const air = !e.grounded;
    const hush = this.state.riders.hush;
    const lowpass = hush ? 520 : 0;
    if (this._air && !air && !this.quiet) {
      const hard = this._vy < -12, s = this._step(this.surfaces.floor(e.position));
      if (this._vy < -1.5) {
        this.sfx.play(hard ? 'move.land.hard' : 'move.land', { lowpass });
        this.sfx.play('step.' + s + '.sprint', { lowpass, gain: (hard ? 3 : -2) - (hush ? 10 : 0) });
      }
    } else if (!this._air && air && e.velocity.y > 2.5 && !this.quiet) this.sfx.play('move.jump');
    this._air = air; this._vy = e.velocity.y;
    if (!stepped || air || hs < 0.4 || this.quiet) return;
    const run = hs > 4.4 && !e.crouchActive, set = this._step(this.surfaces.floor(e.position));
    this.sfx.play('step.' + set + (run ? '.sprint' : '.walk'), { lowpass, gain: (e.crouchActive ? -9 : 0) - (hush ? 10 : 0), rate: e.crouchActive ? 0.94 : 1 });
    if ((run && ++this._gear % 2 === 0) || (!run && !e.crouchActive && ++this._gear % 5 === 0)) this.sfx.play('move.gear', { lowpass, gain: (run ? 2 : -3) - (hush ? 10 : 0) });
  }

  _people() {
    const ear = this.sfx.ear;
    for (const n of this.ai.npcs) {
      let k = this._npc.get(n);
      if (!k) this._npc.set(n, k = { x: n.pos.x, z: n.pos.z, went: 0, state: n.state, fall: 0 });
      const was = k.state, dx = n.pos.x - k.x, dz = n.pos.z - k.z, d = Math.hypot(dx, dz), fall = n.fallT || 0, before = k.fall;
      k.state = n.state; k.x = n.pos.x; k.z = n.pos.z; k.fall = fall;
      if (n.gone || this.quiet) continue;
      const far = Math.hypot(n.pos.x - ear.x, n.pos.z - ear.z);
      // the body reaches the floor a moment after the cry, and what he carried after that
      if (before > 0.3 && fall <= 0.3) this._down(n);
      else if (was !== 'unconscious' && n.state === 'unconscious') this._down(n);
      if (n.state === 'dead' || n.state === 'unconscious' || far > NEAR) continue;
      if (d < 1.2) k.went += d;                 // further than that in one frame was not walking
      const speed = n.rig && n.rig.person ? n.rig.person.speed : 1.5, run = speed > 2.4;
      if (k.went > (run ? STEP.run : STEP.walk)) {
        k.went = 0;
        this.sfx.play('step.' + this._step(this.surfaces.floor(n.pos)) + (run ? '.sprint' : '.walk'), { pos: n.pos, gain: n.faction === 'sluice' ? 2 : 0 });
      }
      if (was !== n.state && n.area === this.state.area && (n.faction === 'sluice' || n.armed)) this._mind(n, was);
    }
  }

  _down(n) {
    this.sfx.play('body.fall', { pos: n.pos });
    if (this.surfaces.floor(n.pos) === 'water') this.sfx.play('impact.water', { pos: n.pos, rate: 0.7 });
    if (n.armed) this.sfx.play('body.weapon', { pos: n.pos, delay: 0.16 });
  }

  _mind(n, was) {
    const who = voiceOf(n), at = { pos: n.pos, who };
    if (n.state === 'alert') this.sfx.play('npc.spot', at);
    else if (n.state === 'suspicious' && CALM.includes(was)) this.sfx.play('npc.suspect', at);
    else if (n.state === 'search') this.sfx.play('npc.search', at);
    else if (n.state === 'patrol' && (was === 'search' || was === 'suspicious')) this.sfx.play('npc.calm', at);
  }

  _doors() {
    for (const d of this.entities.doors) {
      const kinds = this.sfx.bank ? this.sfx.bank.doors : { default: 'power' }, kind = 'door.' + (kinds[d.def.id] || kinds.default);
      const pos = d.at;
      let k = this._door.get(d);
      if (!k) this._door.set(d, k = { amt: d.openAmt, moving: false, unlocked: d.unlocked });
      const moving = d.openAmt !== d.target;
      if (!this.quiet) {
        if (d.unlocked && !k.unlocked) this.sfx.play('door.accepted', { pos });
        if (kind === 'door.manual') {
          if (moving && !k.moving) { if (k.amt < 0.05) this.sfx.play('door.manual.handle', { pos }); this.sfx.play('door.manual.slide', { pos, delay: 0.05 }); }
          if (!moving && k.moving && d.openAmt === 0) this.sfx.play('door.manual.latch', { pos });
        } else {
          if (moving && !k.moving) this.sfx.play(kind + '.start', { pos });
          if (moving) this.sfx.loop(d, kind + '.motor', pos);
          if (!moving && k.moving) { this.sfx.stop(d); this.sfx.play(kind + (d.openAmt === 0 ? '.latch' : '.stop'), { pos }); }
        }
      }
      k.amt = d.openAmt; k.moving = moving; k.unlocked = d.unlocked;
    }
    // the great shutters over Gate Three
    const sh = this.world._g3Shutters && this.world._g3Shutters[0];
    if (sh) {
      const y = sh.position.y, moved = this._shutY !== undefined && Math.abs(y - this._shutY) > 1e-4;
      const pos = { x: sh.position.x, y: y, z: sh.position.z };
      if (moved && !this.quiet) { if (!this._shutMoving) this.sfx.play('door.gate.start', { pos }); this.sfx.loop('g3', 'door.gate.motor', pos, 2, 0.85); }
      else if (this._shutMoving && !this.quiet) { this.sfx.stop('g3'); this.sfx.play('door.gate.latch', { pos }); }
      this._shutMoving = moved; this._shutY = y;
    }
  }

  _machines() {
    const off = !!this.state.flags.pumpPowerOff, sw = this.entities.items.find((i) => i.type === 'switch' && i.def.id === 'sw_breaker_b2');
    if (sw && this._off !== undefined && off !== this._off && !this.quiet) this.sfx.play(off ? 'breaker.off' : 'breaker.on', { pos: { x: sw.def.pos[0], y: sw.def.pos[1] + 1.2, z: sw.def.pos[2] } });
    this._off = off;
    if (this.quiet) return;
    // the live water hums from its nearest point
    if (!off && this.state.area === 'pump') {
      const p = this.engine.position;
      this.sfx.loop('water', 'hum.electric', { x: Math.max(50, Math.min(78, p.x)), y: 0.9, z: Math.max(-58, Math.min(-44, p.z)) });
    }
    if (this.state.area === 'pump') for (const x of [56, 70]) this.sfx.loop('pump' + x, 'pump.run', { x, y: 4.6, z: -41.2 }, 0, x === 56 ? 1 : 0.94);
    for (const dev of this.security.devices) {
      if (dev.dead || dev.area !== this.state.area || !this.security._powered(dev)) continue;
      if (dev.kind === 'drone') this.sfx.loop(dev, 'drone.run', dev.pos, 0, dev.state === 'chase' ? 1.18 : 1);
      else if (dev.kind === 'turret' && dev.lockT > 0.02) this.sfx.loop(dev, 'turret.servo', dev.pos);
    }
  }

  update() {
    if (!this.audio.ctx || !this.sfx.bank) return;
    this.sfx.update(this.engine.camera);
    if (!this.isLive()) { if (this.sfx.loops.size) this.sfx.stopAll(); return; }
    this._feet(); this._people(); this._doors(); this._machines();
    this.quiet = false;
  }

  // Someone is hurt. `how` is what did it; the cry and the fall are separate.
  hurt(npc, how, killed, at) {
    const pos = at || { x: npc.pos.x, y: npc.pos.y + 1.2, z: npc.pos.z }, sex = npc.rig && npc.rig.person && npc.rig.person.sex === 'f' ? 'f' : 'm';
    if (how === 'pry_bar') this.sfx.play('pry.flesh', { pos });
    else if (how === 'shock_baton') { this.sfx.play('baton.impact', { pos }); this.sfx.play('baton.discharge', { pos }); }
    else if (how === 'bullet') this.sfx.play('bullet.flesh', { pos });
    this.sfx.play((killed ? 'npc.death.' : 'npc.pain.') + sex, { pos: npc.pos, who: voiceOf(npc), delay: 0.06 });
  }
}

export function voiceOf(n) {
  const f = !!(n.rig && n.rig.person && n.rig.person.sex === 'f');
  return (n.faction === 'sluice' ? 'g' : 'c') + (f ? 'f' : 'm');
}
