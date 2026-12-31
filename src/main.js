// main: bootstrap Engine + World + Entities + UI, own the canonical game state,
// route input through modals/menus/gameplay, and track areas, damage and endings.
import { Engine } from './engine.js';
import { World, AREA_IDS } from './world.js';
import { Entities } from './entities.js';
import { UI } from './ui.js';
import { CombatFX } from './combat_fx.js';
import { Items, MAX_CARRY } from './items.js';
import { AI } from './ai.js';
import { Security } from './security.js';
import { Skills, RIDER_DEFS } from './skills.js';
import { Hacking } from './hacking.js';
import { Dialogue } from './dialogue.js';
import { AudioManager } from './audio.js';
import { SaveManager } from './save.js';
import { Endings } from './endings.js';
import { Feel } from './feel.js';
import { syncGlyphs, shake } from './prompts.js';
import * as settings from './settings.js';
import { preload } from './preload.js';
import { playFrames } from './frame-clock.js';
import { landing } from './opening/yard.js';
import { Opening } from './opening/stage.js';
import { SettingsUI } from './settings_ui.js';
import { copyStory, performAct, makeStoryHooks, wireStory } from './story_engine.js';
import { createShiftState } from './shift_state.js';
import { StoryWorld, objectiveFor } from './story_world.js';
import { DialogueStage } from './dialogue_stage.js'; import { Voices } from './voice.js'; import { Aftermath } from './aftermath.js'; import { Wake } from './wake.js'; import { wireCues } from './cues.js'; import { Foley } from './foley.js'; import { Surfaces } from './surface.js';

const canvas = document.getElementById('scene');
const engine = new Engine(canvas, { quality: 'high' });
const world = new World(engine.scene, engine.tex);
const dock = landing(world);
engine.setWorld(world);
const entities = new Entities(engine.scene, engine.tex, world);
const fx = new CombatFX(engine.scene, engine, entities);
const items = new Items(engine.scene, engine, world, fx);
const ai = new AI(engine.scene, world, fx);
const security = new Security(engine.scene, world, fx, ai);
items.ai = ai;
items.security = security;
const feel = new Feel();
engine.feel = feel;
items.feel = feel;
entities.onPickup = (def, st, ui) => items.pickup(def, st, ui);
entities.secTargets = security.getInteractables();
entities.npcTargets = ai.getTalkTargets();

const skills = new Skills(engine.scene, engine, world, fx);
skills.ai = ai;
skills.security = security;
skills.items = items;
skills.entities = entities;
skills.onDamage = (amount, msg) => damagePlayer(amount, msg, engine.position);
skills.onTint = (on) => ui.el.secondLook.classList.toggle('on', on);
const hacking = new Hacking(entities, security, world, skills);
const storyHooks = makeStoryHooks({ ai, entities, items, skills, ui: () => ui, get storyWorld() { return storyWorld; } });
const dialogue = new Dialogue(items, entities, ai, skills, storyHooks);
dialogue.stage = new DialogueStage({ engine, world, fx, items }); items.skills = skills;
security.skills = skills;
entities.skills = skills;
entities.onTerminal = (def, st, uiRef) => hacking.show(def, st, uiRef);
entities.onDialogue = (npc, st, uiRef) => dialogue.show(npc, st, uiRef);
entities.onCrate = (entry, st, uiRef) => skills.crateAction(entry, st, uiRef);
engine.moveMods = () => skills.moveMods(state);

const audio = new AudioManager(); wireCues(audio);
const save = new SaveManager();
const endings = new Endings(save, audio); dialogue.stage.dialogue = dialogue; dialogue.voice = endings.voice = new Voices(audio, () => engine.settings.voices); dialogue.voice.ear = () => ({ x: engine.position.x, z: engine.position.z, yaw: engine.yaw });
endings.ai = ai;
endings.getSettings = () => engine.settings;
items.audio = audio;
fx.audio = audio;
ai.audio = audio;
security.audio = audio;
skills.audio = audio;
entities.audio = audio;
const surfaces = fx.bullets.surfaces = new Surfaces(world, entities); fx.bullets.sfx = audio.sfx; audio.sfx.voices = dialogue.voice; audio.sfx.occluded = (a, b) => !fx.hasLOS(_ear.set(a.x, a.y, a.z), _src.set(b.x, b.y + 0.4, b.z)) && !fx.isSmokedSegment(_ear, _src);

