// hacking.js — M4 terminal text interface: a four-digit node code or a
// Systems-gated hack logs in, then MAIL / SECURITY / DOORS / PUMPS sections
// drive the same flags the physical breakers, doors and devices use. Driven
// by mouse, keyboard and DualShock 4.
import { fmt } from './prompts.js';
import { barrierStatus } from './barrier_status.js';
import { canContest, crossing, watchMail } from './watch_pass.js';

const SECTIONS = ['MAIL', 'SECURITY', 'DOORS', 'PUMPS'];

const TERM_CODES = { term_causeway: '4108', term_pump: '2714', term_camp: '8093', term_gate: '8093' };
const TERM_NOTE = { term_causeway: 'note_sluice_log', term_pump: 'note_pump_ledger', term_camp: 'note_oake_sermon', term_gate: 'note_oake_sermon' };
const TERM_REQ = { term_causeway: 1, term_pump: 1, term_camp: 2, term_gate: 2 };
const KP_KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', 'CLR', '0', 'OK'];
// Diegetic in-world names for the raw security identifiers the log prints.
const DEVICE_NAMES = {
  cam_causeway: 'Causeway checkpoint camera',
  cam_pump: 'Pump gallery camera',
  cam_gate: 'Gate hall camera',
  tw_pump: 'Pump corridor tripwire',
  tw_gate: 'Gate hall tripwire',
  turret_gate: 'Gate hall turret',
  drone_gate: 'Barrier patrol drone',
};

const MAIL = {
  term_causeway: [
    'TALLY LINK — silent since 23:52, eleven nights ago. No request has been answered.',
    'SLUICE POST 07: nine guards on the roster, eleven nights unpaid. Every night they shut Gates One, Two and Four by hand, with iron bars. Gate Three runs on its own clock, set for 02:10.',
    'INSURER NOTICE, CALDER MUTUAL: previous adjuster T. Renn. Rider implants are company property and can be switched off remotely. Do not lose them in the water.',
    'WEST GALLERY · My skill chit slipped down behind the cabinets with the yellow stripe. The guard can see you if you stand up. Patch into the west watch under SECURITY. Wait for him to turn away before you leave the plates.',
  ],
  term_pump: [
    'BREAKER B-2 WIRING PLATE, WORK ORDER 3816: SUMP 1 · SUMP 2 · G3 DRIVE (TEMP).',
    'DR. VANCE, MAINTENANCE NOTE: do not pull the red handle. Lift the sump leads, or use the upper duct. The code for the turbine hall bulkhead is 2714.',
    'WORK ORDER 4471/3, OPEN BREAKER B-2: on file, Calder Mutual, 00:41. Same-day priority payout authorised. Nobody in maintenance wrote it.',
    'BRAKE PRESSURE: held by the hydraulic pumps in the turbine hall until the tide turns.',
    'WEST WATCH · I make the near turn twice at six. The cleaner brings a flask up the steps. If I stick to the clock she drinks hers alone.',
  ],
  term_camp: [
    'CONGREGATION OF THE KNEELING: forty-three of us at the turbine pumps, keeping up the pressure in the gate brakes.',
    "BROTHER OAKE: the gate hall door opens to the code 8093, or to the pass that hangs at the crate shrine. Bring nothing but your questions.",
    'PERIMETER: the watch stands down unless there is violence in the hall.',
    'GATE SHIFT, HANDOVER: I put a yellow stripe along the rail by the Gate node. Stay below it till you cut the turret. I lost the top of my hat painting it.',
  ],
  term_gate: [
    'RELIEF NOTE — If the aisle is under fire, open TALLY here. Cut the turret first. It fires live rounds. The blue patrol drone carries a stun coil.',
    'TALLY LAST ENTRY, 23:52: owner order to hold Gate Three open and record the cause as weather. The Tally could not do both. The entry is still open.',
    'LICENCE 4471 DRAFT: one entry waiting to be signed or protested. Low water 02:10. Surge warning: foresurge behind the morning tide, king surge forty-eight hours after it.',
    "BARRIER STATUS: Gates One, Two and Four shut by hand by the Guard, every night. Gate Three shuts by its motor, on Breaker B-2, or by one stroke of the turbine hall hydraulics.",
  ],
};

