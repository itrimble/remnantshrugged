// settings_ui.js — G2: the one flat settings screen. Every row is a single
// setting with what it does and what it costs; changes apply live through the
// same schema the check hooks use and save themselves. Mouse, keyboard and
// controller all drive it, and the game keeps rendering behind it. There are
// no menus inside menus, and nothing here fakes V-sync, refresh rates or
// upscaling — a browser cannot do those.
import { fmt } from './prompts.js';

const FOOT = '{updown} select · {confirm} confirm · {back} back · {leftright} adjust';
const ASPECTS = [0, 1.6, 16 / 9, 21 / 9, 32 / 9];
const ASPECT_LABELS = ['Window', '16:10', '16:9', '21:9', '32:9'];
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const round2 = (v) => Math.round(v * 100) / 100;

export class SettingsUI {
  constructor(opts) {
    this.engine = opts.engine;
    this.ui = opts.ui;
    this.el = document.getElementById('settings-panel');
    this.isOpen = false;
    this.from = 'pause';
    this.sel = 0;
    this.rows = this._buildRows();
    this._dom();
    document.addEventListener('fullscreenchange', () => { if (this.isOpen) this._paint(); });
  }

  // One row per setting. A values row cycles through its list, a slider row
  // steps between min and max, an action row just runs. get reads the canonical
  // engine.settings; set goes through the live-apply paths (graphics hook or
  // the UI setters that also persist).
  _buildRows() {
    const g = (p) => window.__rs.graphics(p);
    const ui = this.ui;
    const S = () => this.engine.settings;
    const toggle = (label, cost, desc, get, set) =>
      ({ label, cost, desc, values: [true, false], labels: ['On', 'Off'], get, set });
    return [
      { label: 'Quality preset', cost: 'GPU',
        desc: 'Base level — shadows, AO, distance and effects move together',
        values: ['low', 'medium', 'high', 'ultra'], labels: ['LOW', 'MEDIUM', 'HIGH', 'ULTRA'],
        get: () => S().preset, set: (v) => g({ preset: v }) },
      { label: 'Shadow size', cost: 'GPU',
        desc: "Resolution of the key light's shadow map",
        values: [512, 1024, 2048, 4096],
        get: () => S().shadowSize, set: (v) => g({ shadowSize: v }) },
      { label: 'Ambient occlusion', cost: 'GPU',
        desc: 'Contact shading where corners meet the floor — Low 8, Medium 16, High 24 samples',
        values: ['off', 8, 16, 24],
        labels: ['Off', 'Low · 8', 'Medium · 16', 'High · 24'],
        get: () => (S().ao ? S().aoSamples : 'off'),
        set: (v) => g(v === 'off' ? { ao: false }
          : v === 8 ? { ao: true, aoSamples: 8, aoScale: 0.5 }
          : v === 16 ? { ao: true, aoSamples: 16, aoScale: 0.75 }
          : { ao: true, aoSamples: 24, aoScale: 1.0 }) },
      toggle('Bloom', 'GPU', 'Glow bleeding off lamps and bright emissives',
        () => S().bloom, (v) => g({ bloom: v })),
      { label: 'Antialiasing', cost: 'GPU', desc: 'Smooths jagged polygon edges',
        values: ['off', 'smaa', 2, 4],
        labels: ['Off', 'SMAA', 'MSAA 2× + SMAA', 'MSAA 4× + SMAA'],
        get: () => (!S().smaa ? 'off' : S().samples >= 4 ? 4 : S().samples >= 2 ? 2 : 'smaa'),
        set: (v) => g(v === 'off' ? { smaa: false, samples: 0 }
          : v === 'smaa' ? { smaa: true, samples: 0 } : { smaa: true, samples: v }) },
      { label: 'Texture memory', cost: 'Memory',
        desc: 'Canvas size every surface texture is drawn at, apart from the preset',
        values: ['low', 'medium', 'high', 'ultra'], labels: ['128 px', '256 px', '512 px', '1024 px'],
        get: () => S().textureMemory, set: (v) => g({ textureMemory: v }) },
      { label: 'Draw distance', cost: 'GPU', desc: 'How far terrain, props and fog reach',
        values: [140, 220, 360, 600],
        get: () => S().drawDistance, set: (v) => g({ drawDistance: v }) },
      { label: 'Rain', cost: 'GPU', desc: 'Rain streaks in the outdoor areas',
        values: [150, 350, 550, 700], get: () => S().rain, set: (v) => g({ rain: v }) },
      { label: 'Clutter', cost: 'GPU', desc: 'Steam puffs and lamp halos — the first layer hidden on cheap tiers',
        values: ['low', 'medium', 'high', 'ultra'],
        get: () => S().rainClutter, set: (v) => g({ rainClutter: v }) },
      { label: 'Reflections', cost: 'GPU', desc: 'Reflections on wet steel; Medium and High mirror the scene in the water',
        values: ['off', 'low', 'medium', 'high'],
        get: () => S().reflections, set: (v) => g({ reflections: v }) },
      toggle('Light shafts', 'GPU', 'Light hanging in the air, and glow around lamps',
        () => S().shafts, (v) => g({ shafts: v })),
      toggle('Conversation focus', 'GPU', 'Blurs the background while someone is talking',
        () => S().dof, (v) => g({ dof: v })),
      { label: 'Render scale', cost: 'GPU', desc: 'Internal resolution relative to the window',
        slider: { min: 0.5, max: 1.5, step: 0.05 },
        get: () => S().renderScale, set: (v) => g({ renderScale: round2(v) }),
        fmt: (v) => v.toFixed(2) + '×' },
      { label: 'Sharpening', cost: 'GPU', desc: 'Re-sharpens the picture after a lower render scale',
        slider: { min: 0, max: 1, step: 0.05 },
        get: () => S().sharpening, set: (v) => g({ sharpening: round2(v) }),
        fmt: (v) => v.toFixed(2) },
      toggle('Dynamic resolution', 'GPU', 'Lowers render scale when frames run long, recovers slowly',
        () => S().dynamicRes, (v) => g({ dynamicRes: v })),
      { label: 'Field of view', cost: 'None', desc: 'How much of the world the camera sees',
        slider: { min: 60, max: 110, step: 2 },
        get: () => S().fov, set: (v) => g({ fov: Math.round(v) }),
        fmt: (v) => Math.round(v) + '°' },
      { label: 'Frame rate cap', cost: 'CPU', desc: 'Caps frames per second — saves power and heat',
        values: [30, 60, 120, 0], labels: ['30', '60', '120', 'None'],
        get: () => S().fpsCap, set: (v) => g({ fpsCap: v }) },
      { label: 'Window shape', cost: 'None',
        desc: 'Letterboxes the picture to that shape, from 16:10 to 32:9',
        values: ASPECTS, labels: ASPECT_LABELS,
        get: () => S().aspect || 0,
        set: (v) => g({ aspect: v }) },
      { label: 'Full screen', cost: 'None', desc: 'Fills the whole display',
        action: { value: () => (document.fullscreenElement ? 'On' : 'Off'),
          run: () => {
            try {
              if (document.fullscreenElement) document.exitFullscreen();
              else document.documentElement.requestFullscreen();
            } catch { /* the browser refused */ }
          } } },
      { label: 'Master volume', cost: 'None', desc: 'Overall loudness',
        slider: { min: 0, max: 1, step: 0.1 },
        get: () => S().volume, set: (v) => ui.setVolume(v),
        fmt: (v) => Math.round(v * 100) + '%' },
      { label: 'Voices', cost: 'None', desc: 'Loudness of spoken dialogue — 0% leaves the text only',
        slider: { min: 0, max: 1, step: 0.1 },
        get: () => S().voices, set: (v) => { g({ voices: v }); ui.opts.dialogue.voice.setVolume(); },
        fmt: (v) => Math.round(v * 100) + '%' },
      { label: 'Gamepad sensitivity', cost: 'None', desc: 'How fast the stick turns the view',
        slider: { min: 0.5, max: 2, step: 0.25 },
        get: () => S().sensitivity, set: (v) => ui.setSensitivity(v),
        fmt: (v) => v.toFixed(2) },
      toggle('Invert Y', 'None', 'Flip vertical look on stick and mouse',
        () => S().invertY, (v) => ui.setInvertY(v)),
      toggle('Rumble', 'None', 'Controller vibration on hits, shots and doors',
        () => S().rumble, (v) => ui.setRumble(v)),
      toggle('Controller reticle & assist', 'None', 'Adaptive gamepad reticle brackets and gentle stick slowdown over targets (gamepad only)',
        () => S().aimAssist, (v) => g({ aimAssist: v })),
      toggle('CRT overlay', 'GPU', 'Scanline filter over the whole picture',
        () => S().crt, (v) => ui.setCrtVisual(v)),
      toggle('Share anonymous choices', 'Network', 'Opt in to send 1 random run ID + 17 choice keys at shift end (no account or save data)',
        () => S().shareChoices, (v) => g({ shareChoices: v })),
    ];
  }