const _ear = engine.position.clone(), _src = _ear.clone(), dynBoxes = [];
engine.dynamicBoxes = dynBoxes;

let storyWorld = null;   // S2: created after the UI, drives placement + objectives

const state = createShiftState();

const foley = ai.foley = new Foley({ audio, surfaces, engine, world, entities, ai, security, skills, state, isLive: () => isLive() });
let zapCd = 0, noiseCd = 0, prevGrounded = true, prevVy = 0;
let prevL1 = false, prevR1 = false;
let suppressAuto = false;
let graceT = 0, graceKestrelDist = 0;
let frozen = false, simTime = 0, booted = false;

const AREA_LABELS = { mudflat: 'Mudflat Landing', causeway: 'Causeway Checkpoint', pump: 'Pump Gallery', camp: 'Turbine Hall', gate: 'Gate-Control Hall' };

teleport('mudflat');
state.guards = ai.getStates();

const ctx = { engine, world, entities, ai, security, items, skills, state, fx };
const initialSnapshot = save.capture(ctx);

function applyQuality(q) { engine.setGraphics({ preset: q }); settings.saveSettings(engine.settings); }

function pauseGame() { engine.setPaused(true); ui.showPause(); dialogue.cancelPendingAuto(); }

function resumeGame() { audio.unlock(); ui.hideMenus(); engine.setPaused(false); engine.requestLock(); }

// ---------- M5 shift lifecycle: start, save, load, title ----------
function afterLoad(msg, snap) {
  opening.reset();
  wake.reset();
  world.gangway.reset();
  ui.hideModal();
  ui.hideMenus();
  prevGrounded = true;
  prevVy = 0;
  noiseCd = 0;
  zapCd = 0;
  feel.reset(); foley.resync();
  if (state.area !== 'causeway') endCausewayGrace();
  else if (snap && typeof snap.causewayGrace === 'boolean') (snap.causewayGrace ? startCausewayGrace(snap.causewayGraceT > 0 ? snap.causewayGraceT : CAUSEWAY_GRACE_SECS) : endCausewayGrace());
  else startCausewayGrace();
  engine.setPaused(false);
  if (engine.active) engine.requestLock();
  ui.toast(msg, true);
}

function beginShift(snap, msg) {
  audio.unlock();
  save.restore(snap, ctx);
  engine.setActive(true);
  afterLoad(msg, snap);
}

function newGame() {
  beginShift(initialSnapshot, 'A new shift begins.');
  opening.start();
}

function manualSave() {
  if (save.write('manual', ctx)) {
    audio.uiConfirm();
    ui.toast('Shift saved.', true);
    if (ui.menu) ui._render();
  } else {
    audio.uiError();
    ui.toast('Your browser is blocking storage, so the shift cannot be saved.', true);
  }
}

function loadSave(kind) {
  const snap = save.read(kind);
  if (!snap) { audio.uiError(); ui.toast('No ' + kind + ' save to load.', true); return; }
  beginShift(snap, 'Loaded — ' + save.meta(kind));
}

function loadLatest() {
  const l = save.latest();
  if (!l) { audio.uiError(); ui.toast('No save to load.', true); return; }
  beginShift(l.snap, 'Shift resumed — ' + save.meta('latest'));
}

function returnToTitle() {
  opening.reset();
  wake.reset();
  ui.hideModal(true); dialogue.stage.end(); dialogue.cancelPendingAuto();
  ui.hideMenus();
  engine.setPaused(false);
  engine.setActive(false);
  try { if (document.exitPointerLock) document.exitPointerLock(); } catch (e) { /* ignore */ }
  ui.showTitle();
}

