// story_engine.js — S1: the single script engine. Every conversation, act and
// ending is driven from the immutable ./story/ files; this module owns the
// unified story state s (area + every FLAG + the three story SKILLS), the
// eligibility gates (area..until, alive, once, start), node/option filtering,
// do/fx application and the world mutations acts imply. No UI lives here.
import { layOut } from './hit_react.js';
import { AREAS, FLAGS, SKILLS, ACTS, test } from './story/state.js';
import { mara, nadia } from './story/mudflat.js';
import { kestrel } from './story/causeway.js';
import { vance, linePump, lineCamp, oake } from './story/inner.js';
import { osei, shrine } from './story/gate.js';
import { TITLES } from './story/endings.js';

export const CONVS = { mara, nadia, kestrel, vance, linePump, lineCamp, oake, osei, shrine };

// Unified story state: every FLAG starts '' (area tracks the player), plus the
// three skills the script reads. storyDone lives on state, never inside s.
export function createStoryState(area = 'mudflat') {
  const s = {};
  for (const k of Object.keys(FLAGS)) s[k] = '';
  s.area = area;
  for (const k of SKILLS) s[k] = '';
  return s;
}

// Fold live world state (area, skill levels) into s before any read or test.
export function sync(state) {
  const s = state && state.story;
  if (!s) return;
  s.area = state.area;
  for (const k of SKILLS) s[k] = (state.skills && state.skills[k] > 0) ? 'yes' : '';
}

export function copyStory(state) { sync(state); return Object.assign({}, state.story); }

// Eligibility: exists, not post-ending, not spent (once), area window, alive,
// and a start entry whose go is a real node.
export function canTalk(id, state) {
  const conv = CONVS[id];
  if (!conv || !state || !state.story) return false;
  sync(state);
  const s = state.story;
  if (s.ending !== '') return false;
  if (conv.once && (state.storyDone || []).includes(id)) return false;
  const cur = AREAS.indexOf(s.area);
  const from = AREAS.indexOf(conv.area);
  const until = conv.until ? AREAS.indexOf(conv.until) : AREAS.length - 1;
  if (cur < from || cur > until) return false;
  if (conv.alive && !test(conv.alive, s)) return false;
  const start = (conv.start || []).find((e) => test(e.if, s));
  return !!start && !!conv.nodes[start.go];
}

// The first conversation that should fire on entering an area (line calls).
export function autoForArea(area, state) {
  for (const id of Object.keys(CONVS)) {
    const conv = CONVS[id];
    if (conv.auto === true && conv.area === area && canTalk(id, state)) return id;
  }
  return null;
}

// node.who may be a string, a first-match-wins array of {if,t}, or absent
// (then conv.alt.name when conv.alt.if holds, else conv.name).
export function resolveWho(conv, node, s) {
  if (typeof node.who === 'string') return node.who;
  if (Array.isArray(node.who)) return (node.who.find((v) => test(v.if, s)) || {}).t || conv.name;
  if (conv.alt && test(conv.alt.if, s)) return conv.alt.name;
  return conv.name;
}

// Write do keys onto s, then fold world-relevant consequences into flags.
export function applyDo(doObj, state, hooks) {
  if (!doObj || !state || !state.story) return;
  const s = state.story;
  for (const k of Object.keys(doObj)) s[k] = doObj[k];
  if ('b2' in doObj) {
    state.flags.pumpPowerOff = (s.b2 === 'cut' || s.b2 === 'iso');
    if (hooks && hooks.syncBreaker) hooks.syncBreaker(state);
  }
  if (doObj.alert === 'yes') state.flags.gateAlerted = true;
  if (doObj.defied === 'yes') {
    for (const k of Object.keys(state.riders)) state.riders[k] = false;
    if (hooks && hooks.putDownCrate) hooks.putDownCrate(state);
  }
  if (doObj.ending) state.ending = doObj.ending;
}