  _dom() {
    this.el.innerHTML = '';
    const sheet = document.createElement('div');
    sheet.className = 'sheet';
    const kick = document.createElement('div');
    kick.className = 'set-kicker'; kick.textContent = 'Settings';
    const sub = document.createElement('div');
    sub.className = 'set-sub';
    sub.textContent = 'Every change applies at once and saves itself.';
    sheet.append(kick, sub);
    this.rowEls = this.rows.map((r, i) => {
      const row = document.createElement('div');
      row.className = 'set-row';
      const l = document.createElement('div');
      l.className = 'set-l';
      const lab = document.createElement('span');
      lab.className = 'set-label'; lab.textContent = r.label;
      const desc = document.createElement('span');
      desc.className = 'set-desc'; desc.textContent = r.desc + ' · ' + r.cost;
      l.append(lab, desc);
      const val = document.createElement('div');
      val.className = 'set-v';
      // G2: slider rows get a real range input so mouse users can drag both
      // ways; the formatted value stays as text above it.
      let range = null;
      const vtxt = document.createElement('span');
      if (r.slider) {
        range = document.createElement('input');
        range.type = 'range'; range.className = 'set-range';
        range.min = r.slider.min; range.max = r.slider.max; range.step = r.slider.step;
        range.addEventListener('input', () => { this.sel = i; r.set(parseFloat(range.value)); this._paint(); });
        range.addEventListener('pointerdown', (e) => e.stopPropagation());
        val.appendChild(range);
      }
      val.appendChild(vtxt);
      row.append(l, val);
      row.addEventListener('click', () => { this.sel = i; this._paint(); });
      row.addEventListener('mouseenter', () => { this.sel = i; this._paint(); });
      val.addEventListener('click', (e) => {
        if (e.target === range) return; // the slider handles its own drag
        e.stopPropagation(); this.sel = i; this._activate();
      });
      val.addEventListener('contextmenu', (e) => { e.preventDefault(); this.sel = i; this._adjust(-1); });
      sheet.appendChild(row);
      return { row, val, vtxt, range };
    });
    const foot = document.createElement('div');
    foot.className = 'set-foot';
    this.footEl = foot;
    // G2: a mouse-only way out — this row, Esc/Circle, or a click of the
    // backdrop outside the sheet all close the panel.
    this.backEl = document.createElement('div');
    this.backEl.className = 'set-back';
    this.backEl.addEventListener('click', () => this.close());
    this.refreshFoot();
    sheet.appendChild(foot);
    sheet.appendChild(this.backEl);
    this.el.addEventListener('click', (e) => { if (e.target === this.el) this.close(); });
    this.el.appendChild(sheet);
  }

