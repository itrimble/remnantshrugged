// story_world.js — S2: the script made physical. Owns the roster placement
// (everyone where the script says), the hands-not-words props (the wiring
// plate and channel leads behind Breaker B-2, Renn's recorder on the ferry,
// Mara's doorway lamp, the Gate Three shutters), Mara's gate encounter, the
// dynamic objective, and the idempotent sync() that reconciles all of it
// after every story mutation, area transition, load or restart.
import * as THREE from 'three';
import { buildExtras } from './extras.js';
import { canCloseGate } from './barrier_status.js';
import { canContest, canFileWatch, crossing, galleryCall, hallCall } from './watch_pass.js';
import { TITLES } from './story/endings.js';
import { syncWorkOrders, recordWorkOrder } from './work_orders.js';
import { realProp } from './real_props.js';
import { CAMP_PUMP_STATIONS } from './story_props.js';
import { animateCharacter } from './characters.js';
import { connector, lift } from './opening/isolation.js';
import { buildStrongboxes } from './strongbox.js';

const GATE = { mara: [136.5, 3.2, -51.0, Math.PI / 2], man1: [137.4, 3.2, -49.7, Math.PI / 2], man2: [137.4, 3.2, -52.3, Math.PI / 2], lamp: [137.0, 3.2, -50.2] };
const OSEI = [136.8, 3.2, -47.2, -Math.PI / 2];
const VANCE = [61.3, 3.2, -41.6, Math.PI];
const SHUT_Y = { open: 15.2, shut: 9.0 };

