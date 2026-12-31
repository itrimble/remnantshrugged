import { CallWindow } from './window.js';

// There is only one ear-line. A conversation takes priority over a short
// field report. World voices (guards, bystanders, nearby Mara) stay spatial.
export class EarLine {
  constructor(dialogue) {
    this.d = dialogue;
    this.queue = [];
    this.gap = 0;
    this.window = new CallWindow();
  }

  announce(key, text, delay = 0) {
    this.queue.push({ key, text, offset: 0, read: 0, delay });
  }

  // Use the time spent reading the offer to prepare the first call offscreen.
  prepare() {
    if (!this.window.ready) this.window.load('mara', true);
  }

  available(key) {
    const { story, flags } = this.d.st;
    if (story.defied === 'yes') return false;
    if (key === 'desk_death' || key === 'desk_more') return true;
    return !flags.crime?.suspended && !(story.mara === 'dead' && key.startsWith('mara_'));
  }

  ring(who) {
    this.hold();
    this.window.show(who, 'ring');
  }

  reply(who, text) {
    this.window.show(who, 'reply', '', text);
  }

  speaker(who, node) {
    // A new implant can wake on the very frame the player hangs up.
    // Let the portrait clear before making a separate field transmission.
    if (!who && this.window.mode === 'call') this.gap = .5;
    this.hold();
    if (who) this.window.show(who, 'call', node);
    else this.window.hide();
  }

  // Save a sample time, not a wall time. A minute spent reading the pack
  // must not run the message to its end.
  hold() {
    if (!this.field) return;
    const voice = this.d.voice;
    if (this.field.spoken && voice.busy) {
      this.field.offset = voice.seconds() ?? this.field.offset;
      voice.stop();
    } else if (this.field.spoken) this.field.finished = true;
    this.queue.unshift(this.field);
    this.field = null;
    this.window.hide();
  }

  reset() {
    this.hold();
    this.gap = 0;
    this.queue.length = 0;
    this.window.hide();
  }

  update(dt) {
    const { ui, st, voice, active, _pendingAuto } = this.d;
    if (!ui?.el) return;
    if (ui.menu === 'title' || st.ending || ui.modal === 'downed') {
      if (this.window.visible || this.queue.length) this.reset();
      return;
    }
    if (active && ui.modal === 'dlg') {
      if (this.window.mode === 'call') this.window.update(dt, voice);
      return;
    }
    if (ui.menu || ui.modal) {
      this.hold();
      this.window.hide();
      return;
    }
    if (_pendingAuto) {
      this.window.update(dt, null);
      return;
    }
    if (this.window.mode === 'reply' && voice?.busy && voice.mine &&
        !(this.window.id === 'mara' && st.story.mara === 'dead')) {
      this.window.update(dt, voice);
      return;
    }
    if (this.gap > 0) {
      this.gap = Math.max(0, this.gap - dt);
      this.window.hide();
      return;
    }
    if (this.field && !this.available(this.field.key)) {
      if (this.field.spoken && voice?.busy) voice.stop();
      this.field = null;
      this.window.hide();
    }
    if (!this.field) {
      while (this.queue.length && !this.available(this.queue[0].key)) this.queue.shift();
      if (!this.queue.length || voice?.busy) {
        if (this.window.visible) this.window.hide();
        return;
      }
      const head = this.queue[0];
      if (head.delay > 0) {
        head.delay -= dt;
        if (this.window.visible) this.window.hide();
        return;
      }
      const next = this.queue.shift();
      const who = next.key.startsWith('mara_') ? 'Mara Solis' : 'Calder desk';
      this.window.show(who, 'field', next.key, next.text);
      next.spoken = !next.finished && voice?.transmit(who, next.key, next.offset);
      this.field = next;
    }
    const f = this.field;
    this.window.update(dt, voice);
    f.read += dt;
    if (voice?.busy) return;
    f.tail = (f.tail || 0) + dt;
    if (f.tail > .42 && f.read >= Math.max(3.2, .4 + f.text.length / 16)) {
      this.field = null;
      this.window.hide();
    }
  }
}
