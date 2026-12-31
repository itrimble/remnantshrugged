// sfx.js — plays the recorded sound library. Game code asks for an event by
// name; sounds/bank.json says which clips that is, how loud, how far it carries
// and which mix it belongs to. Nothing here is heard by the guards: what they
// notice is ai.emitNoise, which never asks this file anything.
const BASE = new URL('../sounds/', import.meta.url).href;
const db = (v) => 10 ** (v / 20);
const KEEP = 96;                  // decoded clips kept in memory beyond the ones needed at once
const FIRST = ['steps', 'weapons', 'impacts', 'body', 'ui', 'doors'];   // ready before they are wanted

export class Sfx {
  constructor(audio) {
    this.audio = audio;
    this.bank = null;
    this.log = [];                // what really started, newest last (for the tests and the sound list)
    this.loops = new Map();
    this.buses = {};
    this.missing = new Set();
    this.occluded = null;         // (from, to) => is something solid between them
    this.voices = null;           // recorded voices, for pain and guard lines
    this._clips = new Map();
    this._last = new Map();       // event -> latest immediate hit, clip and any scheduled hits
    this._live = new Map();       // event -> how many are sounding
    this._seed = 0x5f3759df;      // its own dice, so sound never changes what the game rolls
    this.ear = { x: 0, y: 0, z: 0 };
    this.ready = fetch(BASE + 'bank.json').then((r) => (r.ok ? r.json() : null)).catch(() => null)
      .then((b) => { this.bank = b; if (b && audio.ctx) this.warm(); return b; });
  }

  _rnd() { this._seed = (Math.imul(this._seed, 1664525) + 1013904223) >>> 0; return this._seed / 4294967296; }

  _bus(cat) {
    let g = this.buses[cat];
    if (!g) {
      g = this.buses[cat] = this.audio.ctx.createGain();
      g.gain.value = db(this.bank.buses[cat] ?? -6);
      g.connect(this.audio.sfxBus);
    }
    return g;
  }

  setBus(cat, decibels) { this.bank.buses[cat] = decibels; if (this.audio.ctx) this._bus(cat).gain.value = db(decibels); }

  // Fetch and decode what has to answer at once: the first shot must be heard.
  warm() {
    if (this._warmed || !this.bank || !this.audio.ctx) return;
    this._warmed = true;
    for (const e of Object.values(this.bank.events)) if (FIRST.includes(e.cat)) for (const c of e.clips) this._clip(c, true);
  }

  _clip(file, stay = false) {
    let c = this._clips.get(file);
    if (!c) {
      c = { stay, buf: null };
      c.p = fetch(BASE + file).then((r) => { if (!r.ok) throw new Error(r.status); return r.arrayBuffer(); })
        .then((b) => this.audio.ctx.decodeAudioData(b)).then((b) => (c.buf = b));
      c.p.catch(() => { this.missing.add(file); this._clips.delete(file); });
      this._clips.set(file, c);
      if (this._clips.size > KEEP) for (const [k, v] of this._clips) if (!v.stay && v !== c) { this._clips.delete(k); break; }
    }
    return c;
  }

  // True when the event exists and has something to play. Callers use the old
  // synthesised cue when it is false, so a missing file is never silence.
  has(id) { const e = this.bank && this.bank.events[id]; return !!(e && e.clips.length && !e.clips.every((c) => this.missing.has(c))); }

