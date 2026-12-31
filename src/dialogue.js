// dialogue.js — S1: the conversation window, driven 100% by the immutable
// ./story/ files through story_engine.js. One unified entry point talk(id):
// eligibility, once-memory, start selection, node do, text(), option if/need
// filtering, choice do/fx/go, line:true ear calls and [stage] direction
// styling. Mouse, keyboard and gamepad all route through choose(i).
import { fmt } from './prompts.js';
import { text, test } from './story/state.js';
import { CONVS, canTalk, autoForArea, resolveWho, applyDo, applyFx } from './story_engine.js';
import { recordWorkOrder } from './work_orders.js';
import { gapIn } from './missing.js';
import { pieces, PLAYER } from './voice.js';
import { EarLine } from './line/channel.js';

// Split on [square-bracket] stage directions and wrap each in its own span so
// the raw textContent stays intact while the styling differs.
function appendStyledText(parent, str) {
  for (const part of String(str).split(/(\[[^\]]+\])/g)) {
    if (!part) continue;
    if (/^\[[^\]]+\]$/.test(part)) {
      const sp = document.createElement('span');
      sp.className = 'dlg-stage';
      sp.textContent = part;
      parent.appendChild(sp);
    } else parent.appendChild(document.createTextNode(part));
  }
}

export class Dialogue {
  constructor(items, entities, ai, skills, hooks) {
    this.items = items;
    this.entities = entities;
    this.ai = ai;
    this.skills = skills;
    this.hooks = hooks || {};
    this.st = null;
    this.ui = null;
    this.active = null;   // { id, conv, nodeId, who, text, opts }
    this.npc = null;
    this.sel = 0;
    this._trans = false;  // S2: true while a node transition applies its do/fx
    this.onEnding = null;
    this.radio = new EarLine(this);
  }

  _snd(name, ...args) {
    const a = this.ui && this.ui.opts ? this.ui.opts.audio : null;
    if (a && a[name]) a[name](...args);
  }

  // Single unified entry point. Returns false when the script disallows it.
  talk(id, npc = null) {
    if (!this.st || !this.ui) return false;
    if (!canTalk(id, this.st)) return false;
    if (this.npc) { this.npc.talking = false; this.npc = null; }
    const conv = CONVS[id];
    if (id === 'mara' && this.ui.el) this.radio.prepare();
    if (conv.once && !this.st.storyDone.includes(id)) this.st.storyDone.push(id);
    const s = this.st.story;
    const start = conv.start.find((e) => test(e.if, s));
    this.active = { id, conv };
    if (!conv.line) {
      const live = npc || this.ai.npcs.find((n) => n.dialogueId === id && !n.gone);
      if (live) { this.npc = live; live.talking = true; }
    }
    if (conv.line) { if (!this._autoRing) this._snd('lineRing'); this._autoRing = false; }
    this._enterNode(start.go);
    this._render();
    this._snd('dlgOpen');
    if (this.ui.opts.rumble) this.ui.opts.rumble('dialogue');
    this.ui._openModal('dlg');
    return true;
  }

  // Player interaction: resolve the conversation id from the target and talk.
  show(target, state, ui) {
    this.st = state;
    this.ui = ui;
    const id = typeof target === 'string' ? target : (target && target.dialogueId) || null;
    if (!id) return false;
    const npc = target && target.dialogueId ? target : null;
    if (npc && this.aftermath && this.aftermath.refuses(npc)) return false;
    return this.talk(id, npc);
  }

  openAutoForArea(area) {
    if (!this.st || !this.ui) return false;
    const id = autoForArea(area, this.st);
    return id ? this.talk(id) : false;
  }

  // P1: natural walk-ins ring the ear-line at once and open 0.45 s later while
  // the player is still active; teleport, load, pause and reset all cancel.
  scheduleAutoForArea(area, delay = 0.45) {
    if (!this.st || !this.ui) return false;
    const id = autoForArea(area, this.st);
    if (!id) return false;
    this._autoRing = true;
    this._snd('lineRing');
    this.radio.ring(resolveWho(CONVS[id], {}, this.st.story));
    this._pendingAuto = { area, t: delay };
    return true;
  }