const DEVICES = {
  term_causeway: [['cam_causeway', 'disable']],
  term_pump: [['cam_pump', 'disable'], ['tw_pump', 'disable']],
  term_camp: [['cam_pump', 'disable']],
  term_gate: [['cam_gate', 'disable'], ['tw_gate', 'disable'], ['turret_gate', 'both'], ['drone_gate', 'both']],
};

// Keep this terminal's machines first. Two terminals share the pump camera.
function devicesFor(term, rank) {
  const local = DEVICES[term] || [];
  if (!(rank >= 3)) return local;
  return [...new Map([...local, ...Object.values(DEVICES).flat()])];
}

const DOOR_OPTS = {
  term_causeway: ['door_guardhouse', 'door_pump_west'],
  term_pump: ['door_camp_west'],
  term_camp: ['door_camp_gate_blast', 'door_camp_upper'],
  term_gate: ['door_camp_gate_blast'],
};


export class Hacking {
  constructor(entities, security, world, skills) {
    this.entities = entities;
    this.security = security;
    this.world = world;
    this.skills = skills;
    this.cur = null;
    this.sel = 0;
    this.tab = 0;
    this.buf = '';
    this.err = false;
    this.opts = [];
    this._selEls = [];
    this._lastCol = 0;
    this.storyAct = null;   // S2: (id, state) -> bool, wired by main (performAct)
  }

  show(def, state, ui) {
    this.cur = { def, state, ui }; if (ui.opts.audio) ui.opts.audio.own('terminal.open');
    this.tab = 0;
    this.buf = '';
    this.err = false;
    this._lastCol = 0;
    const req = TERM_REQ[def.id] || 1;
    const n = (state.flags['note_' + TERM_NOTE[def.id]] ? 1 : 0) + (state.skills.systems >= req ? 1 : 0)
      + (def.id === 'term_gate' && this._gateOverride(state) || def.id === 'term_camp' && canContest(state) ? 1 : 0);
    this.sel = n > 0 ? KP_KEYS.length : 0;   // land on a shortcut, else on '1'
    this._render();
    ui._openModal('term');
  }

  _unlocked(st) { return !!st.flags['hack_' + this.cur.def.id]; }

  // L1/R1 flip sections while a node is open (mirrors the ledger tabs)
  tabShift(dir) {
    if (!this.cur || !this._unlocked(this.cur.state)) return;
    this.tab = (this.tab + dir + SECTIONS.length) % SECTIONS.length;
    this.sel = 0;
    this._render();
    if (this.cur.ui && this.cur.ui.opts.audio) this.cur.ui.opts.audio.uiMove();
  }

  _gateOverride(st) { return !!(st.flags.gateTurretOverride || (st.story && (st.story.oake === 'sworn' || st.story.oake === 'honest'))); }

  _render(preserveScroll = false) {
    const { def, state: st, ui } = this.cur;
    const sheet = ui.el.term;
    const prev = sheet.querySelector('.sheet');
    const top = preserveScroll && prev ? prev.scrollTop : 0;
    sheet.innerHTML = '';
    const box = document.createElement('div');
    box.className = 'sheet';
    const kick = document.createElement('div');
    kick.className = 'm-kicker';
    kick.textContent = 'Terminal — ' + (def.label || def.id);
    box.appendChild(kick);
    if (!this._unlocked(st)) this._renderLogin(box, def, st, ui);
    else this._renderSections(box, def, st, ui);
    sheet.appendChild(box);
    if (preserveScroll) { box.scrollTop = top; this._markSel(true); }
  }

