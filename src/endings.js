// endings.js — S4: the quiet two-stage epilogue and the controls reference sheet.
// The ending text comes entirely from ./story/endings.js epilogue(s); stage 1 reads
// it paragraph by paragraph at the reader's pace, stage 2 summarises the shift in
// plain English and offers the way back to the last autosave. Renders into
// #ending-modal and #controls-modal.
import { fmt, CONTROLS } from './prompts.js';
import { epilogue } from './story/endings.js';
import { recordPara, recordRow } from './aftermath.js';
import { NARRATOR } from './voice.js';
import { MIN_SAMPLE, normalizeChoices } from './stats_schema.js';
import { buildReport, submitChoiceReport, loadChoiceStats, getChoiceShare } from './choice_stats.js';

// The voices' licence asks for this wherever they are heard.
function credit() {
  const c = document.createElement('div');
  c.className = 'm-foot';
  c.textContent = 'Voices: Built with Fish Audio. People: Microsoft Rocketbox. Pistol, props and surfaces: Poly Haven.';
  return c;
}

export class Endings {
  constructor(save, audio) {
    this.save = save;
    this.audio = audio;
    this.ai = null;
    this.voice = null;     // the spoken endings, set by main
    this.getSettings = null;
    this._stats = null;
    this.phase = null;
    this.sel = 0;
    this.current = null;   // the epilogue object from story/endings.js
    this.state = null;
    this.ui = null;
    this.stage = 'paras';  // S4: 'paras' reads the epilogue, 'summary' shows the run
    this.step = 0;
  }

  _snd(name) { if (this.audio && this.audio[name]) this.audio[name](); }

  // ---------- epilogue ----------
  showEpilogue(state, ui) {
    if (!state || !state.story || !state.story.ending) return;   // no ending, no epilogue
    this.state = state;
    this.ui = ui;
    const ep = epilogue(state.story), more = recordPara(state.flags.crime);
    if (more) ep.paras = [...ep.paras, more];
    this.current = ep;
    this.phase = 'epilogue';
    this.stage = 'paras';
    this.step = 0;
    this.sel = 0;
    const counts = this._counts(state);
    const report = buildReport(state, ep, counts);
    const cfg = this.getSettings ? this.getSettings() : null;
    submitChoiceReport(state, report, cfg);
    this._stats = null;
    loadChoiceStats(cfg).then((st) => {
      this._stats = st;
      if (this.stage === 'summary' && this.phase === 'epilogue') this._renderEpilogue();
    });
    if (this.audio) this.audio.ending(state.story.ending);
    this._renderEpilogue();
    ui._openModal('ending');
  }

  getCurrent() {
    if (this.current && this.ui && this.ui.modal === 'ending') {
      return { title: this.current.title, water: this.current.water, paras: this.current.paras.slice() };
    }
    return null;
  }

  // Each paragraph is read out as it appears, and once only if it is redrawn.
  _read() {
    if (!this.voice) return;
    const p = this.current.paras, i = Math.min(this.step, p.length - 1);
    if (this._reading === p[i]) return;
    this._reading = p[i];
    this.voice.say(NARRATOR, [p[i]]);
    if (p[i + 1]) this.voice.prepare(NARRATOR, [p[i + 1]]);
  }
  _hush() { this._reading = null; if (this.voice) this.voice.stop(); }

  reset() { if (this.current) this._hush(); this.current = null; this.phase = null; this.sel = 0; this.stage = 'paras'; this.step = 0; }

  _counts(state) {
    let dead = 0;
    let down = 0;
    if (this.ai) {
      for (const n of this.ai.npcs) {
        if (n.state === 'dead') dead++;
        else if (n.state === 'unconscious') down++;
      }
    }
    let hacked = 0;
    let notes = 0;
    for (const k of Object.keys(state.flags)) {
      if (k.indexOf('hack_') === 0) hacked++;
      if (k.indexOf('note_') === 0) notes++;
    }
    return { dead, down, hacked, notes };
  }