  tickPendingAuto(dt) {
    this.radio.update(dt);
    if (this.active?.outgoing && !(this.voice.busy && this.voice.mine)) this._hearReply();
    const p = this._pendingAuto;
    if (!p) return;
    p.t -= dt;
    if (p.t > 0) return;
    this._pendingAuto = null;
    if (this.st && this.ui && this.st.area === p.area && !this.ui.modal && !this.ui.menu && this.openAutoForArea(p.area)) return;
    this._autoRing = false;
    if (this.radio.window.mode === 'ring') this.radio.window.hide();
  }

  cancelPendingAuto() {
    this._pendingAuto = null;
    this._autoRing = false;
    if (this.ui?.menu === 'pause') this.radio.speaker(null);
    else this.radio.reset();
  }

  // Enter a node: apply its do first, then resolve who/text and filter opts.
  _enterNode(nodeId) {
    const conv = this.active.conv;
    const node = conv.nodes[nodeId];
    this.active.nodeId = nodeId;
    applyDo(node.do, this.st, this.hooks);
    // S2: the world reconciles, but a node transition never closes the window —
    // the script's own go targets (Oake's threat line, the fight) are deliberate.
    this._trans = true;
    if (this.hooks.onStoryChange) this.hooks.onStoryChange();
    this._trans = false;
    const s = this.st.story;
    this.active.who = resolveWho(conv, node, s);
    this.active.text = text(node.say, s);
    this.active.opts = (node.opts || []).filter((o) =>
      test(o.if, s) && (!o.need || this.st.inventory.some((e) => e.id === o.need)));
    this.sel = 0;
    // S3: a node's hud line becomes a work order the moment it renders
    if (node.hud) { recordWorkOrder(this.st, node.hud); if (this.ui) this.ui.updateWorkOrder(this.st); }
    // node-turn audio: each speaker identity carries its own voice
    const sp = this._resolveSpeaker();
    // The desk can also cut into a shrine conversation. Mara herself is
    // standing in that doorway, so only the desk needs a camera there.
    this.active.remote = !!conv.line || this.active.who === 'Calder desk';
    if (this.ui?.el) this.radio.speaker(this.active.remote ? this.active.who : null, nodeId);
    const hold = this.active.id === 'lineCamp' && nodeId === 'change' ? .69 : 0;
    this.spoken = !!this.voice && this.voice.say(this.active.who, pieces(node.say, s), { line: this.active.remote, first: this._mine, hold });
    this.active.outgoing = this.spoken && this.voice.mine && this._mine;
    this._mine = null;
    if (this.voice) for (const o of this.active.opts) {
      const next = o.go && conv.nodes[o.go];
      this.voice.prepare(PLAYER, [o.t]);
      if (next) this.voice.prepare(resolveWho(conv, next, s), pieces(next.say, s));
    }
    if (!conv.line && this.active.who !== this._lastWho) {
      if (this.active.who === 'Tally') this._snd('tallySpeak');
      else if (this.active.who === 'Recorder') this._snd('tapeClick');
      else if (this.active.who === 'HUD') this._snd('ridersOff');
      else if (!this.spoken) this._snd('voiceBlip', sp ? sp.archetype : undefined);
    }
    this._lastWho = this.active.who;
    // S3: the stage frames whoever is speaking — Mara can be the shrine's voice
    if (this.stage) this.stage.setSpeaker(sp);
  }

  // S3: who is on screen — the live contact, or Mara at the shrine doorway.
  // Line calls (radio, HUD, the Calder desk) have no one to frame.
  _resolveSpeaker() {
    if (!this.active || this.active.conv.line) return null;
    if (this.npc && !this.npc.gone && this.npc.state !== 'dead') return this.npc;
    if (this.active.id === 'shrine' && this.active.who === 'Mara Solis') {
      const m = this.ai.npcs.find((n) => n.id === 'npc_mara');
      if (m && !m.gone && m.state !== 'dead') return m;
    }
    return null;
  }

