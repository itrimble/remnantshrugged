// The dawn status filings, 05:00, read on to a wax cylinder by an older woman the player hasn't met yet (Wren Calder,
// level four). They cover two o'clock to five only: what came of it all is told after the last level.
// Every line is chosen by what the player did, never by which button came last.
import { test } from './state.js';

// How wet Lowside gets. Four gates, nine people, one motor, forty-three pairs of hands.
export function water(s) {
  if (s.g3 !== 'shut' || s.kestrel === 'calder') return 'flood';
  if (s.oake === 'threat' || s.oake === 'dead') return 'knee';           // nobody at the pumps
  if (s.crew === 'thin' && !s.allied) return 'knee';             // nobody on the bars
  return 'dry';
}

export const TITLES = {
  file: 'Claim Closed', terms: 'Without Prejudice', keep: 'A Saint at Rest', arrears: 'Eleven Nights\' Pay',
  open: 'Open Band', adjust: 'Cause of Loss', walk: 'Left Lit',
};

export const WATER = {
  flood: [
    { if: 'g3!=shut & b2!=cut', t: 'At five to two a contractor pulled breaker B-2 with Varga\'s signed order in his pocket. At ten past, Gate Three\'s clock told it to drop and nothing moved. The foresurge came up through the drains just after five. Eleven thousand households, ground floors submerged.' },
    { if: 'g3!=shut', t: 'At ten past two the tide turned and Gate Three was still open. The foresurge came up through the drains just after five. Eleven thousand households, ground floors submerged.' },
    { if: 'g3=shut', t: 'Gate Three held. Gates One, Two and Four had nobody left on the bars — the Guard cleared out at two, waiting for a relief crew that isn\'t on any payroll. The sea came through the gap before five.' },
  ],
  knee: [
    { if: 'crew=thin & oake=threat | crew=thin & oake=dead', t: 'Gate Three shut. With fewer hands on the bars and nobody left on the turbine pumps, the brakes bled down before dawn. Gate Two crept up a hand\'s width. Lowside is waking up knee-deep, hauling chairs up the stairs. Nobody drowned.' },
    { if: 'crew=thin & oake!=threat & oake!=dead', t: 'Gate Three shut. Too few arms left for the last half-metre of Gate Two. Lowside is waking up knee-deep, hauling chairs up the stairs. Nobody drowned.' },
    { t: 'All four gates shut in time. With nobody pumping in the turbine hall, the brakes bled down before dawn and Gate Two crept up a hand\'s width. Lowside is waking up knee-deep, hauling chairs up the stairs. Nobody drowned.' },
  ],
  dry: [
    { if: 'crew=thin', t: 'There weren\'t enough of the Guard left for the bars. At two o\'clock some of the Kneeling left the pumps, walked two hundred metres down the barrier, and took hold of the iron beside them. All four gates seated by ten past. Neither side has spoken a word about it yet.' },
    { t: 'All four gates seated by eight minutes past two. The foresurge arrived at five, leaned on them for an hour, and backed off. Most of Lowside is still asleep. Nobody rang to say thank you.' },
  ],
};

// Only the hall that kept the entry reads differently when the water got in.
const same = (t) => ({ flood: t, held: t });
export const RECORD = {
  file: same('Varga countersigned the loss schedule. His name is on the cause line. His new pass is waiting downstairs — printed with his old name by mistake, which tells you what the desk expects.'),
  terms: same('Varga sold us the entry under protest and kept Tobias Renn\'s tape out of our drawer. A deposit-box key is taped inside his pass. The bank opens at nine.'),
  keep_moved: same('The turbine floor flooded before dawn. Oake hauled forty-three people up onto the gantry; the entry is four metres down, still lit.'),   // the hall spent its bilge pumps on Gate Three
  keep: {
    flood: 'The turbine floor flooded before dawn. Oake hauled forty-three people up onto the gantry; the entry is four metres down, still lit.',
    held: 'The entry stayed with Brother Oake in the turbine hall. Forty-three people are still kneeling down there.',
  },
  arrears: same('The entry went to Sergeant Kestrel as proof of eleven nights\' wages owed. At five o\'clock the Guard still have the page, and no cheque has moved.'),
  open: same('Varga read the entry across the open harbour band at two. The trading desks shut themselves off at four. The municipal registry downstairs is still stamping paper.'),
  adjust: same('Varga corrected the cause line to Order of the Owner and signed underneath. Reinsurers pick up the wire at noon. Eviction crews in Lowside already have their paste brushes out.'),
  walk: same('Varga left the entry lit and walked out. His day pass reads Return for Completion.'),
};

