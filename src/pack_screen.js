// pack_screen.js: the pack, skills and implants, drawn as tiles with a panel for
// whichever one is picked. ui_modals.js still owns what every button does; this
// file only draws, and works out which tile lies in which direction.
import { SKILL_DEFS, RIDER_DEFS, RIDER_ORDER } from './skills.js';
import { WAKES } from './wake.js';
import { stateOf } from './adjuster/ports.js';
import { renderWorkOrdersLedger } from './work_orders.js';
import { fmt } from './prompts.js';
import { inspection } from './adjuster/view.js';
import { implantStyle } from './adjuster/implant_style.js';
import { fieldStyle } from './adjuster/field_style.js';
import { SKILL_ICONS, RIDER_ICONS, RIDER_COLORS, KINDS, ITEM_INFO, SKILL_AT } from './pack_info.js';

const CSS = `
#inv-modal { background: radial-gradient(120% 90% at 30% 20%, rgba(18, 27, 36, 0.93), rgba(4, 6, 9, 0.97)); }
#inv-modal .sheet { width: min(1240px, 94vw); height: min(760px, 90vh); max-height: none; padding: 0; overflow: hidden; display: grid;
  grid-template: auto minmax(0, 1fr) auto / minmax(0, 1fr) minmax(250px, 31%); background: none; border: 0; }
.ps-top { grid-column: 1 / -1; display: flex; align-items: flex-end; justify-content: space-between; gap: 22px; padding: 0 2px 12px; border-bottom: 1px solid var(--bone-rule); }
.ps-tabs { display: flex; gap: 4px; }
.ps-tab { font-family: var(--mono); font-size: 14px; letter-spacing: 0.16em; color: var(--bone-faint); padding: 9px 16px 10px; cursor: pointer; border-bottom: 3px solid transparent; margin-bottom: -13px; }
.ps-tab.on { color: #fff8e8; border-color: #e8b25a; } .ps-tab:hover { color: var(--bone); }
.ps-meters { display: flex; gap: 20px; font: 12px var(--mono); color: var(--bone-dim); font-variant-numeric: tabular-nums; }
.ps-meter { min-width: 118px; white-space: nowrap; } .ps-meter b { float: right; margin-left: 14px; font-weight: 400; color: var(--bone); }
.ps-meter i { display: block; height: 5px; margin-top: 6px; background: rgba(233, 228, 214, 0.14); }
.ps-meter i::after { content: ''; display: block; height: 100%; width: var(--w); background: var(--c); }
.ps-meter.low b { color: #ff7a70; }
.ps-list { overflow-y: auto; padding: 14px 20px 18px 2px; scrollbar-width: thin; scrollbar-color: rgba(233, 228, 214, 0.3) transparent; }
.ps-head { font: 12px var(--mono); letter-spacing: 0.1em; color: var(--bone-dim); margin: 16px 0 8px; } .ps-head:first-child { margin-top: 0; }
.ps-grid { display: grid; gap: 8px; grid-template-columns: repeat(auto-fill, minmax(118px, 1fr)); }
.ps-grid.big { grid-template-columns: repeat(auto-fill, minmax(178px, 1fr)); } .ps-grid.four { grid-template-columns: repeat(4, 1fr); }
.ps-tile { --k: #c9d2dc; position: relative; min-height: 96px; cursor: pointer; overflow: hidden; border: 1px solid rgba(233, 228, 214, 0.17); display: flex; flex-direction: column; justify-content: flex-end;
  background: linear-gradient(165deg, color-mix(in srgb, var(--k) 20%, #141a21), #0c1015 72%); transition: transform 90ms, border-color 90ms; }
.ps-tile::before { content: ''; position: absolute; left: 0; right: 0; bottom: 0; height: 3px; background: var(--k); opacity: 0.75; }
.ps-tile.sel { border-color: #fff4d8; box-shadow: 0 0 0 1px #fff4d8, 0 8px 26px rgba(0, 0, 0, 0.55); transform: translateY(-2px); z-index: 1; }
.ps-pic { position: absolute; inset: 4px 6px 22px; background: center / contain no-repeat; filter: drop-shadow(0 6px 7px rgba(0, 0, 0, 0.55)); }
.ps-grid.big .ps-tile { min-height: 128px; } .ps-grid.big .ps-pic { inset: 10px 12px 30px; }
.ps-name { position: relative; font: 12.5px/1.25 var(--mono); color: var(--bone); padding: 0 8px 9px; text-shadow: 0 1px 3px #000; }
.ps-chip { position: absolute; top: 6px; right: 7px; font: 12px var(--mono); color: #fff8e8; background: rgba(5, 7, 11, 0.72); padding: 2px 6px; font-variant-numeric: tabular-nums; }
.ps-chip.low { top: auto; bottom: 8px; } .ps-chip.left { right: auto; left: 7px; } .ps-chip.gold { background: #e8b25a; color: #14100a; }
.ps-tile.paper { background: linear-gradient(170deg, #d9d2bd, #b3ab94); } .ps-tile.paper .ps-name { color: #1d1a14; text-shadow: none; font-family: var(--serif); font-size: 13px; }
.ps-tile.paper::after { content: ''; position: absolute; left: 10px; right: 10px; top: 12px; bottom: 46px; opacity: 0.34; background: repeating-linear-gradient(#2c2820 0 1px, transparent 1px 7px); }
.ps-icon { color: var(--k); } .ps-icon svg { display: block; width: 100%; height: 100%; }
.ps-tile .ps-icon { position: absolute; width: 46px; height: 46px; left: 50%; top: 14px; margin-left: -23px; }
.ps-grid.four .ps-tile { min-height: 132px; text-align: center; }
@media (min-height: 521px) { .ps-grid.fill { min-height: 100%; grid-auto-rows: 1fr; } .ps-grid.fill .ps-icon { width: 38%; max-width: 104px; aspect-ratio: 1; height: auto; margin: 0; top: 40%; transform: translate(-50%, -50%); } .ps-grid.fill .ps-name { font-size: 15px; padding-bottom: 12px; } .ps-grid.fill .ps-pips { padding-bottom: 20px; } }
.ps-tile.dim { background: #0d1116; } .ps-tile.dim .ps-icon { opacity: 0.32; } .ps-tile.dim .ps-name { color: var(--bone-faint); }
.ps-tile.live { background: linear-gradient(165deg, color-mix(in srgb, var(--k) 52%, #141a21), color-mix(in srgb, var(--k) 12%, #0c1015)); }
.ps-pips { display: flex; gap: 4px; justify-content: center; padding: 0 12px 11px; position: relative; }
.ps-pips i { flex: 1; max-width: 26px; height: 6px; background: rgba(233, 228, 214, 0.16); } .ps-pips i.on { background: #e8b25a; }
.ps-state { position: relative; font: 11.5px var(--mono); color: var(--bone-dim); padding: 0 8px 10px; margin-top: -5px; }
.ps-tile.live .ps-state { color: #fff8e8; }
.ps-side { padding: 14px 4px 14px 20px; border-left: 1px solid var(--bone-rule); overflow-y: auto; display: flex; flex-direction: column; scrollbar-width: thin; scrollbar-color: rgba(233, 228, 214, 0.3) transparent; }
.ps-hero { --k: #c9d2dc; position: relative; flex: 0 0 clamp(84px, 24vh, 200px); margin-bottom: 14px; background: radial-gradient(75% 90% at 50% 45%, color-mix(in srgb, var(--k) 30%, #141a21), #0b0f14); border-bottom: 3px solid var(--k); }
.ps-hero .ps-pic { inset: 10px 14px; } .ps-hero .ps-icon { position: absolute; inset: 16% 20%; } .ps-hero.dim .ps-icon { opacity: 0.35; }
.ps-side h3 { margin: 0; font: 400 25px/1.15 var(--serif); color: #fff8e8; } .ps-kind { font: 12px var(--mono); color: var(--bone-dim); margin: 4px 0 10px; }
.ps-side p { margin: 0 0 12px; font-size: 15px; line-height: 1.5; color: var(--bone); }
.ps-side p.quiet { font-size: 13.5px; color: var(--bone-dim); }
.ps-facts { font: 12.5px/1.3 var(--mono); margin-bottom: 14px; } .ps-facts div { display: flex; justify-content: space-between; gap: 12px; padding: 6px 0; border-top: 1px solid rgba(233, 228, 214, 0.13); color: var(--bone-dim); }
.ps-facts b { font-weight: 400; color: var(--bone); text-align: right; } .ps-facts em { font-style: normal; color: #ffcf7d; }
.ps-acts { display: flex; flex-wrap: wrap; gap: 8px; margin-top: auto; }
.ps-act { flex: 1 1 auto; font: 13px var(--mono); color: var(--bone); border: 1px solid rgba(233, 228, 214, 0.4); padding: 9px 12px; min-height: 24px; cursor: pointer; display: flex; align-items: center; justify-content: center; gap: 8px; }
.ps-act:hover { background: rgba(233, 228, 214, 0.1); } .ps-act.main { background: #e8b25a; border-color: #e8b25a; color: #14100a; } .ps-act.main:hover { background: #f4c676; } .ps-act.off { opacity: 0.45; }
#inv-modal .m-foot { grid-column: 1 / -1; margin: 0; padding-top: 10px; border-top: 1px solid var(--bone-rule); }
#inv-modal .wo-ledger { margin: 16px 0 0; } #inv-modal .wo-ledger .wo-head { font: 12px var(--mono); letter-spacing: 0.1em; text-transform: none; margin-bottom: 8px; }
@media (max-height: 520px) {
  #inv-modal .sheet { width: calc(100vw - 70px); height: 94vh; grid-template-columns: minmax(0, 1fr) minmax(216px, 34%); }
  .ps-top { padding: 0 96px 7px 2px; } .ps-tab { font-size: 12.5px; padding: 0 10px; margin-bottom: -8px; } .ps-meters { gap: 12px; font-size: 11px; } .ps-meter { min-width: 78px; }
  .ps-list, .ps-side { padding-top: 9px; padding-bottom: 8px; } .ps-hero { flex-basis: 68px; margin-bottom: 8px; } .ps-side h3 { font-size: 19px; } .ps-side p { font-size: 13px; margin-bottom: 8px; line-height: 1.4; }
  .ps-act { min-height: 44px; } .ps-tab { min-height: 40px; display: flex; align-items: center; }  .ps-kind { margin: 2px 0 6px; } .ps-facts { margin-bottom: 8px; font-size: 11.5px; } .ps-facts div { padding: 3px 0; } .ps-arm { display: none; }
  .ps-grid.four .ps-tile { min-height: 104px; } .ps-tile .ps-icon { width: 34px; height: 34px; margin-left: -17px; top: 10px; } .ps-grid.big .ps-tile { min-height: 92px; } .ps-grid.big { grid-template-columns: repeat(auto-fill, minmax(132px, 1fr)); }
  .ps-chip.low { bottom: auto; top: 6px; } .ps-tile.pick .ps-chip { display: none; } .ps-tile.pick .ps-state::after { content: ' · chosen'; color: #ffcf7d; }
  .ps-grid { grid-template-columns: repeat(auto-fill, minmax(100px, 1fr)); } .ps-acts { position: sticky; bottom: -8px; background: #080b10; padding: 6px 0; } #inv-modal .m-foot { padding-top: 3px; }
}`;
{ const s = document.createElement('style'); s.textContent = CSS + implantStyle + fieldStyle; document.head.appendChild(s); }