  // The contract line() reads: current node, speaker, body and option labels.
  line() {
    if (!this.active || !this.ui || this.ui.modal !== 'dlg') return null;
    const a = this.active;
    return {
      id: a.id, node: a.nodeId, who: a.who, text: a.text,
      options: a.opts.map((o) => ({ text: o.t })),
    };
  }

  // Mouse click, Enter/F, gamepad confirm and __rs.choose(i) all land here.
  choose(i) {
    if (!this.active || !this.ui || this.ui.modal !== 'dlg') return false;
    const opts = this.active.opts;
    if (!Number.isInteger(i) || i < 0 || i >= opts.length) return false;
    const opt = opts[i];
    this._snd('dlgSelect');
    applyDo(opt.do, this.st, this.hooks);
    applyFx(opt.fx, this.st, this.hooks);
    this._trans = true;
    if (this.hooks.onStoryChange) this.hooks.onStoryChange();
    this._trans = false;
    if (opt.go != null) { this._mine = opt.t; this._enterNode(opt.go); this._render(); return true; }
    const ended = !!this.st.story.ending;
    const handover = this.active.id === 'mara' && ['accept', 'accept_clean'].includes(this.active.nodeId);
    const caller = (this.active.remote || handover) && this.active.who;
    this._close(ended);
    if (this.voice?.say(PLAYER, [opt.t]) && caller && !ended) this.radio.reply(caller, opt.t);
    if (ended) {
      this.st.ending = this.st.story.ending;
      if (this.onEnding) this.onEnding();
    }
    return true;
  }

  _hush() { this.spoken = false; if (this.voice) this.voice.stop(); }

  _close(ended) {
    this._hush();
    this.radio.speaker(null);
    if (this.npc) this.npc.talking = false;
    this.npc = null;
    this.active = null;
    this._lastWho = null;
    if (this.stage) this.stage.end();
    this.ui.hideModal(ended);
  }

  // The story has advanced, but the reply shouldn't appear while Varga is
  // still asking the question. A skip cuts only his recording, never a choice.
  _hearReply() {
    const a = this.active;
    if (!a?.outgoing) return;
    a.outgoing = null;
    if (this.voice.busy && this.voice.mine) {
      this.spoken = this.voice.say(a.who, pieces(a.conv.nodes[a.nodeId].say, this.st.story), { line: a.remote });
    }
    this._render();
  }