function openInventory(tab) {
  ui.showInv(state, tab || 0);
}

function doInteract() {
  entities.interact(engine, state, ui);
}

function damagePlayer(amount, msg, pos) {
  if (engine.invulnerable || !engine.active || ui.modal === 'downed') return;
  endCausewayGrace();
  // Bulwark eats 55% of a hit for a quarter of the hit in charge
  if (state.riders.bulwark && state.charge > 0) {
    const cost = amount * 0.25;
    if (state.charge >= cost) { state.charge -= cost; amount *= 0.45; }
  }
  state.health -= amount;
  audio.damage(!!(msg && msg.indexOf('current') >= 0));
  engine.rumble(msg && msg.indexOf('current') >= 0 ? 'shock' : 'hit');
  const ddir = feel.damage(amount, pos, engine.position, engine.yaw);
  ui.damageFlash(ddir);
  if (msg) ui.toast(msg, amount >= 20);
  audio.own(state.health <= 0 ? 'player.death' : 'player.pain', { who: 'varga', delay: 0.05 });
  if (state.health <= 0) {
    state.health = 0; audio.own('body.fall', { delay: 0.5 });
    ui.showDowned();
  }
}
fx.hooks.damagePlayer = (amount, msg, pos) => damagePlayer(amount, msg, pos);
security.hooks.damagePlayer = (amount, msg, pos) => damagePlayer(amount, msg, pos);

// Extra 17: entry grace lives in the deck pocket south of z -45.5 / west of x
// 15.5, in front of Sgt. Kestrel, and pauses while the player closes on him.
const CAUSEWAY_POCKET_MIN_Z = -45.5, CAUSEWAY_POCKET_MAX_X = 15.5, CAUSEWAY_GRACE_SECS = 30, CAUSEWAY_HOSTILE_STATES = ['alert', 'search', 'flee', 'dead', 'unconscious'];
const inCausewayEntryPocket = (p) => p.z >= CAUSEWAY_POCKET_MIN_Z && p.x <= CAUSEWAY_POCKET_MAX_X && p.y < 5.5;
const hasCausewayHostility = () => !!(state.flags.kestrelHostile || (state.story && state.story.kestrel === 'dead')
  || ai.npcs.some((n) => n.area === 'causeway' && n.faction === 'sluice' && (CAUSEWAY_HOSTILE_STATES.includes(n.state) || (n.id === 'npc_kestrel' && n.provoked))));
function startCausewayGrace(duration = CAUSEWAY_GRACE_SECS) {
  if (state.area !== 'causeway' || !inCausewayEntryPocket(engine.position) || hasCausewayHostility()) return endCausewayGrace(), false;
  graceT = duration > 0 ? duration : CAUSEWAY_GRACE_SECS;
  ai.causewayGrace = true; ai.causewayGraceT = graceT;
  const k = ai.npcs.find((n) => n.id === 'npc_kestrel' && !n.gone);
  graceKestrelDist = k ? Math.hypot(engine.position.x - k.pos.x, engine.position.z - k.pos.z) : Math.hypot(engine.position.x - 10.5, engine.position.z + 41.5);
  return true;
}
function endCausewayGrace() { graceT = 0; ai.causewayGrace = false; ai.causewayGraceT = 0; }
function updateCausewayGrace(dt) {
  if (!ai.causewayGrace || state.area !== 'causeway' || !inCausewayEntryPocket(engine.position) || hasCausewayHostility()) return endCausewayGrace();
  const k = ai.npcs.find((n) => n.id === 'npc_kestrel' && !n.gone);
  const dist = k ? Math.hypot(engine.position.x - k.pos.x, engine.position.z - k.pos.z) : graceKestrelDist;
  if (dist >= graceKestrelDist - 0.005) graceT -= dt; graceKestrelDist = dist;
  ai.causewayGraceT = Math.max(0, graceT);
  if (graceT <= 0) endCausewayGrace();
}

