// ui_modals.js — ledger modals: Note Reader, Keypad, Inventory & Notes ledger, Downed overlay. ui.js owns shells.
import { isAwake, WAKES } from './wake.js';
import { SKILL_DEFS, RIDER_DEFS, RIDER_ORDER } from './skills.js';
import { drawPackScreen, markTile, tileTowards } from './pack_screen.js';
import { fmt } from './prompts.js';
import { LEVEL } from './level_data.js';

const LOCK_REQ = { door_guardhouse: 1, door_camp_west: 2, door_camp_gate_blast: 3 };
const TABS = ['PACK', 'SKILLS', 'IMPLANTS'];
const NOTE_TITLES = [
  ['note_tally_omen', 'Tally omen sheet'], ['note_sluice_log', 'Sluice duty log — 4108'],
  ['note_pump_warning', 'Pump gallery warning'], ['note_pump_ledger', 'Pump ledger — 2714'],
  ['note_oake_sermon', "Brother Oake's sermon — 8093"], ['note_tally_fragment', 'Tally dispatch, torn page'],
  ['note_harrow', 'Adjuster selection, Saltgate'], ['note_final_ledger', 'The last entry'],
];

export class UIModals {
  constructor(ui) {
    this.ui = ui;
    this._keypad = null;
    this._invSel = 0;
    this._invState = null;
    this._invTab = 0;
    this._noteDef = null; this._noteReturn = null;
    this._downActs = [];
    this._downSel = 0;
  }

  rerenderActive() {
    const k = this.ui.modal, d = this.ui.dev, x = this.ui.xb;
    if (k === 'note') this._noteKeys();
    else if (k === 'keypad') this._renderKeypad();
    else if (k === 'inv') this._renderInv(true);
    else if (k === 'downed') { const f = this.ui.el.downed.querySelector('.m-foot'); if (f) f.innerHTML = fmt('{updown} choose · {confirm} confirm', d, x); }
  }

  // ---------- note reader ----------
  showNote(def, returnInv = null) {
    this._noteDef = def;
    this._noteReturn = returnInv || null;
    const sheet = this.ui.el.note;
    sheet.innerHTML = '';
    const box = this._el('div', def.record ? 'sheet personnel' : 'sheet');
    box.setAttribute('role', 'dialog');
    box.setAttribute('aria-label', def.title);
    const paper = this._el('article', 'note-paper');
    const body = this._el('div', 'm-body');
    if (def.record) {
      for (const [kind, label, count, detail] of def.record) {
        const row = this._el('div', kind, label);
        if (count != null) row.append(this._el('strong', null, count), detail);
        body.appendChild(row);
      }
    } else body.textContent = def.body;
    paper.append(this._kick(def.record ? 'Calder Mutual' : def.ledger ? 'Last entry' : 'Recovered note'),
      this._el('h2', null, def.title), this._el('div', 'm-by', def.by), this._rule(), body);
    if (def.code) paper.appendChild(this._el('div', 'm-code', 'CODE ' + def.code));
    box.append(paper, this._foot(''));
    sheet.appendChild(box);
    this.ui._openModal('note'); if (this.ui.opts.audio) this.ui.opts.audio.own('note.open');
    this._noteKeys();
    if (!this._noteSize) {
      this._noteSize = new ResizeObserver(() => { if (this.ui.modal === 'note') this._noteKeys(); });
      this._noteSize.observe(sheet);
    }
  }

  _noteKeys() {
    const ui = this.ui, paper = ui.el.note.querySelector('.note-paper');
    const scroll = paper.scrollHeight > paper.clientHeight + 1;
    ui.el.note.querySelector('.m-foot').innerHTML = fmt(scroll ? '{updown} scroll · {back} close' : '{back} / {confirm} close', ui.dev, ui.xb);
  }

  _read(code) {
    const paper = this.ui.el.note.querySelector('.note-paper');
    const part = Math.max(32, paper.clientHeight - 50);
    if (code === 'ArrowUp' || code === 'KeyW') paper.scrollTop -= 66;
    if (code === 'ArrowDown' || code === 'KeyS') paper.scrollTop += 66;
    if (code === 'PageUp') paper.scrollTop -= part;
    if (code === 'PageDown') paper.scrollTop += part;
    if (code === 'Home') paper.scrollTop = 0;
    if (code === 'End') paper.scrollTop = paper.scrollHeight;
  }

