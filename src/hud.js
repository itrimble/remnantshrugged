// hud.js: the ledger line at the lower left. Figures and thin bone rules, no
// frames: health, charge, the thing in your hand and the implant you chose. The
// rest turns up when it matters: breath while it drains, the eye while someone
// is looking or you are crouched, the key hints while they are new.
import { fmt } from './prompts.js';
import { crossing } from './watch_pass.js';
import { isAwake } from './wake.js';
import { RIDER_DEFS } from './skills.js';
import { RIDER_ICONS, RIDER_COLORS } from './pack_info.js';

const AREA_TITLES = { mudflat: 'Mudflat Landing', causeway: 'Causeway Checkpoint', pump: 'Pump Gallery', camp: 'Turbine Hall', gate: 'Gate-Control Hall' };
const BEARINGS = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
const PROMPTS = [['move', 'move'], ['interact', 'interact'], ['jump', 'jump'], ['rider', 'implant'], ['inventory', 'pack'], ['pause', 'pause']];
const KEYS_FIRST = 60, KEYS_AGAIN = 15, AREA_FOR = 9, NEWS_FOR = 9, LESSON_FOR = 45;   // seconds of play

// The pump landing has a second walk directly below it.
export function crossingHint(state, p, westGuard) {
  if (crossing(state, state.area)) return '';
  if (state.area === 'pump' && p.x >= 38 && p.x < 45.5) {
    const above = p.y > 4.5 && Math.abs(p.z + 43) < 1;
    if (state.flags?.westRelay && (above || (p.y <= 4.5 && p.z > -48 && p.z < -40))) {
      const guard = westGuard?.();
      if (!guard || guard.gone || guard.state === 'dead' || guard.state === 'unconscious') return 'West watch · No signal.';
      if (guard.state !== 'patrol' || guard.awareness > 0.05) return 'West watch · Rounds interrupted. Find cover.';
      // The guard pauses before reversing. His next waypoint changes before his gaze does.
      if (Math.cos(guard.yaw) >= 0) return 'West watch · Facing the duct. {crouch} Keep behind cover.';
      if (guard.pos.z < -55) return 'West watch · Near the far turn. Get under cover.';
      return above ? 'West watch · Facing away. {crouch} Stay low on both drops.' :
        'West watch · Facing away. {crouch} Keep your head below the yellow stripe.';
    }
    if (above) return '{crouch} Stay low on the two drops. The chit is behind the cabinets with the yellow stripe.';
  }
  if (state.area === 'causeway' && !state.flags.causewayTruce && p.y < 4.2 && Math.hypot(p.x - 17, p.z + 45.6) < 3)
    return '{crouch} Even with the camera off, stay low behind the concrete.';
  if (state.area === 'gate' && p.y < 4.2 && p.y > 2.8 && p.x < 139 && p.z >= -48.5 && p.z <= -42)
    return '{crouch} Follow the relay boxes under the ramp. Stay low until the drone turns.';
  if (state.area === 'gate' && p.y < 4.2 && p.y > 2.8 && p.x >= 136 && p.x < 146 && p.z > -42)
    return '{crouch} Keep the relay boxes between you and the patrol.';
  if (state.area === 'gate' && p.y < 4.2 && p.y > 2.8 && p.x > 161 && p.x < 170 && p.z > -46 && p.z < -35)
    return 'Wait for the patrol and drone to turn. Cross to the long relay by the shrine.';
  if (state.area === 'gate' && p.y < 4.2 && p.y > 2.8 && p.x > 155 && p.x < 165 && p.z > -48.9 && p.z < -46)
    return '{crouch} Keep below the yellow rail to reach the Gate node.';
  return '';
}
const I = (d) => '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + d + '</svg>';
const ICON = {
  vit: I('<path d="M9 3h6v6h6v6h-6v6H9v-6H3V9h6Z"/>'), chg: I('<path d="M13 2 5 14h6l-1 8 9-13h-6Z"/>'),
  brth: I('<path d="M3 9c5-4 8 3 13-1 3-2 2-5 0-5M3 14c6-3 9 3 15 0 4-1 4 5 0 5M3 19c3-2 6 0 8 0"/>'),
  eye: I('<path d="M2 12c5-8 15-8 20 0-5 8-15 8-20 0Z"/><circle cx="12" cy="12" r="3"/>'), hand: I('<path d="M7 12V6a1.5 1.5 0 0 1 3 0v5-7a1.5 1.5 0 0 1 3 0v7-6a1.5 1.5 0 0 1 3 0v7-4a1.5 1.5 0 0 1 3 0v7c0 4-3 6-6 6-4 0-5-2-9-8 1-2 2-1 3 1Z"/>'),
};

