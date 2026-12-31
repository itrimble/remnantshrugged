// UI: accounts-ledger HUD, title/pause menus, telemetry, CRT layer, interaction
// layer and the M5 menu rework. Modal CONTENT lives in ui_modals.js/endings.js;
// this file owns shells, open/close plumbing and input routing. Menus navigate
// by mouse, keyboard and DualShock 4; prompts switch glyphs to match the device.
import { Hud } from './hud.js';
import { UIModals } from './ui_modals.js';
import { fmt, promptHTML } from './prompts.js';
import { renderWorkOrderCorner } from './work_orders.js';

const MENU_FOOT_TPL = '{updown} select · {confirm} confirm · {back} back · {leftright} adjust';

const QUALITIES = ['low', 'medium', 'high', 'ultra'];
const MODAL_KEYS = ['note', 'keypad', 'inv', 'downed', 'term', 'dlg', 'ending', 'controls'];

export class UI {
  constructor(opts = {}) {
    this.opts = opts;
    this.settings = { preset: 'high', crt: false, sensitivity: 1.0, invertY: false, volume: 0.7, rumble: true };
    this.menu = null; // 'title' | 'pause' | null
    this.modal = null; // 'note' | 'keypad' | 'inv' | 'downed' | null
    this.sel = 0;
    this.debugVisible = false;
    this.el = {
      hud: document.getElementById('hud'),
      hudScrim: document.getElementById('hud-scrim'),
      debug: document.getElementById('debug'),
      crt: document.getElementById('crt'),
      title: document.getElementById('title'),
      pause: document.getElementById('pause'),
      reticle: document.getElementById('reticle'),
      toast: document.getElementById('toast'),
      note: document.getElementById('note-modal'),
      keypad: document.getElementById('keypad-modal'),
      inv: document.getElementById('inv-modal'),
      downed: document.getElementById('downed-modal'),
      term: document.getElementById('term-modal'),
      dlg: document.getElementById('dlg-modal'),
      workOrder: document.getElementById('work-order'),
      ending: document.getElementById('ending-modal'),
      controls: document.getElementById('controls-modal'),
      secondLook: document.getElementById('second-look'),
      dmgFlash: document.getElementById('dmg-flash'),
      focusPrompt: document.getElementById('focus-prompt'),
      lockPrompt: document.getElementById('lock-prompt'),
      hitmarker: document.getElementById('hitmarker'),
      lowVit: document.getElementById('low-vit'),
    };
    this._cache = {};
    this._toastUntil = this._toastAt = 0; this._toastLines = []; this._lockShown = false;
    this._flashT = null;
    this._hitT = null;
    this.modals = new UIModals(this);
    this._buildHud();
    this._buildMenu('title');
    this._buildMenu('pause');
  }

  // ---------- HUD ----------
  _buildHud() {
    this.hud = new Hud(this.el.hud, this.opts);
    this._ring = this.el.reticle.querySelector('.ring');
  }

  get dev() { return this.opts.getDevice && this.opts.getDevice() === 'pad' ? 'pad' : 'kb'; }
  get xb() { return !!(this.opts.getPadXbox && this.opts.getPadXbox()); }

  updateWorkOrder(state) { renderWorkOrderCorner(this.el.workOrder, state, (fresh) => { if (fresh && this.opts.audio) this.opts.audio.workOrderTick(); }); }

  updateHUD(state, engine, world) {
    this.updateWorkOrder(state);
    const dev = this.dev, xb = this.xb;
    const lockNeed = !!(engine.active && !engine.paused && !this.modal && !this.menu && dev === 'kb' && document.pointerLockElement !== engine.canvas);
    if (lockNeed !== this._lockShown) { this._lockShown = lockNeed; this.el.lockPrompt.classList.toggle('on', lockNeed); }
    const dkey = dev + '|' + xb;
    if (this._devKey !== dkey) {
      // G2: the prompt template is re-formatted only when the device or layout
      // actually changes, not every frame.
      const first = this._devKey === undefined;
      this._devKey = dkey;
      if (!first) this.rerenderPrompts();
    }
    this.hud.update(state, engine, world, dev, xb);
    if (this.el.lowVit) this.el.lowVit.classList.toggle('on', state.health <= 25 && state.health > 0 && !this.modal);
    if (this._toastUntil && performance.now() > this._toastUntil) {
      this._toastUntil = 0; this._toastLines.length = 0;
      this.el.toast.classList.remove('on');
    }
    const ft = this._focusText || '', fkey = ft + '|' + dev + '|' + xb;
    if (fkey !== this._focusKey) {
      const fp = this.el.focusPrompt;
      if (ft) { fp.innerHTML = promptHTML('interact', dev, xb, ft !== this._focusLast) + ' — ' + ft; fp.classList.add('on'); }
      else fp.classList.remove('on');
      this._focusKey = fkey; this._focusLast = ft;
    }
  }