  showKeypad(def, state) {
    const req = LOCK_REQ[def.id];
    this._keypad = {
      def, buf: '', err: '', sel: 0,
      hint: !!(def.note && state.flags['note_' + def.note]),
      byp: req != null ? { req, ok: (state.skills.locks || 0) >= req } : null,
    };
    this._renderKeypad();
    this.ui._openModal('keypad');
  }

  _kpKeys() {
    return ['1', '2', '3', '4', '5', '6', '7', '8', '9', 'CLR', '0', 'OK'];
  }

  _renderKeypad() {
    const kp = this._keypad;
    const sheet = this.ui.el.keypad;
    sheet.innerHTML = '';
    const box = this._el('div', 'sheet');
    const kick = this._kick('Code lock — ' + kp.def.label);
    const disp = this._el('div', 'kp-display', (kp.buf + '____').slice(0, 4));
    const hint = this._el('div', 'kp-hint', kp.hint ? 'Remembered from your notes: ' + kp.def.code : 'You haven\'t found the code for this lock.');
    const grid = this._el('div', 'kp-grid'); this._kpEls = [];
    this._kpKeys().forEach((k, i) => {
      const b = this._el('button', 'kp-key' + (i === kp.sel ? ' sel' : '') + ('CLR OK'.includes(k) ? ' util' : ''), k);
      b.addEventListener('click', () => { kp.sel = i; this.press(k); });
      b.addEventListener('mouseenter', () => { kp.sel = i; this._markKpSel(); this._uiMove(); });
      grid.appendChild(b); this._kpEls.push(b);
    });
    box.append(kick, disp, hint, grid);
    if (kp.byp) {
      const row = this._el('div', 'item-row' + (kp.byp.ok ? '' : ' dim'));
      const name = this._el('span', null, kp.byp.ok ? '[PICK THE LOCK — Locks rank ' + kp.byp.req + ']' : '[PICK THE LOCK needs Locks rank ' + kp.byp.req + ']');
      const tag = this._el('span', 'tag');
      tag.innerHTML = kp.byp.ok ? fmt('{bypass} pick it', this.ui.dev, this.ui.xb) : 'not yet';
      row.append(name, tag);
      row.addEventListener('click', () => this.bypass());
      box.appendChild(row);
    }
    const err = this._el('div', 'm-err', kp.err);
    const foot = this._foot(fmt(this.ui.dev === 'pad' ? '{updown} {leftright} move · {confirm} select · {bypass} pick lock · {back} close'
      : 'digits or {updown} {leftright} · {confirm} select · {bypass} pick lock · {back} close', this.ui.dev, this.ui.xb));
    box.append(err, foot);
    sheet.appendChild(box);
  }

  press(key) {
    const kp = this._keypad;
    if (!kp) return;
    if (key === 'CLR') { kp.buf = ''; kp.err = ''; this._renderKeypad(); return; }
    if (key === 'OK') {
      let bad = false;
      if (kp.buf === kp.def.code) {
        if (this.ui.opts.onKeypadCode) this.ui.opts.onKeypadCode(kp.def);
      } else {
        kp.err = 'Wrong code. The lock stays shut.'; bad = true;
        kp.buf = '';
        if (this.ui.opts.audio) this.ui.opts.audio.own('door.denied');
      }
      this._renderKeypad();
      if (bad && this.ui.opts.shakeAction) this.ui.opts.shakeAction('confirm');
      return;
    }
    if (/^[0-9]$/.test(key) && kp.buf.length < 4) {
      kp.buf += key; if (this.ui.opts.audio) this.ui.opts.audio.own('terminal.key');
      kp.err = '';
      this._renderKeypad();
    }
  }

  bypass() {
    const kp = this._keypad;
    if (!kp || !kp.byp) return;
    if (!kp.byp.ok) {
      this.ui.toast('You can\'t pick this lock yet. It needs Locks rank ' + kp.byp.req + '.');
      if (this.ui.opts.shakeAction) this.ui.opts.shakeAction('bypass');
      return;
    }
    if (this.ui.opts.onKeypadBypass) this.ui.opts.onKeypadBypass(kp.def);
  }

