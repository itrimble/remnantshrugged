// feel.js — render-time first-person juice: head bob, landing dip, recoil
// punch, damage shake and sprint FOV. Produces pure offsets that
// engine._syncCamera applies on top of the physical camera; it never mutates
// engine.position / yaw / pitch, so window.__rs.state() and the standing-
// still check stay exact.
// seconds from one footfall to the next, creeping to running
const stride = (v) => (v < 2.2 ? 0.66 : Math.max(0.31, 0.5 - (v - 3.4) * 0.075));
const BOB_WALK = 0.028;    // metres of vertical bob while walking
const BOB_RUN = 0.05;      // ... and while running
const BOB_FADE = 0.15;     // m/s below which bob fades to nothing
const SPRINT_FOV = 3.5;    // degrees of extra FOV while sprinting
const SUREFOOT_FOV = 5.5;  // ... while the Surefoot rider is lit
const ADS_ATTEN = 0.3;     // bob + FOV attenuation while aiming

// C1: prefers-reduced-motion — camera shake and bob are scaled down, never
// removed entirely, so playability cues survive but the screen stays calm.
const REDUCED_MQ = typeof window !== 'undefined' && window.matchMedia
  ? window.matchMedia('(prefers-reduced-motion: reduce)') : null;
const reduced = () => !!(REDUCED_MQ && REDUCED_MQ.matches);

export class Feel {
  constructor() { this.reset(); }

  reset() {
    this.punchPitch = 0; this.punchRoll = 0; this.shake = 0;
    this.landDip = 0; this.bobPhase = 0; this.bobAmt = 0;
    this.fovOffset = 0;
    this.offsets = { posY: 0, posX: 0, pitch: 0, roll: 0, fovOffset: 0 };
  }

  // Gun / melee punch: pitch kick up, random roll, camera shake.
  kick(pitch = 0.02, shake = 0.35, roll = 0.006) {
    this.punchPitch = Math.min(0.09, this.punchPitch + pitch);
    this.punchRoll += (Math.random() - 0.5) * 2 * roll;
    this.shake = Math.min(1, this.shake + (reduced() ? shake * 0.25 : shake));
  }

  // Landing dip scaled by impact speed (downward m/s, positive).
  land(impactSpeed = 0) {
    const s = Math.max(0, impactSpeed);
    if (s < 1.5) return; // micro landings get no dip, shake or kick
    this.landDip = Math.min(0.34, s * 0.016);
    this.shake = Math.min(1, this.shake + Math.min(0.6, s * 0.03));
    this.kick(0.004 + s * 0.002, Math.min(0.5, s * 0.02), 0.002 + s * 0.0008);
  }

  // Directional damage: shakes the camera and returns a screen-relative
  // angle (0 = straight ahead, +pi/2 = right) for the directional hit cue.
  damage(amount, fromPos, playerPos, playerYaw) {
    this.shake = Math.min(1, this.shake + 0.3 + Math.min(0.5, amount * 0.012));
    this.punchRoll += (Math.random() - 0.5) * 0.05;
    if (!fromPos || !playerPos) return null;
    const dx = fromPos.x - playerPos.x, dz = fromPos.z - playerPos.z;
    if (dx * dx + dz * dz < 0.0025) return null; // self-damage: no direction
    const worldAng = Math.atan2(dx, dz);
    let rel = (playerYaw + Math.PI) - worldAng; // +pi/2 = screen right
    while (rel > Math.PI) rel -= Math.PI * 2;
    while (rel < -Math.PI) rel += Math.PI * 2;
    return rel;
  }

  update(dt, engine, state, aiming) {
    const live = engine.active && !engine.paused;
    const v = engine.velocity;
    const hs = Math.hypot(v.x, v.z);
    // bob fades to zero when slow, airborne, paused or modalled
    const want = live && engine.grounded && hs >= BOB_FADE ? 1 : 0;
    const target = want * (aiming ? ADS_ATTEN : 1) * Math.min(1, hs / 3.2);
    this.bobAmt += (target - this.bobAmt) * Math.min(1, dt * 8);
    if (this.bobAmt > 0.001) this.bobPhase += dt * Math.PI / stride(hs);
    const dk = Math.max(0, 1 - dt * 9);
    this.punchPitch *= dk;
    this.punchRoll *= dk;
    this.shake *= Math.max(0, 1 - dt * 6);
    this.landDip *= Math.max(0, 1 - dt * 5);
    // sprint + Surefoot FOV, suppressed while ADS or idle
    const sprinting = live && hs > 3.4;
    const sure = !!(state && state.riders && state.riders.surefoot && state.charge > 0);
    const fovT = live && !aiming ? (sprinting ? SPRINT_FOV + (sure ? SUREFOOT_FOV : 0) : 0) : 0;
    this.fovOffset += (fovT - this.fovOffset) * Math.min(1, dt * 6);
    const o = this.offsets;
    const run = hs > 3.4 ? 1 : 0.62;
    const amp = (BOB_WALK + (BOB_RUN - BOB_WALK) * Math.min(1, hs / 4.5)) * this.bobAmt * run * (reduced() ? 0.35 : 1);
    const s = this.shake;
    const red = reduced() ? 0 : 1;
    const jx = s > 0.002 ? (Math.random() - 0.5) * 0.045 * s * red : 0;
    const jy = s > 0.002 ? (Math.random() - 0.5) * 0.045 * s * red : 0;
    const jr = s > 0.002 ? (Math.random() - 0.5) * 0.014 * s * red : 0;
    o.posY = -Math.abs(Math.sin(this.bobPhase)) * amp - this.landDip + jy;
    o.posX = Math.sin(this.bobPhase * 0.5) * amp * 0.55 + jx;
    o.pitch = Math.sin(this.bobPhase) * 0.0016 * this.bobAmt + this.punchPitch + jr * 0.5;
    o.roll = Math.sin(this.bobPhase * 0.5) * 0.0022 * this.bobAmt + this.punchRoll + jr;
    o.fovOffset = this.fovOffset;
    return o;
  }
}