  _renderLogin(box, def, st, ui) {
    const req = TERM_REQ[def.id] || 1;
    const disp = document.createElement('div');
    disp.className = 'kp-display';
    disp.textContent = (this.buf + '____').slice(0, 4);
    const hint = document.createElement('div');
    hint.className = 'kp-hint';
    hint.textContent = 'Enter the four-digit code, or get in with the Systems skill.';
    box.append(disp, hint);
    if (this.err) {
      const err = document.createElement('div');
      err.className = 'm-err';
      err.textContent = 'Wrong code.';
      box.appendChild(err);
    }
    const opts = [];
    if (st.flags['note_' + TERM_NOTE[def.id]]) opts.push({ label: 'USE KNOWN CODE', act: () => this._ok(def, st, ui) });
    if (st.skills.systems >= req) opts.push({ label: 'GET IN WITHOUT A CODE — Systems rank ' + req, act: () => this._ok(def, st, ui) });
    if (def.id === 'term_gate' && this._gateOverride(st)) opts.push({ label: "USE BROTHER OAKE'S OVERRIDE", act: () => this._ok(def, st, ui) });
    if (def.id === 'term_camp' && canContest(st)) opts.push({ label: 'USE THE JOINT WATCH SLIP', act: () => this._ok(def, st, ui) });
    this.opts = opts;
    if (this.sel > KP_KEYS.length + opts.length - 1) this.sel = opts.length ? KP_KEYS.length : 0;
    this._selEls = [];
    const grid = document.createElement('div');
    grid.className = 'kp-grid';
    KP_KEYS.forEach((k, i) => {
      const b = document.createElement('button');
      b.className = 'kp-key' + (i === this.sel ? ' sel' : '') + ('CLR OK'.includes(k) ? ' util' : '');
      b.textContent = k;
      b.addEventListener('mouseenter', () => this._hoverSel(i, ui));
      b.addEventListener('click', () => { this.sel = i; this._pressKey(k, def, st, ui); });
      grid.appendChild(b);
      this._selEls.push(b);
    });
    box.appendChild(grid);
    opts.forEach((o, i) => {
      const idx = KP_KEYS.length + i;
      const row = document.createElement('div');
      row.className = 'item-row' + (idx === this.sel ? ' sel' : '');
      const name = document.createElement('span');
      name.textContent = o.label;
      row.appendChild(name);
      row.addEventListener('mouseenter', () => this._hoverSel(idx, ui));
      row.addEventListener('click', () => { this.sel = idx; o.act(); });
      box.appendChild(row);
      this._selEls.push(row);
    });
    const foot = document.createElement('div');
    foot.className = 'm-foot';
    foot.innerHTML = fmt(ui.dev === 'kb'
      ? 'digits or {updown} {leftright} · {confirm} select · {back} close'
      : '{updown} {leftright} move · {confirm} select · {back} close', ui.dev, ui.xb);
    box.appendChild(foot);
  }

  _pressKey(key, def, st, ui) {
    if (key === 'CLR') {
      this.buf = ''; this.err = false;
      if (ui.opts.audio) ui.opts.audio.uiMove();
      this._render();
      return;
    }
    if (key === 'OK') {
      if (this.buf === TERM_CODES[def.id]) { this._ok(def, st, ui); return; }
      this.err = true; this.buf = '';
      if (ui.opts.audio) ui.opts.audio.uiError();
      this._render();
      if (ui.opts.shakeAction) ui.opts.shakeAction('confirm');
      return;
    }
    if (this.buf.length < 4) {
      this.buf += key; this.err = false;
      if (ui.opts.audio) ui.opts.audio.uiMove();
      this._render();
    }
  }

  _markSel(scroll = false) {
    for (let i = 0; i < this._selEls.length; i++) this._selEls[i].classList.toggle('sel', i === this.sel);
    const el = scroll && this._selEls[this.sel];
    if (el && el.scrollIntoView) el.scrollIntoView({ block: 'nearest' });
  }

  _hoverSel(idx, ui) {
    if (this.sel === idx) return;
    this.sel = idx;
    if (idx < KP_KEYS.length) this._lastCol = idx % 3;
    if (ui.opts.audio) ui.opts.audio.uiMove();
    this._markSel();
  }

  // 2D login navigation: 3x4 digit grid wrapping horizontally, shortcut rows
  // below it; up/down hop between grid and rows, left/right are no-ops there.
  _moveLoginSel(dir) {
    const n = this.opts.length;
    let sel = this.sel;
    if (sel < KP_KEYS.length) {
      const row = Math.floor(sel / 3), col = sel % 3;
      if (dir === 'left') { this._lastCol = (col + 2) % 3; sel = row * 3 + this._lastCol; }
      else if (dir === 'right') { this._lastCol = (col + 1) % 3; sel = row * 3 + this._lastCol; }
      else if (dir === 'up') {
        if (row > 0) sel -= 3;
        else if (n > 0) { this._lastCol = col; sel = KP_KEYS.length + n - 1; }
        else sel = 9 + col;
      } else {
        if (row < 3) sel += 3;
        else if (n > 0) { this._lastCol = col; sel = KP_KEYS.length; }
        else sel = col;
      }
    } else {
      const idx = sel - KP_KEYS.length;
      if (dir === 'left' || dir === 'right') return;
      if (dir === 'up') sel = idx > 0 ? sel - 1 : 9 + Math.min(2, this._lastCol || 0);
      else sel = idx < n - 1 ? sel + 1 : Math.min(2, this._lastCol || 0);
    }
    if (sel === this.sel) return;
    this.sel = sel;
    if (this.cur.ui && this.cur.ui.opts.audio) this.cur.ui.opts.audio.uiMove();
    this._markSel(true);
  }