  // ---------- inventory & notes ledger ----------
  showInv(state, tab, preview = false) {
    this._preview = preview;
    this._pose = {};
    this._invState = state;
    this._invSel = 0;
    this._invTab = tab || 0;
    this._noteReturn = null;
    this._renderInv();
    this.ui._openModal('inv'); if (this.ui.opts.audio) this.ui.opts.audio.own('ui.pack.open');
  }

  _uiMove() { if (this.ui.opts.audio) this.ui.opts.audio.uiMove(); }
  _el(tag, cls, text) { const d = document.createElement(tag); if (cls) d.className = cls; if (text != null) d.textContent = text; return d; }
  _kick(t) { return this._el('div', 'm-kicker', t); }
  _rule() { return this._el('div', 'm-rule'); }
  _foot(t) { const d = this._el('div', 'm-foot'); d.innerHTML = t; return d; }
  _markInvSel(scroll = false) { markTile(this, scroll); }
  // dir: 'left' 'right' 'up' 'down', to whichever tile lies that way
  _moveInvSel(dir) {
    const next = tileTowards(this, dir);
    if (next === this._invSel) return;
    this._invSel = next;
    this._uiMove();
    this._markInvSel(true);
  }

  _kpMove(dir) {
    const kp = this._keypad;
    if (!kp) return;
    const r = Math.floor(kp.sel / 3), c = kp.sel % 3;
    kp.sel = dir === 'left' ? r * 3 + (c + 2) % 3 : dir === 'right' ? r * 3 + (c + 1) % 3
      : dir === 'up' ? ((r + 3) % 4) * 3 + c : ((r + 1) % 4) * 3 + c;
    this._markKpSel();
    this._uiMove();
  }

  _markKpSel() { for (let i = 0; i < this._kpEls.length; i++) this._kpEls[i].classList.toggle('sel', i === this._keypad.sel); }

  tabShift(dir) {
    if (this._preview) { this._inspection?.turn(dir * .24); return; }
    this._invTab = (this._invTab + dir + TABS.length) % TABS.length;
    this._invSel = 0;
    this._renderInv();
    if (this.ui.opts.audio) this.ui.opts.audio.own('ui.tab');
  }

  _noteDefs(st) {
    return NOTE_TITLES.filter(([id]) => st.flags['note_' + id])
      .map(([id, title]) => ({ id, title, def: (LEVEL || []).find((d) => d.type === 'note' && d.id === id) }));
  }

  _len() {
    if (this._invTab === 0) return Math.max(1, this._invState.inventory.length + this._noteDefs(this._invState).length);
    return 8;
  }

  _hoverSel(i) {
    if (this._invSel === i) return;
    this._invSel = i;
    this._uiMove();
    this._markInvSel(false);
  }

  _renderInv(preserveScroll = false) { drawPackScreen(this, TABS, preserveScroll); }

  primeSelected() {
    if (this._preview) return;
    const st = this._invState;
    if (st.story?.defied === 'yes' || st.flags.crime?.suspended) return;
    const sk = this.ui.opts.skills;
    const id = RIDER_ORDER[this._invSel];
    if (!sk || !st || !id) return;
    if (!isAwake(st, id)) { this.ui.toast(RIDER_DEFS[id].name + ' is asleep. ' + WAKES[id].hint, true); return; }
    sk.primeRider(st, id);
    this.ui.toast(RIDER_DEFS[id].name + ' chosen: ' + fmt('{rider} switches it on and off.', this.ui.dev, this.ui.xb));
    this._renderInv(true);
  }