function restartArea() {
  const area = state.area;
  ui.hideModal(); dialogue.cancelPendingAuto();
  fx.clear();
  ai.reviveArea(area);
  security.resetArea(area);
  // a respawned camp is peaceful again unless the player already sided against Oake
  aftermath.restart();
  if (area === 'camp' && !(state.flags.crime && state.flags.crime.areas.camp) && state.story.oake !== 'threat' && state.story.oake !== 'dead') state.flags.campViolence = false;
  if (storyWorld) storyWorld.sync(state);
  state.health = 100;
  state.charge = Math.max(state.charge, 60);
  skills.resetOnRestart(state);
  wake.reset();
  const sp = world.spawns[area];
  if (sp) engine.teleport(sp.pos, sp.yaw);
  if (area === 'causeway') startCausewayGrace();
  prevGrounded = true;
  prevVy = 0;
  noiseCd = 0;
  items.cancelSway();
  feel.reset(); foley.resync();
  ui.toast('You wake up back where you came into this area.', true);
}

const ui = new UI({
  onStart: () => {
    audio.unlock();
    ui.hideMenus();
    engine.setActive(true);
    engine.requestLock();
  },
  onResume: () => resumeGame(),
  onSettingsUI: () => settingsUI.open(ui.menu === 'title' ? 'title' : 'pause'),
  onPromptsChange: () => settingsUI.refreshFoot(),
  onQuality: (q) => applyQuality(q),
  onSensitivity: (v) => { engine.gamepad.sensitivity = v; },
  onInvertY: (v) => { engine.gamepad.invertY = v; },
  getState: () => state,
  getToolLine: (st) => items.toolLine(st),
  getExposure: () => ai.getPlayerExposure(),
  getAwareness: () => ai.maxAwareness || 0,
  westGuard: () => ai.npcs.find(n => n.id === 'g_west'),
  getBreath: () => skills.breath,
  getToolTone: (st) => items.toolTone(st),
  getRiderLine: (st) => skills.riderLine(st),
  getItems: () => items,
  skills, hacking, dialogue,
  audio, endings,
  getDevice: () => engine.lastInputDevice,
  getPadXbox: () => engine.gamepad.isXbox, onRumble: (on) => engine.gamepad.setRumbleEnabled(on), rumble: (p) => engine.rumble(p), shakeAction: (a) => shake(a, engine),
  onSettings: (sv) => {
    const s = engine.settings;
    s.crt = !!sv.crt; s.volume = sv.volume; s.sensitivity = sv.sensitivity;
    s.invertY = !!sv.invertY; s.rumble = sv.rumble !== false;
    settings.saveSettings(s);
  },
  onVolume: (v) => audio.setVolume(v),
  hasSave: (kind) => (kind === 'latest' ? !!save.latest() : !!save.read(kind)),
  saveMeta: (kind) => save.meta(kind),
  onNewGame: () => newGame(),
  onContinue: () => loadLatest(),
  onLoadManual: () => loadSave('manual'),
  onLoadAuto: () => loadSave('auto'),
  onSaveShift: () => manualSave(),
  onReturnTitle: () => returnToTitle(),
  onPlayAgain: () => newGame(),
  onLoadLast: () => loadLatest(),
  onLedgerClosed: () => {
    if (!state.ending && dialogue.talk('shrine')) return;
    engine.setPaused(false);
    if (engine.active) engine.requestLock();
  },
  maxCarry: MAX_CARRY,
  onEquip: (idx) => {
    const entry = state.inventory[idx]; if (entry && items.activeTool(state) === entry) items.toggleHands(state);
    else if (items.equipByIndex(idx, state)) ui.toast('Equipped: ' + (entry ? entry.name : 'tool') + '.');
  },
  onDrop: (idx) => {
    const entry = state.inventory[idx], e = items.dropItem(state, idx);
    if (e) ui.toast('Dropped: ' + e.name + '.');
    else if (entry) ui.toast('That stays in the pack. You can\'t drop keys or chits.');
    return !e && !!entry;
  },
  onRestart: () => restartArea(),
  onModalChange: (open) => {
    if (open) {
      // An inventory key can land between simulation ticks. Suspend the field
      // transmission before the first paint of a note or pack.
      if (ui.modal !== 'dlg') dialogue.radio.speaker(null);
      engine.setPaused(true);
    } else {
      engine.setPaused(false);
      if (engine.active) engine.requestLock();
    }
  },
  onKeypadCode: (def) => {
    if (entities.unlockDoor(def.id)) {
      audio.doorUnlock(); engine.rumble('door');
      state.flags['unlock_' + def.id] = true;
      ui.toast('Code accepted. The ' + def.label.toLowerCase() + ' slides open.');
      ui.hideModal();
    } else {
      audio.uiError();
      ui.toast('That code doesn\'t open this lock.');
    }
  },
  onKeypadBypass: (def) => {
    if (entities.unlockDoor(def.id)) {
      audio.doorUnlock(); engine.rumble('door');
      state.flags['unlock_' + def.id] = true;
      ui.toast('You pick the lock. The ' + def.label.toLowerCase() + ' slides open.');
      ui.hideModal();
    } else {
      audio.uiError();
      ui.toast('You can\'t pick this lock.');
    }
  },
});
const settingsUI = new SettingsUI({ engine, ui });
ctx.ui = ui; ctx.feel = feel;
ctx.dialogue = dialogue; ctx.endings = endings;
wireStory({ state, ai, entities, dialogue, endings, storyHooks, get storyWorld() { return storyWorld; } });
storyWorld = new StoryWorld({ world, ai, entities, engine, ui, dialogue, state, hooks: storyHooks });
ctx.storyWorld = storyWorld;
entities.onSwitchPrompt = (it) => storyWorld.switchPrompt(it);
entities.onSwitchDispatch = (it, st, u) => storyWorld.switchDispatch(it, st, u);
hacking.storyAct = (id, st) => performAct(id, st, storyHooks);
storyWorld.sync(state); const aftermath = ai.aftermath = dialogue.aftermath = new Aftermath({ ai, engine, world, fx, state, skills, dialogue, hooks: storyHooks, ui: () => ui }), wake = new Wake({ state, skills, items, dialogue, ui: () => ui, defs: RIDER_DEFS });