  // S4 + Actuarial Ledger: 10 pivotal Shift Record choices + 7 additional Varga
  // choices under "Also on your file", mapped to raw schema keys for comparison.
  _summaryRows(state) {
    const s = state.story;
    const ep = this.current;
    const c = this._counts(state);
    const norm = normalizeChoices(state, ep, c);
    const water = ep.water === 'dry' ? 'Dry — all four gates shut in time'
      : ep.water === 'knee' ? 'Knee-deep — the barrier only just held'
      : s.g3 === 'shut' && s.kestrel === 'calder'
        ? 'Flooded — nobody shut Gates One, Two and Four'
        : 'Flooded — Gate Three was never shut';
    const b2 = s.b2 === 'iso' ? 'Left in — channel cut off, Gate Three kept its power'
      : s.b2 === 'cut' ? 'Pulled — Gate Three lost its power' : 'Left in';
    const orders = s.protest === 'yes' ? 'Struck — you withdrew your signature'
      : s.knows === 'yes' ? 'You knew they were signatures, and let them stand' : 'Accepted — you never learned they were signatures';
    const pivotal = [
      { label: 'Outcome', text: ep.title, statKey: 'ending', statVal: norm.ending },
      { label: 'Lowside', text: water, statKey: 'water', statVal: norm.water },
      { label: 'Breaker B-2', text: b2, statKey: 'b2', statVal: norm.b2 },
      { label: 'Work orders', text: orders, statKey: 'orders', statVal: norm.orders },
      {
        label: 'Mara Solis',
        text: s.mara === 'dead' ? 'Dead — Ida Vale takes the file at nine'
          : s.defied === 'yes' || ['keep', 'arrears', 'open', 'adjust'].includes(s.ending) ? 'Switched your riders off'
          : 'Still on your line — your riders are reporting',
        statKey: 'mara', statVal: norm.mara,
      },
      {
        label: 'Nadia Rook',
        text: s.nadia === 'friend' ? 'Still on Ferry 04, awake and angry'
          : s.nadia === 'squeezed' ? 'Cast off before dawn, nobody knows where'
          : s.nadia === 'sold' ? 'Sold to Calder — the ferry was found empty'
          : s.nadia === 'dead' ? 'Dead — listed on your schedule as salvage'
          : s.nadia === 'met' ? 'Met once, on the ferry' : 'Never met',
        statKey: 'nadia', statVal: norm.nadia,
      },
      {
        label: 'Sgt. Hal Kestrel',
        text: s.kestrel === 'dead' ? 'Dead — the Guard shut the gates without him'
          : s.kestrel === 'calder' ? 'Took Calder\'s offer — no relief crew came'
          : s.kestrel === 'truth' ? 'Kept his post — nine names are entered under your licence'
          : s.kestrel === 'forced' ? 'Held at gunpoint — his log calls you armed and rude'
          : s.kestrel === 'bribed' ? 'Let you through for a med kit — still unpaid' : 'Never met',
        statKey: 'kestrel', statVal: norm.kestrel,
      },
      {
        label: 'Dr. Tomas Vance',
        text: s.vance === 'helped' ? 'Cut the channel for you — still checks the motor'
          : s.vance === 'statement' ? 'Signed a two-page statement'
          : s.vance === 'robbed' ? 'Robbed — he left the breaker unguarded'
          : s.vance === 'dead' ? 'Dead — found in front of the breaker cabinet' : 'Never met',
        statKey: 'vance', statVal: norm.vance,
      },
      {
        label: 'Brother Oake',
        text: s.oake === 'sworn' ? 'You gave him your word'
          : s.oake === 'honest' ? 'You were honest with him — he opened the door'
          : s.oake === 'threat' ? 'Threatened — the hall emptied'
          : s.oake === 'dead' ? 'Dead — nobody left to keep the rhythm' : 'Never met',
        statKey: 'oake', statVal: norm.oake,
      },
      {
        label: 'Calder kit',
        text: s.kit === 'taken' ? 'Accepted Calder\'s pistol and charge cell'
          : s.kit === 'refused' ? 'Refused the client\'s gun'
          : 'Never answered the offer',
        statKey: 'kit', statVal: norm.kit,
      },
    ];
    const secondary = [
      {
        label: 'Renn\'s recorder',
        text: s.renn === 'yes' ? 'Recovered from Ferry 04' : 'Left unrecovered',
        statKey: 'renn', statVal: norm.renn,
      },
      {
        label: 'Hall headcount',
        text: s.count === 'told' ? 'Reported forty-three people'
          : s.count === 'empty' ? 'Told the file the turbine hall was empty'
          : s.count === 'refused' ? 'Refused to give a number'
          : 'Never asked for a count',
        statKey: 'count', statVal: norm.count,
      },
      {
        label: 'Clerk confession',
        text: s.confessed === 'yes' ? 'Oake typed the order into the log' : 'Not filed',
        statKey: 'confessed', statVal: norm.confessed,
      },
      {
        label: 'Manual crank',
        text: s.crank === 'used' ? 'Forty-three people shut Gate Three by hand'
          : s.crank === 'yes' ? 'Pressure held ready, never used'
          : 'Never arranged',
        statKey: 'crank', statVal: norm.crank,
      },
      {
        label: 'Barrier alliance',
        text: s.allied === 'yes' ? 'The Kneeling stood the bars with the Guard' : 'No alliance formed',
        statKey: 'allied', statVal: norm.allied,
      },
      {
        label: 'Guard crew',
        text: s.crew === 'thin' ? 'Thinned — four or more dead' : 'Intact for handover',
        statKey: 'crew', statVal: norm.crew,
      },
      {
        label: 'Casualties',
        text: c.dead === 0 && c.down === 0 ? 'None — clean shift'
          : c.dead + ' killed · ' + c.down + ' knocked out',
        statKey: 'casualties', statVal: norm.casualties,
      },
    ];
    if (state.flags.crime) {
      const rr = recordRow(state.flags.crime);
      secondary.push({ label: rr[0], text: rr[1], statKey: null, statVal: null });
    }
    secondary.push({
      label: 'Fieldwork',
      text: c.hacked + ' terminals opened · ' + c.notes + ' notes read',
      statKey: null, statVal: null,
    });
    return { pivotal, secondary };
  }

