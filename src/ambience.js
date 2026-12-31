// ambience.js — Real-world Radio Aporee / Public Domain field-recording beds
// layered softly under AudioManager's procedural synth beds. Safe fallback:
// missing files or blocked audio context silently leave the synth beds running.

const TRACKS = {
  mudflat: './sounds/ambience/mudflat_waves.mp3',
  causeway: './sounds/ambience/causeway_wind.mp3',
  pump: './sounds/ambience/pump_engine.mp3',
  camp: './sounds/ambience/camp_hall.mp3',
  gate: './sounds/ambience/gate_hum.mp3',
};

const TARGET_GAIN = {
  mudflat: 0.22,
  causeway: 0.18,
  pump: 0.20,
  camp: 0.16,
  gate: 0.18,
};

export class FieldAmbience {
  constructor(audio) {
    this.audio = audio;
    this.gains = {};
    this.started = false;
    this.loading = false;
    this.failed = false;
  }

  ensureStarted() {
    if (this.started || this.loading || this.failed) return;
    const a = this.audio;
    if (!a || !a.ctx || !a.ambBus || a._failed) return;
    this.loading = true;
    const ctx = a.ctx;
    Promise.all(
      Object.entries(TRACKS).map(async ([area, url]) => {
        try {
          const res = await fetch(url);
          if (!res.ok) return;
          const buf = await ctx.decodeAudioData(await res.arrayBuffer());
          const src = ctx.createBufferSource();
          src.buffer = buf;
          src.loop = true;
          const g = ctx.createGain();
          g.gain.value = 0;
          src.connect(g);
          g.connect(a.ambBus);
          src.start();
          this.gains[area] = g;
        } catch { /* silent fallback */ }
      })
    ).then(() => {
      this.started = true;
      this.loading = false;
    }).catch(() => {
      this.failed = true;
      this.loading = false;
    });
  }

  update(area, state) {
    if (!this.audio || !this.audio.ctx) return;
    if (!this.started) {
      this.ensureStarted();
      return;
    }
    const t = this.audio.ctx.currentTime;
    const pumpOff = !!(state && (state.flags?.pumpPowerOff || state.story?.b2 === 'cut'));
    for (const k in this.gains) {
      let target = k === area ? (TARGET_GAIN[k] || 0.18) : 0;
      if (k === 'pump' && pumpOff) target *= 0.25;
      this.gains[k].gain.setTargetAtTime(target, t, 0.7);
    }
  }
}
