// Low Water: everything the story remembers, and the physical things a player can do.
// Time moves when the player does: arriving in an area sets the clock, and nothing runs out while they walk.
// Conditions are strings: "renn & b2=cut | !knows". A bare name means "set to anything".
export const AREAS = ['mudflat', 'causeway', 'pump', 'camp', 'gate'];

export const FLAGS = {
  area: AREAS,
  kit: ['', 'taken', 'refused'],               // Calder's pistol and cell, or nothing owed
  mara: ['', 'dead'],                          // killing her does not close the line: the desk picks up
  nadia: ['', 'met', 'friend', 'squeezed', 'sold', 'dead'],
  renn: ['', 'yes'],                           // the last adjuster's recorder
  knows: ['', 'yes'],                          // a ticked objective is a signature
  g3k: ['', 'yes'],                            // Gate Three needs its motor, and the motor is on B-2
  kestrel: ['', 'calder', 'truth', 'bribed', 'forced', 'dead'],
  b2: ['', 'cut', 'iso'],                      // live / pulled / channel cut but Gate Three still fed
  vance: ['', 'helped', 'statement', 'robbed', 'dead'],
  count: ['', 'told', 'empty', 'refused'],     // what you said when asked how many people are in the hall
  crew: ['', 'thin'],                          // four or more of the Guard are dead: too few for the bars
  allied: ['', 'yes'],                         // Oake knows who has been shutting the other gates
  oake: ['', 'sworn', 'honest', 'threat', 'dead'],
  confessed: ['', 'yes'],                      // Oake typed the order in
  crank: ['', 'yes', 'used'],                          // the hall will spend its pressure on Gate Three
  alert: ['', 'yes'],                          // the gate hall is expecting you
  protest: ['', 'yes'],                        // your signatures are struck
  g3: ['', 'shut'],
  met: ['', 'yes'],                            // the Tally has shown you the draft
  defied: ['', 'yes'],                         // you said no, and your riders are off
  asked: ['', 'yes'],                          // you have heard the last entry, so you know what you are deciding
  ending: ['', 'file', 'terms', 'keep', 'arrears', 'open', 'adjust', 'walk'],
};

// Skills the story cares about. The checker replays the whole game for every combination.
export const SKILLS = ['wiring', 'fieldwork', 'sidearms'];

// Things done with hands instead of words. `from` is the first area where it is possible.
export const ACTS = [
  { id: 'pull_b2', from: 'pump', until: 'pump', if: '!b2', do: { b2: 'cut' }, t: 'Pull breaker B-2, as the objective says' },
  { id: 'read_plate', from: 'pump', if: '!g3k', do: { g3k: 'yes' }, t: 'Read the plate behind the breaker: SUMP 1, SUMP 2, G3 DRIVE (TEMP)' },
  { id: 'iso_b2', from: 'pump', until: 'pump', if: '!b2 & wiring & g3k', do: { b2: 'iso' }, t: 'Lift the channel leads and leave the third pair alone' },
  { id: 'reset_b2', from: 'pump', if: 'b2=cut & g3k', do: { b2: '' }, t: 'Go back and push B-2 in again' },
  { id: 'search_ferry', from: 'mudflat', until: 'camp', if: '!renn & nadia=dead', do: { renn: 'yes', knows: 'yes' }, t: 'Inspect the overturned ferry and take the recorder' },
  { id: 'find_orders', from: 'causeway', if: '!knows', do: { knows: 'yes' }, t: 'Read your own work orders on the checkpoint terminal' },
  { id: 'kill_mara', from: 'mudflat', until: 'mudflat', if: '!mara', do: { mara: 'dead' }, t: 'Shoot the broker' },
  { id: 'kill_mara_gate', from: 'gate', if: '!mara & met', do: { mara: 'dead', defied: 'yes' }, t: 'Shoot Mara in the doorway', say: '[It is very loud in here. Her two men look at her, and then at each other. Nobody is paying them now. They leave the lamp.]' },
  { id: 'kill_nadia', from: 'mudflat', until: 'camp', if: 'nadia!=dead & nadia!=sold', do: { nadia: 'dead' }, t: 'Kill the salvager' },
  { id: 'kill_kestrel', from: 'causeway', until: 'pump', if: 'kestrel!=dead', do: { kestrel: 'dead', alert: 'yes' }, t: 'Kill the sergeant' },
  { id: 'thin_guard', from: 'causeway', if: '!crew', do: { crew: 'thin', alert: 'yes' }, t: 'Shoot your way through (four or more guards dead)' },
  { id: 'kill_vance', from: 'pump', if: 'vance!=dead & vance!=robbed', do: { vance: 'dead' }, t: 'Kill the engineer' },
  { id: 'kill_oake', from: 'camp', if: 'oake!=dead', do: { oake: 'dead', alert: 'yes' }, t: 'Kill the Speaker' },
];

const parsed = new Map();
function parse(cond) {
  const any = cond.split('|').map((side) => side.split('&').map((raw) => {
    const m = raw.trim().match(/^(!?)(\w+)(?:(!?=)(\w+))?$/);
    if (!m) throw new Error(`cannot read condition "${cond}"`);
    const [, not, k, op, v] = m;
    if (op === '=') return (s) => s[k] === v;
    if (op === '!=') return (s) => s[k] !== v;
    return not ? (s) => !s[k] : (s) => !!s[k];
  }));
  return (s) => any.some((all) => all.every((f) => f(s)));
}
export function test(cond, s) {
  if (!cond) return true;
  if (!parsed.has(cond)) parsed.set(cond, parse(cond));
  return parsed.get(cond)(s);
}

// Every variant whose condition holds, in order. Text may be a string or [{ if, t }, ...].
export function text(say, s) {
  if (typeof say === 'string') return say;
  return say.filter((v) => test(v.if, s)).map((v) => v.t).join('\n\n');
}