// S2 roster: the script's people where the script says they are. Osei is new
// (young, armed, the gate hall door); Mara's two men start gone and appear
// with the lamp only once met is set and Mara lives.
export function buildRoster(world) {
  const gh = (x, z) => world.groundHeight(x, z);
  const ferry = world.ferry;
  const nadiaPos = ferry ? new THREE.Vector3(0.8, 1.31, 8.0).applyMatrix4(ferry.matrixWorld) : new THREE.Vector3(-4.2, gh(-4.2, 4.5), 4.5);
  return [
    { id: 'npc_mara', area: 'mudflat', faction: 'neutral', armed: false, name: 'Mara Solis', role: 'Broker, Calder Mutual', archetype: 'operative', x: 0.5, z: 10, y: gh(0.5, 10), dialogueId: 'mara' },
    { id: 'npc_nadia', area: 'mudflat', faction: 'neutral', armed: false, name: 'Nadia Rook', role: 'Salvager, Osmere Ferry 04', archetype: 'operative', x: nadiaPos.x, z: nadiaPos.z, y: nadiaPos.y, dialogueId: 'nadia', onFerry: true },
    { id: 'npc_kestrel', area: 'causeway', faction: 'sluice', armed: true, name: 'Sgt. Hal Kestrel', role: 'Sluice Officer', archetype: 'officer', x: 10.5, z: -41.5, yaw: 0.29, neutralUntilProvoked: true, dialogueId: 'kestrel' },
    { id: 'npc_vance', area: 'pump', faction: 'neutral', armed: false, name: 'Dr. Tomas Vance', role: 'Tally Engineer', archetype: 'engineer', x: VANCE[0], z: VANCE[2], yaw: VANCE[3], kneel: true, dialogueId: 'vance' },
    { id: 'npc_oake', area: 'camp', faction: 'pilgrim', armed: false, name: 'Brother Oake', role: 'Speaker of the Kneeling', archetype: 'ascetic', x: 110, z: -51, y: 3.7, dialogueId: 'oake' },
    { id: 'npc_osei', area: 'gate', faction: 'sluice', armed: true, name: 'Corporal Osei', role: 'Sluice Guard', archetype: 'guard', x: OSEI[0], z: OSEI[2], yaw: OSEI[3], neutralUntilProvoked: true, dialogueId: 'osei' },
    { id: 'npc_mara_man1', area: 'gate', faction: 'calder', armed: true, hp: 55, name: 'Calder Man', role: 'Calder Mutual', archetype: 'guard', x: GATE.man1[0], z: GATE.man1[2], yaw: GATE.man1[3], neutralUntilProvoked: true, initialGone: true },
    { id: 'npc_mara_man2', area: 'gate', faction: 'calder', armed: true, hp: 55, name: 'Calder Man', role: 'Calder Mutual', archetype: 'guard', x: GATE.man2[0], z: GATE.man2[2], yaw: GATE.man2[3], neutralUntilProvoked: true, initialGone: true },
    { id: 'g_road', area: 'causeway', faction: 'sluice', armed: true, name: 'Sluice Guard', x: 14, z: -52, patrol: [[14, -52], [22, -55]] },
    { id: 'g_bulk', area: 'causeway', faction: 'sluice', armed: true, name: 'Sluice Guard', x: 28, z: -51, patrol: [[28, -51], [34, -47]] },
    { id: 'g_north', area: 'causeway', faction: 'sluice', armed: true, name: 'Sluice Guard', x: 10, z: -58, patrol: [[10, -58], [24, -58]] },
    { id: 'g_west', area: 'pump', faction: 'sluice', armed: true, name: 'Sluice Guard', x: 47.5, z: -53, patrol: [[47.5, -49], [47.5, -58]] },
    { id: 'g_strip', area: 'pump', faction: 'sluice', armed: true, name: 'Sluice Guard', x: 48, z: -61, patrol: [[48, -61], [76, -61]] },
    // Extra 20: the congregation kneels at the turbine bases gripping the
    // hydraulic pump levers — positions and inward yaw from CAMP_PUMP_STATIONS
    ...CAMP_PUMP_STATIONS.map((s, i) => ({
      id: 'p_kneel' + (i + 1), area: 'camp', faction: 'pilgrim', armed: false,
      name: 'Kneeling Pilgrim', x: s.x, z: s.z, kneel: true, yaw: s.yaw,
      cast: i < 3 ? undefined : 'crowd' + i * 2, bar: world._campPumps && world._campPumps.handles[i],
    })),
    { id: 'p_watch1', area: 'camp', faction: 'pilgrim', armed: true, name: 'Watch-Pilgrim', x: 129, z: -51 },
    { id: 'p_watch2', area: 'camp', faction: 'pilgrim', armed: true, name: 'Watch-Pilgrim', x: 114.6, z: -54 },
    { id: 'g_lane_n', area: 'gate', faction: 'sluice', armed: true, name: 'Sluice Guard', x: 144, z: -62, patrol: [[144, -62], [168, -62]] },
    { id: 'g_lane_s', area: 'gate', faction: 'sluice', armed: true, name: 'Sluice Guard', x: 146, z: -40, patrol: [[146, -40], [168, -40]] },
    // the pairs the Guard sends after a killing (aftermath.js) wait out of the world
    ...[1, 2, 3, 4].map((i) => ({ id: 'g_resp' + i, area: 'mudflat', faction: 'sluice', armed: true, name: 'Sluice Guard', x: 2, z: 16, initialGone: true })),
    ...buildExtras(world),
  ];
}