  _renderLedgerRow(entry, stats, showAlt) {
    const row = document.createElement('div');
    row.className = 'ledger-row';
    const top = document.createElement('div');
    top.className = 'ledger-top';
    const left = document.createElement('div');
    left.className = 'ledger-left';
    const keyEl = document.createElement('span');
    keyEl.className = 'ledger-key';
    keyEl.textContent = entry.label;
    const valEl = document.createElement('span');
    valEl.className = 'ledger-val';
    valEl.textContent = entry.text;
    left.append(keyEl, valEl);
    top.appendChild(left);

    const share = entry.statKey ? getChoiceShare(stats, entry.statKey, entry.statVal) : null;
    if (share) {
      const right = document.createElement('div');
      right.className = 'ledger-right';
      if (share.rarity === 'rare' || share.rarity === 'majority') {
        const badge = document.createElement('span');
        badge.className = 'ledger-badge ' + share.rarity;
        badge.textContent = share.rarity === 'rare' ? 'RARE' : 'MAJORITY';
        right.appendChild(badge);
      }
      const pct = document.createElement('span');
      pct.className = 'ledger-pct';
      pct.textContent = share.pct + '% chose this';
      right.appendChild(pct);
      top.appendChild(right);
      row.appendChild(top);

      const track = document.createElement('div');
      track.className = 'ledger-track';
      const fill = document.createElement('div');
      fill.className = 'ledger-fill' + (share.rarity === 'rare' ? ' rare' : '');
      fill.style.setProperty('--p', String(share.share.toFixed(3)));
      track.appendChild(fill);
      row.appendChild(track);

      if (showAlt && share.runnerUp) {
        const alt = document.createElement('div');
        alt.className = 'ledger-alt';
        alt.textContent = 'Most other adjusters: ' + share.runnerUp.label + ' (' + share.runnerUp.pct + '%)';
        row.appendChild(alt);
      }
    } else {
      row.appendChild(top);
    }
    return row;
  }

  // S4: the way out of a shift — the last autosave first.
  _actions(state, ui) {
    const acts = [];
    acts.push({
      label: 'Chapter 2: High Water — Follow Development →',
      run: () => { window.open('https://github.com/itrimble/remnantshrugged#chapter-2-high-water', '_blank', 'noopener'); },
    });
    if (this.save && this.save.read('auto')) {
      acts.push({
        label: 'Return to Last Autosave — ' + this.save.meta('auto'),
        run: () => { ui.hideModal(true); if (ui.opts.onLoadAuto) ui.opts.onLoadAuto(); },
      });
    }
    if (this.save && this.save.read('manual')) {
      acts.push({
        label: 'Load Manual Save — ' + this.save.meta('manual'),
        run: () => { ui.hideModal(true); if (ui.opts.onLoadManual) ui.opts.onLoadManual(); },
      });
    }
    acts.push({
      label: 'Play Again',
      run: () => { ui.hideModal(true); if (ui.opts.onPlayAgain) ui.opts.onPlayAgain(); },
    });
    acts.push({
      label: 'Return to Title',
      run: () => { ui.hideModal(true); if (ui.opts.onReturnTitle) ui.opts.onReturnTitle(); },
    });
    return acts;
  }