// Script fx strings, each mapped to one world mutation.
export function applyFx(fxList, state, hooks) {
  if (!fxList || !state) return;
  for (const fx of fxList) {
    if (fx.startsWith('give ')) { if (hooks && hooks.give) hooks.give(fx.slice(5).trim(), state); }
    else if (fx.startsWith('take ')) { if (hooks && hooks.take) hooks.take(fx.slice(5).trim(), state); }
    else if (fx.startsWith('skill ')) { if (hooks && hooks.addPoints) hooks.addPoints(state, Number(fx.slice(6))); }
    else if (fx === 'code guardhouse') state.flags.note_note_sluice_log = true;
    else if (fx === 'unlock gate_blast') {
      if (hooks && hooks.unlockDoor) hooks.unlockDoor('door_camp_gate_blast');
      state.flags.unlock_door_camp_gate_blast = true;
    } else if (fx === 'truce causeway') {
      state.flags.causewayTruce = true;
      if (hooks && hooks.resetAreaAlerts) hooks.resetAreaAlerts('causeway');
    } else if (fx === 'camp scatters') {
      if (hooks && hooks.scatterCamp) hooks.scatterCamp(state, hooks.ui);
    } else if (fx === 'launch takes Nadia') {
      if (hooks && hooks.removeById) hooks.removeById('npc_nadia');
    } else if (fx === 'fight two men, no riders') {
      for (const k of Object.keys(state.riders)) state.riders[k] = false;
      if (hooks && hooks.putDownCrate) hooks.putDownCrate(state);
      if (hooks && hooks.maraFight) hooks.maraFight(state, hooks.ui);
    }
  }
}

// NPC mutations the acts and fx imply. Kept here (not ai.js) so the AI module
// stays under its 600-line cap; ai still owns the npcs array and the rig.
export function killNpc(ai, id) {
  const n = ai.npcs.find((x) => x.id === id);
  if (!n || n.state === 'dead') return;
  n.hp = 0; n.state = 'dead';
  layOut(n);
}

export function removeNpc(ai, id) {
  const n = ai.npcs.find((x) => x.id === id);
  if (!n) return;
  n.gone = true;
  if (n.mesh) n.mesh.visible = false;
}

export function thinSluiceGuards(ai, target = 4) {
  const living = ai.npcs.filter((n) => n.faction === 'sluice' && n.state !== 'dead' && !n.gone)
    .sort((a, b) => (a.dialogueId ? 1 : 0) - (b.dialogueId ? 1 : 0));
  for (const n of living) {
    if (ai.npcs.filter((x) => x.faction === 'sluice' && x.state === 'dead').length >= target) break;
    killNpc(ai, n.id);
  }
}

// Wire the live systems to the script: talkability, deaths, the physical
// breaker, the ledger and the ending hand-off. Keeps main.js under its cap.
const DEATH_ACT = { npc_mara: 'kill_mara', npc_nadia: 'kill_nadia', npc_kestrel: 'kill_kestrel', npc_vance: 'kill_vance', npc_oake: 'kill_oake' };
export function wireStory(api) {
  const { state, ai, entities, dialogue, endings, storyHooks } = api;
  dialogue.st = state;
  dialogue.ui = storyHooks.ui;
  ai.canTalk = (id) => canTalk(id, state);
  // Shooting someone the script knows sets that act. Mara in the gate hall is
  // kill_mara_gate; a shot across an area boundary still leaves a real corpse.
  ai.onNpcDeath = (npc, st) => {
    if (!st.story) return false;
    const act = npc.id === 'npc_mara' && st.story.area === 'gate' ? 'kill_mara_gate' : DEATH_ACT[npc.id];
    const a = act ? ACTS.find((x) => x.id === act) : null;
    const ok = act ? performAct(act, st, storyHooks) : false;
    if (act && !ok && a) { applyDo(a.do, st, storyHooks); if (storyHooks.onStoryChange) storyHooks.onStoryChange(); }
    // Osei has no scripted death act, but the world must still drop his body
    if (npc.id === 'npc_osei' && storyHooks.onStoryChange) storyHooks.onStoryChange();
    // thin_guard happens when the fourth Sluice Guard dies
    if (npc.faction === 'sluice' && st.story.crew !== 'thin') {
      let dead = 0;
      for (const n of ai.npcs) if (n.faction === 'sluice' && n.state === 'dead') dead++;
      if (dead >= 4) performAct('thin_guard', st, storyHooks);
    }
    return !!(ok && a && a.say);   // the act's own line already toasted — skip the generic one
  };
  entities.onSwitch = (def, st, u) => { performAct('pull_b2', st, storyHooks); if (u) u.toast('You pull Breaker B-2. The channel goes dark, and the water is safe to cross.', true); };
  entities.onLedger = (st) => { if (!st.ending) dialogue.talk('shrine'); };
  // An act can end the shift or kill the person still talking; drop that window.
  // Every story change also reconciles the physical world (story_world.sync).
  storyHooks.onStoryChange = () => {
    if (api.storyWorld) api.storyWorld.sync(state);
    if (dialogue._trans) return;   // a node transition: the script's own go targets stand
    if (!dialogue.active || !dialogue.ui || dialogue.ui.modal !== 'dlg') return;
    const conv = dialogue.active.conv;
    if (state.story.ending !== '' || (conv.alive && !test(conv.alive, state.story))) dialogue._close(false);
  };
  dialogue.onEnding = () => {
    state.objective = 'Shift closed — ' + (TITLES[state.ending] || 'the ledger is settled');
    endings.showEpilogue(state, storyHooks.ui);
  };
}