// The objective always names the next place or person.
export function objectiveFor(state) {
  const s = state.story, f = state.flags;
  if (state.ending) return 'Shift closed — ' + (TITLES[state.ending] || 'the ledger is settled');
  const area = s.area;
  if (f.crime) {   // nobody who heard will deal
    if (area === 'mudflat') return 'Get out through the sluice gate before the Guard comes for you — nobody here will deal with you now';
    if (area === 'causeway') return 'Get past the checkpoint — the Guard knows what you did. Take the dark ramp behind the guardhouse, or fight through';
    if (area === 'camp' && !s.oake) return 'Get the gate pass from Brother Oake — he will want you gone';
  }
  if (area === 'mudflat') {
    if (!s.kit && s.mara !== 'dead' && !f.leftMudflat) return 'Talk to Mara Solis on the landing — she has tonight\'s job';
    if (s.nadia !== 'dead' && s.nadia !== 'sold' && !s.renn) return 'Cross the mudflat and open the sluice gate — someone is aboard the stranded ferry, if you want to look there first';
    return 'Cross the mudflat, open the sluice gate and follow the causeway to the checkpoint';
  }
  if (area === 'causeway') {
    if (!s.kestrel) return 'Get past the checkpoint — talk to Sergeant Kestrel, or take the dark ramp behind the guardhouse';
    if (canFileWatch(state)) return 'Kestrel gave you 4108. Send the nine names from the checkpoint terminal for safe passage to the gallery';
    if (crossing(state, 'pump')) return galleryCall;
    if (!s.knows) return 'Go on to the pump gallery — your work orders are on file at the checkpoint terminal, if you want to read them first';
    return 'Go through the checkpoint into the pump gallery';
  }
  if (area === 'pump') {
    if (crossing(state, area) && !s.vance && !s.b2) return 'The watch is holding fire. Ask the engineer at B-2 what else that breaker feeds';
    if (!s.vance && !s.b2) return 'Get across the live channel — Breaker B-2 is in the south alcove, and someone is sitting in front of it';
    if (s.g3k === 'yes' && !s.b2) return 'Lift the channel leads behind Breaker B-2 (needs Wiring rank 1) — or get across by the east upper duct';
    if (!s.b2) return 'Get across the live channel — pull Breaker B-2 in the south alcove, or find a way over';
    if (!s.g3k) return 'Cross the channel to the turbine hall — the plate behind Breaker B-2 says what else you switched off';
    if (s.b2 === 'cut') return 'Push Breaker B-2 back in — Gate Three has no power without it';
    return 'Cross the channel to the turbine hall — the water is safe now';
  }
  if (area === 'camp') {
    if (crossing(state, 'gate')) return hallCall;
    if (canContest(state)) return 'Calder has alerted the hall. Use the joint watch slip at the camp terminal to file Vance’s statement';
    if (crossing(state, 'pump') && s.alert && !s.oake) return 'Calder has alerted the hall. Put Oake in touch with Kestrel. Ask about the pumps';
    if (crossing(state, 'pump') && s.alert && s.allied) return s.vance === 'helped' ?
      'Calder has alerted the hall. Ask Vance to sign his work order, or take the upper service door' :
      'Calder has alerted the hall. The slip only covers the gallery. Try the upper service door';
    if (crossing(state, 'pump') && !s.oake) return 'Ask Brother Oake about the pumps and the sergeant. Tell him who shuts the other gates';
    if (!s.oake) return 'Get through the blast door to the gate hall — Brother Oake, on the turbine dais, can open it for you';
    if (!f.unlock_door_camp_gate_blast) return 'Open the blast door to the gate hall — with the gate pass, or the code 8093';
    return 'Go through the blast door into the gate hall';
  }
  if (f.maraFightActive) return 'Fight off Mara\'s two men';
  if (!s.met && crossing(state, 'gate')) return 'Joint crossing in force. No shooting. Read the last entry at the shrine or under TALLY at the Gate node';
  if (f.hack_term_gate) {
    if (!s.met) return 'Read the last entry here under TALLY or at the shrine';
    if (s.g3 !== 'shut' && !canCloseGate(s))
      return s.g3k ? 'Gate Three has no power. Reset B-2 in the pump gallery or return to TALLY to decide the entry'
        : 'Read the plate behind B-2 in the pump gallery or return to TALLY to decide the entry';
    return s.g3 === 'shut' ? 'Gate Three is down. Return to TALLY or the shrine to decide the entry'
      : 'Use TALLY here or at the shrine. You can still shut Gate Three';
  }
  if (!s.met) return 'Go to the Tally terminal at the far end of the gate hall and read the last entry';
  if (s.g3 !== 'shut' && s.b2 !== 'cut') return 'Use the Tally terminal — you can still shut Gate Three from it';
  return 'Use the Tally terminal to decide where the last entry goes';
}

