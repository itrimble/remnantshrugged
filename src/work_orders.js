// work_orders.js — S3: the job on screen. Work orders arrive verbatim from
// node.hud strings, tick off quietly as the story confirms them, and render as
// a subtle corner note plus a plain ledger section inside the pack tab.
// Clerical, harmless, never explained, never hinted at.

// The signature each work order takes when the story ticks it off.
const SIGNED = { '4471/1': 'SIGNED I. VARGA 01:48', '4471/3': 'SIGNED I. VARGA 00:44' };
// Renn's tape can be heard anywhere up to the turbine hall. This is the time at each place.
const HEARD = { mudflat: '23:31', causeway: '23:56', pump: '00:52', camp: '01:09', gate: '01:50' };
export const TAPE_FILED = 'NOTE FILED · I. VARGA 23:31';
const STAMP_RE = /I\. VARGA|ACCEPTED|SIGNED/;

// Parse one node.hud verbatim: the trailing stamp segment (when it carries a
// name or an ACCEPTED/SIGNED marker) is the stamp, everything before it is the
// body, untouched.
export function parseHudOrder(raw) {
  if (!raw || typeof raw !== 'string') return null;
  const parts = raw.split(' · ');
  let body = raw, stamp = '';
  if (parts.length >= 2 && STAMP_RE.test(parts[parts.length - 1])) {
    stamp = parts[parts.length - 1];
    body = parts.slice(0, -1).join(' · ');
  }
  let id = null;
  const wo = body.match(/WORK ORDER (\d+\/\d+)/);
  if (wo) id = wo[1];
  else if (/^NOTE FILED/.test(body)) {
    const t = stamp.match(/(\d\d):(\d\d)/);
    id = 'note_' + (t ? t[1] + t[2] : 'filed');
  } else if (/TURBINE HALL/.test(body)) id = 'turbine_occ';
  else id = 'hud_' + body.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '').slice(0, 24);
  const ticked = /SIGNED/.test(stamp) || /^NOTE FILED/.test(body);
  return { id, body, stamp, ticked, signedStamp: SIGNED[id] || null };
}

// Record one hud line the moment its node renders. Dedupes by id, promotes it
// to active, reconciles ticks — and never toasts, alerts or highlights.
export function recordWorkOrder(state, raw) {
  if (!state) return null;
  const e = parseHudOrder(raw);
  if (!e) return null;
  if (!Array.isArray(state.workOrders)) state.workOrders = [];
  if (/^NOTE FILED/.test(e.body)) {   // filed once, at the time it was heard
    const old = state.workOrders.find((w) => w.id === e.id);
    if (old) return old;
    e.stamp = 'I. VARGA ' + (HEARD[state.area] || HEARD.mudflat);
  }
  const i = state.workOrders.findIndex((w) => w.id === e.id);
  if (i >= 0) state.workOrders[i] = e;
  else state.workOrders.push(e);
  state.activeWorkOrder = e.id;
  syncWorkOrders(state);
  return e;
}

// Idempotent tick reconciliation from the story state: 4471/1 signs when the
// gate hall is reached or Mara is met; 4471/3 signs only when the breaker is
// pulled, and loses the tick if it is pushed back in, matching the Tally's record.
// note_2331 and turbine_occ arrive ticked and stay ticked.
export function syncWorkOrders(state) {
  if (!state || !Array.isArray(state.workOrders)) return;
  const s = state.story || {};
  for (const w of state.workOrders) {
    if (w.id !== '4471/1' && w.id !== '4471/3') continue;
    const now = w.id === '4471/1' ? (state.area === 'gate' || s.met === 'yes') : s.b2 === 'cut';
    if (!now && w.id === '4471/3') w.ticked = false;   // pushed back in: she did not do it after all
    if (now && !w.ticked) {
      w.ticked = true;
      w.signedStamp = w.signedStamp || SIGNED[w.id];
      state.activeWorkOrder = w.id;   // promote: the corner shows it tick off
    }
  }
}

// The corner note: plain clerical bone-white, cached so an unchanged state
// mutates nothing. Empty when there is no active order or the riders are off.
export function renderWorkOrderCorner(el, state, onTick) {
  if (!el) return;
  const list = state && Array.isArray(state.workOrders) ? state.workOrders : [];
  const w = list.find((x) => x.id === (state && state.activeWorkOrder));
  const hidden = !w || !state || !!(state.story && state.story.defied === 'yes');
  const key = hidden ? '' : w.id + '|' + w.body + '|' + w.stamp + '|' + (w.signedStamp || '') + '|' + (w.ticked ? '1' : '0');
  if (el._woKey === key) return;
  // P1: a newly recorded or newly ticked order gets a whisper-quiet stamp click
  const fresh = !hidden && (el._woId !== (w ? w.id : null) || (!el._woTicked && !!(w && w.ticked)));
  el._woKey = key;
  el._woId = hidden ? null : w.id;
  el._woTicked = !!(w && w.ticked);
  if (fresh) {
    el.classList.remove('wo-fresh'); void el.offsetWidth; el.classList.add('wo-fresh');
    if (onTick) onTick(true);
  }
  el.textContent = '';
  if (hidden) return;
  const main = document.createElement('div');
  main.className = 'wo-main';
  if (w.ticked) {
    const tick = document.createElement('span');
    tick.className = 'wo-tick';
    tick.textContent = '✓ ';
    main.appendChild(tick);
  }
  main.appendChild(document.createTextNode(w.body));
  el.appendChild(main);
  const stamp = w.ticked && w.signedStamp ? w.signedStamp : w.stamp;
  if (stamp) {
    el.appendChild(document.createTextNode('\n'));
    const sp = document.createElement('div');
    sp.className = 'wo-stamp';
    sp.textContent = stamp;
    el.appendChild(sp);
  }
}

// The ledger section inside the PACK tab: every recorded order in arrival
// order, tick state, full text, accepted and signed stamps; a protest quietly
// strikes the signature without obscuring anything.
export function renderWorkOrdersLedger(box, state) {
  if (!box || !state || !Array.isArray(state.workOrders) || !state.workOrders.length) return;
  const protest = !!(state.story && state.story.protest === 'yes');
  const sec = document.createElement('div');
  sec.className = 'wo-ledger';
  const head = document.createElement('div');
  head.className = 'wo-head';
  head.textContent = 'Work orders';
  sec.appendChild(head);
  for (const w of state.workOrders) {
    const row = document.createElement('div');
    row.className = 'wo-row';
    const txt = document.createElement('span');
    txt.textContent = (w.ticked ? '✓ ' : '') + w.body;
    row.appendChild(txt);
    const st = document.createElement('span');
    st.className = 'wo-stamp';
    if (w.ticked && w.signedStamp) {
      st.textContent = w.stamp + ' · ';
      const sig = document.createElement(protest ? 's' : 'span');
      sig.textContent = w.signedStamp;
      st.appendChild(sig);
      if (protest) st.appendChild(document.createTextNode(' UNDER PROTEST'));
    } else if (protest) {
      const sig = document.createElement('s');
      sig.textContent = w.stamp;
      st.appendChild(sig);
      st.appendChild(document.createTextNode(' UNDER PROTEST'));
    } else st.textContent = w.stamp;
    row.appendChild(st);
    sec.appendChild(row);
  }
  box.appendChild(sec);
}