const el = (cls, text, tag = 'div') => { const d = document.createElement(tag); if (cls) d.className = cls; if (text != null) d.textContent = text; return d; };
const picOf = (id) => { const d = el('ps-pic'); d.style.backgroundImage = `url(./images/items/${id}.webp)`; return d; };
// Authored order in the photographic sheet is independent of save and
// navigation order. Keep the vector symbol under it until the sheet arrives.
const photos = [
  'sidearms', 'longArms', 'heavyTools', 'locks', 'wiring', 'systems', 'swimming', 'fieldwork',
  'surefoot', 'hush', 'tidelung', 'secondLook', 'ballast', 'mend', 'steady', 'bulwark',
];
function plate(key) {
  const slot = photos.indexOf(key);
  const photo = el('ps-photo'), symbol = el('ps-symbol');
  photo.setAttribute('aria-hidden', 'true');
  symbol.innerHTML = SKILL_ICONS[key] || RIDER_ICONS[key];
  photo.append(symbol);
  if (slot >= 0) {
    photo.dataset.art = key;
    photo.style.setProperty('--x', (slot % 4) * 100 / 3 + '%');
    photo.style.setProperty('--y', Math.floor(slot / 4) * 100 / 3 + '%');
  }
  return photo;
}

// ---------- the frame every tab shares ----------
export function drawPackScreen(m, tabs, keepScroll) {
  const st = m._invState, host = m.ui.el.inv, prev = host.querySelector('.ps-list'), top = keepScroll && prev ? prev.scrollTop : 0;
  host.textContent = '';
  m._selRows = []; m._nodes = [];
  m._inspection = null;
  const box = el('sheet'), head = el('ps-top'), row = el('ps-tabs');
  if (m._invTab === 1) box.classList.add('ps-skills');
  tabs.forEach((t, i) => {
    if (m._preview && i !== 2) return;
    const b = el('ps-tab' + (i === m._invTab ? ' on' : ''), t);
    b.addEventListener('click', () => { if (i !== m._invTab) m.tabShift(i - m._invTab); });
    row.appendChild(b);
  });
  head.append(row, meters(m, st));
  const list = el('ps-list');
  m._sideNode = el('ps-side');
  const foot = el('m-foot');
  foot.innerHTML = fmt(['{grid} move · {confirm} equip or use · {drop} drop', '{grid} move · {confirm} buy a rank', '{grid} move · {confirm} on or off · {rider} choose'][m._invTab] + ' · {l1} {r1} tab · {back} close', m.ui.dev, m.ui.xb);
  if (m._invTab === 2) {
    box.classList.add('ps-implants');
    // Enter belongs to the highlighted implant, even after a view-button click.
    box.addEventListener('keydown', e => { if (e.code === 'Enter') e.preventDefault(); });
    const back = el('ps-return', m._preview ? 'Back to title' : 'Close', 'button');
    back.addEventListener('click', () => m.ui.hideModal());
    head.append(back);
    const view = '{inspect}';
    const keys = m._preview ? '{l1} {r1} turn' : '{confirm} on or off · {rider} choose · {l1} {r1} tab';
    foot.innerHTML = fmt('{grid} select · ' + view + ' view · ' + keys + ' · {back} close', m.ui.dev, m.ui.xb);
    box.append(head, list, foot);
  } else box.append(head, list, m._sideNode, foot);
  [pack, skills, implants][m._invTab](m, list, st);
  if (m._inspection) box.insertBefore(m._inspection.card, foot);
  host.appendChild(box);
  list.scrollTop = top;
  markTile(m, keepScroll);
}