const CSS = `
#hud { position: fixed; left: 26px; bottom: 20px; z-index: 20; pointer-events: none; user-select: none; color: var(--bone);
  font: 13px/1.4 var(--mono); max-width: min(680px, 62vw); text-shadow: 0 1px 3px rgba(0, 0, 0, 0.96), 0 0 12px rgba(0, 0, 0, 0.8); }
#hud-scrim { position: fixed; left: 0; bottom: 0; width: clamp(520px, 56vw, 800px); height: 210px; z-index: 19; pointer-events: none;
  background: radial-gradient(92% 100% at 18% 100%, rgba(5, 7, 11, 0.74) 0%, rgba(5, 7, 11, 0.42) 52%, rgba(5, 7, 11, 0) 100%); }
#hud .hud-area { font: 13px/1.3 var(--serif); letter-spacing: 0.08em; color: #f6f2e8; opacity: 0; transition: opacity 700ms; }
#hud .hud-area.on { opacity: 0.85; }
#hud .hud-obj { font: italic 15px/1.35 var(--serif); color: #f8f4ea; max-width: 58ch; opacity: 0.78; transition: opacity 700ms, color 700ms; }
#hud .hud-obj.news { opacity: 1; color: #ffe09a; }
#hud .hud-hint { margin-top: 5px; color: #ffe09a; font: italic 14.5px/1.4 var(--serif); max-width: 58ch; } #hud .hud-hint:empty { display: none; }
#hud .hud-line { display: flex; align-items: flex-end; gap: 22px; margin-top: 9px; padding-top: 9px; border-top: 1px solid var(--bone-rule); }
#hud .hg { --k: var(--bone); display: grid; grid-template-columns: 17px auto; align-items: center; column-gap: 7px; row-gap: 5px; width: 104px; }
#hud .hg svg { width: 17px; height: 17px; color: var(--k); display: block; }
#hud .hg b { font: 400 19px/1 var(--mono); font-variant-numeric: tabular-nums; color: #fff8e8; }
#hud .hg .bar { grid-column: 1 / -1; height: 3px; background: rgba(233, 228, 214, 0.2); } #hud .hg .bar i { display: block; height: 100%; width: 100%; background: var(--k); transition: width 140ms linear; }
#hud .hg.chg { --k: #6fc8f0; } #hud .hg.brth { --k: #6fe0d0; } #hud .hg.eye { --k: #e8b25a; } #hud .hg.low { --k: #ff5a5a; } #hud .hg.low b { color: #ff8d86; }
#hud .hg.eye b { font-size: 12.5px; line-height: 19px; white-space: nowrap; } #hud .hg.off { display: none; }
#hud .hud-tool { display: flex; align-items: flex-end; gap: 9px; min-height: 40px; } #hud .hud-tool img { height: 40px; max-width: 84px; object-fit: contain; filter: drop-shadow(0 3px 4px rgba(0, 0, 0, 0.8)); }
#hud .hud-tool svg { width: 26px; height: 26px; opacity: 0.6; } #hud .hud-tool b { font: 400 21px/1 var(--mono); font-variant-numeric: tabular-nums; color: #fff8e8; white-space: nowrap; } #hud .hud-tool b small { font-size: 13px; color: var(--bone-dim); }
#hud .hud-tool b.low { color: #ffc46a; } #hud .hud-tool b.dry { color: #ff5a5a; } #hud .hud-tool b.word { font-size: 12.5px; color: var(--bone-dim); }
#hud .hud-rider { display: flex; align-items: center; gap: 7px; min-height: 26px; color: var(--bone-dim); white-space: nowrap; font-size: 12.5px; } #hud .hud-rider svg { width: 26px; height: 26px; color: var(--k); opacity: 0.62; }
#hud .hud-rider.on { color: #fff8e8; } #hud .hud-rider.on svg { opacity: 1; filter: drop-shadow(0 0 6px var(--k)); } #hud .hud-rider.dead svg { color: rgba(233, 228, 214, 0.35); }
#hud .hud-prompts { display: flex; flex-wrap: wrap; gap: 3px 11px; margin-top: 9px; font-size: 12px; color: rgba(242, 237, 224, 0.94); max-height: 60px; overflow: hidden; transition: opacity 600ms, max-height 600ms, margin 600ms; }
#hud .hud-prompts.gone { opacity: 0; max-height: 0; margin-top: 0; visibility: hidden; } #hud .hp-i { white-space: nowrap; }
/* Leave room above the ledger for the speaker. Let the keycaps wrap whole
   instead of losing half of the last row in short or narrow windows. */
@media (max-width: 925px), (max-height: 550px) {
  #hud { left: 12px; bottom: 10px; max-width: min(720px, 100vw - 24px) }
  #hud .hud-line { flex-wrap: wrap; gap: 6px 14px; margin-top: 5px; padding-top: 6px }
  #hud .hg { width: 72px; column-gap: 4px; row-gap: 3px }
  #hud .hg.eye { width: auto }
  #hud .hg b, #hud .hud-tool b { font-size: 16px }
  #hud .hud-tool { gap: 4px; min-height: 27px }
  #hud .hud-tool img { height: 27px; max-width: 58px }
  #hud .hud-prompts:not(.gone) { max-height: 160px; margin-top: 5px; gap: 3px 9px; font-size: 11.5px }
  #hud .hud-obj, #hud .hud-hint { font-size: 13.5px; line-height: 1.24; max-width: 75ch }
}
@media (max-width: 460px) {
  #hud .hud-line { gap: 5px 11px }
  #hud .hg { width: 55px }
  #hud .hud-tool { min-height: 22px }
}
@media (max-height: 450px) {
  #hud { bottom: 6px; width: min(800px, 100vw - 24px); max-width: none }
  #hud .hud-area.on { display: inline; margin-right: 1em; font-size: 12px }
  #hud .hud-area:not(.on) { display: none }
  #hud .hud-obj { display: inline }
  #hud .hud-hint, #hud .hud-obj { max-width: none; font-size: 13px; line-height: 1.2; margin-top: 2px }
  #hud .hud-line { margin-top: 3px; padding-top: 3px }
  #hud .hud-prompts:not(.gone) { margin-top: 4px; gap: 2px 8px; font-size: 11px }
}
@media (prefers-reduced-motion: reduce) { #hud * { transition: none !important; } }
`;

