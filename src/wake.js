// wake.js: the eight implants are in Varga's arm from the start, asleep. Calder
// wakes them one at a time as the job goes on, and every one it wakes goes into
// her ledger as something she accepted. Arriving somewhere always wakes whatever
// that place needs, so no route depends on having talked to anybody.
import { Pulse } from './adjuster/pulse.js';
import { governor } from './adjuster/impact.js';
const PLACES = ['mudflat', 'causeway', 'pump', 'camp', 'gate'];
const ordered = (st, id) => (st.workOrders || []).some((w) => w.id === id);

// when: what she did to earn it. by: the place where it wakes whatever she did.
export const WAKES = {
  surefoot: { at: '23:14', by: 'causeway', when: (st, s) => !!s.kit, hint: 'Take the job.',
    say: 'That\'s the first one awake. Surefoot. Try not to enjoy it, it\'s metered.' },
  hush: { at: '23:50', by: 'causeway', hint: 'Reach the checkpoint.',
    say: 'The Guard are tired, not deaf. I\'ve woken Hush for you.' },
  ballast: { at: '00:12', by: 'pump', when: (st, s) => !!s.kestrel, hint: 'Settle things at the checkpoint.',
    say: 'Ballast is yours. It says here you\'re insured to lift.' },
  tidelung: { at: '00:40', by: 'pump', hint: 'Reach the pump gallery.',
    say: 'It\'s wet down there, and the water bites. That\'s Tidelung. You\'re welcome.' },
  secondLook: { at: '00:41', by: 'camp', when: (st) => ordered(st, '4471/3'), hint: 'Accept the next work order.',
    say: 'Second Look is awake. Now you can see who\'s behind a door before you knock.' },
  mend: { at: '01:00', by: 'camp', when: (st) => st.health > 0 && st.health <= 50, hint: 'Drop to half health, or reach the turbine hall.',
    say: 'You\'re company property and you\'re bleeding. I\'ve opened Mend.' },
  steady: { at: '01:02', by: 'gate', when: (st, s) => !!s.count, hint: 'Report from the turbine hall.',
    say: 'Thank you for the headcount. Steady is awake.' },
  bulwark: { at: '01:48', by: 'gate', hint: 'Reach the gate hall.',
    say: 'Last one. Bulwark. We\'d like you to arrive in one piece.' },
};

export function isAwake(st, id) { return !!(st.flags.awake && st.flags.awake[id]); }

const cut = (st) => !!(st.story && st.story.defied === 'yes') || !!(st.flags.crime && st.flags.crime.suspended);

// Returns the implants that have just been earned, in order. Nothing wakes once
// Calder has cut her off.
export function due(st) {
  if (!st.story || cut(st)) return [];
  const here = PLACES.indexOf(st.area);
  return Object.keys(WAKES).filter((id) => {
    const w = WAKES[id];
    return !isAwake(st, id) && (here >= PLACES.indexOf(w.by) || (w.when && w.when(st, st.story)));
  });
}

// The ledger line. It never becomes the job in the corner of the screen.
function enter(st, id, name) {
  if (!Array.isArray(st.workOrders)) st.workOrders = [];
  const key = 'rider_' + id;
  if (st.workOrders.some((w) => w.id === key)) return;
  st.workOrders.push({ id: key, body: 'RIDER ' + (1 + Object.keys(WAKES).indexOf(id)) + '/9 · ' + name.toUpperCase() + ' · RELEASED', stamp: 'ACCEPTED I. VARGA ' + WAKES[id].at, ticked: true, signedStamp: null });
}

export class Wake {
  constructor({ state, skills, items, dialogue, ui, defs }) {
    Object.assign(this, { state, skills, items, dialogue, ui, defs });
    this.wait = 0;
    this.preview = null;
    this.pulse = new Pulse(items.arms, defs);
    skills.onCycle = id => this.pulse.show(id, state.riders[id] ? 'on' : 'primed');
    skills.onRider = (id, on) => {
      this.preview = null;
      if (on) items.arms.play(id);
      else if (items.arms.move === id) items.arms.stop();
      this.pulse.show(id, on ? 'on' : 'off');
    };
    items.arms.sound = (mark, first) => {
      const voice = dialogue.voice;
      governor(skills.audio, mark, first, voice.busy);
      if (mark === .355) items.engine.rumble(first ? 'plunger' : 'land');
      if (first && mark === .355 && items.arms.move === 'surefoot' && !voice.busy) {
        voice.bark('varga_pain1', voice.ear(), false, .78);
      }
    };
  }

  reset() {
    this.wait = 0;
    this.preview = null;
    this.pulse.reset();
  }

  _preview(id) {
    this.preview = null;
    this.items.arms.play(id, true);
    this.pulse.show(id, 'ready');
  }

  // A saved game from before this existed, or a jump to a later place, catches
  // up without a word: only the newest one is announced.
  update(dt) {
    if (this.preview) {
      if (cut(this.state) || this.state.area !== this.preview.area) this.preview = null;
      else if (!this.dialogue.voice.busy) this._preview(this.preview.id);
    }
    this.wait = Math.max(0, this.wait - dt);
    if (this.wait > 0) return;
    const st = this.state, list = due(st);
    if (!list.length) return;
    const quiet = list.length > 3 ? list.slice(0, -1) : [];
    for (const id of quiet) this._open(id);
    const id = quiet.length ? list[list.length - 1] : list[0];
    this._open(id);
    if (!this.skills.activeRiders(st).length) st.flags.primedRider = id;
    this.wait = 5;                                     // one at a time
    // Unlock now. Leave the end of Varga's reply clear, then let the
    // governor hit at 0.69 s and his breath finish before the first call.
    const first = id === 'surefoot';
    if (first && this.dialogue.voice.busy) this.preview = { id, area: st.area };
    else this._preview(id);
    const desk = st.story.mara === 'dead';
    this.dialogue.radio.announce((desk ? 'desk_' : 'mara_') + id, WAKES[id].say, first ? 1.16 : 0);
    if (st.story.knows === 'yes') this.ui().toast('One more thing with your name on it.', true);
  }

  _open(id) {
    const f = this.state.flags;
    (f.awake || (f.awake = {}))[id] = true;
    enter(this.state, id, this.defs[id].name);
  }
}
