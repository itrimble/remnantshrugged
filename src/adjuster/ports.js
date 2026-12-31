// Physical order across the two banks, independent of the chapter wake order.
export const effects = { surefoot: 'Legs', hush: 'Footfall', tidelung: 'Lungs', secondLook: 'Sight',
  ballast: 'Arms', mend: 'Recovery', steady: 'Grip', bulwark: 'Torso' };
export const ports = Object.keys(effects);

export function stateOf(st, id) {
  if (st.story?.defied === 'yes') return 'Dead';
  if (st.flags.crime?.suspended) return 'Locked';
  if (st.riders?.[id]) return 'On';
  return st.flags.awake?.[id] ? 'Off' : 'Asleep';
}
