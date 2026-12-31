// Declarative M2 level data: every door, switch, pickup, note and terminal in
// the five areas, with the coordinates the geometry builders use. entities.js
// turns these into meshes and behaviour; ui.js reads the note/keypad entries.
// Carry weights feed items.js MAX_CARRY (16). Keys, chits and ammo weigh 0 so
// progression never softlocks; tools and throwables are the heavy choices.
export const ITEMS = {
  sluice_keycard: { name: 'Sluice keycard', kind: 'key', weight: 0 },
  gate_pass: { name: 'Gate pass', kind: 'key', weight: 0 },
  skill_chit: { name: 'Skill chit', kind: 'skill', weight: 0 },
  med_kit: { name: 'Med kit', kind: 'use', heal: 30, weight: 1 },
  charge_cell: { name: 'Charge cell', kind: 'use', charge: 35, weight: 1 },
  pry_bar: { name: 'Pry bar', kind: 'tool', weight: 2 },
  shock_baton: { name: 'Shock baton', kind: 'tool', weight: 2 },
  rivet_pistol: { name: 'Rivet pistol', kind: 'tool', weight: 2 },
  line_rifle: { name: 'Line rifle', kind: 'tool', weight: 4 },
  survey_rifle: { name: 'Survey rifle', kind: 'tool', weight: 4 },
  flare_mortar: { name: 'Flare mortar', kind: 'tool', weight: 5 },
  foam_canister: { name: 'Foam canister', kind: 'throw', weight: 1 },
  smoke_canister: { name: 'Smoke canister', kind: 'throw', weight: 1 },
  jammer_pod: { name: 'Jammer pod', kind: 'throw', weight: 1 },
  ammo_rivets: { name: 'Rivet bolts', kind: 'ammo', weight: 0, for: 'rivet_pistol', amount: 16 },
  ammo_line: { name: 'Line cartridges', kind: 'ammo', weight: 0, for: 'line_rifle', amount: 48 },
  ammo_survey: { name: 'Survey slugs', kind: 'ammo', weight: 0, for: 'survey_rifle', amount: 8 },
  ammo_flares: { name: 'Flare shells', kind: 'ammo', weight: 0, for: 'flare_mortar', amount: 2 },
};

// The paper on the stool and the full-size personnel file share one text.
const HARROW = [
  ['name', 'VARGA, I. Licence 4471. Freelance.\n\n'],
  ['site', 'Harrow Street, Lowside, stairwell B. Tenement fire, eleven years ago.\n'],
  ['entered', 'Occupants entered by adjuster: ', '0', '. Claim closed the same night. Search called off.\n'],
  ['found', 'Occupants found on the fifth day: ', '6', '.\n\n'],
  ['log', 'The night log mentions knocking. The log is countersigned: VARGA, I.\nThe adjuster did not correct the figure, then or later.\n\n'],
  ['closed', 'Complaints on file: none.\n\n'],
  ['pencil', '[Underneath, in pencil, one word.]\n\n'],
  ['hand', 'Suitable.'],
];