  setPrompt(text) { this._focusText = text; }
  setReticle(on) { this.el.reticle.classList.toggle('active', !!on); }

  setReticleMode(padMode, hostile, adsPull) {
    const el = this.el.reticle;
    if (!el) return;
    const p = !!padMode, h = !!hostile, a = Math.min(1, Math.max(0, adsPull || 0));
    if (this._retPad !== p) { el.classList.toggle('pad', p); this._retPad = p; }
    if (this._retHostile !== h) { el.classList.toggle('hostile', h); this._retHostile = h; }
    if (this._retAds !== a) {
      el.style.setProperty('--ads', a.toFixed(3));
      el.classList.toggle('ads', a > 0.35);
      this._retAds = a;
    }
  }

  // 0..1 spread value from items.js — widens the reticle ring & controller ticks.
  setSpread(v) {
    const c = Math.min(1, Math.max(0, v));
    if (this.el.reticle && this._retSpread !== c) {
      this.el.reticle.style.setProperty('--spread', c.toFixed(3));
      this._retSpread = c;
    }
    if (!this._ring) return;
    this._ring.style.transform = 'scale(' + (0.45 + c * 1.5).toFixed(3) + ')';
  }

  // Red vignette pulse when the player takes a hit.
  damageFlash(dir) {
    const el = this.el.dmgFlash;
    if (!el) return;
    el.classList.remove('front', 'back', 'left', 'right');
    if (typeof dir === 'number') {
      const q = Math.PI / 4;
      if (dir > Math.PI - q || dir < -(Math.PI - q)) el.classList.add('back');
      else if (dir >= q) el.classList.add('right');
      else if (dir <= -q) el.classList.add('left');
      else el.classList.add('front');
    }
    el.classList.add('on');
    if (this._flashT) clearTimeout(this._flashT);
    this._flashT = setTimeout(() => { el.classList.remove('on'); this._flashT = null; }, 90);
  }

  // Brief ✕ at the reticle when a shot connects.
  hitmarker(kind = 'hit') {
    const el = this.el.hitmarker;
    if (!el) return;
    el.classList.remove('crit', 'stun', 'kill');
    if (kind !== 'hit') el.classList.add(kind);
    el.classList.add('on');
    if (this._hitT) clearTimeout(this._hitT);
    this._hitT = setTimeout(() => { el.classList.remove('on'); this._hitT = null; }, 220);
  }

  toast(msg, long) {
    const now = performance.now();
    const join = this._toastUntil > now && now - this._toastAt < 900;
    if (!join) this._toastLines.length = 0;
    if (!this._toastLines.includes(msg)) {
      if (this._toastLines.length >= 3) this._toastLines.shift();
      this._toastLines.push(msg);
    }
    this._toastAt = now;
    this.el.toast.innerHTML = this._toastLines.join('\n<br>');
    this.el.toast.classList.add('on');
    this._toastUntil = Math.max(join ? this._toastUntil : 0, now + (long ? 5200 : 2600 + (this._toastLines.length - 1) * 1400));
  }

  hasItem(id) {
    const st = this.opts.getState && this.opts.getState();
    return !!(st && st.inventory.some((i) => i.id === id));
  }

  // ---------- modal plumbing (content delegated to UIModals) ----------
  _openModal(kind) {
    this.modal = kind;
    for (const k of MODAL_KEYS) this.el[k].classList.toggle('on', kind === k);
    if (this.opts.onModalChange) this.opts.onModalChange(true);
  }

  // silent: clear the sheet without the unpause/re-lock callback — used when
  // chaining into the title, pause or the ending decision modal
  hideModal(silent) {
    this.modal = null;
    for (const k of MODAL_KEYS) this.el[k].classList.remove('on');
    for (const m of [this.el.note, this.el.keypad, this.el.inv, this.el.downed, this.el.term, this.el.dlg, this.el.ending, this.el.controls]) m.innerHTML = '';
    if (!silent && this.opts.onModalChange) this.opts.onModalChange(false);
  }