  // Enter/×/click: PACK equip/use/press, SKILLS buy a rank, RIDERS toggle.
  action() {
    if (this._preview) return;
    const st = this._invState;
    const ui = this.ui;
    const sk = ui.opts.skills;
    if (this._invTab === 1) {
      const key = Object.keys(SKILL_DEFS)[this._invSel];
      if (!sk || !key) return;
      const res = sk.buy(st, key);
      if (res === 'ok') { ui.toast(SKILL_DEFS[key].name + ' goes up a rank.'); if (ui.opts.audio) ui.opts.audio.own('ui.skill'); }
      else if (res === 'poor') { ui.toast('Not enough skill points. Each skill chit gives you two.', true); if (ui.opts.audio) ui.opts.audio.uiError(); if (ui.opts.shakeAction) ui.opts.shakeAction('confirm'); return; }
      else { ui.toast(SKILL_DEFS[key].name + ' is already at its highest rank.'); if (ui.opts.audio) ui.opts.audio.uiError(); if (ui.opts.shakeAction) ui.opts.shakeAction('confirm'); return; }
      this._renderInv(true);
      return;
    }
    if (this._invTab === 2) {
      const id = RIDER_ORDER[this._invSel];
      if (!sk || !id) return;
      sk.toggleRider(st, id, ui);
      this._renderInv(true);
      return;
    }
    const notes = this._noteDefs(st);
    if (this._invSel >= st.inventory.length) {
      const n = notes[this._invSel - st.inventory.length];
      if (n && n.def) {
        if (ui.opts.audio) ui.opts.audio.uiConfirm();
        const sh = ui.el.inv.querySelector('.ps-list');
        this.showNote(n.def, { tab: this._invTab, sel: this._invSel, scrollTop: sh ? sh.scrollTop : 0 });
      }
      return;
    }
    const it = st.inventory[this._invSel];
    if (!it) return;
    const items = ui.opts.getItems ? ui.opts.getItems() : null;
    const drop = (i) => { if (items) items.consumeAt(st, i); else st.inventory.splice(i, 1); };
    if (it.kind === 'tool' || it.kind === 'throw') {
      if (ui.opts.onEquip) ui.opts.onEquip(this._invSel);
      if (ui.opts.audio) ui.opts.audio.uiConfirm();
      this._renderInv(true);
      return;
    }
    if (it.id === 'med_kit') {
      if (Math.round(st.health) >= 100) {
        ui.toast('Your health is already full. You keep the med kit.');
        if (ui.opts.audio) ui.opts.audio.own('cell.full');
        if (ui.opts.shakeAction) ui.opts.shakeAction('confirm');
        return;
      }
      const heal = sk ? sk.healAmount(st) : 30;
      st.health = Math.min(100, st.health + heal);
      drop(this._invSel);
      ui.toast('Med kit used. +' + heal + ' health.');
      if (ui.opts.audio) ui.opts.audio.own('med.use');
    } else if (it.id === 'charge_cell') {
      if (Math.round(st.charge) >= 100) {
        ui.toast('Your charge is already full. You keep the charge cell.');
        if (ui.opts.audio) ui.opts.audio.own('cell.full');
        if (ui.opts.shakeAction) ui.opts.shakeAction('confirm');
        return;
      }
      const chg = sk ? sk.chargeAmount(st) : 35;
      st.charge = Math.min(100, st.charge + chg);
      drop(this._invSel);
      ui.toast('Charge cell used. +' + chg + ' charge.');
      if (ui.opts.audio) ui.opts.audio.own('cell.use');
    } else if (it.kind === 'ammo') {
      const tool = st.inventory.find((e) => e.id === it.for);
      if (tool && tool.ammo) {
        tool.ammo.reserve += (it.count || 1) * (it.amount || 0);
        drop(this._invSel);
        ui.toast('Rounds added to the ' + tool.name.toLowerCase() + '.');
        if (ui.opts.audio) ui.opts.audio.own('ammo.press');
      } else {
        ui.toast('You have no weapon that fires these. They stay in the pack.');
        if (ui.opts.audio) ui.opts.audio.uiError();
        if (ui.opts.shakeAction) ui.opts.shakeAction('confirm');
        return;
      }
    } else {
      ui.toast(it.name + ' stays in the pack. There is nothing to use it on here.');
      if (ui.opts.audio) ui.opts.audio.uiError();
      if (ui.opts.shakeAction) ui.opts.shakeAction('confirm');
      return;
    }
    this._invSel = Math.max(0, Math.min(this._invSel, st.inventory.length - 1));
    this._renderInv(true);
  }

