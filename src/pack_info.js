// pack_info.js: what the pack, skills and implants screens say about each thing,
// and the line drawings for skills and implants. Every number here is worked out
// the same way the game works it out (skills.js, items.js).
const S = (d) => '<svg viewBox="0 0 48 48" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + d + '</svg>';

export const SKILL_ICONS = {
  sidearms: S('<path d="M6 15h33v8H23l-2 5h-6l-2 12H6l3-17H6Z"/><path d="M21 28v-5M33 15v-3"/>'),
  longArms: S('<path d="M3 27h13l3-5h26M16 27l-1 6H4ZM22 27l2 8M19 22h12v5H16"/><path d="M20 17h9M22 17v5M27 17v5"/>'),
  heavyTools: S('<path d="M8 41 29 20"/><path d="m24 9 15 15 4-4-5-1-9-9-1-5Z"/><path d="M6 36l7 7"/>'),
  locks: S('<rect x="9" y="21" width="30" height="21" rx="2"/><path d="M15 21v-6a9 9 0 0 1 18 0v2"/><circle cx="24" cy="30" r="3"/><path d="M24 33v4"/>'),
  wiring: S('<path d="M27 4 12 27h11l-3 17 16-24H25Z"/>'),
  systems: S('<rect x="6" y="8" width="36" height="25" rx="2"/><path d="M17 41h14M24 33v8M13 17l5 4-5 4M22 25h8"/>'),
  swimming: S('<path d="M4 31c5-4 8-4 13 0s8 4 13 0 9-4 14 0M4 40c5-4 8-4 13 0s8 4 13 0 9-4 14 0"/><path d="m13 24 10-9 9 9M23 15l-6-5"/><circle cx="35" cy="14" r="4"/>'),
  fieldwork: S('<path d="M15 5c6 0 7 8 6 14-1 5-10 5-11 0C9 13 10 5 15 5ZM11 26c4 2 7 2 10 0 0 5-2 8-5 8s-5-3-5-8Z"/><path d="M33 15c5 0 6 7 5 12-1 4-9 4-10 0-1-5 0-12 5-12ZM29 33c3 2 6 2 9 0 0 5-2 8-5 8s-4-3-4-8Z"/>'),
};

export const RIDER_ICONS = {
  surefoot: S('<path d="M9 35h29c2 0 3-6-2-8l-9-4-5-12H11Z"/><path d="M2 17h5M2 24h5M2 31h4M22 17h-5M25 22h-5"/>'),
  hush: S('<path d="M6 19v10h8l10 9V10l-10 9ZM32 19l10 10M42 19 32 29"/>'),
  tidelung: S('<path d="M24 5v17M24 22c-3 3-4 4-6 5M24 22c3 3 4 4 6 5"/><path d="M19 13C10 15 5 27 6 37c1 6 12 4 13-3ZM29 13c9 2 14 14 13 24-1 6-12 4-13-3Z"/>'),
  secondLook: S('<path d="M3 24c10-15 32-15 42 0-10 15-32 15-42 0Z"/><circle cx="24" cy="24" r="7"/><path d="M24 4v5M24 39v5"/>'),
  ballast: S('<path d="M7 41V21h34v20ZM7 41l34-20M41 41 7 21"/><path d="M24 15V4M18 9l6-6 6 6"/>'),
  mend: S('<path d="M24 42C8 31 4 23 6 15c3-9 14-9 18-1 4-8 15-8 18 1 2 8-2 16-18 27Z"/><path d="M24 19v12M18 25h12"/>'),
  steady: S('<circle cx="24" cy="24" r="14"/><path d="M24 3v11M24 34v11M3 24h11M34 24h11"/><circle cx="24" cy="24" r="1.4" fill="currentColor"/>'),
  bulwark: S('<path d="M24 4 41 10v13c0 10-7 17-17 21C14 40 7 33 7 23V10Z"/><path d="M24 12v23M14 21h20"/>'),
};
export const RIDER_COLORS = { surefoot: '#ffa43c', hush: '#a19eff', tidelung: '#3fd8c4', secondLook: '#f0e6c4', ballast: '#ff7a48', mend: '#ff8f86', steady: '#bfe2ff', bulwark: '#ffd27a' };

export const KINDS = { tool: ['Tool', '#c9d2dc'], throw: ['Thrown', '#ffb45e'], use: ['Medical and power', '#7fd6a0'], ammo: ['Ammunition', '#d6b37a'], key: ['Papers and keys', '#79c4e6'], skill: ['Papers and keys', '#79c4e6'], note: ['Note', '#e9e4d6'] };

export const ITEM_INFO = {
  pry_bar: 'Quieter than a gun and never runs out. Kills.',
  shock_baton: 'Puts a person down without killing them: one hit if they haven\'t noticed you, two if they have. Stuns machines.',
  rivet_pistol: 'One rivet at a time. A shot to the head does double.',
  line_rifle: 'Fires for as long as you hold the trigger. Loud.',
  survey_rifle: 'Slow, exact, and good a long way off. A shot to the head does double.',
  flare_mortar: 'Fires a burning shell that hurts everyone within four and a half metres and wrecks machines.',
  foam_canister: 'Foam that slows anyone in it to a crawl, muffles noise and stops machines.',
  smoke_canister: 'Nobody can see through the smoke. You can\'t breathe in it.',
  jammer_pod: 'Machines near it stop working, and guards near it can\'t call for help.',
  med_kit: 'Heals you.',
  charge_cell: 'Charge for your implants.',
  gate_pass: 'Opens the blast door to the gate hall. Keep it on you.',
  sluice_keycard: 'Opens the turbine hall bulkhead, at the east end of the pump gallery.',
};

const pct = (n) => Math.round(n) + '%';
const gun = (l) => [['Damage', '+' + pct(10 * l)], ['Reload time', '-' + pct(10 * l)], ['Sway', '-' + pct(18 * l)]];
const LOCKS = ['none', 'the guardhouse', 'the turbine hall bulkhead', 'the blast door', 'the blast door'];
// What a rank is worth: [label, value] at rank l.
export const SKILL_AT = {
  sidearms: gun, longArms: gun,
  heavyTools: (l) => [['Damage', '+' + pct(15 * l)], ['Mortar reload', '-' + pct(10 * l)], ['Mortar sway', '-' + pct(18 * l)]],
  locks: (l) => [['Opens without a code', LOCKS[l]], ['Opens strongboxes', l >= 4 ? 'yes' : 'no']],
  wiring: (l) => [['Shock damage', '-' + pct(20 * l)], ['Charge from a cell', String(35 + 10 * l)], ['Turn turrets to your side', l >= 2 ? 'yes' : 'no']],
  systems: (l) => [['Opens terminals up to rank', String(Math.min(2, l))], ['Turns gate hall machines', l >= 2 ? 'yes' : 'no'], ['Works machines from', l >= 3 ? 'any terminal' : 'their own terminal'], ['Cameras mark people', l >= 4 ? 'yes' : 'no']],
  swimming: (l) => [['Speed in water', pct(100 * (l ? Math.min(0.95, 0.55 + l * 0.1) : 0.55))], ['You can hold your breath', Math.round(100 / (10 * (1 - 0.15 * l))) + ' seconds']],
  fieldwork: (l) => [['Noise of your steps', '-' + pct(10 * l)], ['Damage from falls', '-' + pct(18 * l)], ['Med kit heals', String(30 + 10 * l)], ['Baton stuns machines', 12 + 2 * l + ' seconds']],
};
