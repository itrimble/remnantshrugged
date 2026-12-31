// voice.js — spoken dialogue. Recordings live in ./voices/, one mp3 per piece
// of script, found through voices/lines.json by a hash of "speaker|text", so a
// reworded line simply falls silent until it is recorded again. The words on
// screen never depend on any of this.
import { test } from './story/state.js';
import { tighten } from './cadence.js';

const BASE = new URL('../voices/', import.meta.url).href;
const KEEP = 40;   // decoded clips held in memory
export const PLAYER = 'Varga';
export const NARRATOR = 'Narrator';   // reads the endings aloud

export function lineKey(who, raw) {
  const s = who + '|' + raw;
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193); }
  return (h >>> 0).toString(16).padStart(8, '0');
}

// The pieces of a node's text that are on screen right now, in order.
export function pieces(say, s) {
  if (typeof say === 'string') return [say];
  return (say || []).filter((v) => test(v.if, s)).map((v) => v.t);
}

export class Voices {
  constructor(audio, getVolume) {
    this.audio = audio;
    this.getVolume = getVolume;
    this.lines = null;
    this.playing = null;    // the key being heard
    this.busy = false;      // includes decoding and gaps between pieces
    this.heard = [];        // every key started, newest last
    this.barks = [];        // shouts started, newest last
    this._clips = new Map();
    this._turn = 0;
    this._src = null;
    this.ready = fetch(BASE + 'lines.json').then((r) => (r.ok ? r.json() : null))
      .then((j) => { this.lines = (j && j.lines) || {}; this.shouts = (j && j.barks) || {}; })
      .catch(() => { this.lines = {}; this.shouts = {}; });
  }

  _keys(who, list) {
    return this.lines ? list.map((t) => lineKey(who, t)).filter((k) => this.lines[k]) : [];
  }

  _clip(key) {
    let c = this._clips.get(key);
    if (c) { this._clips.delete(key); this._clips.set(key, c); return c; }
    c = fetch(BASE + this.lines[key]).then((r) => { if (!r.ok) throw new Error(r.status); return r.arrayBuffer(); })
      .then((b) => this.audio.ctx.decodeAudioData(b))
      .then((take) => this.lines[key].startsWith('varga/') ? tighten(take, this.audio.ctx) : take);
    c.catch(() => this._clips.delete(key));
    this._clips.set(key, c);
    if (this._clips.size > KEEP) this._clips.delete(this._clips.keys().next().value);
    return c;
  }

  // Fetch what the player could hear next, so an answer comes without a gap.
  prepare(who, list) {
    if (this.audio.ctx && this.getVolume() > 0) for (const k of this._keys(who, list)) this._clip(k);
  }

  // Speak the pieces one after another. False when there is nothing recorded.
  // `first` is what the player just answered; it is heard before the reply.
  say(who, list, { line = false, first = null, hold = 0 } = {}) {
    const mine = first ? this._keys(PLAYER, [first]) : [];
    return this._speak(who, [...mine, ...this._keys(who, list)], mine, line, 0, hold);
  }

  // A field message shares the dialogue bus, its meter and the stop token.
  // Use the offset when coming back from a pause or a more urgent call.
  transmit(who, name, offset) {
    const file = this.shouts?.[name];
    if (!file) return false;
    const key = 'bark:' + name;
    this.lines[key] = file;
    if (!this._speak(who, [key], [], true, offset)) return false;
    if (!offset) this.barks.push(name);
    return true;
  }

  _speak(who, keys, mine, line, offset, hold = 0) {
    this.stop();
    const a = this.audio;
    if (!keys.length || !a.ctx || !a.master || a._failed || !(this.getVolume() > 0)) return false;
    const turn = this._turn;
    this.busy = true;
    this.mine = mine.length > 0 || who === PLAYER;
    this._chain(this.mine ? PLAYER : who, line && !this.mine);
    (async () => {
      for (const k of keys) {
        let buf;
        try { buf = await this._clip(k); } catch { if (turn !== this._turn) return; continue; }
        if (turn !== this._turn) return;
        if (this.mine && who !== PLAYER && !mine.includes(k)) { this._out.disconnect(); this.mine = false; this._chain(who, line); }
        // Keep the cut on the speaker through a scripted pause. Use the same
        // audio clock and skip path, without padding the cached recording.
        if (hold && mine.includes(k)) {
          const padded = a.ctx.createBuffer(buf.numberOfChannels, buf.length + Math.round(hold * buf.sampleRate), buf.sampleRate);
          for (let c = 0; c < buf.numberOfChannels; c++) padded.copyToChannel(buf.getChannelData(c), c);
          buf = padded;
        }
        await this._play(k, buf, offset);
        if (turn !== this._turn) return;
      }
      this.playing = null;
      this.busy = false;
    })();
    return true;
  }

  _play(key, buf, offset) {
    return new Promise((done) => {
      const s = this.audio.ctx.createBufferSource();
      s.buffer = buf;
      s.connect(this._in);
      s.onended = done;
      this._src = s;
      this.playing = key;
      this.startedAt = this.audio.ctx.currentTime - offset;
      this.heard.push(key);
      s.start(0, offset);
    });
  }