const PLATE_NOTE = {
  title: 'Wiring plate, breaker B-2', by: 'Stencilled on the back of the cabinet',
  body: 'SUMP 1 — storm drain.\nSUMP 2 — storm drain.\nG3 DRIVE (TEMP) — Gate Three motor supply, temporary relocation, Calder Mutual work order 4471.\n\n[The third cable is as thick as your wrist. Drain pumps don\'t need that.]',
};
const RECORDER_NOTE = {
  title: 'Tobias Renn\'s recorder', by: 'Microcassette, Osmere Ferry 04 stern deck',
  body: '[A woman, friendly, close to the microphone.] "You made good time. Mind the third plank, it lies."\n\n[Wind. A man\'s voice, tired.] "Renn, third night. I went back through the orders in my eye. I thought a tick was just a tick. It\'s a signature. Everything I finish goes on file as done by me, under my licence, timed to the minute. She wants a breaker opened next. I asked what it feeds and she said lights. I\'m going to go and look before I sign for it."\n\n[It ends there.]',
};

export class StoryWorld {
  constructor({ world, ai, entities, engine, ui, dialogue, state, hooks }) {
    this.world = world; this.ai = ai; this.entities = entities;
    this.engine = engine; this.ui = ui; this.dialogue = dialogue;
    this.state = state; this.hooks = hooks;
    this._g3Shut = false;
    this._buildProps();
    // Extra 20: turbine-row kneelers get their pump phase here (ai._spawn drops
    // unknown roster fields), every mesh faces its yaw, and the kneeling rigs
    // pose once so frame 0 — even under the auto-open camp modal — already
    // shows each pilgrim at the turbine gripping its lever
    CAMP_PUMP_STATIONS.forEach((s, i) => {
      const n = this._npc('p_kneel' + (i + 1));
      if (n) n.pumpPhase = s.phase;
    });
    for (const n of this.ai.npcs) {
      if (!n.mesh) continue;
      n.mesh.rotation.y = n.yaw;
      if (n.kneel) animateCharacter(n.rig, n, 0.016, 0, null);
    }
  }

  // Extra 20: the camp reads as scattered when the flag, a threatening Oake,
  // camp violence, or every kneeler gone/fleeing/down says so
  _campScattered(s, f) {
    if (f.campScattered || s.oake === 'threat' || f.campViolence) return true;
    let any = false;
    for (const n of this.ai.npcs) {
      if (n.area !== 'camp' || !n.kneel) continue;
      any = true;
      if (!(n.gone || n.state === 'flee' || n.state === 'dead' || n.state === 'unconscious')) return false;
    }
    return any;
  }

  _npc(id) { return this.ai.npcs.find((n) => n.id === id) || null; }

  _setGone(n, gone) {
    if (!n) return;
    n.gone = !!gone;
    if (n.mesh) n.mesh.visible = !gone;
  }

  _place(n, x, y, z, yaw) {
    if (!n) return;
    n.pos.set(x, y, z);
    n.homePos.set(x, y, z);
    n.baseYaw = n.yaw = yaw;
    n.lastSeen.set(x, y, z);
    if (n.mesh) { n.mesh.position.copy(n.pos); n.mesh.rotation.set(0, yaw, 0); }
  }