  _markActs() { const r = this._actRows || []; for (let k = 0; k < r.length; k++) r[k].classList.toggle('sel', k === this.sel); }

  _advance() {
    if (this.step >= this.current.paras.length - 1) this._toCoda();
    else { this.step++; this._renderEpilogue(); this._snd('endStep'); }
  }

  _toCoda() {
    this._hush();
    this.stage = 'coda';
    this._renderEpilogue();
    this._snd('lineRing');
    this._snd('tapeClick');
  }

  _toSummary() { this._hush(); this.stage = 'summary'; this.sel = 0; this._renderEpilogue(); this._snd('uiMove'); }

  _codaLead(water) {
    if (water === 'dry') return 'Every wall in Lowside is bone dry. Someone still pasted eleven thousand yellow eviction notices over dry brick before dawn — printed at nine last night, three hours before you stepped off the ferry.';
    if (water === 'knee') return 'Water sits knee-deep on the tram square, and eleven thousand yellow eviction notices are already drying above the salt line — printed at nine last night, before the gates even moved.';
    return 'Four metres of harbour water fills the market arches. Above the tide line, fresh paste holds eleven thousand yellow eviction notices — printed at nine last night, before you ever reached Saltgate.';
  }

  _renderEpilogue() {
    const state = this.state;
    const ui = this.ui;
    const ep = this.current;
    const sheet = ui.el.ending;
    sheet.innerHTML = '';
    const box = document.createElement('div');
    box.className = 'sheet' + (this.stage === 'summary' ? ' end-summary-in ledger-wide' : '');
    const kick = document.createElement('div');
    kick.className = 'm-kicker';
    kick.textContent = 'Dawn status filings · 05:00';
    const h2 = document.createElement('h2');
    h2.textContent = ep.title;
    box.append(kick, h2);
    const rule = document.createElement('div');
    rule.className = 'm-rule';
    box.appendChild(rule);
    if (this.stage === 'paras') {
      this._read();
      // S4: one paragraph at a time, at the reader's own pace
      const para = document.createElement('div');
      para.className = 'm-body end-para end-para-active';
      para.textContent = ep.paras[Math.min(this.step, ep.paras.length - 1)];
      box.appendChild(para);
      const prog = document.createElement('div');
      prog.className = 'end-progress';
      prog.textContent = (Math.min(this.step, ep.paras.length - 1) + 1) + ' / ' + ep.paras.length;
      box.appendChild(prog);
      box.onclick = () => this._advance();
    } else if (this.stage === 'coda') {
      kick.textContent = '05:20 · LOWSIDE · EAR-LINE INTERRUPT';
      h2.textContent = 'Chapter 2: High Water';
      const lead = document.createElement('div');
      lead.className = 'm-body end-para end-para-active';
      lead.textContent = this._codaLead(ep.water);
      const notice = document.createElement('div');
      notice.style.cssText = 'margin:14px 0;padding:12px 14px;border:1px solid #f2c14e;border-left:4px solid #f2c14e;background:rgba(242,193,78,0.08);font:600 13px/1.5 ui-monospace,SFMono-Regular,Menlo,monospace;color:#f6e2a6;letter-spacing:0.02em';
      notice.textContent = 'TOTAL LOSS — ALL LEASES EXPIRED AT DAWN · Effective on delivery of the original lease roll to the Registry by 12:00 noon · ALL ENQUIRIES TO ADJUSTER 4471.';
      const hook = document.createElement('div');
      hook.className = 'm-body end-para';
      hook.textContent = 'Your dead earpiece clicks open. Half a brass tram bell rings through static, clipped off mid-stroke — and a voice you pulled out from under a flooded ramp speaks into your ear:';
      const quote = document.createElement('div');
      quote.style.cssText = 'margin:10px 0 14px;padding:10px 14px;border-left:3px solid #6ec6b8;color:#eaf0e6;font-style:italic;font-size:17px;line-height:1.45';
      quote.textContent = '“The left door sticks, Varga. Give it a shove with your hip. And before you sign anything at noon — read your own file from Harrow Street.”';
      const tag = document.createElement('div');
      tag.className = 'end-progress';
      tag.textContent = 'CARRIER LOST · YOUR SALTGATE CHOICES CARRY INTO CHAPTER 2: HIGH WATER';
      box.append(lead, notice, hook, quote, tag);
      box.onclick = () => this._toSummary();
    } else {
      const cfg = this.getSettings ? this.getSettings() : null;
      const stats = this._stats;
      const hasSample = stats && typeof stats.n === 'number' && stats.n >= (stats.minSample || MIN_SAMPLE);
      const bar = document.createElement('div');
      bar.className = 'end-ledger-bar';
      const barText = document.createElement('span');
      barText.textContent = hasSample
        ? 'ACTUARIAL COMPARISON · n = ' + stats.n.toLocaleString() + ' SHIFTS · ' + (stats.source === 'live' ? 'LIVE' : 'BASELINE SAMPLE')
        : 'SHIFT RECORD · COLLECTING SAMPLE (n ≥ ' + MIN_SAMPLE + ' REQUIRED)';
      const privBtn = document.createElement('button');
      privBtn.type = 'button';
      const sharingOn = !!(cfg && cfg.shareChoices);
      privBtn.className = 'end-privacy-btn' + (sharingOn ? ' on' : '');
      privBtn.textContent = 'Anonymous sharing: ' + (sharingOn ? 'On' : 'Off');
      privBtn.title = 'Opt in to send 1 random run ID + 17 choice keys (no account or save data).';
      privBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        const next = !(this.getSettings && this.getSettings().shareChoices);
        if (window.__rs && typeof window.__rs.graphics === 'function') {
          window.__rs.graphics({ shareChoices: next });
        } else if (cfg) {
          cfg.shareChoices = next;
        }
        this._renderEpilogue();
      });
      bar.append(barText, privBtn);
      box.appendChild(bar);

