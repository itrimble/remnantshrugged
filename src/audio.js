// audio.js — M5: every sound is synthesised live with Web Audio (no assets, no
// network; context unlocked lazily, every call try/caught). Signal chain:
//   voices -> air (global lowpass dip) -> compressor -> master gain -> out
import { headUnder } from './water.js';
import { hallVoices } from './opening/hall_sound.js';
import { FieldAmbience } from './ambience.js';
const BED_MIX = {
  mudflat: { outdoor: 1.0, music: 0.6 },
  causeway: { outdoor: 0.9, music: 0.6 },
  pump: { outdoor: 0.12, pump: 1.0, music: 0.5 },
  camp: { outdoor: 0.08, camp: 1.0, music: 0.55 },
  gate: { outdoor: 0.05, gate: 1.0, music: 0.65 },
};

const MUSIC_ROOTS = {
  mudflat: 110, causeway: 123.47, pump: 116.54, camp: 98, gate: 110,
};
// Open-fifth pad multipliers so the pad glides with each area's root in tune.
const PAD_RATIOS = [[1, -5], [1, 6], [2, -4], [2.9966, 5], [1.4983, -6]];

export class AudioManager {
  constructor() {
    this.volume = 0.7;
    this.breath = 100;
    this.ctx = null;
    this.master = null;
    this._failed = false;
    this._alertAt = 0;
    this.beds = null;
    this._buzz = null;
    this._camp = null;
    this._pulseOsc = null; this._padOscs = null; this._musicRoot = 110;
    this._pendingReady = false;
  }

  _ok() {
    return !!(this.ctx && this.master && !this._failed && this.volume > 0 && this.ctx.state === 'running');
  }