  _ok(def, st, ui) {
    st.flags['hack_' + def.id] = true;
    this.err = false;
    if (ui.opts.audio) ui.opts.audio.hack();
    if (ui.opts.rumble) ui.opts.rumble('hack');
    ui.toast('Access granted: ' + (def.label || def.id) + '.', true);
    this.sel = 0;
    this.tab = 0;
    this._render();
  }

  _renderSections(box, def, st, ui) {
    const tabs = document.createElement('div');
    tabs.className = 'term-tabs';
    SECTIONS.forEach((s, i) => {
      const b = document.createElement('span');
      b.className = 'term-tab' + (i === this.tab ? ' on' : '');
      b.textContent = def.id === 'term_gate' && i === 3 ? 'TALLY' : s;
      b.addEventListener('click', () => { this.tab = i; this.sel = 0; this._render(); if (this.cur.ui && this.cur.ui.opts.audio) this.cur.ui.opts.audio.uiMove(); });
      tabs.appendChild(b);
    });
    box.appendChild(tabs);
    this._selEls = [];
    this._rows(def, st, ui).forEach((r, i) => {
      const row = document.createElement('div');
      row.className = 'item-row' + (i === this.sel ? ' sel' : '');
      const name = document.createElement('span');
      name.textContent = r.label;
      const tag = document.createElement('span');
      tag.className = 'tag';
      tag.textContent = r.tag || '';
      row.append(name, tag);
      if (r.act) row.addEventListener('click', () => { this.sel = i; r.act(); });
      row.addEventListener('mouseenter', () => this._hoverSel(i, ui));
      box.appendChild(row);
      this._selEls.push(row);
    });
    const foot = document.createElement('div');
    foot.className = 'm-foot';
    foot.innerHTML = fmt('{updown} select · {l1} {r1} tab · {confirm} act · {back} close', ui.dev, ui.xb);
    box.appendChild(foot);
  }

  _devName(id) { return DEVICE_NAMES[id] || id; }

  _devStatus(dev) {
    if (!dev) return 'GONE';
    if (dev.dead) return 'DISABLED';
    if (dev.disarmed) return 'DISARMED';
    if (dev.friendly) return 'FRIENDLY';
    return 'ONLINE';
  }