// The world-mutation hooks applyDo/applyFx/performAct call, built once by main
// from the live systems. sys.ui is a getter because the UI outlives the hook.
export function makeStoryHooks(sys) {
  const H = {
    syncBreaker: (st) => sys.entities.syncBreaker(st),
    killById: (id) => killNpc(sys.ai, id),
    removeById: (id) => removeNpc(sys.ai, id),
    thinSluiceGuards: (n) => thinSluiceGuards(sys.ai, n),
    resetAreaAlerts: (a) => sys.ai.resetAreaAlerts(a),
    triggerCampViolence: (st, ui) => sys.ai.triggerCampViolence(st, ui),
    scatterCamp: (st, ui) => sys.ai.scatterCamp(st, ui),
    maraFight: (st, ui) => { if (sys.storyWorld) sys.storyWorld.startMaraFight(st, ui); },
    lvl: (st, k) => sys.skills.lvl(st, k),
    act: (id, st) => performAct(id, st, H),
    unlockDoor: (id) => sys.entities.unlockDoor(id),
    give: (item, st) => sys.items.addPickup({ item }, st, sys.ui()),
    take: (item, st) => { const i = st.inventory.findIndex((x) => x.id === item); if (i >= 0) sys.items.consumeAt(st, i); },
    addPoints: (st, n) => sys.skills.addPoints(st, n),
    putDownCrate: (st) => sys.skills.setDown(st, null),
    refreshGuards: (st) => { st.guards = sys.ai.getStates(); },
    get ui() { return sys.ui(); },
  };
  return H;
}

const ACT_KILL = {
  kill_mara: 'npc_mara', kill_mara_gate: 'npc_mara', kill_nadia: 'npc_nadia',
  kill_kestrel: 'npc_kestrel', kill_vance: 'npc_vance', kill_oake: 'npc_oake',
};

// Perform a hands-not-words act: validate window + condition, apply do, run the
// world mutation, refresh guard states, and close any conversation the act
// just made unspeakable.
export function performAct(id, state, hooks) {
  if (!state || !state.story) return false;
  sync(state);
  const act = ACTS.find((a) => a.id === id);
  if (!act || state.story.ending !== '') return false;
  const cur = AREAS.indexOf(state.story.area);
  const from = AREAS.indexOf(act.from);
  const until = act.until ? AREAS.indexOf(act.until) : AREAS.length - 1;
  if (cur < from || cur > until) return false;
  if (!test(act.if, state.story)) return false;
  applyDo(act.do, state, hooks);
  if (ACT_KILL[id] && hooks && hooks.killById) hooks.killById(ACT_KILL[id]);
  if (id === 'thin_guard' && hooks && hooks.thinSluiceGuards) hooks.thinSluiceGuards(4);
  if (hooks && hooks.refreshGuards) hooks.refreshGuards(state);
  if (act.say && hooks && hooks.ui && hooks.ui.toast) hooks.ui.toast(act.say, true);
  if (hooks && hooks.onStoryChange) hooks.onStoryChange();
  return true;
}
