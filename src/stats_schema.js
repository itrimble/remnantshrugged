// stats_schema.js — Canonical choice schema for the Osmere Actuarial Choice Ledger.
// Shared conceptually by WebGL (Low Water + reserved High Water), Godot 4.7.2,
// and the Cloudflare Worker backend. Raw enum values only — never display strings.
export const SCHEMA_V = 1;
export const MIN_SAMPLE = 200;

// 17 Chapter 1 (Low Water) choices: 10 pivotal Shift Record rows + 7 "Also on your file".
export const PIVOTAL_KEYS = [
  'ending', 'water', 'b2', 'orders', 'mara',
  'nadia', 'kestrel', 'vance', 'oake', 'kit',
];

export const SECONDARY_KEYS = [
  'renn', 'count', 'confessed', 'crank', 'allied', 'crew', 'casualties',
];

export const STAT_KEYS = {
  // Pivotal (10)
  ending:     ['adjust', 'open', 'arrears', 'keep', 'terms', 'file', 'walk'],
  water:      ['dry', 'knee', 'flood'],
  b2:         ['iso', 'cut', 'left'],
  orders:     ['protest', 'signed', 'unaware'],
  mara:       ['dead', 'defied', 'complied'],
  nadia:      ['friend', 'squeezed', 'sold', 'dead', 'met', 'unmet'],
  kestrel:    ['truth', 'bribed', 'forced', 'calder', 'dead', 'unmet'],
  vance:      ['helped', 'statement', 'robbed', 'dead', 'unmet'],
  oake:       ['sworn', 'honest', 'threat', 'dead', 'unmet'],
  kit:        ['taken', 'refused', 'none'],
  // Also on your file (7)
  renn:       ['yes', 'no'],
  count:      ['told', 'empty', 'refused', 'none'],
  confessed:  ['yes', 'no'],
  crank:      ['used', 'offered', 'none'],
  allied:     ['yes', 'no'],
  crew:       ['intact', 'thin'],
  casualties: ['ghost', 'nonlethal', 'lethal'],
};

// Reserved Chapter 2 (High Water) schema — same pipeline handles full-game choices.
export const CH2_STAT_KEYS = {
  lease_roll:     ['registry', 'burned', 'tenants', 'calder'],
  tram_turntable: ['aligned', 'jammed', 'untouched'],
  shutter_route:  ['roof', 'alley', 'water'],
  harrow_file:    ['read', 'hidden', 'unread'],
  noon_signature: ['filed', 'contested', 'missed'],
};