  _rows(def, st, ui) {
    const rows = [];
    if (this.tab === 0) {
      if (def.id === 'term_causeway') rows.push({
        label: st.story && st.story.knows === 'yes' ? 'WORK ORDERS 4471 (I. VARGA) — read' : 'WORK ORDERS 4471 (I. VARGA) — read them',
        tag: 'your file',
        act: () => {
          if (st.story && st.story.knows === 'yes') { ui.toast('You have already read these. Every tick on your orders is filed under Licence 4471 as your signature.'); return; }
          if (this.storyAct && this.storyAct('find_orders', st)) { if (ui.opts.audio) ui.opts.audio.uiConfirm(); ui.toast('You read your own work orders. Every tick is filed under Licence 4471 as your signature.', true); }
          this._render(true);
        },
      });
      rows.push(...watchMail(def.id, st, (claim, message) => {
        st.flags.watchClaim = claim;
        st.objective = message;
        ui.opts.audio?.uiConfirm();
        ui.toast(message, true);
        this._render(true);
      }));
      for (const m of MAIL[def.id] || []) rows.push({ label: m, tag: 'archived' });
    } else if (this.tab === 1) {
      for (const [id, kind] of devicesFor(def.id, st.skills.systems)) {
        const dev = this.security.getDevice(id);
        const nm = this._devName(id);
        const held = dev && !dev.dead && !dev.disarmed && !dev.friendly && crossing(st, dev.area);
        const label = nm + ' — ' + (held ? 'WATCH HOLD' : this._devStatus(dev));
        if (!dev || dev.dead || dev.disarmed) {
          rows.push({ label, tag: 'offline' });
          continue;
        }
        rows.push({
          label,
          tag: 'disable',
          act: () => {
            this.security.setDisabled(id);
            if (ui.opts.rumble) ui.opts.rumble('hack');
            ui.toast(nm + ' switched off.');
            this._render(true);
          },
        });
        if (dev && dev.kind === 'camera' && st.skills.systems >= 4 && !dev.dead) {
          if (dev.friendly) {
            rows.push({ label: 'Marking people in this area', tag: 'Systems 4' });
            continue;
          }
          rows.push({
            label: nm + ' — make it watch for you',
            tag: 'Systems 4',
            act: () => {
              this.security.setFriendly(id);
              ui.toast(nm + ' is watching for you now. It marks everyone in its area.');
              this._render(true);
            },
          });
        }
        if (kind === 'both') {
          const load = id === 'drone_gate' ? 'stun' : 'live rounds';
          // Keep focus on a readout. A second press must not disable the new ally.
          if (dev.friendly) {
            rows.push({ label: 'Targeting hostile guards', tag: load });
            continue;
          }
          rows.push({
            label: nm + ' — turn it to your side',
            tag: load + ' · Systems 2 / Oake',
            act: () => {
              if (!(st.skills.systems >= 2 || this._gateOverride(st))) {
                if (ui.opts.audio) ui.opts.audio.uiError();
                if (ui.opts.shakeAction) ui.opts.shakeAction('confirm');
                ui.toast("You need Systems rank 2, or Brother Oake's word, to turn it to your side.");
                return;
              }
              this.security.setFriendly(id);
              ui.toast(nm + ' is on your side now.');
              this._render(true);
            },
          });
        }
      }
      if (def.id === 'term_causeway') rows.push({
        label: 'West pump watch — ' + (st.flags.westRelay ? 'ON · signal at the duct' : 'OFF · show patrol turns at the duct'),
        tag: st.flags.westRelay ? 'disconnect' : 'patch in',
        act: () => {
          st.flags.westRelay = !st.flags.westRelay;
          ui.opts.audio?.uiConfirm();
          this._render(true);
        },
      });
    } else if (this.tab === 2) {
      for (const id of DOOR_OPTS[def.id] || []) {
        const door = this.entities.getDoor(id);
        rows.push({
          label: (door ? door.def.label : id) + (door && door.unlocked ? ' — open' : ' — locked'),
          tag: 'unlock / open',
          act: () => {
            if (!door) { if (ui.opts.audio) ui.opts.audio.uiError(); ui.toast('This terminal does not control that door.'); return; }
            if (door.unlocked && door.target > 0.5) {
              if (ui.opts.audio) ui.opts.audio.uiMove();
              ui.toast('The ' + door.def.label.toLowerCase() + ' is already open.');
              return;
            }
            if (this.entities.unlockDoor(id)) {
              st.flags['unlock_' + id] = true;
              if (ui.opts.audio) ui.opts.audio.doorUnlock();
              if (ui.opts.rumble) ui.opts.rumble('door');
              ui.toast('The ' + door.def.label.toLowerCase() + ' slides open.');
            } else { if (ui.opts.audio) ui.opts.audio.uiError(); ui.toast('This terminal does not control that door.'); }
            this._render(true);
          },
        });
      }
    } else if (def.id === 'term_pump') {
      const b2 = (st.story && st.story.b2) || '';
      if (b2 === 'iso') {
        rows.push({ label: 'CHANNEL CUT OFF — GATE THREE STILL HAS POWER', tag: 'breaker B-2', act: () => ui.toast('The channel leads are lifted. The water is safe, and Gate Three still has power.') });
      } else if (b2 === 'cut') {
        rows.push({
          label: 'PUSH BREAKER B-2 BACK IN', tag: 'breaker B-2',
          act: () => {
            if (this.storyAct && this.storyAct('reset_b2', st)) { if (ui.opts.audio) ui.opts.audio.switchFlip(); ui.toast('Breaker B-2 goes back in. The channel is live again.', true); this._render(true); }
            else { if (ui.opts.audio) ui.opts.audio.uiError(); ui.toast('The terminal won\'t reset the breaker — ' + (st.story && st.story.g3k === 'yes' ? 'something else is holding it out.' : 'read the wiring plate behind Breaker B-2 first.')); }
          },
        });
      } else {
        rows.push({
          label: 'CUT CHANNEL CURRENT', tag: 'breaker B-2',
          act: () => {
            if (this.storyAct && this.storyAct('pull_b2', st)) { if (ui.opts.audio) ui.opts.audio.switchFlip(); ui.toast('Breaker B-2 trips. The channel goes dark, and the water is safe to cross.', true); this._render(true); }
            else { if (ui.opts.audio) ui.opts.audio.uiError(); ui.toast('The terminal won\'t trip the breaker.'); }
          },
        });
      }
    } else {
      if (def.id === 'term_gate' && !st.ending) {
        rows.push({
          label: st.story?.met ? 'RETURN TO THE LAST ENTRY' : 'OPEN THE LAST ENTRY',
          tag: 'the Tally',
          act: () => {
            st.flags.foundLedger = true;
            st.flags.note_note_final_ledger = true;
            ui.hideModal(true);
            if (ui.opts.dialogue) ui.opts.dialogue.talk('shrine');
          },
        });
      }
      for (const t of barrierStatus(st.story)) rows.push({ label: t, tag: 'live' });
    }
    return rows;
  }