function meters(m, st) {
  const box = el('ps-meters'), items = m.ui.opts.getItems ? m.ui.opts.getItems() : null;
  const add = (name, text, k, color, low) => { const d = el('ps-meter' + (low ? ' low' : ''), name); d.appendChild(el('', text, 'b')); const i = el('', null, 'i'); i.style.setProperty('--w', Math.max(0, Math.min(100, k * 100)) + '%'); i.style.setProperty('--c', color); d.appendChild(i); box.appendChild(d); };
  const vit = Math.round(st.health), chg = Math.round(st.charge);
  if (m._invTab !== 1) { add('Health', String(vit), vit / 100, vit <= 30 ? '#e0483c' : '#e9e4d6', vit <= 30); add('Charge', String(chg), chg / 100, '#5ec8e8', chg <= 15); }
  if (m._invTab === 0 && items) { const w = items.carryWeight(st), max = m.ui.opts.maxCarry || 16; add('Weight', w + ' / ' + max, w / max, w > max - 2 ? '#e8b25a' : '#9aa7b4'); }
  if (m._invTab === 1) {
    const trained = KEYS.reduce((n, k) => n + rankOf(st, k), 0);
    add('Ranks', trained + ' / 32', trained / 32, '#a7c8bd');
    const n = st.flags.skillPoints || 0;
    const points = el('ps-credit', 'Points to spend');
    points.append(el('', String(n), 'b'));
    box.append(points);
  }
  return box;
}