export const CHOICE_LABELS = {
  ending: {
    adjust:  'Cause of Loss (blamed owner)',
    open:    'Open Band (read to the harbour)',
    arrears: 'Eleven Nights\' Pay (backed Kestrel)',
    keep:    'A Saint at Rest (left with Oake)',
    terms:   'Without Prejudice (took hush money)',
    file:    'Claim Closed (countersigned)',
    walk:    'Left Lit (walked away)',
  },
  water: {
    dry:   'Kept Lowside dry',
    knee:  'Knee-deep surge',
    flood: 'Lowside flooded',
  },
  b2: {
    iso:  'Isolated channel (kept G3 powered)',
    cut:  'Pulled breaker B-2',
    left: 'Left breaker B-2 alone',
  },
  orders: {
    protest: 'Withdrew signature',
    signed:  'Let signed orders stand',
    unaware: 'Never learned they were signatures',
  },
  mara: {
    dead:     'Shot Mara Solis',
    defied:   'Defied Calder',
    complied: 'Let Mara close the shift',
  },
  nadia: {
    friend:   'Helped Nadia keep Ferry 04',
    squeezed: 'Pressured Nadia',
    sold:     'Sold Nadia to Calder',
    dead:     'Killed Nadia',
    met:      'Met Nadia once',
    unmet:    'Never met Nadia',
  },
  kestrel: {
    truth:  'Promised Kestrel back pay',
    bribed: 'Bribed with a med kit',
    forced: 'Held Kestrel at gunpoint',
    calder: 'Sent Kestrel Calder\'s offer',
    dead:   'Killed Kestrel',
    unmet:  'Never met Kestrel',
  },
  vance: {
    helped:    'Worked with Vance on B-2',
    statement: 'Took Vance\'s signed statement',
    robbed:    'Took Vance\'s card',
    dead:      'Killed Vance',
    unmet:     'Never met Vance',
  },
  oake: {
    sworn:  'Swore an oath to Oake',
    honest: 'Told Oake the truth',
    threat: 'Threatened the hall',
    dead:   'Killed Oake',
    unmet:  'Never met Oake',
  },
  kit: {
    taken:   'Accepted Calder\'s pistol',
    refused: 'Refused the client\'s gun',
    none:    'Never answered the kit offer',
  },
  renn: {
    yes: 'Recovered Renn\'s recorder',
    no:  'Never found Renn\'s recorder',
  },
  count: {
    told:    'Reported forty-three people',
    empty:   'Reported the hall empty',
    refused: 'Refused to give a count',
    none:    'Never asked for a count',
  },
  confessed: {
    yes: 'Oake typed the order confession',
    no:  'No clerk confession filed',
  },
  crank: {
    used:    'Forty-three people cranked G3',
    offered: 'Crank arranged, unused',
    none:    'Pressure never spent on G3',
  },
  allied: {
    yes: 'Kneeling helped Guard on the bars',
    no:  'No alliance at the barrier',
  },
  crew: {
    intact: 'Guard crew stayed intact',
    thin:   'Thinned the Guard (4+ dead)',
  },
  casualties: {
    ghost:     'No casualties or knockouts',
    nonlethal: 'Non-lethal shift (0 killed)',
    lethal:    'Lethal force used',
  },
};

function pick(key, raw, fallback) {
  const allowed = STAT_KEYS[key];
  return allowed && allowed.includes(raw) ? raw : fallback;
}

// Map live game state + derived epilogue water + NPC counts into strict schema values.
export function normalizeChoices(state, ep, counts) {
  const s = (state && state.story) || {};
  const c = counts || { dead: 0, down: 0 };
  const ending = pick('ending', s.ending, 'walk');
  const water = pick('water', ep && ep.water, 'flood');
  const b2 = s.b2 === 'iso' ? 'iso' : s.b2 === 'cut' ? 'cut' : 'left';
  const orders = s.protest === 'yes' ? 'protest' : s.knows === 'yes' ? 'signed' : 'unaware';
  const mara = s.mara === 'dead'
    ? 'dead'
    : (s.defied === 'yes' || ending === 'adjust' || ending === 'open')
      ? 'defied'
      : 'complied';
  const nadia = pick('nadia', s.nadia, 'unmet');
  const kestrel = pick('kestrel', s.kestrel, 'unmet');
  const vance = pick('vance', s.vance, 'unmet');
  const oake = pick('oake', s.oake, 'unmet');
  const kit = pick('kit', s.kit, 'none');
  const renn = s.renn === 'yes' ? 'yes' : 'no';
  const count = pick('count', s.count, 'none');
  const confessed = s.confessed === 'yes' ? 'yes' : 'no';
  const crank = s.crank === 'used' ? 'used' : s.crank === 'yes' ? 'offered' : 'none';
  const allied = s.allied === 'yes' ? 'yes' : 'no';
  const crew = s.crew === 'thin' ? 'thin' : 'intact';
  const casualties = c.dead === 0 && c.down === 0 ? 'ghost' : c.dead === 0 ? 'nonlethal' : 'lethal';
  return {
    ending, water, b2, orders, mara, nadia, kestrel, vance, oake, kit,
    renn, count, confessed, crank, allied, crew, casualties,
  };
}

export function validateReport(report) {
  if (!report || typeof report !== 'object') return false;
  if (report.v !== SCHEMA_V) return false;
  const c = report.c;
  if (!c || typeof c !== 'object') return false;
  const keys = Object.keys(STAT_KEYS);
  if (Object.keys(c).length !== keys.length) return false;
  for (const k of keys) {
    if (!STAT_KEYS[k].includes(c[k])) return false;
  }
  return true;
}