  // Who is speaking decides what they are heard through: the ear-line and the
  // tape are narrow, the Tally answers from the walls of its hall.
  _chain(who, line) {
    const ctx = this.audio.ctx;
    const input = ctx.createGain(), out = ctx.createGain(), meter = ctx.createAnalyser();
    meter.fftSize = 1024;
    this._gain = line ? 1 : 1.5;
    out.gain.value = this._gain * this.getVolume();
    input.connect(meter);
    let tail = input;
    const filter = (type, f, q = 0.7) => {
      const b = ctx.createBiquadFilter();
      b.type = type; b.frequency.value = f; b.Q.value = q;
      tail.connect(b); tail = b;
    };
    if (line) {
      filter('highpass', 380);
      filter('peaking', 1800); tail.gain.value = 5;
      filter('lowpass', 3600);
      // The presence boost can push consonants past full scale. Compress
      // the receiver alone, before the slider and after the facial meter.
      const receiver = ctx.createDynamicsCompressor();
      receiver.threshold.value = -17;
      receiver.knee.value = 9;
      receiver.ratio.value = 10;
      receiver.attack.value = .001;
      receiver.release.value = .09;
      tail.connect(receiver); tail = receiver;
    }
    else if (who === 'Recorder') { filter('highpass', 260); filter('lowpass', 2900); }
    else if (who === 'Tally') {
      for (const [t, g] of [[0.043, 0.3], [0.097, 0.2], [0.181, 0.12]]) {
        const d = ctx.createDelay(0.5), w = ctx.createGain();
        d.delayTime.value = t; w.gain.value = g;
        input.connect(d).connect(w).connect(out);
      }
    }
    tail.connect(out);
    out.connect(this.audio.master);
    this._in = input; this._out = out; this._meter = meter;
    this._wave = this._wave || new Float32Array(meter.fftSize);
  }

  // A shout somewhere in the world: quieter and duller with distance, from the
  // side it comes from. No position means the ear-line.
  async bark(name, pos, far = false, level = 1) {
    const a = this.audio, file = this.shouts && this.shouts[name];
    if (!file || !a.ctx || !a.master || a._failed || !(this.getVolume() > 0)) return false;
    this.barks.push(name);
    const key = 'bark:' + name;
    this.lines[key] = file;
    let buf; try { buf = await this._clip(key); } catch { return false; }
    const ctx = a.ctx, s = ctx.createBufferSource(), g = ctx.createGain(), f = ctx.createBiquadFilter(), p = ctx.createStereoPanner();
    s.buffer = buf; f.type = 'lowpass'; f.frequency.value = 16000;
    let gain = 1.3;
    if (pos && this.ear) {
      const e = this.ear(), dx = pos.x - e.x, dz = pos.z - e.z, d = Math.hypot(dx, dz);
      gain = 1.6 / (1 + d / (far ? 22 : 9));
      f.frequency.value = Math.max(1800, 16000 - d * 420);
      p.pan.value = d > 0.5 ? Math.max(-0.8, Math.min(0.8, (dx * Math.cos(e.yaw) - dz * Math.sin(e.yaw)) / d)) : 0;
    } else if (!pos) { f.type = 'bandpass'; f.frequency.value = 1500; f.Q.value = 0.5; gain = 2.6; }
    g.gain.value = gain * this.getVolume() * level;
    s.connect(f).connect(g).connect(p).connect(a.master);
    s.onended = () => p.disconnect();
    s.start();
    return true;
  }

  stop() {
    this._turn++;
    this.busy = false;
    this.playing = null;
    const s = this._src, out = this._out;
    this._src = null; this._out = null; this._meter = null;
    if (!out) return;
    const t = this.audio.ctx.currentTime;
    out.gain.setTargetAtTime(0, t, 0.015);   // a short fade, never a click
    if (s) { try { s.stop(t + 0.08); } catch { /* already over */ } }
    setTimeout(() => out.disconnect(), 200);
  }

  setVolume() { if (this._out) this._out.gain.setTargetAtTime(this._gain * this.getVolume(), this.audio.ctx.currentTime, 0.03); }

  seconds() { return this.playing ? this.audio.ctx.currentTime - this.startedAt : null; }

  // High frequencies change faster between samples. Compare the energy of
  // those changes with the level just metered by mouth(). A hiss widens
  // the lip corners without opening the jaw like a loud vowel.
  brightness() {
    const wave = this._wave;
    let delta = 0, level = 0;
    for (let i = 1; i < wave.length; i++) {
      const d = wave[i] - wave[i - 1];
      delta += d * d;
      level += wave[i] * wave[i];
    }
    const hz = Math.sqrt(delta / (level + .001)) * this.audio.ctx.sampleRate / (2 * Math.PI);
    return Math.max(0, Math.min(1, (hz - 470) / 2200));
  }

  // How open the speaker's mouth is, 0 to 1.
  mouth(player = false) {
    if (!this.playing || !this._meter || this.mine !== player) return 0;
    this._meter.getFloatTimeDomainData(this._wave);
    let sum = 0;
    for (let i = 0; i < this._wave.length; i++) sum += this._wave[i] * this._wave[i];
    return Math.min(1, Math.sqrt(sum / this._wave.length) * 4.5);
  }
}