// A mouse picks by pointing and acts on a click. A finger picks with the first
// tap and acts with the second, so looking at a med kit never uses it.
function tile(m, i, cls, color) {
  const t = el('ps-tile ' + cls); t.style.setProperty('--k', color);
  wire(m, t, i); m._selRows[i] = t;
  return t;
}
function wire(m, t, i) {
  let look = false;
  t.addEventListener('pointerdown', (e) => { look = e.pointerType === 'touch' && m._invSel !== i; });
  t.addEventListener('mousemove', (e) => { if (e.movementX || e.movementY) m._hoverSel(i); });   // not when the list scrolls under a still mouse
  t.addEventListener('click', () => { const only = look; look = false; if (m._invSel !== i) { m._invSel = i; markTile(m, false); } if (!only) m.action(); });
}

export function markTile(m, scroll) {
  m._selRows.forEach((t, i) => t.classList.toggle('sel', i === m._invSel));
  m._nodes.forEach((t, i) => t.classList.toggle('sel', i === m._invSel));
  m._inspection?.select(m._invSel);
  const side = m._sideNode, st = m._invState;
  side.textContent = '';
  [packSide, skillSide, implantSide][m._invTab](m, side, st);
  const t = scroll && m._selRows[m._invSel];
  if (t) t.scrollIntoView({ block: 'nearest' });
}

