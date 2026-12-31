// DualShock 4 manager for Remnant Shrugged, standard Gamepad API mapping.
// Hot-plug works through gamepadconnected/gamepaddisconnected listeners, but state is
// ALWAYS read by unconditional per-frame poll() so simulated pads (automated tests) work
// without connection events. Button entries may be GamepadButton objects or numbers.
export const DEAD_ZONE = 0.15;

export const BTN = {
  CROSS: 0, CIRCLE: 1, SQUARE: 2, TRIANGLE: 3,
  L1: 4, R1: 5, L2: 6, R2: 7, SELECT: 8, OPTIONS: 9,
  L3: 10, R3: 11, UP: 12, DOWN: 13, LEFT: 14, RIGHT: 15,
};

const EDGE_NAMES = ['CROSS', 'CIRCLE', 'SQUARE', 'TRIANGLE', 'OPTIONS', 'L3', 'R3', 'UP', 'DOWN', 'LEFT', 'RIGHT'];

// C1 rumble profiles — { strong, weak, ms } fed to vibrationActuator.
export const RUMBLE = {
  shot: { strong: 0.5, weak: 0.2, ms: 120 },
  hit: { strong: 0.75, weak: 0.4, ms: 200 },
  land: { strong: 0.3, weak: 0.12, ms: 90 },
  door: { strong: 0.18, weak: 0.4, ms: 150 },
  shock: { strong: 0.95, weak: 0.85, ms: 340 },
  plunger: { strong: 0.61, weak: 0.34, ms: 105 },
  hack: { strong: 0.12, weak: 0.5, ms: 220 },
  dialogue: { strong: 0.08, weak: 0.22, ms: 100 },
};

function btnDown(b) {
  if (b == null) return false;
  if (typeof b === 'object') return !!b.pressed || (typeof b.value === 'number' && b.value > 0.5);
  return b > 0.5;
}

// Analog-first: a partial trigger pull reports its axis value; only a digital
// button with no usable axis falls back to the pressed flag.
function btnValue(b) {
  if (b == null) return 0;
  if (typeof b === 'object') {
    const v = typeof b.value === 'number' && isFinite(b.value) ? b.value : 0;
    return v > 0 ? v : (b.pressed ? 1 : 0);
  }
  return b;
}

// Radial dead zone: magnitudes below dz are zero; the remaining range is smoothly
// rescaled to [0, 1] so the stick edge still reaches full travel.
export function radialDeadZone(x, y, dz = DEAD_ZONE) {
  const m = Math.hypot(x, y);
  if (!(m > dz) || m === 0) return [0, 0];
  const s = (m - dz) / (1 - dz);
  return [(x / m) * s, (y / m) * s];
}

// G2: zero-allocation poll — module scratch so a frame allocates nothing.
const _dzL = [0, 0], _dzR = [0, 0], _noAxes = [];
function dzInto(x, y, out) {
  const m = Math.hypot(x, y);
  if (!(m > DEAD_ZONE) || m === 0) { out[0] = 0; out[1] = 0; return out; }
  const s = (m - DEAD_ZONE) / (1 - DEAD_ZONE);
  out[0] = (x / m) * s; out[1] = (y / m) * s;
  return out;
}
function axisAt(axes, i) { return typeof axes[i] === 'number' && isFinite(axes[i]) ? axes[i] : 0; }
function anyHeld(names, down) { for (let i = 0; i < names.length; i++) if (down[names[i]]) return true; return false; }

export class GamepadManager {
  constructor() {
    this.sensitivity = 1.0;   // look multiplier, 0.5..2.0
    this.invertY = false;
    this.connected = false;
    this.padId = '';
    this._prev = new Array(18).fill(false);
    this._hadPad = false;
    this._down = {}; this._just = {}; this._out = null;
    this.rumbleEnabled = true;
    this._raw = null;
    window.addEventListener('gamepadconnected', (e) => {
      this.connected = true;
      this.padId = e?.gamepad?.id || '';
    });
    window.addEventListener('gamepaddisconnected', () => {
      this.connected = false;
      this.padId = '';
      this._raw = null;
    });
  }

  get isXbox() { return /xbox|microsoft|045e/i.test(this.padId); }

  setRumbleEnabled(on) { this.rumbleEnabled = !!on; }