  _valueText(r) {
    if (r.action) return r.action.value ? r.action.value() : '';
    const v = r.get();
    if (r.slider) return r.fmt ? r.fmt(v) : String(v);
    const i = r.values.indexOf(v);
    return String(r.labels && i >= 0 ? r.labels[i] : v);
  }

  _paint() {
    for (let i = 0; i < this.rows.length; i++) {
      const r = this.rows[i], e = this.rowEls[i];
      e.row.classList.toggle('sel', i === this.sel);
      const t = this._valueText(r);
      if (e.vtxt.textContent !== t) e.vtxt.textContent = t;
      if (e.range) { const v = String(r.get()); if (e.range.value !== v) e.range.value = v; }
    }
  }

  // The footer hints carry device glyphs; re-render them when the device
  // layout changes or the panel opens.
  refreshFoot() {
    if (this.footEl) this.footEl.innerHTML = fmt(FOOT, this.ui.dev, this.ui.xb);
    if (this.backEl) this.backEl.innerHTML = fmt('{back} back', this.ui.dev, this.ui.xb);
  }

  _beep(confirm) {
    const a = this.ui.opts.audio;
    if (!a) return;
    a.unlock();
    if (confirm) a.uiConfirm(); else a.uiMove();
  }

  _move(d) {
    this.sel = (this.sel + d + this.rows.length) % this.rows.length;
    this._paint();
    this._scroll();
    this._beep(false);
  }

  _adjust(d) {
    const r = this.rows[this.sel];
    if (r.values) {
      let i = r.values.indexOf(r.get());
      if (i < 0) i = d > 0 ? -1 : 0;
      r.set(r.values[(i + d + r.values.length) % r.values.length]);
    } else if (r.slider) {
      const { min, max, step } = r.slider;
      r.set(Math.round(clamp(r.get() + d * step, min, max) / step) * step);
    }
    this._paint();
    this._beep(false);
  }

  _activate() {
    const r = this.rows[this.sel];
    if (r.action) r.action.run(); else this._adjust(1);
    this._paint();
    this._beep(true);
  }

  _scroll() {
    const el = this.rowEls[this.sel].row;
    if (el.scrollIntoView) el.scrollIntoView({ block: 'nearest' });
  }

  // The engine owns the letterbox (settings.aspect); ask it to re-apply.
  _applyAspect() { this.engine._applyResize(); }

  open(from) {
    this.from = from || 'pause';
    this.isOpen = true;
    this.sel = 0;
    this.ui.hideMenus();
    this.el.classList.add('on');
    this.refreshFoot();
    this._paint();
    this._applyAspect();
    this._scroll();
  }

  close() {
    this.isOpen = false;
    this.el.classList.remove('on');
    if (this.from === 'title') this.ui.showTitle(); else this.ui.showPause();
  }

  handleKey(code) {
    switch (code) {
      case 'ArrowUp': case 'KeyW': this._move(-1); break;
      case 'ArrowDown': case 'KeyS': this._move(1); break;
      case 'ArrowLeft': case 'KeyA': this._adjust(-1); break;
      case 'ArrowRight': case 'KeyD': this._adjust(1); break;
      case 'Enter': case 'Space': this._activate(); break;
      case 'Escape': this.close(); break;
    }
  }

  handlePad(name) {
    if (name === 'up') this._move(-1);
    else if (name === 'down') this._move(1);
    else if (name === 'left') this._adjust(-1);
    else if (name === 'right') this._adjust(1);
    else if (name === 'confirm') this._activate();
    else if (name === 'back' || name === 'pause') this.close();
  }
}