  _render() {
    const conv = this.active.conv;
    const sheet = this.ui.el.dlg;
    sheet.innerHTML = '';
    const who = this.active.who;
    const box = document.createElement('div');
    box.className = 'sheet' + (conv.line ? ' dlg-line' : '') + (this.active.remote ? ' dlg-radio' : '') + (conv.final ? ' dlg-final' : '')
      + (who === 'Tally' ? ' dlg-tally' : who === 'Recorder' ? ' dlg-tape' : who === 'HUD' ? ' dlg-hud' : '');
    this.ui.el.dlg.classList.toggle('is-line', !this._resolveSpeaker());
    const kick = document.createElement('div');
    kick.className = 'm-kicker';
    const outgoing = this.active.outgoing;
    kick.textContent = outgoing ? (this.active.remote ? 'I. Varga — Transmitting' : 'I. Varga') : who + ' — ' + (conv.role || '');
    const rule = document.createElement('div');
    rule.className = 'm-rule';
    const body = document.createElement('div');
    body.className = 'm-body dlg-body';
    appendStyledText(body, outgoing || this.active.text);
    box.append(kick, rule, body);
    this._rows = [];
    if (outgoing) {
      const next = document.createElement('button');
      next.className = 'm-foot line-next';
      next.innerHTML = fmt(this.active.remote ? '{confirm} hear reply · {back} hang up' :
        '{confirm} hear reply · {back} leave', this.ui.dev, this.ui.xb);
      next.addEventListener('click', () => this._hearReply());
      box.append(next);
      sheet.append(box);
      return;
    }
    const optsBox = document.createElement('div');
    optsBox.className = 'dlg-opts';
    this.active.opts.forEach((o, i) => {
      const row = document.createElement('div');
      row.className = 'item-row dlg-choice' + (i === this.sel ? ' sel' : '');
      const left = document.createElement('span');
      left.className = 'dlg-left';
      if (this.ui.dev === 'kb') {
        const num = document.createElement('span');
        num.className = 'dlg-num';
        num.textContent = (i + 1) + '.';
        left.appendChild(num);
      }
      appendStyledText(left, o.t);
      row.appendChild(left);
      if (o.tag) {
        const tag = document.createElement('span');
        tag.className = 'dlg-tag';
        tag.textContent = o.tag;
        row.appendChild(tag);
      }
      row.addEventListener('click', () => { this.sel = i; this.choose(i); });
      // A panel can open or reflow under a parked pointer. Hover should
      // change the chosen answer only when the player moves the pointer.
      row.addEventListener('pointermove', () => {
        if (this.sel !== i) { this.sel = i; this._snd('dlgMove'); this._selectRow(i); }
      });
      optsBox.appendChild(row);
      this._rows.push(row);
    });
    const gap = gapIn(this.active.id, this.active.nodeId, this.st, this._rows.length);
    if (gap) optsBox.insertBefore(gap.line, this._rows[gap.at] || null);
    box.appendChild(optsBox);
    const foot = document.createElement('div');
    foot.className = 'm-foot';
    foot.innerHTML = fmt('{navUD} select · {confirm} speak · {back} ' + (conv.line ? 'hang up' : 'leave'), this.ui.dev, this.ui.xb);
    box.appendChild(foot);
    sheet.appendChild(box);
    this._selectRow(this.sel);
  }

  // Selection moves in place — hover and keys never rebuild the sheet.
  _selectRow(i) {
    const rows = this._rows;
    if (!rows || !rows[i]) return;
    for (let k = 0; k < rows.length; k++) rows[k].classList.toggle('sel', k === i);
    rows[i].scrollIntoView({ block: 'nearest' });
  }

  rerender() { if (this.active) this._render(); }

  reset() {
    this._hush();
    this.radio.reset();
    if (this.npc) this.npc.talking = false;
    this.npc = null;
    this.active = null;
    this.sel = 0;
    this._lastWho = null;
    this._pendingAuto = null;
    this._autoRing = false;
    if (this.stage) this.stage.end(false);   // never overwrite a loaded camera pose
  }

  handleKey(code) {
    if (!this.active) { if (code === 'Escape') this._close(false); return; }
    const n = this.active.opts.length;
    if (code === 'Escape') { this._close(false); return; }
    if (this.active.outgoing) {
      if (code === 'Enter' || code === 'KeyF') this._hearReply();
      return;
    }
    let moved = false;
    if (code === 'KeyW' || code === 'ArrowUp') { this.sel = (this.sel + n - 1) % n; moved = true; }
    else if (code === 'KeyS' || code === 'ArrowDown') { this.sel = (this.sel + 1) % n; moved = true; }
    else if (/^Digit[1-9]$/.test(code)) { const i = Number(code.slice(5)) - 1; if (i < n) { this.sel = i; moved = true; } }
    else if (code === 'Enter' || code === 'KeyF') { this.choose(this.sel); return; }
    if (moved) { this._snd('dlgMove'); this._selectRow(this.sel); }
  }

  handlePad(name) {
    if (!this.active) { if (name === 'back') this._close(false); return; }
    const n = this.active.opts.length;
    if (name === 'back') { this._close(false); return; }
    if (this.active.outgoing) {
      if (name === 'confirm') this._hearReply();
      return;
    }
    let moved = false;
    if (name === 'up') { this.sel = (this.sel + n - 1) % n; moved = true; }
    else if (name === 'down') { this.sel = (this.sel + 1) % n; moved = true; }
    else if (name === 'confirm') { this.choose(this.sel); return; }
    if (moved) { this._snd('dlgMove'); this._selectRow(this.sel); }
  }
}