const opening = new Opening({ engine, world, state, dialogue, audio, storyWorld, dock, items, ui });
engine.onToggleDebug = () => ui.toggleDebug();
engine.onKey = (code, down, repeat) => {
  if (repeat && (code === 'Escape' || code === 'Enter' || code === 'Space' || code === 'KeyF' || code === 'KeyI' || code === 'KeyR' || code === 'F5' || code === 'F9')) return;
  if (settingsUI.isOpen) { if (down) settingsUI.handleKey(code); return; }
  if (ui.modal) {
    if (down) ui.handleModalKey(code, true);
    return;
  }
  if (ui.menu) {
    if (down) ui.handleKey(code, true);
    return;
  }
  if (down && opening.skip(code)) return;
  if (down && code === 'Escape') pauseGame();
  if (down && code === 'Tab') openInventory();
  if (down && code === 'KeyV') skills.toggleRider(state, state.flags.primedRider || 'surefoot', ui);
  if (down && code === 'KeyB') skills.cyclePrime(state, 1, ui);
  if (down && !repeat && (code === 'KeyK' || code === 'KeyI')) openInventory(code === 'KeyI' ? 2 : 1);
  if (down && code === 'KeyF') doInteract();
  if (down && /^Digit[1-9]$/.test(code)) items.equipBySlot(Number(code.slice(5)) - 1, state);
  if (down && code === 'KeyR') items.reload(engine, state, ui); if (down && code === 'KeyH' && !repeat) items.toggleHands(state);
  if (down && code === 'F5') manualSave();
  if (down && code === 'F9') loadLatest();
};
engine.onLockLost = () => {
  if (engine.active && !engine.paused) pauseGame();
};
engine.onPadEdge = (name) => {
  if (settingsUI.isOpen) { settingsUI.handlePad(name); return; }
  if (ui.modal) {
    ui.handleModalPad(name);
    return;
  }
  if (ui.menu) {
    ui.handlePadEdge(name);
    return;
  }
  if (opening.skip(name)) return;
  if (name === 'pause') pauseGame();
  else if (name === 'inventory') openInventory();
  else if (name === 'interact') {
    if (entities.focused) doInteract();
    else items.reload(engine, state, ui);
  }
  else if (name === 'rider') skills.toggleRider(state, state.flags.primedRider || 'surefoot', ui);
  else if (name === 'up') skills.cyclePrime(state, 1, ui);
  else if (name === 'left') items.cycleTool(-1, state);
  else if (name === 'right') items.cycleTool(1, state);
  else if (name === 'down') items.reload(engine, state, ui);
};