  dropSelected() {
    if (this._invTab !== 0) return;
    const st = this._invState;
    if (this._invSel >= st.inventory.length) return; // notes are read, not dropped
    const it = st.inventory[this._invSel];
    if (!it) return;
    const failed = this.ui.opts.onDrop ? this.ui.opts.onDrop(this._invSel) : false;
    if (failed) { if (this.ui.opts.audio) this.ui.opts.audio.uiError(); if (this.ui.opts.shakeAction) this.ui.opts.shakeAction('drop'); return; }
    this._invSel = Math.max(0, Math.min(this._invSel, st.inventory.length - 1));
    if (this.ui.opts.audio) this.ui.opts.audio.uiBack();
    this._renderInv(true);
  }

  // ---------- downed overlay ----------
  showDowned() {
    const ui = this.ui;
    const sheet = ui.el.downed;
    sheet.innerHTML = '';
    const box = this._el('div', 'sheet downed-sheet');
    const acts = [{ label: 'Restart Area', run: () => { if (ui.opts.onRestart) ui.opts.onRestart(); } }];
    if (ui.opts.hasSave && ui.opts.hasSave('latest')) {
      acts.push({ label: 'Load Last Save', run: () => { if (ui.opts.onLoadLast) ui.opts.onLoadLast(); } });
    }
    this._downActs = acts;
    this._downSel = 0;
    box.append(this._kick('Shift ended'), this._el('h2', null, 'You are down'), this._rule(),
      this._el('div', 'm-body', 'You can\'t go any further like this. Start this area again, or load your last save.'),
      this._el('div', 'down-acts'), this._foot(fmt('{updown} choose · {confirm} confirm', this.ui.dev, this.ui.xb)));
    sheet.appendChild(box);
    this._renderDown();
    this.ui._openModal('downed');
  }

  _renderDown() {
    const holder = this.ui.el.downed.querySelector('.down-acts');
    if (!holder) return;
    holder.innerHTML = '';
    this._downActs.forEach((a, i) => {
      const row = this._el('div', 'item-row' + (i === this._downSel ? ' sel' : ''));
      row.appendChild(this._el('span', null, a.label));
      row.addEventListener('click', () => { this._downSel = i; a.run(); });
      row.addEventListener('mouseenter', () => { if (this._downSel !== i) { this._downSel = i; this._uiMove(); holder.querySelectorAll('.item-row').forEach((r, k) => r.classList.toggle('sel', k === i)); } });
      holder.appendChild(row);
    });
  }

  // Closing the Final Ledger chains silently into the Ending Decision.
  _closeNote() {
    const ui = this.ui;
    const def = this._noteDef, ret = this._noteReturn;
    this._noteDef = null; this._noteReturn = null;
    if (ret && this._invState) {
      if (ui.opts.audio) ui.opts.audio.uiBack();
      ui.hideModal(true);
      this._invTab = ret.tab;
      this._invSel = Math.max(0, Math.min(ret.sel, this._len() - 1));
      this._renderInv(false);
      ui._openModal('inv');
      const box = ui.el.inv.querySelector('.ps-list');
      if (box) box.scrollTop = ret.scrollTop;
      this._markInvSel(true);
      return;
    }
    if (def && def.ledger && ui.opts.onLedgerClosed) { ui.hideModal(true); ui.opts.onLedgerClosed(); }
    else ui.hideModal();
  }