  rerenderPrompts() {
    if (this.opts.onPromptsChange) this.opts.onPromptsChange();
    const d = document.body.dataset;
    d.inputDevice = this.dev; d.padLayout = this.xb ? 'xbox' : 'ds4';
    if (this.menu) this._render();
    const m = this.modal, o = this.opts;
    if (m === 'inv' || m === 'note' || m === 'keypad' || m === 'downed') this.modals.rerenderActive();
    else if (m === 'term') o.hacking.rerender();
    else if (m === 'dlg') o.dialogue.rerender();
    else if (m === 'ending' || m === 'controls') o.endings.rerender();
  }

  showNote(def) { this.modals.showNote(def); }
  showKeypad(def, state) { this.modals.showKeypad(def, state); }
  showInv(state, tab) { this.modals.showInv(state, tab); }
  showDowned() { this.modals.showDowned(); }
  showTerm(def, state) { this.opts.hacking.show(def, state, this); }
  showDlg(target, state) { this.opts.dialogue.show(target, state, this); }
  showControls() { if (this.opts.endings) this.opts.endings.showControls(this); }

  handleModalKey(code, down) {
    if (!down) return true;
    if (this.modal === 'term') { this.opts.hacking.handleKey(code); return true; }
    if (this.modal === 'dlg') { this.opts.dialogue.handleKey(code); return true; }
    if (this.modal === 'ending') { if (this.opts.endings) this.opts.endings.handleKey(code); return true; }
    if (this.modal === 'controls') {
      if (['Escape', 'Enter', 'Space', 'KeyF'].includes(code)) {
        if (this.opts.audio) this.opts.audio.uiBack();
        this.hideModal(true);
      }
      return true;
    }
    this.modals.handleKey(this.modal, code);
    return true;
  }

  handleModalPad(name) {
    if (this.modal === 'term') { this.opts.hacking.handlePad(name); return; }
    if (this.modal === 'dlg') { this.opts.dialogue.handlePad(name); return; }
    if (this.modal === 'ending') { if (this.opts.endings) this.opts.endings.handlePad(name); return; }
    if (this.modal === 'controls') {
      if (name === 'confirm' || name === 'back' || name === 'pause') {
        if (this.opts.audio) this.opts.audio.uiBack();
        this.hideModal(true);
      }
      return;
    }
    this.modals.handlePad(this.modal, name);
  }

  updateDebug(stats) {
    const lines = [
      'FPS ' + stats.fps.toFixed(0) + '  ·  ' + stats.ms.toFixed(1) + ' ms',
      'DRAW ' + stats.calls + '  ·  TRIS ' + (stats.triangles / 1000).toFixed(1) + 'k',
      'POS ' + stats.x.toFixed(1) + ', ' + stats.y.toFixed(1) + ', ' + stats.z.toFixed(1),
    ];
    if (stats.noclip) lines.push('NOCLIP + INVULNERABLE (F4)');
    this.el.debug.textContent = lines.join('\n');
  }

  toggleDebug() {
    this.debugVisible = !this.debugVisible;
    this.el.debug.classList.toggle('on', this.debugVisible);
  }

  setCrtVisual(on) {
    this.settings.crt = !!on;
    this.el.crt.classList.toggle('on', this.settings.crt);
    this._persist();
    this._render(); // refresh the ON/OFF label when adjusted from a menu
  }

  // ---------- menus ----------
  // G2: the six quick settings moved to the one flat settings screen
  // (settings_ui.js); both menus open it through a single Settings row.
  _items(mode) {
    const o = this.opts;
    const settingsRow = { label: 'Settings', run: () => o.onSettingsUI && o.onSettingsUI() };
    if (mode === 'title') {
      return [
        {
          label: 'Continue Shift',
          value: () => (o.saveMeta ? o.saveMeta('latest') : ''),
          show: () => !!(o.hasSave && o.hasSave('latest')),
          run: () => o.onContinue && o.onContinue(),
        },
        {
          label: 'Begin New Shift',
          run: () => (o.onNewGame ? o.onNewGame() : o.onStart()),
        },
        {
          label: 'Load Manual Save',
          value: () => (o.saveMeta ? o.saveMeta('manual') : ''),
          show: () => !!(o.hasSave && o.hasSave('manual')),
          run: () => o.onLoadManual && o.onLoadManual(),
        },
        settingsRow,
        { label: 'Controls', run: () => o.onControls ? o.onControls() : this.showControls() },
        { label: 'Inspect implants', show: () => !!o.getState, run: () => this.modals.showInv(o.getState(), 2, true) },
      ];
    }
    return [
      { label: 'Resume', run: () => o.onResume() },
      { label: 'Save Shift', run: () => o.onSaveShift && o.onSaveShift() },
      { label: 'Load Manual Save', value: () => (o.saveMeta ? o.saveMeta('manual') : 'EMPTY'), run: () => o.onLoadManual && o.onLoadManual() },
      { label: 'Load Autosave', value: () => (o.saveMeta ? o.saveMeta('auto') : 'EMPTY'), run: () => o.onLoadAuto && o.onLoadAuto() },
      settingsRow,
      { label: 'Controls', run: () => o.onControls ? o.onControls() : this.showControls() },
      { label: 'Return to Title', run: () => o.onReturnTitle && o.onReturnTitle() },
    ];
  }