      const { pivotal, secondary } = this._summaryRows(state);
      const head = document.createElement('div');
      head.className = 'm-kicker end-head';
      head.textContent = 'What you did';
      box.appendChild(head);
      for (const entry of pivotal) {
        box.appendChild(this._renderLedgerRow(entry, stats, true));
      }
      const subHead = document.createElement('div');
      subHead.className = 'm-kicker end-head end-subhead';
      subHead.textContent = 'Also on your file';
      box.appendChild(subHead);
      for (const entry of secondary) {
        box.appendChild(this._renderLedgerRow(entry, stats, false));
      }
      const actHead = document.createElement('div');
      actHead.className = 'm-kicker end-head';
      actHead.textContent = 'What next';
      box.appendChild(actHead);
      this._actRows = [];
      this._actions(state, ui).forEach((a, i) => {
        const row = document.createElement('div');
        row.className = 'item-row' + (i === this.sel ? ' sel' : '');
        const name = document.createElement('span');
        name.textContent = a.label;
        row.appendChild(name);
        row.addEventListener('click', () => { this.sel = i; a.run(); });
        row.addEventListener('mouseenter', () => { if (this.sel !== i) { this.sel = i; this._snd('uiMove'); this._markActs(); } });
        box.appendChild(row);
        this._actRows.push(row);
      });
    }
    const foot = document.createElement('div');
    foot.className = 'm-foot';
    foot.innerHTML = this.stage === 'paras'
      ? fmt((this.step > 0 ? '{updown} re-read · ' : '') + '{confirm} continue · {back} summary', ui.dev, ui.xb)
      : this.stage === 'coda'
        ? fmt('{confirm} shift summary · {back} skip', ui.dev, ui.xb)
        : fmt('{updown} choose · {confirm} confirm', ui.dev, ui.xb);
    box.appendChild(foot);
    if (this.stage === 'paras' || this.stage === 'coda') box.appendChild(credit());
    sheet.appendChild(box);
  }

  // ---------- controls sheet ----------
  showControls(ui, silent) {
    this.ui = ui;
    this.phase = 'controls';
    const sheet = ui.el.controls;
    sheet.innerHTML = '';
    const box = document.createElement('div');
    box.className = 'sheet';
    const kick = document.createElement('div');
    kick.className = 'm-kicker';
    kick.textContent = 'Controls';
    const h2 = document.createElement('h2');
    h2.textContent = ui.dev === 'pad' ? 'Controller' : 'Keyboard & mouse';
    box.append(kick, h2);
    const rule = document.createElement('div');
    rule.className = 'm-rule';
    box.appendChild(rule);
    const xb = !!(ui.opts.getPadXbox && ui.opts.getPadXbox());
    const devKick = document.createElement('div');
    devKick.className = 'm-kicker';
    devKick.textContent = ui.dev === 'pad' ? (xb ? 'Xbox pad' : 'DualShock 4') : 'Keyboard & mouse';
    box.appendChild(devKick);
    const grid = document.createElement('div');
    grid.className = 'ctrl-grid';
    const rows = ui.dev === 'pad' ? CONTROLS.pad : CONTROLS.kb;
    const mid = Math.ceil(rows.length / 2);
    for (const half of [rows.slice(0, mid), rows.slice(mid)]) {
      const cbox = document.createElement('div');
      cbox.className = 'ctrl-col';
      for (const pair of half) {
        const row = document.createElement('div');
        row.className = 'ctrl-row';
        const k = document.createElement('span');
        k.textContent = pair[0];
        const v = document.createElement('span');
        v.className = 'tag';
        v.innerHTML = fmt(pair[1], ui.dev === 'pad' ? 'pad' : 'kb', xb);
        row.append(k, v);
        cbox.appendChild(row);
      }
      grid.appendChild(cbox);
    }
    box.appendChild(grid);
    const foot = document.createElement('div');
    foot.className = 'm-foot';
    foot.innerHTML = fmt(this.ui.dev === 'pad' ? '{back} / {confirm} — close' : '{back} / {confirm} / click — close', this.ui.dev, this.ui.xb);
    box.appendChild(foot);
    box.appendChild(credit());
    sheet.appendChild(box);
    if (silent) return;
    sheet.onclick = () => ui.hideModal(true);
    ui._openModal('controls');
    this._snd('uiConfirm');
  }

  rerender() {
    if (this.phase === 'epilogue' && this.current) this._renderEpilogue();
    else if (this.phase === 'controls' && this.ui) this.showControls(this.ui, true);
  }

  // ---------- input ----------
  handleKey(code) {
    const ui = this.ui;
    if (!ui) return;
    if (this.phase === 'epilogue' && this.current) {
      if (this.stage === 'paras') {
        // S4: Escape never dismisses the epilogue — it only skips to the summary
        if (code === 'Enter' || code === 'Space' || code === 'KeyF' || code === 'ArrowRight' || code === 'KeyD'
          || code === 'ArrowDown' || code === 'KeyS') this._advance();
        else if (this.step > 0 && (code === 'ArrowLeft' || code === 'KeyA' || code === 'ArrowUp' || code === 'KeyW')) { this.step--; this._renderEpilogue(); this._snd('uiMove'); }
        else if (code === 'Escape' || code === 'KeyB') this._toSummary();
        return;
      }
      if (this.stage === 'coda') {
        if (code === 'Enter' || code === 'Space' || code === 'KeyF' || code === 'ArrowRight' || code === 'KeyD'
          || code === 'ArrowDown' || code === 'KeyS' || code === 'Escape' || code === 'KeyB') this._toSummary();
        else if (code === 'ArrowLeft' || code === 'KeyA' || code === 'ArrowUp' || code === 'KeyW') { this.stage = 'paras'; this._renderEpilogue(); this._snd('uiMove'); }
        return;
      }
      const acts = this._actions(this.state, ui);
      const n = acts.length;
      if (code === 'KeyW' || code === 'ArrowUp') { this.sel = (this.sel + n - 1) % n; this._markActs(); this._snd('uiMove'); }
      else if (code === 'KeyS' || code === 'ArrowDown') { this.sel = (this.sel + 1) % n; this._markActs(); this._snd('uiMove'); }
      else if (code === 'Enter' || code === 'Space' || code === 'KeyF') acts[this.sel].run();
      return;
    }
  }

  handlePad(name) {
    const ui = this.ui;
    if (!ui) return;
    if (this.phase === 'epilogue' && this.current) {
      if (this.stage === 'paras') {
        if (name === 'confirm' || name === 'right' || name === 'down') this._advance();
        else if (this.step > 0 && (name === 'left' || name === 'up')) { this.step--; this._renderEpilogue(); this._snd('uiMove'); }
        else if (name === 'back') this._toSummary();
        return;
      }
      if (this.stage === 'coda') {
        if (name === 'confirm' || name === 'right' || name === 'down' || name === 'back') this._toSummary();
        else if (name === 'left' || name === 'up') { this.stage = 'paras'; this._renderEpilogue(); this._snd('uiMove'); }
        return;
      }
      const acts = this._actions(this.state, ui);
      const n = acts.length;
      if (name === 'up') { this.sel = (this.sel + n - 1) % n; this._markActs(); this._snd('uiMove'); }
      else if (name === 'down') { this.sel = (this.sel + 1) % n; this._markActs(); this._snd('uiMove'); }
      else if (name === 'confirm') acts[this.sel].run();
      return;
    }
  }
}