// The nearest tile that lies that way; staying put when there is none.
export function tileTowards(m, dir) {
  const from = m._selRows[m._invSel];
  if (!from) return m._invSel;
  const a = from.getBoundingClientRect(), ax = a.left + a.width / 2, ay = a.top + a.height / 2, flat = dir === 'left' || dir === 'right', sign = dir === 'left' || dir === 'up' ? -1 : 1;
  let best = m._invSel, bd = Infinity;
  m._selRows.forEach((t, i) => {
    if (t === from) return;
    const b = t.getBoundingClientRect(), dx = b.left + b.width / 2 - ax, dy = b.top + b.height / 2 - ay;
    const along = (flat ? dx : dy) * sign, off = Math.abs(flat ? dy : dx);
    if (along < 4 || (flat && off > a.height / 2)) return;
    const d = along * (flat ? 1 : 3) + off;
    if (d < bd) { bd = d; best = i; }
  });
  return best;
}

function side(box, color, picture, name, kind, dim) {
  const hero = el('ps-hero' + (dim ? ' dim' : '')); hero.style.setProperty('--k', color); hero.appendChild(picture);
  box.append(hero, el('', name, 'h3'), el('ps-kind', kind));
}
function facts(box, rows) {
  if (!rows.length) return;
  const f = el('ps-facts');
  for (const [k, v, next] of rows) { const d = el('', k), b = el('', v, 'b'); if (next != null && next !== v) b.append(' → ', el('', next, 'em')); d.appendChild(b); f.appendChild(d); }
  box.appendChild(f);
}
function buttons(m, box, list) {
  const a = el('ps-acts');
  for (const [prompt, label, run, cls] of list) {
    const b = el('ps-act ' + (cls || ''));
    if (m.ui.dev === 'pad') b.innerHTML = fmt('{' + prompt + '}', m.ui.dev, m.ui.xb);
    b.append(el('', label, 'span')); b.addEventListener('click', run); a.appendChild(b);
  }
  if (list.length) box.appendChild(a);
}

// ---------- the pack ----------
function pack(m, list, st) {
  const inv = st.inventory, items = m.ui.opts.getItems ? m.ui.opts.getItems() : null, groups = [['Tools', 'big', []], ['Supplies', '', []], ['Papers and keys', '', []]];
  inv.forEach((it, i) => {
    const t = tile(m, i, it.kind, (KINDS[it.kind] || KINDS.tool)[1]), n = it.ammo ? it.ammo.mag + ' / ' + it.ammo.reserve : it.count > 1 ? '×' + it.count : '';
    t.append(picOf(it.id), el('ps-name', it.name));
    if (items && items.equipped === i) t.appendChild(el('ps-chip left gold', 'In hand')); else if (it.slot != null) t.appendChild(el('ps-chip left', String(it.slot + 1)));
    if (n && it.id !== 'pry_bar' && it.id !== 'shock_baton') t.appendChild(el('ps-chip low', n));
    groups[it.kind === 'tool' ? 0 : it.kind === 'key' || it.kind === 'skill' ? 2 : 1][2].push(t);
  });
  m._noteDefs(st).forEach((n, j) => { const t = tile(m, inv.length + j, 'paper', KINDS.note[1]); t.appendChild(el('ps-name', n.title)); groups[2][2].push(t); });
  for (const [name, cls, tiles] of groups) {
    if (!tiles.length) continue;
    const g = el('ps-grid ' + cls); g.append(...tiles);
    list.append(el('ps-head', name), g);
  }
  if (!m._selRows.length) list.appendChild(el('ps-head', 'You aren\'t carrying anything yet.'));
  renderWorkOrdersLedger(list, st);
}