  // Items with an unsatisfied 'show' predicate are hidden entirely (title
  // Continue / Load Manual only appear when those saves exist).
  _visible(mode) {
    return this._items(mode).filter((it) => !it.show || it.show());
  }

  _persist() {
    if (this.opts.onSettings) this.opts.onSettings(this.settings);
  }

  // Apply a saved-settings object at boot without echoing it back to storage.
  applySettings(sv) {
    if (!sv) return;
    const st = this.settings;
    const q = sv.preset || sv.quality;
    if (q && QUALITIES.indexOf(q) >= 0) st.preset = q;
    st.crt = !!sv.crt;
    if (typeof sv.sensitivity === 'number') st.sensitivity = Math.min(2, Math.max(0.5, sv.sensitivity));
    st.invertY = !!sv.invertY;
    st.rumble = sv.rumble !== false;
    if (typeof sv.volume === 'number') st.volume = Math.min(1, Math.max(0, sv.volume));
    this.el.crt.classList.toggle('on', st.crt);
  }

  setQuality(q) {
    this.settings.preset = q;
    if (this.opts.onQuality) this.opts.onQuality(q);
    this._persist();
    this._render();
  }

  setVolume(v) {
    this.settings.volume = Math.min(1, Math.max(0, Math.round(v * 10) / 10));
    if (this.opts.onVolume) this.opts.onVolume(this.settings.volume);
    // feedback AFTER onVolume so unmuting from 0 is actually audible
    if (this.opts.audio) { this.opts.audio.unlock(); this.opts.audio.uiConfirm(); }
    this._persist();
    this._render();
  }

  setSensitivity(v) {
    this.settings.sensitivity = Math.min(2, Math.max(0.5, Math.round(v * 100) / 100));
    if (this.opts.onSensitivity) this.opts.onSensitivity(this.settings.sensitivity);
    this._persist();
    this._render();
  }

  setInvertY(v) {
    this.settings.invertY = !!v;
    if (this.opts.onInvertY) this.opts.onInvertY(this.settings.invertY);
    this._persist();
    this._render();
  }

  setRumble(on) {
    this.settings.rumble = !!on;
    if (this.opts.onRumble) this.opts.onRumble(this.settings.rumble);
    this._persist();
    this._render();
  }

  _buildMenu(mode) {
    const root = mode === 'title' ? this.el.title : this.el.pause;
    const frag = document.createDocumentFragment();
    const kicker = document.createElement('div');
    kicker.className = 'kicker';
    kicker.textContent = mode === 'title' ? 'Saltgate · night · low tide' : 'Shift paused';
    frag.appendChild(kicker);
    const h1 = document.createElement('h1');
    h1.textContent = mode === 'title' ? 'Remnant Shrugged' : 'Paused';
    frag.appendChild(h1);
    const sub = document.createElement('div');
    sub.className = 'sub';
    sub.textContent = mode === 'title' ? 'Level One — Low Water' : 'The harbour waits.';
    frag.appendChild(sub);
    if (mode === 'title') { const ep = document.createElement('div'); ep.className = 'epigraph'; ep.textContent = 'Eleven nights since the Tally stopped answering.'; frag.appendChild(ep); }
    const rule = document.createElement('div');
    rule.className = 'rule';
    frag.appendChild(rule);
    const items = document.createElement('div');
    items.className = 'items';
    frag.appendChild(items);
    const foot = document.createElement('div');
    foot.className = 'foot';
    foot.innerHTML = fmt(MENU_FOOT_TPL, this.dev, this.xb);
    frag.appendChild(foot);
    root.appendChild(frag);
    this['_menu_' + mode] = { root, items, mode, foot };
  }