const gauge = (k) => `<div class="hg ${k}">${ICON[k] || ICON.eye}<b></b><span class="bar"><i></i></span></div>`;

export class Hud {
  constructor(root, opts) {
    this.root = root; this.opts = opts; this._c = {}; this._t = 0; this._keys = KEYS_FIRST; this._areaT = this._newsT = 0; this._lesson = LESSON_FOR;
    const st = document.createElement('style'); st.textContent = CSS; document.head.appendChild(st);
    root.innerHTML = '<div class="hud-area"></div><div class="hud-obj"></div><div class="hud-hint"></div><div class="hud-line">'
      + gauge('vit') + gauge('chg') + gauge('brth') + gauge('eye')
      + '<div class="hud-tool"></div><div class="hud-rider"></div></div><div class="hud-prompts"></div>';
    const q = (s) => root.querySelector(s);
    this.n = { area: q('.hud-area'), obj: q('.hud-obj'), hint: q('.hud-hint'), tool: q('.hud-tool'), rider: q('.hud-rider'), keys: q('.hud-prompts') };
    this.g = {}; for (const k of ['vit', 'chg', 'brth', 'eye']) this.g[k] = { box: q('.hg.' + k), num: q('.hg.' + k + ' b'), bar: q('.hg.' + k + ' .bar i') };
  }

  // Every write below happens only when its value moved: this runs each frame.
  _set(key, value, write) { if (this._c[key] === value) return false; this._c[key] = value; write(value); return true; }
  _gauge(k, v, text, show, low) {
    const g = this.g[k];
    this._set(k + 'S', show, (s) => g.box.classList.toggle('off', !s));
    if (!show) return;
    this._set(k + 'N', text, (t) => { g.num.textContent = t; });
    this._set(k + 'W', Math.round(Math.max(0, Math.min(1, v)) * 200) / 2, (w) => { g.bar.style.width = w + '%'; });
    this._set(k + 'L', low, (l) => g.box.classList.toggle('low', l));
  }