  unlock() {
    if (this._failed) return;
    try {
      if (this.ctx) {
        if (this.ctx.state !== 'running') this.ctx.resume().catch(() => {});
        return;
      }
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) { this._failed = true; return; }
      this.ctx = new AC();
      this.comp = this.ctx.createDynamicsCompressor();
      this.master = this.ctx.createGain();
      this.master.gain.value = this.volume;
      this.comp.connect(this.master);
      this.master.connect(this.ctx.destination);
      this.air = this.ctx.createBiquadFilter();
      this.air.type = 'lowpass';
      this.air.frequency.value = 16000;
      this.comp.threshold.value = -14; this.comp.knee.value = 18; this.comp.ratio.value = 4; this.comp.attack.value = 0.008; this.comp.release.value = 0.18;
      this.ambBus = this.ctx.createGain(); this.ambBus.connect(this.air);
      this.musicBus = this.ctx.createGain(); this.musicBus.connect(this.air);
      this.sfxBus = this.ctx.createGain(); this.sfxBus.connect(this.comp);
      this.air.connect(this.comp);   // beds and music ride the gentle compressor to master
      this.white = this._noiseBuffer(false);
      this.pink = this._noiseBuffer(true);
      this.beds = {
        outdoor: this._bedOutdoor(),
        pump: this._bedPump(),
        camp: this._bedCamp(),
        gate: this._bedGate(),
        music: this._bedMusic(),
      };
      this.fieldAmb = new FieldAmbience(this);
      this.ctx.resume().catch(() => {});
    } catch (e) {
      this._failed = true;
      this.ctx = null;
      this.master = null;
      this.beds = null;
      this._pulseOsc = null; this._padOscs = null;
    }
  }

  // UI/dialogue one-shots route through here: when the context is not running
  // yet (the unlocking gesture is still resuming), the sound waits for the
  // resume instead of being dropped. At most one pending callback is kept, so
  // a headless run never accumulates a backlog of stale sounds.
  _whenReady(fn) {
    if (this._failed || !this.ctx) return;
    if (this.ctx.state === 'running') {
      try { fn(); } catch (e) { /* ignore */ }
      return;
    }
    if (this._pendingReady) return;
    this._pendingReady = true;
    try {
      const p = this.ctx.resume();
      if (p && p.then) {
        p.then(() => {
          this._pendingReady = false;
          try { if (this.ctx && this.ctx.state === 'running') fn(); } catch (e) { /* ignore */ }
        }).catch(() => { this._pendingReady = false; });
      } else {
        this._pendingReady = false;
      }
    } catch (e) { this._pendingReady = false; }
  }

  setVolume(v) {
    this.volume = Math.min(1, Math.max(0, v));
    if (this.master && this.ctx) {
      try { this.master.gain.setTargetAtTime(this.volume, this.ctx.currentTime, 0.05); } catch (e) { /* ignore */ }
    }
  }

  _noiseBuffer(pinkish) {
    const n = Math.floor(this.ctx.sampleRate * 2);
    const buf = this.ctx.createBuffer(1, n, this.ctx.sampleRate);
    const d = buf.getChannelData(0);
    let last = 0;
    for (let i = 0; i < n; i++) {
      const w = Math.random() * 2 - 1;
      if (pinkish) { last = last * 0.965 + w * 0.035; d[i] = last * 3.2; }
      else d[i] = w;
    }
    return buf;
  }

  _loop(buf) {
    const s = this.ctx.createBufferSource();
    s.buffer = buf;
    s.loop = true;
    s.start();
    return s;
  }

  // ---------- ambient beds ----------
  _bedOutdoor() {
    const g = this.ctx.createGain();
    g.gain.value = 0;
    g.connect(this.ambBus);
    // harbour wind/swell: looping noise through an LFO-modulated bandpass
    const wind = this._loop(this.white);
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass'; bp.frequency.value = 420; bp.Q.value = 0.85;
    const lfo = this.ctx.createOscillator();
    lfo.frequency.value = 0.06;
    const lfoAmt = this.ctx.createGain();
    lfoAmt.gain.value = 190;
    lfo.connect(lfoAmt); lfoAmt.connect(bp.frequency);
    const wg = this.ctx.createGain(); wg.gain.value = 0.18;
    wind.connect(bp); bp.connect(wg); wg.connect(g);
    lfo.start();
    // rain patter: highpassed pink noise
    const rain = this._loop(this.pink);
    const hp = this.ctx.createBiquadFilter();
    hp.type = 'highpass'; hp.frequency.value = 2200;
    const rl = this.ctx.createBiquadFilter();
    rl.type = 'lowpass'; rl.frequency.value = 7500;
    const rg = this.ctx.createGain(); rg.gain.value = 0.09;
    rain.connect(hp); hp.connect(rl); rl.connect(rg); rg.connect(g);
    // faint low harbour drone: 55 + 82.4 Hz
    const dg = this.ctx.createGain(); dg.gain.value = 0.12; dg.connect(g);
    for (const f of [55, 82.41]) {
      const o = this.ctx.createOscillator();
      o.type = 'sine'; o.frequency.value = f;
      const og = this.ctx.createGain(); og.gain.value = f === 55 ? 0.34 : 0.2;
      o.connect(og); og.connect(dg);
      o.start();
    }
    return g;
  }

  _bedPump() {
    const g = this.ctx.createGain();
    g.gain.value = 0;
    g.connect(this.ambBus);
    // resonant cold pump hum: 62 + 124 Hz through a resonant lowpass
    const lp = this.ctx.createBiquadFilter();
    lp.type = 'lowpass'; lp.frequency.value = 260; lp.Q.value = 2.2;
    const hg = this.ctx.createGain(); hg.gain.value = 0.16;
    this._motor = hg;
    lp.connect(hg); hg.connect(g);
    for (const f of [62, 124]) {
      const o = this.ctx.createOscillator();
      o.type = 'triangle'; o.frequency.value = f;
      const og = this.ctx.createGain(); og.gain.value = f === 62 ? 0.55 : 0.24;
      o.connect(og); og.connect(lp);
      o.start();
    }
    // electrical buzz layer — fades to nothing when Breaker B-2 is thrown
    const bo = this.ctx.createOscillator();
    bo.type = 'sawtooth'; bo.frequency.value = 240;
    const bh = this.ctx.createBiquadFilter();
    bh.type = 'bandpass'; bh.frequency.value = 900; bh.Q.value = 2;
    this._buzz = this.ctx.createGain();
    this._buzz.gain.value = 0.035;
    bo.connect(bh); bh.connect(this._buzz); this._buzz.connect(g);
    bo.start();
    return g;
  }

  _bedCamp() {
    const g = this.ctx.createGain();
    g.gain.value = 0;
    g.connect(this.ambBus);
    // hushed turbine-hall air
    const air = this._loop(this.pink);
    const lp = this.ctx.createBiquadFilter();
    lp.type = 'lowpass'; lp.frequency.value = 380;
    const ag = this.ctx.createGain(); ag.gain.value = 0.10;
    air.connect(lp); lp.connect(ag); ag.connect(g);
    // The voices fall silent when the people leave the handles.
    this._camp = this.ctx.createGain();
    this._camp.gain.value = 0.14;
    // low hydraulic throb, 0.45 Hz sine-modulated; stops with the drone
    const th = this.ctx.createOscillator(); th.type = 'sine'; th.frequency.value = 52;
    const tg = this.ctx.createGain(); tg.gain.value = 0.6;
    this._throb = this.ctx.createGain(); this._throb.gain.value = 0.08;
    const tl = this.ctx.createOscillator(); tl.frequency.value = 0.45;
    const ta = this.ctx.createGain(); ta.gain.value = 0.05;
    tl.connect(ta); ta.connect(tg.gain); th.connect(tg); tg.connect(this._throb); this._throb.connect(g); th.start(); tl.start();
    this._camp.connect(g);
    this._voices = hallVoices(this.ctx,this._camp);
    return g;
  }

  _bedGate() {
    const g = this.ctx.createGain();
    g.gain.value = 0;
    g.connect(this.ambBus);
    // deep vaulted chamber hum
    const hg = this.ctx.createGain(); hg.gain.value = 0.16; hg.connect(g);
    for (const f of [49, 98]) {
      const o = this.ctx.createOscillator();
      o.type = 'sine'; o.frequency.value = f;
      const og = this.ctx.createGain(); og.gain.value = f === 49 ? 0.3 : 0.15;
      o.connect(og); og.connect(hg);
      o.start();
    }
    return g;
  }

  // Dark synth bed: a detuned saw pad through a slowly sweeping lowpass plus
  // a pulsing minor-key triangle bass (square-wave gain LFO). Sits in the
  // audible 110-1800 Hz range so small speakers carry the nocturnal mood.
  _bedMusic() {
    const g = this.ctx.createGain();
    g.gain.value = 0;
    g.connect(this.musicBus);
    const lp = this.ctx.createBiquadFilter();
    lp.type = 'lowpass'; lp.frequency.value = 380; lp.Q.value = 1.2;
    const sweep = this.ctx.createOscillator();
    sweep.frequency.value = 0.045;
    const sweepAmt = this.ctx.createGain();
    sweepAmt.gain.value = 180;
    sweep.connect(sweepAmt); sweepAmt.connect(lp.frequency);
    sweep.start();
    const pg = this.ctx.createGain(); pg.gain.value = 0.075;
    lp.connect(pg); pg.connect(g);
    this._padOscs = [];
    for (const [mult, d] of PAD_RATIOS) {
      const o = this.ctx.createOscillator();
      o.type = 'sawtooth'; o.frequency.value = 110 * mult; o.detune.value = d;
      o.connect(lp);
      o.start();
      this._padOscs.push({ o, mult });
    }
    this._musicRoot = 110;
    // pulsing bass: triangle root, lowpassed, gated by a 1.15 Hz square LFO
    const bo = this.ctx.createOscillator();
    bo.type = 'triangle'; bo.frequency.value = 110;
    const bf = this.ctx.createBiquadFilter();
    bf.type = 'lowpass'; bf.frequency.value = 760;
    const bg = this.ctx.createGain();
    bg.gain.value = 0.035;
    const pulse = this.ctx.createOscillator();
    pulse.type = 'sine';
    pulse.frequency.value = 0.85;
    const pulseAmt = this.ctx.createGain();
    pulseAmt.gain.value = 0.025;
    pulse.connect(pulseAmt); pulseAmt.connect(bg.gain);
    pulse.start();
    bo.connect(bf); bf.connect(bg); bg.connect(g);
    bo.start(); this._pulseOsc = bo;
    return g;
  }

  // ---------- one-shot engine ----------
  _tone(freq, dur, type, vol, glideTo, delay, lpFreq) {
    if (!this._ok()) return;
    try {
      const t = this.ctx.currentTime + (delay || 0);
      const o = this.ctx.createOscillator();
      o.type = type;
      o.frequency.setValueAtTime(freq, t);
      if (glideTo) o.frequency.exponentialRampToValueAtTime(Math.max(20, glideTo), t + dur);
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(Math.max(0.0002, vol), t + Math.min(0.02, dur * 0.25));
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      if (lpFreq) { const f = this.ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = lpFreq; o.connect(f); f.connect(g); }
      else o.connect(g); g.connect(this.sfxBus);
      o.start(t); o.stop(t + dur + 0.06);
    } catch (e) { /* ignore */ }
  }

  _noise(dur, type, freq, vol, q, delay, rate) {
    if (!this._ok()) return;
    try {
      const t = this.ctx.currentTime + (delay || 0);
      const s = this.ctx.createBufferSource();
      s.buffer = this.white;
      s.loop = true;
      const f = this.ctx.createBiquadFilter();
      f.type = type;
      f.frequency.value = freq;
      if (q) f.Q.value = q;
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(Math.max(0.0002, vol), t + 0.012);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      s.connect(f); f.connect(g); g.connect(this.sfxBus);
      if (rate) s.playbackRate.value = rate;
      s.start(t, Math.random() * 1.4);
      s.stop(t + dur + 0.06);
    } catch (e) { /* ignore */ }
  }

  // ---------- per-frame ambience ----------
  update(dt, area, state, engine, ui) {
    if (!this._ok() || !this.beds) return;
    try {
      const t = this.ctx.currentTime;
      let ambDuck = 1, musDuck = 1;
      if (ui) {
        const fin = !!(ui.opts.dialogue && ui.opts.dialogue.active && ui.opts.dialogue.active.conv.final);
        if (ui.modal === 'dlg') { ambDuck = fin ? 0.25 : 0.38; musDuck = 0.32; }
        else if (ui.modal === 'ending') { ambDuck = 0.10; musDuck = 0.08; }
        else if (ui.menu === 'title' || ui.modal || (engine && engine.paused)) { ambDuck = 0.45; musDuck = 0.42; }
        if (state && state.story && state.story.defied === 'yes') musDuck = Math.min(musDuck, 0.22);
      }
      this.ambBus.gain.setTargetAtTime(ambDuck, t, 0.4);
      this.musicBus.gain.setTargetAtTime(musDuck, t, 0.4);
      const mix = BED_MIX[area] || BED_MIX.mudflat;
      if (!this._bedNames) this._bedNames = Object.keys(this.beds);
      for (const name of this._bedNames) {
        this.beds[name].gain.setTargetAtTime(mix[name] || 0, t, 0.5);
      }
      if (this.fieldAmb) this.fieldAmb.update(area, state);
      if (this._buzz) this._buzz.gain.setTargetAtTime((state && state.flags.pumpPowerOff) || this.sfx.has('hum.electric') ? 0.0001 : 0.035, t, 0.4);
      const dark = !!(state && (state.flags.campViolence || state.flags.campScattered));
      if (this._camp) this._camp.gain.setTargetAtTime(dark ? 0 : 0.14, t, 0.45);
      // Isolating the gallery preserves the motor. Pulling B-2 cuts both.
      if (this._motor) this._motor.gain.setTargetAtTime(state?.story?.b2==='cut' ? 0 : .16, t, .23);
      if (this._throb) this._throb.gain.setTargetAtTime(dark ? 0.0001 : 0.08, t, 0.8);
      const root = MUSIC_ROOTS[area];
      if (root && root !== this._musicRoot) {
        this._musicRoot = root;
        if (this._pulseOsc) this._pulseOsc.frequency.setTargetAtTime(root, t, 1.5);
        for (let pi = 0; pi < this._padOscs.length; pi++) this._padOscs[pi].o.frequency.setTargetAtTime(root * this._padOscs[pi].mult, t, 1.5);
      }
      const under = !!(engine && engine.world && headUnder(engine.world, area, engine.position, engine.camera.position.y));
      this.air.frequency.setTargetAtTime(under || this.breath < 40 ? 520 : 16000, t, 0.3);
      if (area === 'gate' && Math.random() < dt * 0.5) this._noise(0.05, 'highpass', 2200 + Math.random() * 1400, 0.045 * ambDuck); // arc crackle
    } catch (e) { /* ignore */ }
  }

  // ---------- one-shot SFX ----------
  // Gesture one-shots route through _whenReady so the waking click still sounds.

  step(wading, running, quiet) {
    const v = quiet ? 0.025 : (wading ? 0.18 : (running ? 0.12 : 0.09));
    this._noise(wading ? 0.14 : 0.05, wading && !quiet ? 'bandpass' : 'lowpass', quiet ? 310 : wading ? 1100 : (running ? 850 : 620), v, wading ? 0.8 : 0.5, 0, 0.88 + Math.random() * 0.24);
    if (wading && !quiet) this._noise(0.18, 'highpass', 2400, 0.07);
  }

  land(hard) { if (hard) { this._tone(64, 0.22, 'sine', 0.5, 40); this._noise(0.12, 'lowpass', 500, 0.25); } else this._noise(0.06, 'lowpass', 420, 0.1); }

  uiMove() { this._whenReady(() => { this._tone(540, 0.05, 'triangle', 0.065); }); }
  // S4: a soft page-turn for epilogue paragraph advances
  endStep() { this._whenReady(() => { this._tone(659.25, 0.1, 'sine', 0.038); this._tone(987.77, 0.14, 'sine', 0.024, 0, 0.06); }); }
  uiConfirm() { this._whenReady(() => { this._tone(523, 0.07, 'triangle', 0.085); this._tone(784, 0.09, 'triangle', 0.07, 0, 0.06); }); }
  uiBack() { this._whenReady(() => { this._tone(392, 0.09, 'triangle', 0.07, 262); }); }
  uiError() { this._whenReady(() => { this._tone(110, 0.2, 'sawtooth', 0.085, 82); }); }
  dryFire() { this._whenReady(() => { this._noise(0.03, 'highpass', 3200, 0.09); this._tone(1900, 0.025, 'square', 0.045, 1300, 0.02); }); }

  impact(dist) {
    const d = Math.min(0.08, (dist || 0) * 0.002 + 0.015), a = Math.max(0.2, 1 - (dist || 0) / 55);
    this._noise(0.055, 'bandpass', 1100 + Math.random() * 500, 0.16 * a, 1.2, d);
    this._tone(160 + Math.random() * 40, 0.055, 'triangle', 0.14 * a, 70, d);
    this._tone(2100 + Math.random() * 700, 0.07, 'sine', 0.05 * a, 950 + Math.random() * 350, d + 0.006);
  }

  // ---------- security devices ----------
  secAlarm(kind) {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    if (this._secAlarmAt !== undefined && now - this._secAlarmAt < 0.9) return;
    this._secAlarmAt = now;
    this._whenReady(() => {
      if (kind === 'tripwire') {
        this._noise(0.05, 'highpass', 2600, 0.12);
        this._tone(1240, 0.16, 'square', 0.09, 1650);
        this._tone(980, 0.2, 'square', 0.08, 720, 0.18);
      } else if (kind === 'drone') {
        this._tone(420, 0.22, 'sawtooth', 0.08, 980);
        this._tone(1400, 0.1, 'square', 0.06, 900, 0.24);
      } else {
        this._tone(1560, 0.09, 'square', 0.085);
        this._tone(1170, 0.09, 'square', 0.085, 0, 0.11);
        this._tone(1560, 0.09, 'square', 0.085, 0, 0.22);
      }
    });
  }

  // discrete lock-on pings as the turret's lockT crosses its thresholds
  secLock(dev) {
    if (!this.ctx || !dev) return;
    const stages = [0.15, 0.38, 0.6];
    let s = dev._lockStage || 0;
    if (dev.lockT < stages[0]) { dev._lockStage = 0; s = 0; }
    while (s < 3 && dev.lockT >= stages[s]) {
      dev._lockStage = s + 1;
      const st = s;
      this._whenReady(() => { this._tone(700 + st * 260, 0.05, 'triangle', 0.06); });
      s++;
    }
  }

  secShot(kind) {
    this._whenReady(() => {
      if (kind === 'drone') {
        this._noise(0.05, 'highpass', 3000, 0.1);
        this._tone(1800, 0.12, 'square', 0.07, 300);
      } else {
        this._noise(0.07, 'bandpass', 900, 0.14, 2);
        this._tone(120, 0.09, 'sawtooth', 0.12, 60);
      }
    });
  }

  secPower(kind) {
    this._whenReady(() => {
      if (kind === 'down') {
        this._tone(620, 0.3, 'sawtooth', 0.07, 90);
        this._noise(0.04, 'lowpass', 700, 0.09, 0, 0.26);
      } else if (kind === 'stun') {
        this._noise(0.12, 'highpass', 2400, 0.09);
        this._tone(220, 0.1, 'square', 0.05, 140);
      } else if (kind === 'friendly') {
        this._tone(523, 0.09, 'sine', 0.07);
        this._tone(659, 0.09, 'sine', 0.07, 0, 0.08);
        this._tone(784, 0.14, 'sine', 0.07, 0, 0.16);
      } else {
        this._noise(0.03, 'highpass', 2000, 0.08);
        this._tone(320, 0.04, 'square', 0.05);
      }
    });
  }

  secAmbientTick(kind, dist) {
    if (!this._ok() || dist > 14) return;
    const a = Math.max(0, 1 - dist / 14);
    this._whenReady(() => {
      if (kind === 'tripwire') this._tone(196, 0.12, 'sine', 0.03 * a);
      else if (kind === 'drone') {
        this._noise(0.04, 'lowpass', 500, 0.05 * a);
        this._tone(90, 0.05, 'sine', 0.05 * a);
      } else this._noise(0.02, 'bandpass', 1400, 0.035 * a, 4);
    });
  }

  pickup(kind) {
    this._whenReady(() => {
      if (kind === 'skill_chit') { this._tone(988, 0.07, 'triangle', 0.08); this._tone(1319, 0.1, 'triangle', 0.065, 0, 0.06); }
      else if (kind === 'gate_pass' || kind === 'sluice_keycard') { this._tone(880, 0.08, 'sine', 0.08); this._tone(1175, 0.12, 'sine', 0.065, 0, 0.07); }
      else this._tone(660, 0.06, 'triangle', 0.07);
    });
  }

  door(opening) {
    this._whenReady(() => {
      if (opening) { this._tone(160, 0.5, 'sawtooth', 0.07, 300); this._noise(0.5, 'bandpass', 700, 0.045, 1.5); }
      else { this._tone(300, 0.5, 'sawtooth', 0.07, 150); this._noise(0.5, 'bandpass', 600, 0.045, 1.5); }
    });
  }

  locked() { this._whenReady(() => { this._tone(150, 0.07, 'square', 0.065); this._tone(120, 0.09, 'square', 0.065, 0, 0.09); }); }
  // doorUnlock, NOT unlock: the AudioContext initializer owns the unlock() name.
  doorUnlock() { this._whenReady(() => { this._noise(0.04, 'highpass', 2500, 0.075); this._tone(660, 0.09, 'sine', 0.07, 990); }); }
  switchFlip() { this._whenReady(() => { this._noise(0.03, 'highpass', 1800, 0.085); this._tone(220, 0.05, 'square', 0.055); }); }

  tool(id) {
    switch (id) {
      case 'rivet_pistol': this._noise(0.07, 'highpass', 1600, 0.15); this._tone(170, 0.06, 'square', 0.1, 90); break;
      case 'line_rifle': this._noise(0.1, 'highpass', 1200, 0.19); this._tone(120, 0.09, 'sawtooth', 0.12, 60); break;
      case 'survey_rifle': this._noise(0.14, 'lowpass', 900, 0.24); this._tone(90, 0.13, 'sawtooth', 0.15, 45); break;
      case 'flare_mortar': this._tone(70, 0.25, 'sine', 0.3, 45); this._noise(0.2, 'bandpass', 500, 0.1, 1); break;
      case 'pry_bar': this._tone(340, 0.08, 'triangle', 0.11, 240); this._noise(0.05, 'bandpass', 1800, 0.065, 3); break;
      case 'shock_baton': this._tone(90, 0.16, 'sawtooth', 0.1, 480); this._noise(0.12, 'highpass', 3000, 0.065); break;
      default: this._noise(0.04, 'lowpass', 700, 0.065);
    }
  }

  reload() { this._noise(0.03, 'highpass', 2200, 0.075); this._noise(0.03, 'highpass', 1600, 0.06, 0, 0.09); }
  explosion() { this._noise(0.5, 'lowpass', 420, 0.35); this._tone(58, 0.45, 'sine', 0.35, 34); }

  canister(kind) {
    if (kind === 'foam') this._noise(0.3, 'lowpass', 900, 0.1);
    else if (kind === 'smoke') this._noise(0.4, 'bandpass', 1400, 0.075, 0.7);
    else { this._tone(1200, 0.2, 'square', 0.065, 300); this._noise(0.2, 'highpass', 3000, 0.05); }
  }

  reloadDone() { this._noise(0.022, 'highpass', 2800, 0.06); this._tone(1100, 0.03, 'triangle', 0.045, 1450, 0.015); }

  throwWhoosh() { this._noise(0.11, 'bandpass', 650, 0.065, 1.1); this._tone(260, 0.09, 'triangle', 0.03, 130); }

  hit(lethal) {
    if (lethal) { this._noise(0.09, 'bandpass', 850, 0.15, 1.2); this._tone(95, 0.1, 'sine', 0.15, 55); }
    else this._tone(140, 0.08, 'sine', 0.11, 90);
  }

  damage(shock) {
    if (shock) { this._tone(120, 0.25, 'sawtooth', 0.13, 480); this._noise(0.2, 'highpass', 2600, 0.08); }
    else { this._tone(80, 0.14, 'sine', 0.17, 50); this._noise(0.08, 'lowpass', 400, 0.1); }
  }

  alert(kind) {
    const now = performance.now();
    if (now - this._alertAt < 1200) return;
    this._alertAt = now;
    if (kind === 'radio') this._noise(0.12, 'bandpass', 1800, 0.065, 2);
    else { this._tone(660, 0.08, 'square', 0.06); this._tone(880, 0.1, 'square', 0.055, 0, 0.09); }
  }

  rider(on) { this._whenReady(() => { if (on) this._tone(520, 0.16, 'triangle', 0.08, 1040); else this._tone(760, 0.16, 'triangle', 0.065, 320); }); }

  hack() { this._whenReady(() => { this._tone(880, 0.05, 'square', 0.055); this._tone(1175, 0.05, 'square', 0.055, 0, 0.06); this._tone(1568, 0.08, 'square', 0.055, 0, 0.12); }); }

  // ---------- dialogue cues ----------
  // dlgOpen when a conversation opens, dlgMove on selection changes (mouse
  // hover, keyboard, pad), dlgSelect on commit, voiceBlip when a character
  // speaks, consequence stingers when a choice locks in a major outcome.
  dlgOpen() { this._whenReady(() => { this._tone(392, 0.09, 'sine', 0.07); this._tone(587.33, 0.12, 'sine', 0.06, 0, 0.07); }); }
  dlgMove() { this._whenReady(() => { this._tone(987.77, 0.028, 'sine', 0.03); }); }
  dlgSelect() { this._whenReady(() => { this._tone(523.25, 0.06, 'triangle', 0.075); this._tone(783.99, 0.08, 'triangle', 0.06, 0, 0.05); }); }

  voiceBlip(archetype) {
    this._whenReady(() => {
      const base = { operative: 659.25, officer: 440, guard: 329.63, engineer: 739.99, ascetic: 392, pilgrim: 493.88 }[archetype] || 523.25;
      this._tone(base, 0.05, 'triangle', 0.03, 0, 0, 1400);
      this._tone(base * 2, 0.06, 'sine', 0.012, 0, 0.02);
    });
  }

  lineRing() { this._whenReady(() => { this._tone(1244.5, 0.05, 'sine', 0.05); this._tone(932.33, 0.06, 'sine', 0.04, 0, 0.09); }); }
  tallySpeak() { this._whenReady(() => { this._tone(1760, 0.08, 'triangle', 0.035); this._tone(1174.66, 0.14, 'triangle', 0.028, 0, 0.08); }); }
  tapeClick() { this._whenReady(() => { this._noise(0.02, 'highpass', 2600, 0.05); this._noise(0.09, 'bandpass', 1400, 0.02, 1, 0.03); }); }
  ridersOff() { this._whenReady(() => { this._tone(320, 0.5, 'sawtooth', 0.05, 60); this._noise(0.3, 'lowpass', 500, 0.03, 0, 0.1); }); }
  workOrderTick() { this._whenReady(() => { this._noise(0.015, 'bandpass', 900, 0.03, 3); this._tone(180, 0.03, 'sine', 0.02); }); }
  areaChime() { this._whenReady(() => { this._tone(196, 0.9, 'sine', 0.04); this._tone(293.66, 1.1, 'sine', 0.025, 0, 0.12); }); }

  consequence(kind) {
    this._whenReady(() => {
      if (kind === 'ally') {
        this._tone(261.63, 0.7, 'sine', 0.06);
        this._tone(329.63, 0.7, 'sine', 0.05, 0, 0.04);
        this._tone(392, 0.8, 'sine', 0.045, 0, 0.08);
      } else if (kind === 'hostile') {
        this._tone(233.08, 0.55, 'sawtooth', 0.05, 220);
        this._tone(116.54, 0.6, 'sawtooth', 0.05, 110);
        this._noise(0.3, 'lowpass', 300, 0.05);
      } else {
        this._tone(293.66, 0.5, 'triangle', 0.055);
        this._tone(440, 0.55, 'triangle', 0.05, 0, 0.05);
      }
    });
  }

  // S1: one 2-3 s chord per script ending id; open band shimmers like a
  // broadcast, keep swells on an open fifth, the rest resolve or fade.
  ending(id) {
    this._whenReady(() => {
      const chords = {
        file: [[220, 0.16], [277.18, 0.13], [329.63, 0.11], [440, 0.07]],
        terms: [[196, 0.14], [246.94, 0.11], [293.66, 0.09]],
        keep: [[146.83, 0.18], [220, 0.14], [293.66, 0.1]],
        arrears: [[174.61, 0.14], [220, 0.12], [261.63, 0.1]],
        open: [[174.61, 0.14], [220, 0.12], [261.63, 0.1], [329.63, 0.09]],
        adjust: [[220, 0.15], [277.18, 0.12], [329.63, 0.1]],
        walk: [[146.83, 0.16], [220, 0.1]],
      };
      const dur = id === 'keep' ? 3.0 : 2.6;
      for (const pair of chords[id] || chords.file) {
        this._tone(pair[0], dur, 'sine', pair[1]);
        this._tone(pair[0] * 1.003, dur, 'sine', pair[1] * 0.6);
      }
      if (id === 'open') this._noise(dur * 0.8, 'bandpass', 2600, 0.015, 3);
    });
  }
}