function packSide(m, box, st) {
  const i = m._invSel, it = st.inventory[i], sk = m.ui.opts.skills;
  if (!it) {
    const n = m._noteDefs(st)[i - st.inventory.length];
    if (!n) return;
    side(box, KINDS.note[1], el('ps-pic'), n.title, 'Note');
    box.firstChild.remove();
    if (!n.def) return;
    const text = n.def.body || '';
    box.appendChild(el('', text.length > 420 ? text.slice(0, 420).replace(/\s+\S*$/, '') + '…' : text, 'p')).style.whiteSpace = 'pre-line';
    buttons(m, box, [['confirm', 'Read', () => m.action(), 'main']]);
    return;
  }
  const [kind, color] = KINDS[it.kind] || KINDS.tool, items = m.ui.opts.getItems ? m.ui.opts.getItems() : null, held = !!items && items.equipped === i, gun = it.ammo && it.id !== 'pry_bar' && it.id !== 'shock_baton';
  side(box, color, picOf(it.id), it.name, kind);
  const owner = it.kind === 'ammo' && st.inventory.find((e) => e.id === it.for);
  const about = it.kind === 'ammo' ? (owner ? 'Fits the ' + owner.name.toLowerCase() + '.' : 'You have nothing that fires these yet.') : ITEM_INFO[it.id];
  if (about) box.appendChild(el('', about, 'p'));
  const f = [];
  if (gun) f.push(['Loaded', String(it.ammo.mag)], ['Spare', String(it.ammo.reserve)]);
  if (it.id === 'med_kit') f.push(['Health', '+' + (sk ? sk.healAmount(st) : 30)]);
  if (it.id === 'charge_cell') f.push(['Charge', '+' + (sk ? sk.chargeAmount(st) : 35)]);
  if (it.kind === 'ammo') f.push(['Rounds', String((it.count || 1) * (it.amount || 0))]);
  if (it.count > 1 && it.kind !== 'ammo') f.push(['Carrying', String(it.count)]);
  if (it.slot != null) f.push(['Number key', String(it.slot + 1)]);
  if (it.weight) f.push(['Weight', String(it.weight * (it.count || 1))]);
  facts(box, f);
  const full = (it.id === 'med_kit' && Math.round(st.health) >= 100) || (it.id === 'charge_cell' && Math.round(st.charge) >= 100);
  const acts = [], main = { tool: held ? 'Put it away' : 'Hold it', throw: held ? 'Put it away' : 'Hold it', use: full ? (it.id === 'med_kit' ? 'Health is full' : 'Charge is full') : 'Use', ammo: owner ? 'Load' : null }[it.kind];
  if (main) acts.push(['confirm', main, () => m.action(), full ? 'off' : 'main']);
  if (it.kind !== 'key' && it.kind !== 'skill') acts.push(['drop', 'Drop', () => m.dropSelected()]);
  buttons(m, box, acts);
}

// ---------- skills ----------
const KEYS = Object.keys(SKILL_DEFS);
const rankOf = (st, k) => (st.skills && st.skills[k]) || 0;
function skills(m, list, st) {
  const sk = m.ui.opts.skills, pts = st.flags.skillPoints || 0, g = el('ps-grid four fill');
  KEYS.forEach((k, i) => {
    const l = rankOf(st, k), cost = sk ? sk.rankCost(l) : 1, t = tile(m, i, l ? '' : 'plain', l ? '#e8b25a' : '#aebac6'), pips = el('ps-pips');
    for (let n = 0; n < 4; n++) pips.appendChild(el(n < l ? 'on' : '', null, 'i'));
    t.setAttribute('aria-label', SKILL_DEFS[k].name + ', rank ' + l + ' of 4');
    t.append(plate(k), el('ps-name', SKILL_DEFS[k].name), pips);
    if (l < 4 && pts >= cost) t.appendChild(el('ps-chip gold', cost + (cost === 1 ? ' pt' : ' pts')));
    g.appendChild(t);
  });
  list.append(g);
}
function skillSide(m, box, st) {
  const k = KEYS[m._invSel], l = rankOf(st, k), sk = m.ui.opts.skills, cost = sk ? sk.rankCost(l) : 1, pts = st.flags.skillPoints || 0;
  side(box, '#e8b25a', plate(k), SKILL_DEFS[k].name, 'Rank ' + l + ' of 4');
  box.appendChild(el('', SKILL_DEFS[k].desc, 'p'));
  const now = SKILL_AT[k](l), next = l < 4 ? SKILL_AT[k](l + 1) : null;
  facts(box, now.map(([name, v], i) => [name, v, next && next[i][1]]));
  if (!next) { box.appendChild(el('ps-complete', 'All four ranks earned', 'p')); return; }
  if (pts < cost) box.appendChild(el('quiet', 'Find a skill chit for two more points.', 'p'));
  buttons(m, box, [['confirm', 'Learn rank ' + (l + 1) + '  ·  ' + cost + (cost === 1 ? ' point' : ' points'), () => m.action(), pts >= cost ? 'main' : 'off']]);
}