function teleport(area, openAuto = true) {
  if (!AREA_IDS.includes(area)) return false;
  const sp = world.spawns[area];
  if (!sp) return false;
  if (dialogue.ui && dialogue.ui.modal) { dialogue.reset(); endings.reset(); dialogue.ui.hideModal(true); }
  engine.teleport(sp.pos, sp.yaw);
  items.cancelSway();
  engine.areaId = area;
  state.area = area;
  state.story.area = area;
  if (area !== 'mudflat') state.flags.leftMudflat = true;
  state.objective = objectiveFor(state);
  world.atmo.setOutdoor(area === 'mudflat' || area === 'causeway');
  world.lighting.apply(area, engine.position, 0, true); world.snapLights(engine.position);
  // arriving fresh: guards forget their suspicion, devices drop their alarm
  ai.resetAreaAlerts(area);
  security.resetAreaAlerts(area);
  if (storyWorld) storyWorld.sync(state);
  if (area === 'causeway') startCausewayGrace(); else endCausewayGrace();
  prevGrounded = true;
  prevVy = 0;
  noiseCd = 0;
  feel.reset(); if (booted) { foley.resync(); wake.reset(); }
  if (openAuto && dialogue.ui) {
    dialogue.cancelPendingAuto(); dialogue.openAutoForArea(area);
    if (dialogue.ui && !dialogue.ui.modal && !dialogue.ui.menu) engine.setPaused(false);
  }
  return true;
}

window.__rs = {
  state() {
    if (!booted) return null;
    return {
      area: state.area,
      position: { x: engine.position.x, y: engine.position.y, z: engine.position.z },
      yaw: engine.yaw,
      health: state.health,
      charge: state.charge,
      objective: state.objective,
      inventory: state.inventory.slice(),
      flags: Object.assign({}, state.flags),
      guards: state.guards.slice(),
      skills: Object.assign({}, state.skills),
      riders: Object.assign({}, state.riders),
      ending: state.ending,
    };
  },
  teleport: (area) => { suppressAuto = true; return teleport(area, true); },
  story: () => copyStory(state), talk: (id) => dialogue.talk(id), line: () => dialogue.line(),
  choose: (i) => dialogue.choose(i), act: (id) => performAct(id, state, storyHooks), epilogue: () => endings.getCurrent(), storyWorld: () => storyWorld,
  setInput: (partial) => engine.setInput(partial),
  graphics: (p) => { const s = engine.setGraphics(p || {}); settings.saveSettings(engine.settings); if (p && p.preset) ui.settings.preset = s.preset; return s; },
  freeze: (on) => (frozen = !!on),
  stats: () => engine.getRenderStats(),
};

// M5+G2: persisted settings apply, shaders compile behind the loading cover.
engine.setGraphics(save.loadSettings() || {});
const st = engine.settings;
ui.applySettings(st);
engine.gamepad.sensitivity = st.sensitivity;
engine.gamepad.invertY = st.invertY;
engine.gamepad.setRumbleEnabled(st.rumble !== false);
audio.setVolume(st.volume);
for (const ev of ['pointerdown', 'mousedown', 'click', 'keydown', 'touchstart']) {
  window.addEventListener(ev, () => audio.unlock(), { capture: true, passive: true });
}
// mouse wheel cycles equipped tools during live play
canvas.addEventListener('wheel', (e) => {
  if (isLive()) {
    items.cycleTool(e.deltaY > 0 ? 1 : -1, state);
    audio.uiMove();
  }
}, { passive: true });