  handleKey(kind, code) {
    const ui = this.ui;
    if (kind === 'note') {
      if (['Escape', 'KeyF', 'Enter', 'Space'].includes(code)) this._closeNote();
      else this._read(code);
      return;
    }
    if (kind === 'keypad') {
      const kp = this._keypad;
      if (!kp) return;
      if (/^Digit[0-9]$/.test(code)) this.press(code.slice(5));
      else if (/^Numpad[0-9]$/.test(code)) this.press(code.slice(6));
      else if (code === 'Backspace') { kp.buf = kp.buf.slice(0, -1); kp.err = ''; this._renderKeypad(); }
      else if (code === 'Enter' || code === 'KeyF') {
        const k = this._kpKeys()[kp.sel];
        if (kp.buf.length === 4 && k !== 'CLR') this.press('OK'); else this.press(k);
      }
      else if (code === 'KeyB') this.bypass();
      else if (code === 'Escape') ui.hideModal();
      else if (code === 'KeyW' || code === 'ArrowUp') this._kpMove('up');
      else if (code === 'KeyS' || code === 'ArrowDown') this._kpMove('down');
      else if (code === 'KeyA' || code === 'ArrowLeft') this._kpMove('left');
      else if (code === 'KeyD' || code === 'ArrowRight') this._kpMove('right');
      return;
    }
    if (kind === 'inv') {
      if (this._invTab === 2 && code === 'KeyI') { ui.hideModal(); return; }
      if (this._invTab === 2 && code === 'KeyR') { this._inspection?.cycle(); return; }
      if (this._invTab === 2 && (code === 'BracketLeft' || code === 'BracketRight')) {
        this._inspection?.turn(code === 'BracketLeft' ? -.24 : .24);
        return;
      }
      if (code === 'KeyQ') { this.tabShift(-1); return; }
      if (code === 'KeyE') { this.tabShift(1); return; }
      if (code === 'KeyA' || code === 'ArrowLeft') { this._moveInvSel('left'); return; }
      if (code === 'KeyD' || code === 'ArrowRight') { this._moveInvSel('right'); return; }
      if (code === 'KeyV' && this._invTab === 2) { this.primeSelected(); return; }
      if (code === 'KeyW' || code === 'ArrowUp') { this._moveInvSel('up'); return; }
      else if (code === 'KeyS' || code === 'ArrowDown') { this._moveInvSel('down'); return; }
      else if (code === 'Enter' || code === 'KeyF') { this.action(); return; }
      else if (code === 'KeyX' || code === 'Backspace') { this.dropSelected(); return; }
      else if (code === 'Escape' || code === 'Tab') { ui.hideModal(); return; }
      return;
    }
    if (kind === 'downed') {
      const n = this._downActs.length;
      if (code === 'KeyW' || code === 'ArrowUp') { this._downSel = (this._downSel + n - 1) % n; this._renderDown(); this._uiMove(); }
      else if (code === 'KeyS' || code === 'ArrowDown') { this._downSel = (this._downSel + 1) % n; this._renderDown(); this._uiMove(); }
      else if (['Enter', 'Space', 'KeyF'].includes(code) && this._downActs[this._downSel]) this._downActs[this._downSel].run();
    }
  }

  handlePad(kind, name) {
    const ui = this.ui;
    if (kind === 'note') {
      if (name === 'confirm' || name === 'back' || name === 'interact') this._closeNote();
      if (name === 'up' || name === 'down') this._read(name === 'up' ? 'ArrowUp' : 'ArrowDown');
      return;
    }
    if (kind === 'keypad') {
      const kp = this._keypad;
      if (!kp) return;
      if (name === 'up') this._kpMove('up');
      else if (name === 'down') this._kpMove('down');
      else if (name === 'left') this._kpMove('left');
      else if (name === 'right') this._kpMove('right');
      else if (name === 'confirm') this.press(this._kpKeys()[kp.sel]);
      else if (name === 'interact') this.bypass();
      else if (name === 'back') ui.hideModal();
      return;
    }
    if (kind === 'inv') {
      if (this._invTab === 2 && name === 'inspect') { this._inspection?.cycle(); return; }
      if (name === 'left' || name === 'right') { this._moveInvSel(name); return; }
      if (this._invTab === 2 && (name === 'rider' || name === 'interact')) { this.primeSelected(); return; }
      if (name === 'up' || name === 'down') { this._moveInvSel(name); return; }
      else if (name === 'confirm') { this.action(); return; }
      else if (name === 'interact') { this.dropSelected(); return; }
      else if (name === 'back' || name === 'inventory') { ui.hideModal(); return; }
      return;
    }
    if (kind === 'downed') {
      const n = this._downActs.length;
      if (name === 'up') { this._downSel = (this._downSel + n - 1) % n; this._renderDown(); this._uiMove(); }
      else if (name === 'down') { this._downSel = (this._downSel + 1) % n; this._renderDown(); this._uiMove(); }
      else if (name === 'confirm' && this._downActs[this._downSel]) this._downActs[this._downSel].run();
    }
  }
}