  _render() {
    if (!this.menu) return;
    const m = this['_menu_' + this.menu];
    const items = this._visible(m.mode);
    if (this.sel >= items.length) this.sel = Math.max(0, items.length - 1);
    m.items.innerHTML = '';
    m.rows = [];
    m.foot.innerHTML = fmt(MENU_FOOT_TPL, this.dev, this.xb);
    items.forEach((it, i) => {
      const div = document.createElement('div');
      div.className = 'item' + (i === this.sel ? ' sel' : '');
      const lab = document.createElement('span');
      lab.textContent = it.label;
      div.appendChild(lab);
      if (it.value) {
        const val = document.createElement('span');
        val.className = 'val';
        val.textContent = it.value();
        div.appendChild(val);
      }
      div.addEventListener('click', () => {
        this.sel = i;
        this._activate();
        this._render();
      });
      div.addEventListener('mouseenter', () => {
        if (this.sel !== i) { this.sel = i; if (this.opts.audio) this.opts.audio.uiMove(); this._markSel(); }
      });
      m.items.appendChild(div);
      m.rows.push(div);
    });
  }

  _markSel() {
    const m = this.menu && this['_menu_' + this.menu];
    if (!m || !m.rows) return;
    for (let k = 0; k < m.rows.length; k++) m.rows[k].classList.toggle('sel', k === this.sel);
  }

  _activate() {
    const m = this['_menu_' + this.menu];
    if (!m) return;
    const items = this._visible(m.mode);
    const it = items[this.sel];
    if (!it) return;
    if (this.opts.audio) { this.opts.audio.unlock(); this.opts.audio.uiConfirm(); }
    if (it.run) { it.run(); return; }
    if (it.cycle) it.cycle(1);
  }

  _adjust(dir) {
    const m = this['_menu_' + this.menu];
    if (!m) return;
    const items = this._visible(m.mode);
    const it = items[this.sel];
    if (this.opts.audio) { this.opts.audio.unlock(); this.opts.audio.uiMove(); }
    if (it && it.cycle) it.cycle(dir);
  }

  showTitle() {
    this.menu = 'title';
    this.sel = 0;
    this.el.hud.style.display = this.el.hudScrim.style.display = 'none'; // title stays uncluttered
    this.el.title.classList.add('on');
    this._render();
    if (location.hash === '#implants' && !this._inspected && this.opts.getState) {
      this._inspected = true;
      this.modals.showInv(this.opts.getState(), 2, true);
    }
  }

  showPause() {
    this.menu = 'pause';
    this.sel = 0;
    this.el.pause.classList.add('on');
    this._render();
  }

  hideMenus() {
    this.menu = null;
    this.el.hud.style.display = this.el.hudScrim.style.display = '';
    this.el.title.classList.remove('on');
    this.el.pause.classList.remove('on');
    this._menu_title.foot.innerHTML = this._menu_pause.foot.innerHTML = '';
  }

  // ---------- input routing; returns true when the menu consumed the event ----------
  handleKey(code, down) {
    if (!this.menu || !down) return false;
    const n = this._visible(this.menu).length;
    switch (code) {
      case 'KeyW': case 'ArrowUp': this.sel = (this.sel + n - 1) % n; if (this.opts.audio) this.opts.audio.uiMove(); this._markSel(); return true;
      case 'KeyS': case 'ArrowDown': this.sel = (this.sel + 1) % n; if (this.opts.audio) this.opts.audio.uiMove(); this._markSel(); return true;
      case 'KeyA': case 'ArrowLeft': this._adjust(-1); return true;
      case 'KeyD': case 'ArrowRight': this._adjust(1); return true;
      case 'Enter': case 'Space': case 'KeyF': this._activate(); this._render(); return true;
      case 'Escape':
        if (this.opts.audio) this.opts.audio.uiBack();
        if (this.menu === 'pause' && this.opts.onResume) this.opts.onResume();
        return true;
      default: return true;
    }
  }

  handlePadEdge(name) {
    if (!this.menu) return false;
    const n = this._visible(this.menu).length;
    switch (name) {
      case 'up': this.sel = (this.sel + n - 1) % n; if (this.opts.audio) this.opts.audio.uiMove(); this._markSel(); return true;
      case 'down': this.sel = (this.sel + 1) % n; if (this.opts.audio) this.opts.audio.uiMove(); this._markSel(); return true;
      case 'left': this._adjust(-1); return true;
      case 'right': this._adjust(1); return true;
      case 'confirm': this._activate(); this._render(); return true;
      case 'back':
        if (this.opts.audio) this.opts.audio.uiBack();
        if (this.menu === 'pause' && this.opts.onResume) this.opts.onResume();
        return true;
      case 'pause':
        if (this.menu === 'pause' && this.opts.onResume) this.opts.onResume();
        return true;
      default: return true;
    }
  }
}