  // opts: pos (where it happens), gain (dB), rate, delay (s), who (voice name)
  play(id, opts = {}) {
    const e = this.bank && this.bank.events[id], a = this.audio;
    if (!e || !a._ok()) return false;
    if (opts.who && e.voice && this._voice(id, e, opts)) return true;
    if (!this.has(id)) return false;
    const now = a.ctx.currentTime, last = this._last.get(id) || { t: -9, clip: -1 };
    // Compare audible onsets. Several beats of a phrase can be requested in
    // one frame, and a later request can land before a scheduled beat.
    const gap = e.gap ?? 0.03, when = now + (opts.delay || 0);
    const pending = last.pending?.filter(t => now - t < gap);
    if (when - last.t < gap || pending?.some(t => Math.abs(when - t) < gap)) return true;
    if ((this._live.get(id) || 0) >= (e.max || 4)) return true;      // enough of these already
    const far = opts.pos && e.world !== false ? this._dist(opts.pos) : 0;
    if (far > (e.range ? e.range[1] : 40)) return true;              // too far away to hear
    let i = Math.floor(this._rnd() * e.clips.length);
    if (i === last.clip && e.clips.length > 1) i = (i + 1) % e.clips.length;
    if (when > now) this._last.set(id, { t: last.t, clip: i, pending: [...(pending || []), when] });
    else this._last.set(id, { t: now, clip: i, pending: pending?.length ? pending : undefined });
    const c = this._clip(e.clips[i]);
    if (c.buf) this._start(id, e, i, c.buf, opts, far);
    else c.p.then((b) => { if (a._ok() && a.ctx.currentTime - now < 0.25) this._start(id, e, i, b, opts, far); }).catch(() => {});
    return true;
  }

  _voice(id, e, { who, pos }) {
    const v = this.voices, name = e.voice.replace('{v}', who);
    if (!v || !v.shouts) return false;
    const list = Object.keys(v.shouts).filter((k) => k.startsWith(name) && /^\d*$/.test(k.slice(name.length)));
    if (!list.length) return false;
    const now = this.audio.ctx.currentTime, last = this._last.get(id) || { t: -9 };
    if (now - last.t < (e.gap ?? 0.03)) return true;
    this._last.set(id, { t: now, clip: -1 });
    const pick = list[Math.floor(this._rnd() * list.length)];
    v.bark(pick, e.world === false ? this.ear : pos);
    this._note(id, pick, pos);
    return true;
  }

  _note(id, clip, pos) {
    this.log.push({ id, clip, pos: pos ? { x: pos.x, y: pos.y, z: pos.z } : null, t: this.audio.ctx.currentTime });
    if (this.log.length > 400) this.log.splice(0, 200);
  }

  _dist(p) { return Math.hypot(p.x - this.ear.x, p.y - this.ear.y, p.z - this.ear.z); }

  // source -> gain -> (dulled by what is in the way) -> place in the world -> mix
  _chain(e, pos, gain) {
    const ctx = this.audio.ctx, g = ctx.createGain(), bus = this._bus(e.cat);
    g.gain.value = gain;
    if (!pos || e.world === false) { g.connect(bus); return { g, end: g }; }
    const f = ctx.createBiquadFilter(), p = ctx.createPanner(), [near, reach] = e.range || [4, 40];
    f.type = 'lowpass'; f.Q.value = 0.4;
    p.panningModel = 'equalpower'; p.distanceModel = 'inverse';
    p.refDistance = near; p.maxDistance = reach; p.rolloffFactor = 1.1;
    g.connect(f).connect(p).connect(bus);
    const o = { g, f, p, end: p, gain };
    this._place(o, pos, true);
    return o;
  }

  _place(o, pos, now) {
    const t = this.audio.ctx.currentTime, d = this._dist(pos);
    o.p.positionX.value = pos.x; o.p.positionY.value = pos.y; o.p.positionZ.value = pos.z;
    const wall = d > 1.5 && this.occluded && this.occluded(this.ear, pos);
    const hz = wall ? 900 : Math.max(2600, 19000 - d * 330), level = o.gain * (wall ? 0.55 : 1);
    if (now) { o.f.frequency.value = hz; o.g.gain.value = level; } else { o.f.frequency.setTargetAtTime(hz, t, 0.12); o.g.gain.setTargetAtTime(level, t, 0.12); }
  }

