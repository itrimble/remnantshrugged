// cues.js — which recorded sound answers each thing the game used to beep for.
// Every cue falls back to the synthesised one when its recording is missing,
// so a lost file is a duller sound, never silence.
import { Sfx } from './sfx.js';

const FIRE = { rivet_pistol: ['rivet.fire', 'rivet.action'], line_rifle: ['rifle.line.fire'], survey_rifle: ['rifle.survey.fire'], flare_mortar: ['flare.fire'], pry_bar: ['pry.swing'], shock_baton: ['baton.swing'] };
const PICK = { skill_chit: 'pick.chit', gate_pass: 'pick.card', sluice_keycard: 'pick.card', rivet_pistol: 'pick.weapon', line_rifle: 'pick.weapon', survey_rifle: 'pick.weapon', flare_mortar: 'pick.weapon' };
const ALARM = { tripwire: 'alarm.tripwire', drone: 'alarm.drone', camera: 'alarm.camera' };
const POWER = { down: 'device.down', stun: 'device.stun', friendly: 'device.friendly', disarm: 'device.disarm' };

export function wireCues(audio) {
  const sfx = audio.sfx = new Sfx(audio);
  const old = {};
  // name on AudioManager -> the event, or a function giving the event
  const swap = (name, pick, more) => {
    old[name] = audio[name].bind(audio);
    audio[name] = (...a) => {
      const id = typeof pick === 'function' ? pick(...a) : pick;
      if (!id) return;
      if (!sfx.has(id)) { old[name](...a); return; }
      audio._whenReady(() => { sfx.play(id, more ? more(...a) : undefined); });
    };
  };
  // something happening at a place in the world
  audio.at = (id, pos, opts) => sfx.play(id, Object.assign({ pos }, opts));
  // something only he hears
  audio.own = (id, opts) => audio._whenReady(() => { sfx.play(id, opts); });

  swap('uiMove', 'ui.move'); swap('uiConfirm', 'ui.confirm'); swap('uiBack', 'ui.back'); swap('uiError', 'ui.error');
  swap('dryFire', 'gun.dry'); swap('reload', 'gun.reload'); swap('reloadDone', 'gun.ready'); swap('throwWhoosh', 'throw');
  swap('explosion', 'explosion', (pos) => ({ pos }));
  swap('canister', (kind) => 'canister.' + (kind === 'foam' || kind === 'smoke' ? kind : 'jammer'), (k, pos) => ({ pos }));
  swap('tool', (id) => (FIRE[id] || ['throw'])[0]);
  const tool = audio.tool;
  audio.tool = (id) => {
    tool(id);
    const f = FIRE[id];
    if (f && f[1]) audio.own(f[1], { delay: 0.09 });
    if (id === 'survey_rifle') audio.own('rifle.bolt', { delay: 0.42 });
  };
  swap('pickup', (kind) => PICK[kind] || 'pick.metal');
  swap('rider', (on) => (on ? 'rider.on' : 'rider.off'));
  swap('ridersOff', 'rider.empty');
  swap('hack', 'terminal.accept');
  swap('locked', 'door.locked', (pos) => ({ pos }));
  swap('damage', (shock) => (shock ? 'player.shock' : 'player.hit'));
  swap('secAlarm', (kind) => ALARM[kind] || 'alarm.camera', (k, pos) => ({ pos }));
  swap('secShot', (kind) => (kind === 'drone' ? 'drone.fire' : 'turret.fire'), (k, pos) => ({ pos }));
  swap('secPower', (kind) => POWER[kind] || 'device.disarm', (k, pos) => ({ pos }));

  // the turret counting down to its burst, a step higher each time
  const lock = audio.secLock.bind(audio), stages = [0.15, 0.38, 0.6];
  audio.secLock = (dev) => {
    if (!sfx.has('device.lock')) { lock(dev); return; }
    if (dev.lockT < stages[0]) dev._lockStage = 0;
    while ((dev._lockStage || 0) < 3 && dev.lockT >= stages[dev._lockStage || 0]) {
      dev._lockStage = (dev._lockStage || 0) + 1;
      sfx.play('device.lock', { pos: dev.pos, rate: 0.8 + 0.2 * dev._lockStage });
    }
  };

  // These are heard from what the world does (foley.js), so asking for them
  // directly would play them twice. Without recordings the old ones still work.
  for (const [name, id] of [['door', 'door.power.start'], ['doorUnlock', 'door.accepted'], ['switchFlip', 'breaker.off'], ['alert', 'npc.spot'], ['step', 'step.concrete.walk'], ['land', 'move.land']]) {
    old[name] = audio[name].bind(audio);
    audio[name] = (...a) => { if (!sfx.has(id)) old[name](...a); };
  }
  const tick = audio.secAmbientTick.bind(audio);
  audio.secAmbientTick = (kind, dist) => { if (kind !== 'drone' || !sfx.has('drone.run')) tick(kind, dist); };
  return sfx;
}