  update(state, engine, world, dev, xb) {
    const o = this.opts, n = this.n, now = performance.now() / 1000, live = engine.active && !engine.paused;
    const dt = live ? Math.min(0.25, now - this._t) : 0; this._t = now;
    const turn = ((Math.round(-engine.yaw / (Math.PI / 4)) % 8) + 8) % 8;
    if (this._set('area', state.area, () => {})) this._areaT = AREA_FOR;
    this._set('areaText', (AREA_TITLES[state.area] || AREA_TITLES.mudflat) + ', facing ' + BEARINGS[turn], (t) => { n.area.textContent = t; });
    if (this._set('obj', state.objective, (t) => { n.obj.textContent = t; })) this._newsT = NEWS_FOR;
    this._areaT -= dt; this._newsT -= dt; this._keys -= dt;
    this._set('areaOn', this._areaT > 0, (v) => n.area.classList.toggle('on', v));
    this._set('news', this._newsT > 0, (v) => n.obj.classList.toggle('news', v));

    this._gauge('vit', state.health / 100, String(Math.round(state.health)), true, state.health <= 30);
    this._gauge('chg', state.charge / 100, String(Math.round(state.charge)), true, state.charge <= 15);
    const br = o.getBreath ? o.getBreath() : 100;
    this._gauge('brth', br / 100, String(Math.round(br)), br < 99.5, br < 30);
    const ex = o.getExposure ? o.getExposure() : 'hidden', aw = (o.getAwareness && o.getAwareness()) || 0, seen = ex === 'alert' || aw >= 0.95;
    const word = seen ? 'Seen' : aw > 0.02 || ex !== 'hidden' ? 'Noticed' : 'Hidden';
    this._gauge('eye', seen ? 1 : aw, word, seen || aw > 0.02 || ex !== 'hidden' || !!engine.crouchActive, seen);

    const tool = o.getItems?.()?.activeTool(state);
    this._tool(state, tool); this._rider(state);
    let tpl = '';
    if (live && world && world.hintAt) {
      tpl = crossingHint(state, engine.position, o.westGuard) || world.hintAt(engine.position.x, engine.position.z)?.tpl;
      if (!tpl && tool?.id === 'smoke_canister' && state.area === 'causeway' && !state.story.kestrel && state.story.nadia === 'friend') {
        tpl = '{fire} Throw smoke across the road. Stay clear of the cloud.';
      }
      if (!tpl && this._lesson > 0) {
        tpl = o.skills.lesson(state);
        if (tpl) this._lesson -= dt;
      }
    }
    this._set('hint', tpl + '|' + dev + xb, () => { n.hint.innerHTML = tpl ? fmt(tpl, dev, xb) : ''; });
    // New hands on another device get the hints again for a little while.
    const first = this._c.dev === undefined;
    const owns = state.inventory.some((e) => e.kind === 'tool' || e.kind === 'throw');
    this._set('keys', dev + xb + tool?.kind + owns, () => {
      const action = tool?.kind === 'throw' ? [['fire', 'throw']] : [['fire', 'fire'], ['aim', 'aim']];
      const hand = tool ? [...action, ['hands', dev === 'pad' ? 'switch' : 'put away']] : owns ? [['hands', 'take out']] : action;
      n.keys.innerHTML = [...PROMPTS.slice(0, 2), ...hand, ...PROMPTS.slice(2)].map(([a, t]) => '<span class="hp-i">' + fmt('{' + a + '}', dev, xb) + ' ' + t + '</span>').join('');
    });
    if (this._set('dev', dev + xb, () => {}) && !first) this._keys = Math.max(this._keys, KEYS_AGAIN);
    this._set('keysOn', this._keys > 0, (v) => n.keys.classList.toggle('gone', !v));
  }

  _tool(state, t) {
    const line = this.opts.getToolLine ? this.opts.getToolLine(state) : '', tone = this.opts.getToolTone ? this.opts.getToolTone(state) : '';
    const busy = /RELOADING/.test(line), m = !busy && /(\d+)\/(\d+)$/.exec(line), many = !busy && t && t.kind === 'throw' && (t.count || 1);
    this._set('tool', (t ? t.id : '') + '|' + (busy || line) + '|' + tone, () => {
      const box = this.n.tool;
      if (this._c.pic !== (t ? t.id : 'none')) { this._c.pic = t ? t.id : 'none'; box.innerHTML = (t ? '<img alt="" src="./images/items/' + t.id + '.webp">' : ICON.hand) + '<b></b>'; }
      const b = box.querySelector('b'); b.className = (tone || '') + (m || many ? '' : ' word');
      if (m) b.innerHTML = m[1] + ' <small>/ ' + m[2] + '</small>'; else b.textContent = many ? '\u00d7' + many : busy ? 'Reloading' : t ? t.name : 'Empty hands';
    });
  }

  _rider(state) {
    const s = this.opts.skills, on = s.activeRiders(state), id = on[0] || state.flags.primedRider || 'surefoot';
    const cut = !!(state.story && state.story.defied === 'yes'), shut = !!(state.flags.crime && state.flags.crime.suspended), up = isAwake(state, id);
    const text = cut ? 'Offline' : shut ? 'Locked' : on.length > 1 ? on.length + ' on' : on.length ? 'On' : up ? 'Off' : 'Asleep';
    this._set('rider', id + text, () => {
      const el = this.n.rider; el.style.setProperty('--k', RIDER_COLORS[id]);
      el.className = 'hud-rider' + (on.length && !cut ? ' on' : '') + (cut || shut || !up ? ' dead' : '');
      el.innerHTML = RIDER_ICONS[id] + '<span></span>'; el.lastChild.textContent = RIDER_DEFS[id].name + ' ' + text.toLowerCase();
    });
  }
}