  // C1 rumble: dual-rumble profile with a safe fallback — missing pads,
  // unsupported actuators and denied permissions all fail silent.
  vibrate(profile) {
    const p = RUMBLE[profile];
    if (!p || !this.rumbleEnabled || !this._raw) return;
    try {
      const act = this._raw.vibrationActuator;
      if (!act || typeof act.playEffect !== 'function') return;
      const res = act.playEffect('dual-rumble', {
        startDelay: 0, duration: p.ms,
        strongMagnitude: p.strong, weakMagnitude: p.weak,
      });
      if (res && typeof res.catch === 'function') res.catch(() => {});
    } catch { /* no actuator: rumble is optional */ }
  }

  // Called once per frame. Returns null when no pad, else:
  // { moveX, moveZ, lookX, lookY, down{}, just{}, active }
  // moveZ/lookY are already sign-corrected for "stick up = forward / look up".
  poll() {
    let pads = [];
    try {
      pads = (navigator.getGamepads && navigator.getGamepads()) || [];
    } catch {
      pads = [];
    }
    let pad = null;
    for (let i = 0; i < pads.length; i++) {
      const p = pads[i];
      if (p && p.connected !== false) { pad = p; break; }
    }
    if (!pad) {
      this.connected = false;
      this._hadPad = false;
      this.padId = '';
      this._raw = null;
      this._prev.fill(false);
      return null;
    }
    this.connected = true;
    this._hadPad = true;
    this.padId = pad.id || '';
    this._raw = pad;

    const axes = pad.axes || _noAxes;
    dzInto(axisAt(axes, 0), axisAt(axes, 1), _dzL);
    dzInto(axisAt(axes, 2), axisAt(axes, 3), _dzR);
    const lx = _dzL[0], lyRaw0 = _dzL[1];
    let rx = _dzR[0], ryRaw = _dzR[1];
    if (this.invertY) ryRaw = -ryRaw;

    const buttons = pad.buttons || [];
    const down = this._down, just = this._just;
    for (const name of EDGE_NAMES) {
      const i = BTN[name];
      const d = btnDown(buttons[i]);
      down[name] = d;
      just[name] = d && !this._prev[i];
      this._prev[i] = d;
    }
    // held-only buttons: shoulders (lean) and triggers (aim / use tool).
    // L2/R2 also get an edge so semi-auto tools, melee and throwables fire once
    // per press while a held R2 drives full-auto (line rifle).
    down.L1 = btnDown(buttons[BTN.L1]);
    down.R1 = btnDown(buttons[BTN.R1]);
    const l2v = Math.max(0, btnValue(buttons[BTN.L2]));
    const r2v = Math.max(0, btnValue(buttons[BTN.R2]));
    this.l2Value = l2v;
    this.r2Value = r2v;
    const l2 = l2v > 0.5;
    const r2 = r2v > 0.5;
    down.L2 = l2;
    down.R2 = r2;
    just.L2 = l2 && !this._prev[BTN.L2];
    just.R2 = r2 && !this._prev[BTN.R2];
    this._prev[BTN.L2] = l2;
    this._prev[BTN.R2] = r2;
    down.SELECT = btnDown(buttons[BTN.SELECT]);

    const rawLX = axisAt(axes, 0), rawLY = axisAt(axes, 1), rawRX = axisAt(axes, 2), rawRY = axisAt(axes, 3);
    const active =
      Math.hypot(rawLX, rawLY) > DEAD_ZONE ||
      Math.hypot(rawRX, rawRY) > DEAD_ZONE ||
      anyHeld(EDGE_NAMES, down) ||
      down.L1 || down.R1 || down.L2 || down.R2;
    // Device-switch signal: real input only. Stick drift under 0.25, resting
    // triggers and idle buttons never claim the pad as the active device.
    const used =
      Math.hypot(rawLX, rawLY) > 0.25 || Math.hypot(rawRX, rawRY) > 0.25 ||
      l2v > 0.2 || r2v > 0.2 ||
      anyHeld(EDGE_NAMES, down) || down.L1 || down.R1;

    // The result object is reused; every consumer reads it within the frame.
    const out = this._out || (this._out = {});
    out.moveX = lx;
    out.moveZ = -lyRaw0;      // stick up (axis -1) = forward
    out.lookX = rx;
    out.lookY = -ryRaw;       // stick up = look up
    out.down = down;
    out.just = just;
    out.active = active;
    out.used = used;
    out.l2Value = l2v;
    out.r2Value = r2v;
    return out;
  }
}
