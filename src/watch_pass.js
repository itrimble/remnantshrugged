// A promise at the checkpoint is private until Varga puts his
// licence behind it. Oake can then call the same watch about the ram.
export function canFileWatch(state) {
  const f = state.flags;
  const s = state.story;
  return !!(s?.kestrel === 'truth' && f?.causewayTruce && !f.watchClaim && !f.crime &&
    !f.gateAlerted && !f.campViolence && !s.alert && !s.crew);
}

export function crossing(state, area) {
  const f = state?.flags;
  if ((f?.watchClaim !== 'filed' && f?.watchClaim !== 'witnessed') || !f.causewayTruce || f.crime || f.campViolence) return false;
  const s = state.story;
  if (s.kestrel !== 'truth' || s.crew || s.vance === 'robbed' || s.oake === 'threat') return false;
  // A warning from Calder goes to the hall, never the gallery behind you.
  if (area === 'pump') return true;
  if (area !== 'gate' || s.allied !== 'yes' || s.oake !== 'honest') return false;
  return (!s.alert && !f.gateAlerted) || (f.watchClaim === 'witnessed' && s.vance === 'statement');
}

export function canContest(state) {
  const s = state.story;
  return crossing(state, 'pump') && !crossing(state, 'gate') &&
    s.oake === 'honest' && s.allied === 'yes' && s.vance === 'statement';
}

export function guardHolds(ai, area) {
  const f = ai._state?.flags;
  if (area === 'causeway') return ai.causewayGrace || f?.causewayTruce;
  return (area === 'gate' && f?.sluiceTruce) || crossing(ai._state, area);
}

export function breakPass(state, ui) {
  if (state?.flags.watchClaim !== 'filed' && state?.flags.watchClaim !== 'witnessed') return;
  state.flags.watchClaim = 'withdrawn';
  ui?.toast('The watch tears up your crossing slip. The guard line is live again.', true);
}

export function watchNoise(ai, kind, pos) {
  if (kind !== 'gunshot' && kind !== 'melee' && kind !== 'throw' && kind !== 'impact') return;
  ai.causewayGrace = false;
  ai.causewayGraceT = 0;
  if (kind !== 'gunshot') return;
  breakPass(ai._state, ai._ui);
  if (ai._area === 'causeway') ai._state.flags.causewayTruce = false;
  if (ai._area === 'camp') ai._campViolence(ai._state, ai._ui, pos);
}

export const galleryCall = 'Kestrel has called the pump gallery. Keep your gun down. Ask the engineer about the channel.';
export const hallCall = 'Oake and Kestrel have the hall on a safety hold. Walk to the Tally with your weapon down.';

export function watchMail(id, state, confirm) {
  if (id === 'term_causeway' && canFileWatch(state)) return [{
    label: 'SEND THE NINE NAMES TO THE PUMP WATCH — sign the back-pay claim on my licence',
    tag: 'request passage',
    act: () => confirm('filed', galleryCall),
  }];
  if (!crossing(state, 'pump')) return [];
  if (id === 'term_causeway') return [{
    label: 'KESTREL — “Nine. Even the boy on tea. I’ve called the gallery. If you meet the man on the pumps, ask him who he thinks shuts the other three.”',
    tag: 'received',
  }];
  if (id !== 'term_camp') return [];
  if (canContest(state)) return [{
    label: 'CALDER · STOP I. VARGA AT THE HALL — file Vance’s signed wiring order. Put the hall on a safety hold with both crews.',
    tag: 'contest order',
    act: () => confirm('witnessed', hallCall),
  }];
  if (state.flags.watchClaim !== 'witnessed') return [];
  return [{
    label: 'OSEI — “Calder says stop you. Look where Vance ran those leads. I won’t have my men firing over them. I’ve put his name in my book. Come through.”',
    tag: 'safety hold',
  }];
}
