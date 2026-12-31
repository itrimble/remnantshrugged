// The ticket printed by the reader. An unlock costs nothing. A running meter
// shows the time before the whole bank runs down, including other live ports.
import { RIDER_COLORS, RIDER_ICONS } from '../pack_info.js';
import { ports } from './ports.js';
import { ramp, surge } from './reflex.js';
import { pulseStyle } from './pulse_style.js';

const markup = `<div class="rp-rail">
  <div class="rp-dial" aria-hidden="true">
    <svg viewBox="0 0 100 100" fill="none" stroke="currentColor">
      <circle cx="50" cy="50" r="45" pathLength="120" stroke-dasharray="96 24" transform="rotate(126 50 50)" opacity=".5"/>
      <path d="M26 83A41 41 0 1 1 74 83" stroke-dasharray="1.5 3.04" stroke-width="5" opacity=".75"/>
      <path class="rp-sweep" d="M47 4h6l-3 11z" fill="currentColor"/>
      <g class="rp-bubbles"><circle cx="65" cy="40" r="3"/><circle cx="59" cy="30" r="2"/><circle cx="65" cy="24" r="1"/></g>
    </svg>
    <i></i><small></small>
  </div>
  <div>
    <div class="rp-route"><span></span><b></b></div>
    <div class="rp-name"></div>
    <div class="rp-effect"></div>
    <div class="rp-meter"><span></span><span></span></div>
    <div class="rp-sense"><div></div></div>
  </div>
</div>`;

export class Pulse {
  constructor(arms, defs) {
    this.arms = arms;
    this.defs = defs;
    const style = document.createElement('style');
    style.textContent = pulseStyle;
    const panel = this.panel = document.createElement('div');
    panel.id = 'rider-pulse';
    panel.hidden = true;
    panel.innerHTML = markup;
    document.head.append(style);
    document.body.append(panel);
    this.rail = panel.firstElementChild;
    this.name = panel.querySelector('.rp-name');
    this.effect = panel.querySelector('.rp-effect');
    this.name.setAttribute('role', 'status');
    this.icon = panel.querySelector('.rp-dial i');
    this.charge = panel.querySelector('small');
    this.port = panel.querySelector('.rp-route span');
    this.badge = panel.querySelector('.rp-route b');
    this.bar = panel.querySelector('.rp-sense div');
    [this.rate, this.time] = panel.querySelectorAll('.rp-meter span');
  }

  reset() {
    this.id = null;
    this.panel.hidden = true;
    this.arms.stop();
  }

  show(id, mode) {
    this.id = this.panel.dataset.id = id;
    this.mode = this.panel.dataset.mode = mode;
    // Keep the meter lit when a selection becomes a live port.
    this.age = this.panel.hidden ? 0 : .11 * Number(this.panel.style.opacity);
    this.length = mode === 'ready' ? 3.55 : mode === 'off' ? 1.25 : 2.46;
    this.panel.style.setProperty('--lamp', RIDER_COLORS[id]);
    this.icon.innerHTML = RIDER_ICONS[id];
    this.name.textContent = this.defs[id].name;
    this.effect.textContent = mode==='off' ? '' : this.defs[id].short;
    this.badge.textContent = mode;
    this.port.textContent = 'Port 0' + (1 + ports.indexOf(id));
    this.liveTime = this.liveRate = this.liveCharge = null;
    if (mode === 'ready' || mode === 'primed') {
      this.rate.textContent = mode === 'primed' ? 'Cost' : 'Metered';
      this.time.textContent = this.defs[id].drain + ' / sec';
    } else if (mode === 'off') {
      this.rate.textContent = 'Port closed';
      this.time.textContent = '';
    }
  }

  update(dt, state, live) {
    if (!this.id) return;
    if (state.story?.defied === 'yes' || state.flags.crime?.suspended || state.health <= 0 || this.age >= this.length) {
      this.reset();
      return;
    }
    if (!live) { this.panel.hidden = true; return; }
    if (this.mode === 'on' && !state.riders[this.id]) {
      this.arms.stop();
      this.show(this.id, 'off');
    }
    this.panel.hidden = false;
    this.age += dt;
    const t = this.arms.move === this.id ? this.arms.t : 1;
    const quiet = this.arms.reduced.matches;
    const level = Math.max(0, Math.min(100, state.charge));
    this.panel.style.opacity = String(ramp(this.age, 0, .11) * ramp(this.age, this.length, this.length - .36));
    this.panel.style.setProperty('--stroke', quiet ? '0' : String(this.arms.kick()));
    const value = Math.round(level);
    if (value !== this.liveCharge) {
      this.liveCharge = value;
      this.charge.textContent = String(value);
      this.bar.style.transform = 'scaleX(' + value / 100 + ')';
    }
    // Sweep to line pressure with the initial throw, then settle on charge.
    const sweep = quiet ? level : level * ramp(t, .11, .46) + 52 * surge(t);
    this.rail.style.setProperty('--sweep', (Math.min(100, sweep) * 2.88 - 144).toFixed(1) + 'deg');
    if (this.mode !== 'on') return;
    let total = 0;
    for (const id of ports) if (state.riders[id]) total += this.defs[id].drain;
    if (total !== this.liveRate) {
      this.liveRate = total;
      this.rate.textContent = '−' + total + ' / sec';
    }
    const left = Math.floor(level * 10 / total) / 10;
    if (left !== this.liveTime) {
      this.liveTime = left;
      this.time.textContent = left.toFixed(1) + ' s left';
    }
  }
}
