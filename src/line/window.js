import { style } from './style.js';

const cold = new Set(['caught', 'cold', 'refused', 'angry', 'desk_more', 'fight']);
const contact = { 'Mara Solis': 'mara', 'Calder desk': 'desk' };
const still = { mara: './models/people/mara/line.webp', desk: './models/people/ida/line.webp' };

// This instrument is outside the dialogue sheet. Moving the selection or
// switching from keyboard to pad cannot recreate the camera or reset a face.
export class CallWindow {
  mount() {
    const css = document.createElement('style');
    css.textContent = style;
    document.head.append(css);
    const el = this.el = document.createElement('aside');
    el.id = 'ear-line';
    el.hidden = true;
    el.setAttribute('aria-label', 'Calder Mutual');
    el.innerHTML = `
      <div class="line-glass">
        <div class="line-room"></div>
        <div class="line-film"><img alt="" draggable="false"></div>
        <div class="line-etch"></div>
        <div class="line-id"><b></b><span></span></div>
        <svg class="line-mark" viewBox="0 0 24 20" aria-hidden="true">
          <path d="M2 14V7L12 2l10 5v7l-10 4ZM6 9l6-3 6 3m-12 3 6 3 6-3M12 6v9"/>
        </svg>
        <div class="line-strip">
          <span class="line-name"></span>
          <svg viewBox="0 0 79 22" aria-hidden="true"><path/></svg>
        </div>
      </div>
      <div class="line-words" role="status"></div>`;
    this.film = el.querySelector('.line-film');
    this.poster = el.querySelector('img');
    this.poster.onerror = () => this.poster.hidden = true;
    this.label = el.querySelector('.line-id span');
    this.words = el.querySelector('.line-words');
    this.name = el.querySelector('.line-name');
    this.trace = el.querySelector('.line-strip path');
    this.history = new Float32Array(20);
    this.reduce = matchMedia('(prefers-reduced-motion: reduce)');
    document.body.append(el);
  }

  // One small GL surface is shared by both ends of the desk. The still from
  // the same rig stays behind it during decode or if the context is lost.
  async load(id, warm = false) {
    if (!this.el) this.mount();
    this.ready ??= import('./lens.js').then(({ Lens }) => {
      const lens = new Lens();
      lens.canvas.addEventListener('webglcontextlost', () => {
        lens.canvas.hidden = true;
        this.el.dataset.picture = 'still';
        this.actor = null;
      });
      lens.canvas.addEventListener('webglcontextrestored', () => {
        if (this.visible) this.load(this.id);
      });
      this.film.append(lens.canvas);
      lens.canvas.hidden = true;
      return lens;
    });
    try {
      const lens = await this.ready;
      const actor = await lens.subject(id);
      if (lens.renderer.getContext().isContextLost()) return;
      if (warm) {
        if (!this.visible) lens.draw(actor, 0, 0, 0);
        return;
      }
      if (!this.visible || id !== this.id) return;
      this.lens = lens;
      this.actor = actor;
      this.paint();
    } catch {
      // The caption and the choice list remain usable without a model.
      if (this.id === id) this.el.dataset.picture = 'still';
    }
  }

  show(who, mode, node = '', text = '') {
    const id = contact[who];
    if (!id) return this.hide();
    if (!this.el) this.mount();
    const fresh = !this.visible || id !== this.id;
    this.id = id;
    this.visible = true;
    this.mode = mode;
    this.cold = cold.has(node);
    this.el.dataset.mode = mode;
    this.el.dataset.contact = id;
    this.name.textContent = who;
    this.words.textContent = text;
    this.el.hidden = false;
    this.state(mode === 'ring' ? 'Incoming' : mode === 'reply' ? 'Listening' : 'On line');
    if (fresh) {
      this.t = this.open = this.since = this.listen = this.stern = this.bright = this.signal = 0;
      this.blinkAt = 1.75;
      this.history.fill(0);
      this.meter(0);
      this.poster.hidden = false;
      this.poster.src = still[id];
      this.el.dataset.picture = 'still';
      if (this.lens) this.lens.canvas.hidden = true;
      this.actor = null;
      this.load(id);
    }
  }

  hide() {
    if (!this.visible) return;
    this.visible = false;
    this.mode = '';
    this.el.hidden = true;
    this.words.textContent = '';
  }

  state(text) {
    if (this.status === text) return;
    this.status = this.label.textContent = text;
  }

  update(dt, voice) {
    if (!this.visible) return;
    this.t += dt;
    this.since += dt;
    const mine = voice?.busy && voice.mine;
    const speaking = !mine && voice?.playing && voice.getVolume() > 0;
    const signal = this.signal = speaking ? voice.mouth() : 0;
    this.open += (.82 * signal - this.open) * (1 - Math.exp(-31 * dt));
    this.bright += ((signal > .03 ? voice.brightness() : 0) - this.bright) * (1 - Math.exp(-25 * dt));
    const settle = 1 - Math.exp(-8 * dt);
    this.listen += ((mine ? 1 : 0) - this.listen) * settle;
    this.stern += ((this.cold ? 1 : 0) - this.stern) * settle;
    this.state(this.mode === 'ring' ? 'Incoming' : mine ? 'Listening' : speaking ? 'Live' : 'On line');
  }

  // Slow frames can have four physics steps. Draw the face only once for
  // the picture the player actually sees and cap that camera at 30 Hz.
  present() {
    if (!this.visible || this.since < 1 / 30 - .001) return;
    this.since = 0;
    if (this.t > this.blinkAt + .11) this.blinkAt += 3.5 + Math.sin(this.t * 2.64);
    this.meter(this.signal);
    if (this.actor) this.paint();
  }

  meter(signal) {
    const samples = this.history;
    samples.copyWithin(0, 1);
    samples[samples.length - 1] = signal;
    let d = '';
    for (let i = 0; i < samples.length; i++) {
      const height = 1 + Math.round(9 * samples[i]);
      d += 'M' + (1.5 + i * 4) + ' ' + (11 - height) + 'v' + (height * 2);
    }
    this.trace.setAttribute('d', d);
  }

  paint() {
    const quiet = this.reduce.matches;
    const blink = quiet ? 0 : Math.max(0, 1 - Math.abs(this.blinkAt - this.t) / .098);
    this.lens.draw(this.actor, quiet ? 0 : this.t, this.open, blink,
      quiet ? 0 : this.listen, this.stern, this.bright);
    if (this.lens.canvas.hidden) {
      this.lens.canvas.hidden = false;
      this.el.dataset.picture = 'live';
    }
  }
}