// The state of everybody at dawn, in the order the player met them. First match in each group wins.
const PEOPLE = [
  [
    { if: 'mara=dead & !defied', t: 'Mara Solis: Solis signal lost on the mudflat. Desk custodian Ida Vale takes the file at nine.' },
    { if: 'mara=dead', t: 'Mara Solis: Solis signal lost. Desk custodian Ida Vale takes the file at nine.' },   // shot in the gate hall, or nobody can say where
    { if: 'defied | ending=keep | ending=arrears | ending=open | ending=adjust', t: 'Mara Solis: Varga\'s riders switched off at 01:55. He walked the causeway on his own lungs.' },
    { t: 'Mara Solis: Solis remains on file; riders active, reporting flag set to red.' },
  ],
  [
    { if: 'nadia=sold', t: 'Nadia Rook: Launch recovered Ferry 04 empty before dawn. Blanket folded on the bench. One charge cell debited to Varga.' },
    { if: 'nadia=dead', t: 'Nadia Rook: Unclaimed body on Ferry 04 logged as salvage.' },
    { if: 'nadia=friend', t: 'Nadia Rook: Rook remains on Ferry 04, awake and angry.' },
    { if: 'nadia=squeezed', t: 'Nadia Rook: Rook cast off before dawn. Position unlogged.' },
  ],
  [
    { if: 'kestrel=dead', t: 'Hal Kestrel and Corporal Osei: Kestrel deceased on the causeway. Osei shut the remaining bars she could reach and sent word to Terminus Square that she\'s looking for Varga.' },
    { if: 'kestrel=calder', t: 'Hal Kestrel and Corporal Osei: Guard stood down at 02:00. No relief crew signed in.' },
    { if: 'kestrel=truth', t: 'Hal Kestrel and Corporal Osei: Nine names entered under Varga\'s licence. Osei holds the depot copy.' },
    { if: 'kestrel=forced', t: 'Hal Kestrel and Corporal Osei: Kestrel log: one visitor, armed, rude.' },
    { if: 'kestrel=bribed', t: 'Hal Kestrel and Corporal Osei: Osei\'s wrist strapped and functional. Back pay unsettled.' },
  ],
  [
    { if: 'vance=dead', t: 'Dr. Tomas Vance: Found against the B-2 cabinet. Inquiry flagged.' },
    { if: 'vance=statement', t: 'Dr. Tomas Vance: Two signed, numbered pages with Varga. Vance headed uphill before dawn.' },
    { if: 'vance=robbed', t: 'Dr. Tomas Vance: Keycard missing; cabinet abandoned.' },
    { if: 'vance=helped', t: 'Dr. Tomas Vance: Still down in the gallery checking the motor hum.' },
  ],
  [
    { if: 'oake=dead', t: 'Brother Oake: Hall without a Speaker; rhythm broken.' },
    { if: 'oake=threat', t: 'Brother Oake: Congregation scattered before two.' },
    { if: 'crank=used', t: 'Brother Oake: Accumulator drained to seat Gate Three. Bilge pumps dead; turbine floor taking water.' },
    { if: 'oake=sworn | oake=honest', t: 'Brother Oake: Keeping pressure on the brakes until dawn.' },
  ],
  [
    { if: 'count=empty', t: 'Headcount: Turbine hall logged: 0.' },
    { if: 'count=told & !protest', t: 'Headcount: Verbal count 43; form defaulted to 0.' },
    { if: 'count & protest', t: 'Headcount: 0 struck through, flagged DISPUTED.' },
  ],
];

export function epilogue(s) {
  const w = water(s);
  const paras = [WATER[w].find((v) => test(v.if, s)).t, RECORD[s.ending === 'keep' && s.crank === 'used' ? 'keep_moved' : s.ending][w === 'flood' ? 'flood' : 'held']];
  for (const group of PEOPLE) {
    const hit = group.find((v) => test(v.if, s));
    // The filing has just said Oake's hall went under: he is not still holding the brakes in it.
    if (hit && !(hit.if === 'oake=sworn | oake=honest' && s.ending === 'keep' && w === 'flood')) paras.push(hit.t);
  }
  return { title: TITLES[s.ending], water: w, paras };
}
export const ALL_LINES = PEOPLE;