  // ---------- physical props ----------
  _buildProps() {
    const w = this.world;
    this.strongboxes = buildStrongboxes(w, this.entities, this.state);
    const file = this.entities.items.find(it => it.def.id === 'note_harrow').group;
    const stool = realProp('metal_stool_02');
    const seat = file.localToWorld(new THREE.Vector3(0, -.29, 0));
    if (stool) {
      stool.position.set(seat.x, 3.2, seat.z);
      stool.rotation.y = .5;
      stool.castShadow = stool.receiveShadow = true;
      w.scene.add(stool);
    } else {
      w._mesh(new THREE.BoxGeometry(.52,.46,.46), w._mat({ map: w.tex.timber }), seat.x,3.43,seat.z);
    }
    // the wiring plate on the back of the B-2 pedestal, facing south
    const plateTex = this._plateTexture();
    w._mesh(new THREE.BoxGeometry(0.92, 0.52, 0.05),
      w._mat({ map: plateTex, roughness: 0.6, metalness: 0.4 }), 62, 3.85, -40.32);
    const platePick = new THREE.Mesh(new THREE.BoxGeometry(1.0, 0.7, 0.3),
      new THREE.MeshBasicMaterial({ visible: false }));
    platePick.position.set(62, 3.85, -40.22);
    w.scene.add(platePick);
    const plateEnt = {
      type: 'sec',
      label: () => {
        const s = this.state.story;
        return s.g3k === 'yes' ? 'Wiring plate behind B-2 (SUMP 1, SUMP 2, G3 DRIVE)' : 'Read wiring plate behind Breaker B-2';
      },
      act: (engine, state, ui) => {
        if (this.hooks.act) this.hooks.act('read_plate', state);
        ui.showNote(PLATE_NOTE);
      },
    };
    platePick.userData.ent = plateEnt;
    this.entities.secTargets.push({ pick: platePick, active: () => true, ent: plateEnt });

    // the junction block with the channel leads, east side of the pedestal
    const block = w._mesh(new THREE.BoxGeometry(0.26, 0.5, 0.42),
      w._mat({ map: w.tex.sheet, roughness: 0.6, metalness: 0.6 }), 62.62, 3.85, -40.6);
    this._leads = [];
    const leadMat = (color, emissive) => w._mat({ color, roughness: 0.5, metalness: 0.3, emissive, emissiveIntensity: 0.9 });
    for (const [dz, thick, col, em] of [[-0.166, 0.049, 0x2a6e8f, 0x1a4a6e], [0.166, 0.049, 0x2a6e8f, 0x1a4a6e], [0, 0.074, 0xc8862a, 0x8a4a10]]) {
      const lead = w._mesh(new THREE.CylinderGeometry(thick, thick, 0.4, 24), leadMat(col, em), 62.62, 4.12, -40.6 + dz);
      lead.rotation.z = Math.PI / 2;
      lead.userData.blue = thick < 0.06;
      connector(w,lead);
      this._leads.push(lead);
    }
    const leadPick = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.8, 0.5),
      new THREE.MeshBasicMaterial({ visible: false }));
    leadPick.position.set(62.62, 3.9, -40.5);
    w.scene.add(leadPick);
    const leadEnt = { type: 'sec', label: () => this._leadLabel(), act: (engine, state, ui) => this._leadAct(state, ui) };
    leadPick.userData.ent = leadEnt;
    this.entities.secTargets.push({ pick: leadPick, active: () => this.state.story.area === 'pump', ent: leadEnt });

    // Renn's recorder on the ferry stern deck
    if (w.ferry) {
      const rec = new THREE.Group();
      const body = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.08, 0.15),
        w._mat({ color: 0x22262c, roughness: 0.6, metalness: 0.4 }));
      const led = new THREE.Mesh(new THREE.SphereGeometry(0.02, 6, 5),
        new THREE.MeshBasicMaterial({ color: new THREE.Color(0xffb054).multiplyScalar(2) }));
      led.position.set(0.08, 0.05, 0.04);
      rec.add(body, led);
      rec.position.set(-1.1, 1.38, 7.6).applyMatrix4(w.ferry.matrixWorld);
      rec.rotation.y = w.ferry.rotation.y;
      w.scene.add(rec);
      this.recorder = rec;
      const recPick = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.6, 0.7),
        new THREE.MeshBasicMaterial({ visible: false }));
      recPick.position.copy(rec.position);
      w.scene.add(recPick);
      const recEnt = { type: 'sec', label: () => this._recLabel(), act: (engine, state, ui) => this._recAct(state, ui) };
      recPick.userData.ent = recEnt;
      this.entities.secTargets.push({ pick: recPick, active: () => rec.visible, ent: recEnt });
    }

    // Mara's doorway lamp: a warm lantern, no extra PointLight
    const lamp = new THREE.Group();
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.04, 1.5, 6),
      w._mat({ color: 0x22262c, roughness: 0.8 }));
    pole.position.y = 0.75;
    const flame = new THREE.Mesh(new THREE.SphereGeometry(0.1, 8, 6),
      new THREE.MeshBasicMaterial({ color: new THREE.Color(0xffa040).multiplyScalar(2.2) }));
    flame.position.y = 1.55;
    lamp.add(pole, flame);
    lamp.position.set(GATE.lamp[0], GATE.lamp[1], GATE.lamp[2]);
    lamp.visible = false;
    w.scene.add(lamp);
    this.lamp = lamp;
    w.atmo.halo(0, 1.55, 0, 0xffa040, 1.2, 0.3, lamp);

    this._breaker = this.entities.items.find((i) => i.type === 'switch' && i.def.id === 'sw_breaker_b2') || null;
  }

  _plateTexture() {
    const c = document.createElement('canvas');
    c.width = 512; c.height = 256;
    const x = c.getContext('2d');
    x.fillStyle = '#3a3f46'; x.fillRect(0, 0, 512, 256);
    x.strokeStyle = 'rgba(233,228,214,0.6)'; x.lineWidth = 4; x.strokeRect(10, 10, 492, 236);
    x.fillStyle = '#e9e4d6'; x.font = '44px Georgia, serif';
    x.textAlign = 'center'; x.textBaseline = 'middle';
    x.fillText('SUMP 1', 256, 62);
    x.fillText('SUMP 2', 256, 128);
    x.fillStyle = '#ffb054';
    x.fillText('G3 DRIVE (TEMP)', 256, 196);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 4;
    return t;
  }

  _leadLabel() {
    const s = this.state.story;
    if (s.b2 === 'iso') return 'Channel leads (lifted — Gate Three still has power)';
    if (s.b2 === 'cut') return 'Channel leads (push Breaker B-2 back in first)';
    if (s.g3k !== 'yes') return 'Channel leads (read the plate behind B-2 first)';
    if (!this.hooks.lvl || this.hooks.lvl(this.state, 'wiring') < 1) return 'Lift the channel leads (needs Wiring rank 1)';
    return 'Lift the channel leads (Gate Three keeps its power)';
  }

  _leadAct(state, ui) {
    const s = state.story;
    if (this.hooks.act && this.hooks.act('iso_b2', state)) {
      ui.toast('You lift the two channel leads clear. The water is safe to cross, and Gate Three keeps its power.', true);
      return;
    }
    if (s.b2 === 'iso') ui.toast('The leads are already lifted. The water is safe and Gate Three still has power.');
    else if (s.b2 === 'cut') ui.toast('Breaker B-2 is out, so these leads are already dead. Push it back in first.');
    else if (s.g3k !== 'yes') ui.toast('You don\'t know which cable feeds what. Read the plate behind the breaker first.');
    else ui.toast('The terminals are bare and live. You need Wiring rank 1 to touch them.');
  }

  _recLabel() {
    const s = this.state.story;
    if (s.nadia === 'dead' && !s.renn) return 'Take Tobias Renn\'s recorder from the ferry';
    return 'This belongs to Nadia Rook — talk to her first';
  }

  _recAct(state, ui) {
    const s = state.story;
    if (s.nadia === 'dead' && !s.renn) {
      if (this.hooks.act && this.hooks.act('search_ferry', state)) {
        if (this.recorder) this.recorder.visible = false;
        recordWorkOrder(state, 'NOTE FILED · I. VARGA 23:31');
        ui.updateWorkOrder(state);
        ui.showNote(RECORDER_NOTE);
      }
      return;
    }
    if (s.nadia === 'sold') ui.toast('The ferry is empty. The launch took Nadia, and whatever she had with her.');
    else ui.toast('Talk to Nadia Rook first. The recorder is hers to give.');
  }

  // ---------- breaker B-2: prompts and dispatch ----------
  switchPrompt(it) {
    const s = this.state.story;
    if (it.def.id !== 'sw_breaker_b2') return it.thrown ? it.def.label + ' (pulled)' : 'Flip ' + it.def.label;
    if (s.b2 === 'iso') return 'Breaker B-2 (leave it in — Gate Three is on it)';
    if (s.b2 === 'cut') return s.g3k === 'yes' ? 'Push Breaker B-2 back in' : 'Breaker B-2 (pulled)';
    return 'Pull Breaker B-2';
  }

  switchDispatch(it, state, ui) {
    if (it.def.id !== 'sw_breaker_b2') return false;
    const s = state.story;
    if (s.b2 === 'iso') { ui.toast('Leave the breaker in. The channel is already dead, and Gate Three needs the power.'); return true; }
    if (s.b2 === 'cut') {
      if (this.hooks.act && this.hooks.act('reset_b2', state)) {
        if (this.entities.audio) this.entities.audio.switchFlip();
        ui.toast('You push Breaker B-2 back in. The channel is live again.', true);
      } else ui.toast('You don\'t know what else this breaker feeds. Read the plate behind it before you push it back in.');
      return true;
    }
    if (this.hooks.act && this.hooks.act('pull_b2', state)) {
      if (this.entities.audio) this.entities.audio.switchFlip();
      ui.toast('You pull Breaker B-2. The channel goes dark, and the water is safe to cross.', true);
    }
    return true;
  }

  // ---------- Mara's gate encounter ----------
  // Kestrel's truth or Oake's honesty at the shrine's dark node sends the men away
  _darkDismiss(s, f) {
    const d = this.dialogue;
    if (d && d.active && d.active.id === 'shrine' && d.active.nodeId === 'dark'
        && (s.kestrel === 'truth' || s.oake === 'honest') && !f.maraMenLeft) {
      f.maraMenLeft = true;
      this._setGone(this._npc('npc_mara_man1'), true);
      this._setGone(this._npc('npc_mara_man2'), true);
    }
  }

  startMaraFight(state, ui) {
    const f = state.flags;
    if (f.maraFightActive) return;
    f.maraFightActive = true;
    f.maraFightWon = false;
    // clear open floor well off the shrine plinth, one spot per flank
    const spots = [[148, 3.2, -48], [148, 3.2, -54]];
    let si = 0;
    for (const id of ['npc_mara_man1', 'npc_mara_man2']) {
      const n = this._npc(id);
      if (!n) continue;
      this._setGone(n, false);
      n.provoked = true;
      n.state = 'alert';
      n.awareness = 1;
      n.lastSeen.set(this.engine.position.x, n.pos.y, this.engine.position.z);
      const sp = spots[si++ % spots.length];
      n.pos.set(sp[0], sp[1], sp[2]);
      n.yaw = Math.atan2(this.engine.position.x - sp[0], this.engine.position.z - sp[2]);
      if (n.mesh) n.mesh.position.copy(n.pos);
    }
    if (ui) ui.toast('Mara\'s men step between you and the terminal and raise their guns.', true);
  }

  // ---------- the idempotent reconciliation ----------
  sync(state) {
    const s = state.story, f = state.flags;
    for (const box of this.strongboxes) box.sync();
    // Mara: the landing until you leave, the gate doorway once met is set;
    // the dead stay where they fell
    const mara = this._npc('npc_mara');
    if (mara && s.mara === 'dead') this._setGone(mara, mara.state !== 'dead');
    else if (mara) {
      const wantGate = s.met === 'yes';
      if (wantGate && mara.area !== 'gate') {
        mara.area = 'gate'; mara.hide = false; mara.saw = false; mara.state = 'patrol';
        this._place(mara, GATE.mara[0], GATE.mara[1], GATE.mara[2], GATE.mara[3]);
      } else if (!wantGate && !f.leftMudflat && (mara.area !== 'mudflat' || mara.homePos.x > 50)) {
        mara.area = 'mudflat';
        this._place(mara, 0.5, this.world.groundHeight(0.5, 10), 10, 0.24);
      }
      this._setGone(mara, !wantGate && f.leftMudflat);   // not on the mudflat after you leave it
    }
    // her two men and the lamp: met is set, Mara lives, nobody sent them away
    this._darkDismiss(s, f);
    const menHere = s.met === 'yes' && s.mara !== 'dead' && !f.maraMenLeft;
    const m1 = this._npc('npc_mara_man1'), m2 = this._npc('npc_mara_man2');
    // a man who died in the fight lies where he fell
    this._setGone(m1, !menHere && m1.state !== 'dead');
    this._setGone(m2, !menHere && m2.state !== 'dead');
    if (!menHere) f.maraFightActive = false;
    if (m1) m1.provoked = !!f.maraFightActive;
    if (m2) m2.provoked = !!f.maraFightActive;
    if (this.lamp) this.lamp.visible = s.met === 'yes' && s.mara !== 'dead';
    // sale removes the salvager; otherwise she keeps the ferry deck
    const nadia = this._npc('npc_nadia');
    if (nadia) this._setGone(nadia, nadia.state !== 'dead' && (s.nadia === 'dead' || s.nadia === 'sold'));
    // the sergeant, the engineer and the Speaker likewise
    const kestrel = this._npc('npc_kestrel');
    if (kestrel) this._setGone(kestrel, s.kestrel === 'dead' && kestrel.state !== 'dead');
    const vance = this._npc('npc_vance');
    if (vance) this._setGone(vance, vance.state !== 'dead' && (s.vance === 'robbed' || s.vance === 'dead'));
    const oake = this._npc('npc_oake');
    if (oake) this._setGone(oake, s.oake === 'dead' && oake.state !== 'dead');
    // the threat sends the congregation running
    if (s.oake === 'threat' && !f.campScattered && this.ai.scatterCamp) this.ai.scatterCamp(state, this.ui);
    // Extra 20: the pump rhythm and brake gauges follow the scatter state
    if (this.world._campPumps) this.world._campPumps.sync(this._campScattered(s, f));
    // the channel is safe when cut or iso; the breaker and the alert flag follow
    const safe = s.b2 === 'cut' || s.b2 === 'iso';
    f.pumpPowerOff = safe;
    if (s.alert === 'yes') f.gateAlerted = true;
    this.entities.syncBreaker(state);
    if (this._breaker) {
      this._breaker.thrown = s.b2 === 'cut';
      this._breaker.lampHex = safe ? 0x7fe08a : 0xe03c92;
    }
    if (this.world.pumpWater) this.world.pumpWater.material.emissiveIntensity = safe ? 0.05 : 0.3;
    for (const lead of this._leads || []) {
      if (!lead.userData.blue) continue;   // the thick amber G3 pair stays seated
      lift(lead,s.b2==='iso'?1:0);
    }
    // the recorder follows the story
    if (this.recorder) this.recorder.visible = s.renn !== 'yes' && s.nadia !== 'sold';
    // Gate Three shutters
    this._g3Shut = s.g3 === 'shut';
    // guards + objective after every mutation
    state.guards = this.ai.getStates();
    state.objective = objectiveFor(state);
    syncWorkOrders(state);
  }

  // ---------- per-frame: shutter slide, the fight, the dismissal ----------
  update(dt, state) {
    const s = state.story, f = state.flags;
    for (const box of this.strongboxes) box.update(dt);
    const shutters = this.world._g3Shutters;
    if (shutters) {
      const target = this._g3Shut ? SHUT_Y.shut : SHUT_Y.open;
      for (const sh of shutters) {
        if (Math.abs(sh.position.y - target) > 0.01) sh.position.y += Math.sign(target - sh.position.y) * Math.min(Math.abs(target - sh.position.y), 3.2 * dt);
      }
      if (this.world._g3LampMat) this.world._g3LampMat.color.setHex(this._g3Shut ? 0x7fe08a : 0xffb054);
      if (this._g3Shut && !this._g3Announced) {
        this._g3Announced = true;
        if (this.ui && this.ui.opts && this.ui.opts.audio) this.ui.opts.audio.door(false);
        this.engine.rumble('door');
        if (this.engine.feel) this.engine.feel.kick(0.008, 0.22, 0.003);
      } else if (!this._g3Shut) this._g3Announced = false;
    }
    this._darkDismiss(s, f);
    // the fight ends when both men are down
    if (f.maraFightActive) {
      const down = (n) => n && (n.gone || n.state === 'dead' || n.state === 'unconscious');
      if (down(this._npc('npc_mara_man1')) && down(this._npc('npc_mara_man2'))) {
        f.maraFightActive = false;
        f.maraFightWon = true;
        if (this.ui) this.ui.toast('Her two men are down. The terminal is still lit.', true);
      }
    }
    // Extra 20: levers, gauge pulse and kneeler rocking share ai._t so they
    // stay phase-locked; engine.paused freezes them with the rest of the world
    if (this.world._campPumps) {
      this.world._campPumps.update(dt, this.ai._t, this._campScattered(s, f), this.engine.paused);
    }
  }
}