// ---------- implants ----------
function implants(m, list, st) {
  const channels = RIDER_ORDER.map(id => stateOf(st, id));
  const expression = st.story?.defied === 'yes' || st.flags.crime?.suspended ? 'resolute' :
    st.health <= 55 || st.story?.count === 'empty' ? 'concerned' :
    channels.includes('On') || st.story?.count === 'told' ? 'relieved' : 'writing';
  m._inspection = inspection({ channels, selected: m._invSel, expression, pose: m._pose, choose: i => m._hoverSel(i) });
  const g = el('ps-grid four'), heading = el('ps-rider-head');
  const awake = channels.filter(s => s === 'On' || s === 'Off').length;
  const status = channels[0] === 'Dead' ? 'Disconnected' : channels[0] === 'Locked' ? 'Suspended' : awake + ' / 8 awake';
  heading.append(el('','Calder Mutual  /  Riders'), el('', status, 'b'));
  RIDER_ORDER.forEach((id, i) => {
    const s = channels[i], cls = s === 'On' ? 'live' : s === 'Off' ? '' : 'dim', t = tile(m, i, cls, RIDER_COLORS[id]);
    const n = el('ps-node ' + cls, '0' + (i + 1));
    m._nodes[i] = n;
    t.setAttribute('aria-label', RIDER_DEFS[id].name + ', ' + s);
    t.append(plate(id), n, el('ps-name', RIDER_DEFS[id].name), el('ps-state', s));
    if (st.flags.primedRider === id && cls !== 'dim') { t.classList.add('pick'); t.appendChild(el('ps-chip left gold', 'Chosen')); }
    g.appendChild(t);
  });
  heading.appendChild(el('ps-node ninth'));
  list.append(heading, g, m._sideNode);
}
function implantSide(m, box, st) {
  const id = RIDER_ORDER[m._invSel], d = RIDER_DEFS[id], s = stateOf(st, id), dim = s !== 'On' && s !== 'Off';
  const title = el('ps-rider-title');
  title.append(el('', d.name, 'h3'), el('ps-kind' + (dim ? ' muted' : ''), s));
  box.appendChild(title);
  box.appendChild(el('', d.desc, 'p'));
  const seconds = Math.floor(Math.max(0, st.charge) * 10 / d.drain) / 10;
  const runtime = s === 'Dead' || s === 'Locked' || (st.charge <= 1 && s !== 'On') ? '—' : seconds + ' s';
  const load = RIDER_ORDER.reduce((sum, key) => sum + (st.riders?.[key] ? RIDER_DEFS[key].drain : 0), 0);
  const active = s === 'On' && load > d.drain;
  facts(box, [['Charge / sec', d.drain], active
    ? ['With all active', (Math.floor(Math.max(0, st.charge) * 10 / load) / 10) + ' s']
    : ['Max solo time', runtime]]);
  const why = { Dead: 'Calder switched off everything in your arm.', Locked: 'Your licence is suspended.', Asleep: 'To wake it: ' + WAKES[id].hint.charAt(0).toLowerCase() + WAKES[id].hint.slice(1) }[s];
  if (why) { box.appendChild(el('quiet', why, 'p')); return; }
  if (m._preview) return;
  const acts = [['confirm', s === 'On' ? 'Switch off' : 'Switch on', () => m.action(), 'main']];
  if (st.flags.primedRider !== id) acts.push(['rider', m.ui.dev === 'pad' ? 'Choose' : 'Choose for the V key', () => m.primeSelected()]);
  buttons(m, box, acts);
}