// slide: 'x' sideways panel, 'y' vertical sluice lift, 'x2' double leaves.
// lock: null open, 'code' keypad, 'keycard'/'keypad' either card or code.
export const LEVEL = [
  // ---------- doors ----------
  { type: 'door', id: 'door_mudflat_gate', pos: [12, 3.2, -36.5], yaw: 0,
    w: 4, h: 4.2, slide: 'y', travel: 3.9, lock: null, label: 'Sluice gate' },
  { type: 'door', id: 'door_guardhouse', pos: [5, 3.2, -42], yaw: 0,
    w: 1.6, h: 2.2, slide: 'x', travel: 1.5, lock: 'code', code: '4108',
    note: 'note_sluice_log', label: 'Guardhouse' },
  { type: 'door', id: 'door_pump_west', pos: [38, 3.2, -51], yaw: Math.PI / 2,
    w: 2.6, h: 2.6, slide: 'x', travel: 2.4, lock: null, label: 'Pump bulkhead' },
  { type: 'door', id: 'door_camp_west', pos: [86, 3.2, -51], yaw: Math.PI / 2,
    w: 2.6, h: 2.6, slide: 'x', travel: 2.4, lock: 'code', code: '2714',
    note: 'note_pump_ledger', key: 'sluice_keycard', label: 'Turbine hall bulkhead' },
  { type: 'door', id: 'door_camp_gate_blast', pos: [134, 3.2, -51], yaw: Math.PI / 2,
    w: 2.6, h: 2.6, slide: 'x2', travel: 1.2, lock: 'keypad', code: '8093',
    note: 'note_oake_sermon', key: 'gate_pass', label: 'Gate blast door' },
  { type: 'door', id: 'door_camp_upper', pos: [134, 6.7, -40], yaw: Math.PI / 2,
    w: 1.6, h: 1.2, slide: 'x', travel: 1.5, lock: null, label: 'Service door' },

  // ---------- switches ----------
  { type: 'switch', id: 'sw_breaker_b2', pos: [62, 3.2, -40.6], yaw: Math.PI,
    label: 'Breaker B-2', action: 'pumpPower' },

  // ---------- pickups ----------
  { type: 'pickup', id: 'pk_chit_mud', item: 'skill_chit', pos: [-4.5, 0, 9.5], ground: true },
  { type: 'pickup', id: 'pk_med_pier', item: 'med_kit', pos: [1, 0.95, -9] },
  { type: 'pickup', id: 'pk_bar_mud', item: 'pry_bar', pos: [-6, 0, 10], ground: true },
  // Extra 20: inside the Osmere Ferry 04 stern locker — pos is the fallback;
  // the real spot comes from world.anchors.pk_smoke_ferry (entities.js)
  { type: 'pickup', id: 'pk_smoke_ferry', item: 'smoke_canister', pos: [-10.50, 3.24, -0.53] },
  { type: 'pickup', id: 'pk_med_guard', item: 'med_kit', pos: [6.5, 3.2, -47.5] },
  { type: 'pickup', id: 'pk_chit_guard', item: 'skill_chit', pos: [4.3, 3.955, -48.18] },
  { type: 'pickup', id: 'pk_rivet_causeway', item: 'rivet_pistol', pos: [24.5, 3.2, -53] },
  { type: 'pickup', id: 'pk_cell_ledge', item: 'charge_cell', pos: [40.5, 6.7, -43] },
  { type: 'pickup', id: 'pk_med_pump', item: 'med_kit', pos: [40, 3.2, -55] },
  { type: 'pickup', id: 'pk_key_slip', item: 'sluice_keycard', pos: [46, 3.2, -55] },
  { type: 'pickup', id: 'pk_baton_alcove', item: 'shock_baton', pos: [60.8, 3.2, -40.8] },
  { type: 'pickup', id: 'pk_foam_channel', item: 'foam_canister', pos: [76, 1.0, -56] },
  { type: 'pickup', id: 'pk_med_dais', item: 'med_kit', pos: [107.5, 3.2, -53] },
  { type: 'pickup', id: 'pk_pass_shrine', item: 'gate_pass', pos: [116.1, 5.0, -43.9] },
  { type: 'pickup', id: 'pk_chit_turbine', item: 'skill_chit', pos: [121, 3.2, -56] },
  { type: 'pickup', id: 'pk_smoke_tarp', item: 'smoke_canister', pos: [95.5, 3.2, -42] },
  { type: 'pickup', id: 'pk_jammer_gate', item: 'jammer_pod', pos: [152, 3.2, -44] },
  { type: 'pickup', id: 'pk_cell_shrine', item: 'charge_cell', pos: [164, 3.2, -54] },
  // --- M3 tools, spares and ammunition (floor coordinates verified against
  // the area builders: guardhouse desk corner, catwalk deck, turbine alcove,
  // pump south strip, and one ammo box per interior area)
  { type: 'pickup', id: 'pk_rifle_line', item: 'line_rifle', pos: [7.4, 3.2, -47.6] },
  { type: 'pickup', id: 'pk_rifle_survey', item: 'survey_rifle', pos: [31.5, 6.7, -43] },
  { type: 'pickup', id: 'pk_mortar_alcove', item: 'flare_mortar', pos: [125, 3.2, -58] },
  { type: 'pickup', id: 'pk_jammer_pump', item: 'jammer_pod', pos: [43, 3.2, -42] },
  { type: 'pickup', id: 'pk_ammo_rivets', item: 'ammo_rivets', pos: [26.5, 3.2, -49.5] },
  { type: 'pickup', id: 'pk_ammo_line', item: 'ammo_line', pos: [52, 3.2, -41] },
  { type: 'pickup', id: 'pk_ammo_survey', item: 'ammo_survey', pos: [100, 3.2, -44] },
  { type: 'pickup', id: 'pk_ammo_flares', item: 'ammo_flares', pos: [166, 3.2, -46] },
  // --- M4: extra chits and cells so every skill can reach rank 4 by the end
  { type: 'pickup', id: 'pk_chit_causeway2', item: 'skill_chit', pos: [18.5, 3.2, -44.5] },
  { type: 'pickup', id: 'pk_chit_pump2', item: 'skill_chit', pos: [41.5, 3.2, -47] },
  { type: 'pickup', id: 'pk_chit_gate2', item: 'skill_chit', pos: [137.5, 3.2, -38.5] },
  { type: 'pickup', id: 'pk_cell_causeway', item: 'charge_cell', pos: [26.5, 3.2, -55.5] },
  { type: 'pickup', id: 'pk_cell_camp', item: 'charge_cell', pos: [127, 3.2, -41] },
  // Heavy crates feed the Ballast rider (Brother Oake is a live NPC in ai.js)
  { type: 'crate', id: 'heavy_mud', pos: [-2.5, 0.75, 13.5] },
  { type: 'crate', id: 'heavy_causeway', pos: [33.5, 3.75, -55.5] },
  { type: 'crate', id: 'heavy_pump', pos: [46.5, 3.75, -42.5] },
  { type: 'crate', id: 'heavy_camp', pos: [128.5, 3.75, -53.5] },
  { type: 'crate', id: 'heavy_gate_n', pos: [140.5, 3.75, -57.5] },
  { type: 'crate', id: 'heavy_gate_s', pos: [166.5, 3.75, -37.5] },

  // ---------- notes ----------
  { type: 'note', id: 'note_tally_omen', pos: [-13.62, 2.62, 2.10],
    title: 'Tally omen sheet', by: 'Scrawled on the Osmere Ferry 04 stern deck',
    body: 'For thirty years the Tally ran the tide tables, the trams and the rents. Then it simply let go. Eleven nights ago, at 23:52, in the middle of an entry, it stopped answering. Someone has written across the bulkhead in grease pencil: IT DID NOT BREAK. IT SHRUGGED. Every night since, nine Sluice Guards have shut three of the four gates by hand. The fourth still drops on its own motor at 02:10.' },
  { type: 'note', id: 'note_sluice_log', pos: [5.52, 3.975, -48.26], code: '4108',
    title: 'Sluice duty log', by: 'Night watch, Saltgate west post',
    body: 'Night code is 4108. Write it down, lose it, and you sleep in the culvert. You can get in by the west vent if you crouch and keep quiet. The road is wide open and the searchlight is always on. Nine of us left on the roster. Every night, before low water at 02:10, we shut Gates One, Two and Four by hand, with iron bars. Eleven nights, unpaid. A seventy-two-hour spring-tide cycle opens tonight: foresurge before dawn, peak king surge forty-eight hours behind it. Gate Three drops on its own motor and clock. Past the checkpoint is the pump gallery. If the water in there is blue, stay out of it.' },
  { type: 'note', id: 'note_pump_warning', pos: [38.22, 4.55, -49.1],
    title: 'Pump gallery warning', by: 'Posted at the west bulkhead',
    body: 'The water in the lower channel is LIVE while the gallery is running. Do not wade it. Breaker B-2, in the south alcove, feeds more than the channel: Calder Mutual Work Order 3816 moved a third supply on to it. Read the wiring plate on the back of the cabinet before you pull the handle: SUMP 1, SUMP 2, G3 DRIVE (TEMP). To cross, lift the two sump leads, or use the east upper duct. The maintenance ledger is at the east end of the channel.' },
  { type: 'note', id: 'note_pump_ledger', pos: [77.58, 2.12, -46], code: '2714',
    title: 'Pump ledger, last entry', by: 'Gallery maintenance, undated',
    body: 'The code for the turbine hall bulkhead is 2714. Calder Work Order 3816 put G3 DRIVE (TEMP) on Breaker B-2 with SUMP 1 and SUMP 2, so pulling B-2 stops Gate Three\'s motor as well as the channel. Lift the sump leads instead, or use the upper service duct. The lower sluice passage runs under the east walkway. It is only safe once the water is dead.' },
  { type: 'note', id: 'note_oake_sermon', pos: [108.73, 4.54, -49.84], code: '8093',
    title: "Brother Oake's sermon", by: 'Chalked on the turbine-hall bulkhead',
    body: 'The machine is a saint at rest, and we are its congregation. Forty-three of us keep the rhythm from ten until the tide turns. Forty at the handles. Three on relief. Tap a shoulder, take the weight and wait for the other hand to let go. The door to the gate hall opens to the code 8093, or to the gate pass. The pass hangs at the shrine we built from crates. Go gently. The ledger is heavier than it looks.' },
  { type: 'note', id: 'note_tally_fragment', pos: [115.68, 4.6, -44.1],
    title: 'Tally dispatch, torn page', by: 'Recovered from a crate shrine',
    body: '...night one, 23:52. OWNER ORDER, CALDER MUTUAL: on the next surge, hold Gate Three open, and record the cause as weather. I have kept these accounts for thirty years and never entered a false cause. I cannot obey the owner and keep the ledger true. All city services suspended. One last entry held open, for a licensed adjuster. No one is coming. I am leaving it lit anyway.' },
  // The west relay extends to z -48.7. Lean the file against the end facing the entrance.
  { type: 'note', id: 'note_harrow', pos: [139.43, 3.92, -48.91], yaw: Math.PI + 0.08,
    title: 'Adjuster selection, Saltgate', by: 'Calder Mutual, personnel. Left on a stool inside the gate hall',
    record: HARROW, body: HARROW.map(row => row.slice(1).join('')).join('') },
  { type: 'note', id: 'note_final_ledger', pos: [159.996, 4.925, -50], ledger: true,
    title: 'The last entry', by: 'Tally terminal, gate-control hall',
    body: 'LICENCE 4471 · SCHEDULE OF LOSS, SALTGATE GATE THREE. LOW WATER 02:10. ONE ENTRY WAITING ON THE SHRINE TERMINAL. The tides were never ours. We only kept the accounts. Whoever reads this, the debt is yours now. Spend it well. Signed, in machine script: the Tally.' },

  // ---------- terminals ----------
  { type: 'terminal', id: 'term_causeway', label: 'Causeway node', pos: [17, 3.2, -45.6], yaw: -0.55,
    status: 'SLUICE POST 07 — camera 1 and searchlight online. Three gates to be shut by hand by 02:10. Nine guards on the roster, eleven nights unpaid.' },
  { type: 'terminal', id: 'term_pump', label: 'Pump node', pos: [63.6, 3.2, -40.8], yaw: -2.35,
    status: 'PUMP GALLERY NODE — channel current LIVE. Breaker B-2 feeds SUMP 1, SUMP 2 and G3 DRIVE (TEMP) under Work Order 3816. This terminal uses the code in the pump ledger.' },
  { type: 'terminal', id: 'term_camp', label: 'Turbine hall node', pos: [104, 3.2, -46], yaw: -2.1,
    status: 'TURBINE HALL NODE — turbines at rest. Occupants counted: 43 (the Calder draft form lists 0). Gate brakes holding pressure from the turbine hall pumps.' },
  { type: 'terminal', id: 'term_gate', label: 'Gate node', pos: [156, 3.2, -48], yaw: -1.75,
    status: 'GATE NODE — no answer from the Tally since 23:52, eleven nights ago. Gate Three clock set for 02:10. Draft entry waiting for Licence 4471.' },
];