  _start(id, e, i, buf, opts, far) {
    const ctx = this.audio.ctx, s = ctx.createBufferSource(), [lo, hi] = e.pitch || [0.97, 1.03];
    s.buffer = buf;
    s.playbackRate.value = (opts.rate || 1) * (lo + (hi - lo) * this._rnd());
    const vary = e.vary ? (this._rnd() * 2 - 1) * e.vary * 0.5 : 0;
    const c = this._chain(e, opts.pos, db((e.gain || 0) + (opts.gain || 0) + vary));
    if (opts.lowpass) {
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = opts.lowpass;
      filter.Q.value = .62;
      s.connect(filter).connect(c.g);
    } else s.connect(c.g);
    this._live.set(id, (this._live.get(id) || 0) + 1);
    s.onended = () => { this._live.set(id, this._live.get(id) - 1); c.end.disconnect(); };
    // sound takes time to arrive: a shot across the deck is seen first
    s.start(ctx.currentTime + (opts.delay || 0) + (far > 12 ? far / 343 : 0));
    this._note(id, i, opts.pos);
  }

  // A sound that lasts as long as its cause. Call it every frame while the
  // cause is there; it stops by itself a moment after the calls stop.
  loop(key, id, pos, gain = 0, rate = 1) {
    const a = this.audio, e = this.bank && this.bank.events[id];
    if (!e || !a._ok() || !this.has(id)) return;
    let l = this.loops.get(key);
    if (l && l.id !== id) { this._end(key, l); l = null; }
    if (pos && this._dist(pos) > (e.range ? e.range[1] : 40)) return;      // the sweep lets it go
    if (!l) {
      l = { id, at: a.ctx.currentTime, src: null };
      this.loops.set(key, l);
      const c = this._clip(e.clips[0], true);
      c.p.then((buf) => {
        if (this.loops.get(key) !== l || !a._ok()) return;
        l.o = this._chain(e, pos, db((e.gain || 0) + gain));
        const level = l.o.g.gain.value, s = l.src = a.ctx.createBufferSource(), t = a.ctx.currentTime;
        l.o.g.gain.setValueAtTime(0.0001, t); l.o.g.gain.linearRampToValueAtTime(level, t + 0.09);
        s.buffer = buf; s.loop = true; s.playbackRate.value = rate; s.connect(l.o.g);
        s.start(t, this._rnd() * buf.duration); l.from = t + 0.12;   // let it rise before it is moved
        this._note(id, 0, pos);
      }).catch(() => {});
    }
    l.at = a.ctx.currentTime;
    if (l.src) {
      l.o.gain = db((e.gain || 0) + gain);
      if (l.o.p && pos && l.at > l.from) this._place(l.o, pos);
      l.src.playbackRate.setTargetAtTime(rate, l.at, 0.08);
    }
  }

  _end(key, l) {
    this.loops.delete(key);
    if (!l.src) return;
    const t = this.audio.ctx.currentTime;
    l.o.g.gain.cancelScheduledValues(t); l.o.g.gain.setTargetAtTime(0, t, 0.05);
    try { l.src.stop(t + 0.35); } catch { /* already over */ }
    l.src.onended = () => l.o.end.disconnect();
  }

  stop(key) { const l = this.loops.get(key); if (l) this._end(key, l); }
  stopAll() { for (const [k, l] of [...this.loops]) this._end(k, l); }

  // Once a frame: where the listener is, and loops nobody is holding any more.
  update(cam) {
    const ctx = this.audio.ctx;
    if (!ctx || !this.bank) return;
    this.warm();
    const m = cam.matrixWorld.elements, l = ctx.listener;
    this.ear.x = m[12]; this.ear.y = m[13]; this.ear.z = m[14];
    if (l.positionX) {
      l.positionX.value = m[12]; l.positionY.value = m[13]; l.positionZ.value = m[14];
      l.forwardX.value = -m[8]; l.forwardY.value = -m[9]; l.forwardZ.value = -m[10];
      l.upX.value = m[4]; l.upY.value = m[5]; l.upZ.value = m[6];
    } else { l.setPosition(m[12], m[13], m[14]); l.setOrientation(-m[8], -m[9], -m[10], m[4], m[5], m[6]); }
    for (const [k, v] of [...this.loops]) if (ctx.currentTime - v.at > 0.15) this._end(k, v);
  }
}