// Title screen, unless ?autostart=1 skips straight into the shift. Both wait
// on the preload: no frame runs until every shader is compiled and uploaded.
const autostart = new URLSearchParams(window.location.search).get('autostart') === '1';
world.atmo.setOutdoor(true);
preload(engine, fx, () => {
  booted = true;
  const el = document.getElementById('loading');
  if (el) el.classList.add('done');
  if (autostart) { ui.hideMenus(); engine.setActive(true); } else ui.showTitle();
  const startArea = new URLSearchParams(window.location.search).get('area');
  if (startArea && AREA_IDS.includes(startArea) && startArea !== 'mudflat') {
    suppressAuto = true;
    teleport(startArea, true);
  }
  playFrames(engine, simulate, refresh, () => frozen, () => ui.modal === 'inv' && ui.modals._invTab === 2);
});
const isLive = () => engine.active && !engine.paused && !ui.modal && !ui.menu;
function simulate(dt) {
  simTime += dt;
  engine.update(dt);
  const a = world.areaAt(engine.position);
  if (a !== state.area) {
    state.area = a;
    state.story.area = a;
    if (a !== 'mudflat') state.flags.leftMudflat = true;
    engine.areaId = a;
    world.atmo.setOutdoor(a === 'mudflat' || a === 'causeway');
    if (a === 'causeway') startCausewayGrace(); else endCausewayGrace();
      if (!suppressAuto && isLive()) {
      if (save.write('auto', ctx)) ui.toast('Autosaved — ' + (AREA_LABELS[a] || a), true);
    }
    if (engine.active && !ui.modal && !ui.menu && !dialogue.scheduleAutoForArea(a)) audio.areaChime();
    if (storyWorld) storyWorld.sync(state);
  }
  suppressAuto = false; dialogue.tickPendingAuto(dt);
  if (ai.causewayGrace && isLive()) updateCausewayGrace(dt);
  const obj = objectiveFor(state);
  if (obj !== state.objective) state.objective = obj;
  if (isLive()) zapCd = Math.max(0, zapCd - dt);
  if (isLive() && a === 'pump' && !state.flags.pumpPowerOff && !engine.invulnerable
      && zapCd <= 0 && world.isElectrified(engine.position, state.flags)) {
    zapCd = 1.6;
    damagePlayer(8 * skills.shockMult(state), 'The water is live. Get out of it, or cut the current at Breaker B-2 in the south alcove.', engine.position);
    const kb = skills.knockMult(state);
    const dx = engine.position.x - 64, dz = engine.position.z + 51;
    const dl = Math.max(0.5, Math.hypot(dx, dz));
    engine.velocity.x += (dx / dl) * 5 * kb;
    engine.velocity.z += (dz / dl) * 5 * kb;
    engine.velocity.y = Math.max(engine.velocity.y, 0) + 4.5 * kb;
  }
  feel.update(dt, engine, state, items.aiming);
  syncGlyphs(engine, dt);
  world.update(dt, simTime, engine.position);
  if (isLive() && a === 'mudflat') world.gangway.update(dt, engine, audio, items.arms.reduced.matches);
  if (storyWorld) storyWorld.update(dt, state);
  entities.update(dt, simTime, engine, state, ui);
  security.update(dt, simTime, engine, state, ui);
  ai.update(dt, engine, state, ui); if (isLive()) { aftermath.update(dt); wake.update(dt); }
  items.update(dt, engine, state, ui);
  skills.update(dt, engine, state, ui);
  wake.pulse.update(dt, state, isLive());
  if (isLive()) fx.update(dt);
  if (engine._pad && engine._pad.active) audio.unlock();
  foley.update(); audio.breath = skills.breath;
  audio.update(dt, state.area, state, engine, ui);
  dynBoxes.length = 0;
  for (const b of entities.doorBoxes) dynBoxes.push(b);
  for (const b of security.boxes) dynBoxes.push(b);
  if (isLive()) {
    noiseCd = Math.max(0, noiseCd - dt);
    const hs = Math.hypot(engine.velocity.x, engine.velocity.z);
    const wading = world.isWading(engine.position);
    if (engine.grounded && engine.crouchActive && hs > 0.4 && noiseCd <= 0) {
      audio.step(wading, false, true); noiseCd = 0.72;
    }
    if (engine.grounded && !engine.crouchActive && noiseCd <= 0 && hs > 0.5) {
      if (!state.riders.hush) ai.emitNoise(engine.position, (wading ? 9 : (hs > 3.5 ? 6 : 3.5)) * skills.noiseMult(state), wading ? 'wade' : 'step');
      audio.step(wading, hs > 3.5, state.riders.hush);
      noiseCd = wading ? 0.4 : (hs > 3.5 ? 0.42 : 0.6);
    }
    if (!prevGrounded && engine.grounded) {
      audio.land(prevVy < -12); engine.rumble('land');
      feel.land(-prevVy);
      if (prevVy < -12 && !engine.invulnerable) {
        const dmg = Math.min(60, Math.round((-prevVy - 12) * 4 * skills.fallMult(state)));
        if (dmg > 0) damagePlayer(dmg, 'You land hard.', engine.position);
      }
      ai.emitNoise(engine.position, 7, 'land');
    }
    prevGrounded = engine.grounded;
    prevVy = engine.velocity.y;
  }
  const padNow = engine._pad;
  if (padNow && padNow.active && (ui.modal === 'inv' || ui.modal === 'term')) {
    if (padNow.down.L1 && !prevL1) {
      if (ui.modal === 'inv') ui.modals.tabShift(-1);
      else hacking.tabShift(-1);
    }
    if (padNow.down.R1 && !prevR1) {
      if (ui.modal === 'inv') ui.modals.tabShift(1);
      else hacking.tabShift(1);
    }
  }
  prevL1 = !!(padNow && padNow.down.L1);
  prevR1 = !!(padNow && padNow.down.R1);
  dialogue.stage.update(dt, simTime);
  opening.update(dt, simTime);
}
const _aimFwd = _ear;
function checkHostileAim() {
  if (!ai || !ai.npcs || !engine.camera) return false;
  engine.camera.getWorldDirection(_aimFwd);
  const px = engine.position.x, py = engine.position.y + 1.55, pz = engine.position.z;
  const maxD2 = 28 * 28, minCos = 0.9969; // ~4.5 degree cone
  for (let i = 0; i < ai.npcs.length; i++) {
    const n = ai.npcs[i];
    if (!n || n.state === 'dead' || n.state === 'unconscious') continue;
    const dx = n.pos.x - px, dy = (n.pos.y + 1.2) - py, dz = n.pos.z - pz;
    const d2 = dx * dx + dy * dy + dz * dz;
    if (d2 > maxD2 || d2 < 0.25) continue;
    const inv = 1 / Math.sqrt(d2);
    if ((dx * _aimFwd.x + dy * _aimFwd.y + dz * _aimFwd.z) * inv >= minCos) return true;
  }
  return false;
}
function refresh() {
  engine.startle = isLive() && !items.aiming && !items.kick ? items.arms.reaction() : 0;
  state.guards = ai.getStates();
  dialogue.radio.window.present();
  const padMode = ui.dev === 'pad' && engine.settings.aimAssist !== false;
  const hostileAim = isLive() ? checkHostileAim() : false;
  engine.aimFriction = padMode && hostileAim ? 0.55 : 1.0;
  ui.setReticleMode(padMode, hostileAim, padMode && engine._pad ? engine._pad.l2Value : 0);
  ui.updateHUD(state, engine, world);
  ui.setSpread(items.spread01(state));
  if (ui.debugVisible) ui.updateDebug(engine.stats);
}
