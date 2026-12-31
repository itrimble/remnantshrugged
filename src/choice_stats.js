// choice_stats.js — Offline-first actuarial snapshot loader & strictly opt-in
// anonymous choice reporter. Default play makes ZERO outside requests: live
// submission only runs when settings.shareChoices === true AND an endpoint URL
// is configured via STATS_ENDPOINT or window.__RS_STATS_URL.
import { SCHEMA_V, MIN_SAMPLE, CHOICE_LABELS, normalizeChoices } from './stats_schema.js';

const RUN_ID_KEY = 'rs_run_id_v1';
const SUBMITTED_KEY = 'rs_submitted_runs_v1';
const FIRST_DONE_KEY = 'rs_first_completion_v1';
const SNAPSHOT_URL = './data/choice_stats.json';

// Leave empty until the Cloudflare Worker is deployed (or set window.__RS_STATS_URL).
export const STATS_ENDPOINT = '';

let _snapshotCache = null;

function safeUUID() {
  try {
    if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
      return crypto.randomUUID();
    }
  } catch { /* ignore */ }
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (ch) => {
    const r = (Math.random() * 16) | 0;
    const v = ch === 'x' ? r : ((r & 0x3) | 0x8);
    return v.toString(16);
  });
}

function readStorage(key) {
  try { return localStorage.getItem(key); } catch { return null; }
}

function writeStorage(key, val) {
  try { localStorage.setItem(key, val); } catch { /* private mode / blocked */ }
}

function endpointUrl() {
  const override = typeof window !== 'undefined' ? window.__RS_STATS_URL : '';
  const raw = (override || STATS_ENDPOINT || '').trim();
  return raw ? raw.replace(/\/+$/, '') : '';
}

export function getRunId(state) {
  if (state && state.runId) return state.runId;
  let id = readStorage(RUN_ID_KEY);
  if (!id || id.length < 16) {
    id = safeUUID();
    writeStorage(RUN_ID_KEY, id);
  }
  if (state) state.runId = id;
  return id;
}

export function buildReport(state, ep, counts) {
  const firstRun = !readStorage(FIRST_DONE_KEY);
  return {
    v: SCHEMA_V,
    chapter: 'low_water',
    firstRun,
    c: normalizeChoices(state, ep, counts),
  };
}

function readSubmitted() {
  try {
    const arr = JSON.parse(readStorage(SUBMITTED_KEY) || '[]');
    return Array.isArray(arr) ? arr : [];
  } catch {
    return [];
  }
}

export function submitChoiceReport(state, report, cfg) {
  if (!cfg || !cfg.shareChoices) return false;
  const ep = endpointUrl();
  if (!ep) return false;
  const id = getRunId(state);
  const done = readSubmitted();
  if (done.includes(id)) return false;
  try {
    fetch(`${ep}/v1/report`, {
      method: 'POST',
      keepalive: true,
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ id, ...report }),
    }).catch(() => {});
  } catch { /* never break or block the ending */ }
  done.push(id);
  writeStorage(SUBMITTED_KEY, JSON.stringify(done.slice(-20)));
  writeStorage(FIRST_DONE_KEY, '1');
  return true;
}

async function fetchSnapshot() {
  if (_snapshotCache) return _snapshotCache;
  try {
    const res = await fetch(SNAPSHOT_URL, { cache: 'default' });
    if (res.ok) {
      _snapshotCache = await res.json();
      return _snapshotCache;
    }
  } catch { /* stay silent if unavailable */ }
  return null;
}

export async function loadChoiceStats(cfg) {
  const snap = await fetchSnapshot();
  const ep = endpointUrl();
  if (cfg && cfg.shareChoices && ep) {
    try {
      const ctrl = typeof AbortSignal !== 'undefined' && AbortSignal.timeout
        ? { signal: AbortSignal.timeout(3000) } : {};
      const res = await fetch(`${ep}/v1/stats?chapter=low_water&v=${SCHEMA_V}`, ctrl);
      if (res.ok) {
        const live = await res.json();
        if (live && typeof live.n === 'number' && live.n >= (live.minSample || MIN_SAMPLE) && live.choices) {
          return Object.assign({ source: 'live' }, live);
        }
      }
    } catch { /* fall back quietly to bundled snapshot */ }
  }
  return snap;
}

export function getChoiceShare(stats, key, val) {
  if (!stats || !stats.choices) return null;
  const minSample = stats.minSample || MIN_SAMPLE;
  if (typeof stats.n !== 'number' || stats.n < minSample) return null;
  const dist = stats.choices[key];
  if (!dist || typeof dist[val] !== 'number') return null;
  const share = Math.max(0, Math.min(1, dist[val]));
  const pct = Math.round(share * 100);
  const rarity = share < 0.15 ? 'rare'
    : share < 0.30 ? 'uncommon'
      : share >= 0.50 ? 'majority'
        : 'common';
  let bestVal = null;
  let bestShare = -1;
  for (const [otherVal, otherShare] of Object.entries(dist)) {
    if (otherVal === val) continue;
    if (typeof otherShare === 'number' && otherShare > bestShare) {
      bestShare = otherShare;
      bestVal = otherVal;
    }
  }
  const labels = CHOICE_LABELS[key] || {};
  const runnerUp = bestVal !== null ? {
    val: bestVal,
    pct: Math.round(bestShare * 100),
    label: labels[bestVal] || bestVal,
  } : null;
  return { pct, share, rarity, runnerUp };
}