  rerender() { if (this.cur) this._render(true); }

  // ---------- input ----------
  _moveSel(dir, len) {
    if (len <= 0) return;
    const next = (this.sel + dir + len) % len;
    if (next === this.sel) return;
    this.sel = next;
    if (this.cur && this.cur.ui && this.cur.ui.opts.audio) this.cur.ui.opts.audio.uiMove();
    this._markSel(true);
  }

  handleKey(code) {
    const { def, state: st, ui } = this.cur;
    if (!st) return;
    if (code === 'Escape') { ui.hideModal(); return; }
    if (!this._unlocked(st)) {
      if (/^Digit[0-9]$/.test(code) && this.buf.length < 4) { this.buf += code.slice(5); this.err = false; this._render(); return; }
      if (/^Numpad[0-9]$/.test(code) && this.buf.length < 4) { this.buf += code.slice(6); this.err = false; this._render(); return; }
      if (code === 'Backspace') { this.buf = this.buf.slice(0, -1); this.err = false; this._render(); return; }
      if (code === 'KeyW' || code === 'ArrowUp') { this._moveLoginSel('up'); return; }
      if (code === 'KeyS' || code === 'ArrowDown') { this._moveLoginSel('down'); return; }
      if (code === 'KeyA' || code === 'ArrowLeft') { this._moveLoginSel('left'); return; }
      if (code === 'KeyD' || code === 'ArrowRight') { this._moveLoginSel('right'); return; }
      if (code === 'Enter' || code === 'KeyF') {
        if (this.buf.length === 4) this._pressKey('OK', def, st, ui);
        else if (this.sel >= KP_KEYS.length) { const o = this.opts[this.sel - KP_KEYS.length]; if (o) o.act(); }
        else this._pressKey(KP_KEYS[this.sel], def, st, ui);
        return;
      }
      return;
    }
    const len = Math.max(1, this._rows(def, st, ui).length);
    if (code === 'KeyW' || code === 'ArrowUp') { this._moveSel(-1, len); return; }
    else if (code === 'KeyS' || code === 'ArrowDown') { this._moveSel(1, len); return; }
    else if (code === 'KeyA' || code === 'ArrowLeft' || code === 'KeyQ') { this.tabShift(-1); return; }
    else if (code === 'KeyD' || code === 'ArrowRight' || code === 'KeyE') { this.tabShift(1); return; }
    else if (code === 'Enter' || code === 'KeyF') {
      const r = this._rows(def, st, ui)[this.sel];
      if (r && r.act) r.act();
    }
  }

  handlePad(name) {
    const { def, state: st, ui } = this.cur;
    if (!st) return;
    if (name === 'back') { ui.hideModal(); return; }
    if (!this._unlocked(st)) {
      if (name === 'up' || name === 'down' || name === 'left' || name === 'right') { this._moveLoginSel(name); return; }
      if (name === 'confirm') {
        if (this.sel < KP_KEYS.length) this._pressKey(KP_KEYS[this.sel], def, st, ui);
        else { const o = this.opts[this.sel - KP_KEYS.length]; if (o) o.act(); }
      }
      return;
    }
    const len = Math.max(1, this._rows(def, st, ui).length);
    if (name === 'up') { this._moveSel(-1, len); return; }
    else if (name === 'down') { this._moveSel(1, len); return; }
    else if (name === 'left') { this.tabShift(-1); return; }
    else if (name === 'right') { this.tabShift(1); return; }
    else if (name === 'confirm') {
      const r = this._rows(def, st, ui)[this.sel];
      if (r && r.act) r.act();
    }
  }
}
