// prompts.js — C1: the single source of truth for control prompts. One action
// table maps every action to its keyboard label and its DS4 / Xbox glyph; every
// surface (HUD, focus prompt, menu feet, modal feet, hints, controls sheet)
// formats through fmt()/promptHTML() so glyphs can never drift between screens.
// Also owns the reactive glyph layer: pressed state, trigger analog fill, hold
// rings and invalid-action shakes, synced per frame by main.js via syncGlyphs().

// ---------- glyph library: crisp inline SVGs, 24x24 viewBox ----------
// Extra 4: bold high-contrast glyphs. Face buttons keep their console shapes
// on a darker cap with a sharper bone border; bumpers, triggers and sticks
// fill the viewBox; the active D-pad arm glows warm gold over a dark hub.
const CAP = '<circle cx="12" cy="12" r="10.8" fill="#10141d" stroke="rgba(233,228,214,0.52)" stroke-width="1.3"/>';
const LBL = (t, size, fill, y, track) => '<text x="12" y="' + (y || 14.3) + '" text-anchor="middle" font-size="' + size + '" font-weight="700" fill="' + (fill || '#faf6ec') + '"' + (track ? ' letter-spacing="-0.4"' : '') + '>' + t + '</text>';
const PILL = (t) => '<rect x="1.4" y="4.2" width="21.2" height="15.6" rx="6.2" fill="#151b26" stroke="rgba(233,228,214,0.68)" stroke-width="1.4"/>' + LBL(t, 11.2, '#faf6ec', 16, true);
let _uid = 0;
const TRIG_PATH = 'M7.2 1.8h9.6c2.4 0 4.4 2 4.4 4.4v6.6c0 3.2-1.2 6-3.2 7.6c-1.6 1.4-3.4 2-6 2c-2.6 0-4.4-.6-6-2c-2-1.6-3.2-4.4-3.2-7.6V6.2c0-2.4 2-4.4 4.4-4.4Z';
// Triggers carry an analog fill rect clipped to the silhouette, --pull: 0..1.
function trigger(t) {
  // __CID__ is minted per render in glyphSVG(), so duplicate trigger glyphs
  // in the DOM never collide on a shared clipPath id.
  return '<clipPath id="__CID__"><path d="' + TRIG_PATH + '"/></clipPath>'
    + '<path d="' + TRIG_PATH + '" fill="#151b26" stroke="rgba(233,228,214,0.68)" stroke-width="1.4"/>'
    + '<g clip-path="url(#__CID__)"><rect class="glyph-fill" x="2" y="1" width="20" height="22"/></g>'
    + LBL(t, 11.2, '#faf6ec', 14.6, true);
}
const DPAD = '<path d="M8.4 1.4h7.2v7h7v7.2h-7v7h-7.2v-7h-7V8.4h7Z" fill="#141a24" stroke="rgba(233,228,214,0.45)" stroke-width="1"/>';
const PIVOT = '<circle cx="12" cy="12" r="2.1" fill="#0b0e14"/>';
const arm = (d) => DPAD + '<path d="' + d + '" fill="#ffe09a"/>' + PIVOT;
const GLYPHS = {
  cross: CAP + '<path d="M8.4 8.4 15.6 15.6M15.6 8.4 8.4 15.6" stroke="#6ea8ff" stroke-width="2.2" stroke-linecap="round" fill="none"/>',
  circle: CAP + '<circle cx="12" cy="12" r="5.4" stroke="#ff6b6b" stroke-width="2.2" fill="none"/>',
  square: CAP + '<rect x="6.8" y="6.8" width="10.4" height="10.4" rx="1" stroke="#e485c8" stroke-width="2.2" fill="none"/>',
  triangle: CAP + '<path d="M12 6.6 17.6 16.4H6.4Z" stroke="#5ce0a8" stroke-width="2.2" fill="none" stroke-linejoin="round"/>',
  a: CAP + LBL('A', 12.2, '#5cd65c', 16.4),
  b: CAP + LBL('B', 12.2, '#ff5c5c', 16.4),
  x: CAP + LBL('X', 12.2, '#5ca8ff', 16.4),
  y: CAP + LBL('Y', 12.2, '#f5c842', 16.4),
  l1: PILL('L1'), r1: PILL('R1'), lb: PILL('LB'), rb: PILL('RB'),
  l2: trigger('L2'), lt: trigger('LT'), r2: trigger('R2'), rt: trigger('RT'),
  ls: CAP + '<circle cx="12" cy="12" r="8.4" stroke="rgba(233,228,214,0.28)" stroke-width="1" fill="none"/>' + LBL('L', 13, '#faf6ec', 16.6),
  rs: CAP + '<circle cx="12" cy="12" r="8.4" stroke="rgba(233,228,214,0.28)" stroke-width="1" fill="none"/>' + LBL('R', 13, '#faf6ec', 16.6),
  l3: CAP + '<circle cx="12" cy="12" r="8.8" stroke="rgba(255,224,154,0.62)" stroke-width="1.2" fill="none"/>' + LBL('L3', 11.2, '#faf6ec', 16, true),
  r3: CAP + '<circle cx="12" cy="12" r="8.8" stroke="rgba(255,224,154,0.62)" stroke-width="1.2" fill="none"/>' + LBL('R3', 11.2, '#faf6ec', 16, true),
  'dpad-up': arm('M8.4 8.4V1.4h7.2v7Z'),
  'dpad-down': arm('M8.4 15.6h7.2v7H8.4Z'),
  'dpad-left': arm('M8.4 8.4v7.2H1.4V8.4Z'),
  'dpad-right': arm('M15.6 8.4h7v7.2h-7Z'),
  options: '<path d="M4.5 8h15M4.5 12h15M4.5 16h15" stroke="#faf6ec" stroke-width="2.2" stroke-linecap="round" fill="none"/>',
};

// Analog trigger glyphs carry a clipped fill rect driven by --pull.
const TRIGGERS = new Set(['l2', 'r2', 'lt', 'rt']);

function glyphSVG(name) {
  let inner = GLYPHS[name] || '';
  if (TRIGGERS.has(name)) inner = inner.replace(/__CID__/g, 'gclip' + (++_uid));
  return '<svg viewBox="0 0 24 24" aria-hidden="true">' + inner + '</svg>';
}

// ---------- the action table ----------
// kb: plain label rendered as a keycap. pad: glyph name per layout.
const ACTIONS = {
  move: { kb: 'WASD', pad: { ds4: 'ls', xbox: 'ls' } },
  look: { kb: 'mouse', pad: { ds4: 'rs', xbox: 'rs' } },
  interact: { kb: 'F', pad: { ds4: 'square', xbox: 'x' } },
  fire: { kb: 'LMB', pad: { ds4: 'r2', xbox: 'rt' } },
  aim: { kb: 'RMB', pad: { ds4: 'l2', xbox: 'lt' } },
  reload: { kb: 'R', pad: { ds4: 'dpad-down', xbox: 'dpad-down' } },
  hands: { kb: 'H', pad: { ds4: 'dpad-right', xbox: 'dpad-right' } },
  rider: { kb: 'V', pad: { ds4: 'r3', xbox: 'r3' } },
  cycle: { kb: 'B', pad: { ds4: 'dpad-up', xbox: 'dpad-up' } },
  ledger: { kb: 'K', pad: { ds4: 'triangle', xbox: 'y' } },
  implants: { kb: 'I', pad: { ds4: 'triangle', xbox: 'y' } },
  inspect: { kb: 'R', pad: { ds4: 'l3', xbox: 'l3' } },
  inventory: { kb: 'Tab', pad: { ds4: 'triangle', xbox: 'y' } },
  pause: { kb: 'Esc', pad: { ds4: 'options', xbox: 'options' } },
  confirm: { kb: 'Enter', pad: { ds4: 'cross', xbox: 'a' } },
  back: { kb: 'Esc', pad: { ds4: 'circle', xbox: 'b' } },
  crouch: { kb: 'Ctrl', pad: { ds4: 'circle', xbox: 'b' } },
  jump: { kb: 'Space', pad: { ds4: 'cross', xbox: 'a' } },
  sprint: { kb: 'Shift', pad: { ds4: 'l3', xbox: 'l3' } },
  lean: { kb: 'Q / E', pad: { ds4: 'l1', xbox: 'lb' } },
  l1: { kb: 'Q', pad: { ds4: 'l1', xbox: 'lb' } },
  r1: { kb: 'E', pad: { ds4: 'r1', xbox: 'rb' } },
  drop: { kb: 'X', pad: { ds4: 'square', xbox: 'x' } },
  bypass: { kb: 'B', pad: { ds4: 'square', xbox: 'x' } },
  saveLoad: { kb: 'F5 / F9', pad: {} },
  telemetry: { kb: 'F3', pad: {} },
  noclip: { kb: 'F4', pad: {} },
};

// Multi-glyph tokens used inside templates.
const COMPOSITE = {
  updown: { kb: '↑/↓', pad: ['dpad-up', 'dpad-down'] },
  leftright: { kb: '←/→', pad: ['dpad-left', 'dpad-right'] },
  grid: { kb: 'Arrows', pad: ['dpad-left', 'dpad-right', 'dpad-up', 'dpad-down'] },
  tools: { kb: '1-9', pad: ['dpad-left', 'dpad-right'] },
  navUD: { kb: '↑/↓ or W/S', pad: ['dpad-up', 'dpad-down'] },
};

function keyGlyph(name, pop) {
  return '<span class="rs-key' + (pop ? ' pop' : '') + '" data-glyph="' + name + '">' + glyphSVG(name) + '</span>';
}

export function txtKey(label, pop) {
  return '<span class="rs-key rs-txt' + (pop ? ' pop' : '') + '">' + label + '</span>';
}

// The single action -> prompt function. device: 'pad' | 'kb'; pop adds the
// pop-in class for surfaces that appear and disappear (focus prompt, HUD).
export function promptHTML(action, device, xbox, pop) {
  const a = ACTIONS[action];
  if (!a) return '';
  if (device === 'pad') {
    const name = a.pad[xbox ? 'xbox' : 'ds4'];
    return name ? keyGlyph(name, pop) : '';
  }
  return txtKey(a.kb, pop);
}

// Glyph name for an action under the current layout (used by shake()).
export function glyphFor(action, xbox) {
  const a = ACTIONS[action];
  return a ? a.pad[xbox ? 'xbox' : 'ds4'] : null;
}

// Format a template: {action} tokens become keycaps or glyphs, composites
// expand to adjacent pairs. Plain text passes through untouched.
export function fmt(tpl, device, xbox) {
  return String(tpl).replace(/\{([a-zA-Z0-9]+)\}/g, (m, tok) => {
    const comp = COMPOSITE[tok];
    if (comp) {
      if (device !== 'pad') return txtKey(comp.kb);
      return comp.pad.map((g) => keyGlyph(g)).join('');
    }
    return promptHTML(tok, device, xbox);
  });
}

// Controls-sheet rows: rendered through fmt() so one device never shows the
// other's keys — pad rows get glyphs, kb rows get keycaps.
export const CONTROLS = {
  kb: [
    ['Move', '{move}'], ['Look', '{look}'], ['Run', '{sprint}'], ['Crouch', '{crouch}'],
    ['Jump', '{jump}'], ['Lean', '{l1} / {r1}'], ['Interact', '{interact}'], ['Fire / throw', '{fire}'],
    ['Aim', '{aim}'], ['Reload', '{reload}'], ['Tools', '{tools}'], ['Ledger', '{inventory}'],
    ['Put weapon away', '{hands}'], ['Skills tab', '{ledger}'], ['Implants tab', '{implants}'], ['Change implant view', '{inspect}'],
    ['Implant on / off', '{rider}'], ['Next implant', '{cycle}'], ['Save / load', '{saveLoad}'],
    ['Pause', '{pause}'], ['Telemetry', '{telemetry}'], ['Noclip', '{noclip}'],
  ],
  pad: [
    ['Move / look', '{move} / {look}'], ['Jump', '{jump}'], ['Crouch', '{crouch}'], ['Interact', '{interact}'],
    ['Fire', '{fire}'], ['Aim', '{aim}'], ['Reload', '{reload}'], ['Tools / empty hands', '{tools}'],
    ['Sprint', '{sprint}'], ['Lean', '{l1} / {r1}'],
    ['Implant on / off', '{rider}'], ['Next implant', '{cycle}'], ['Ledger', '{inventory}'], ['Ledger tabs', '{l1} / {r1}'],
    ['Change implant view', '{inspect}'],
    ['Pause', '{pause}'],
  ],
};

// Resolve device + layout from the live engine, for systems that only hold engine.
export function fmtFor(engine, tpl) {
  return fmt(tpl, engine && engine.lastInputDevice === 'pad' ? 'pad' : 'kb', !!(engine && engine.gamepad && engine.gamepad.isXbox));
}

// ---------- reactive layer ----------
// Engine button name -> [ds4 glyph, xbox glyph], for pressed-state syncing.
const BTN_GLYPH = {
  CROSS: ['cross', 'a'], CIRCLE: ['circle', 'b'], SQUARE: ['square', 'x'],
  TRIANGLE: ['triangle', 'y'], L1: ['l1', 'lb'], R1: ['r1', 'rb'],
  L2: ['l2', 'lt'], R2: ['r2', 'rt'], L3: ['l3', 'l3'], R3: ['r3', 'r3'],
  UP: ['dpad-up', 'dpad-up'], DOWN: ['dpad-down', 'dpad-down'],
  LEFT: ['dpad-left', 'dpad-left'], RIGHT: ['dpad-right', 'dpad-right'],
  OPTIONS: ['options', 'options'],
};

let _holdFire = 0;
let _holdAim = 0;
// G2: glyph sync reuses its scratch objects; the four trigger keys are zeroed
// every frame so a device switch cannot leave a stale hold behind. The glyph
// node list is cached and only re-queried when the DOM gains or loses spans.
const _pressedScratch = new Set();
const _holdsScratch = { r2: 0, l2: 0, rt: 0, lt: 0 };
const _fillsScratch = { r2: 0, l2: 0, rt: 0, lt: 0 };
let _glyphNodes = null;
let _glyphObs = null;

// Called once per frame from main.js: marks pressed glyphs, fills analog
// triggers and grows hold rings on sustained R2 / L2 presses.
export function syncGlyphs(engine, dt) {
  const pad = engine._pad;
  const xbox = !!(engine.gamepad && engine.gamepad.isXbox);
  const pressed = _pressedScratch;
  pressed.clear();
  const holds = _holdsScratch;
  const fills = _fillsScratch;
  holds.r2 = 0; holds.l2 = 0; holds.rt = 0; holds.lt = 0;
  fills.r2 = 0; fills.l2 = 0; fills.rt = 0; fills.lt = 0;
  if (pad) {
    for (const k in BTN_GLYPH) if (pad.down[k]) pressed.add(BTN_GLYPH[k][xbox ? 1 : 0]);
    if (Math.abs(pad.moveX || 0) > 0.15 || Math.abs(pad.moveZ || 0) > 0.15) pressed.add('ls');
    if (Math.abs(pad.lookX || 0) > 0.15 || Math.abs(pad.lookY || 0) > 0.15) pressed.add('rs');
    _holdFire = pad.down.R2 ? _holdFire + dt : 0;
    _holdAim = pad.down.L2 ? _holdAim + dt : 0;
    holds[xbox ? 'rt' : 'r2'] = Math.min(1, _holdFire / 0.9);
    holds[xbox ? 'lt' : 'l2'] = Math.min(1, _holdAim / 0.9);
    fills[xbox ? 'lt' : 'l2'] = pad.l2Value || 0;
    fills[xbox ? 'rt' : 'r2'] = pad.r2Value || 0;
  } else {
    _holdFire = 0;
    _holdAim = 0;
  }
  if (!_glyphObs && typeof MutationObserver !== 'undefined' && document.body) {
    _glyphObs = new MutationObserver((muts) => {
      for (const m of muts) {
        for (const list of [m.addedNodes, m.removedNodes]) {
          for (let i = 0; i < list.length; i++) {
            const n = list[i];
            if (n.nodeType === 1 && (n.hasAttribute('data-glyph') || n.querySelector('[data-glyph]'))) { _glyphNodes = null; return; }
          }
        }
      }
    });
    _glyphObs.observe(document.body, { childList: true, subtree: true });
  }
  if (!_glyphNodes) _glyphNodes = document.querySelectorAll('[data-glyph]');
  const els = _glyphNodes;
  for (let i = 0; i < els.length; i++) {
    const el = els[i];
    const name = el.getAttribute('data-glyph');
    const down = pressed.has(name);
    if (el._pressed !== down) { el.classList.toggle('pressed', down); el._pressed = down; }
    const h = holds[name] || 0;
    const onHold = h > 0.03;
    if (el._hold !== onHold) { el.classList.toggle('hold', onHold); el._hold = onHold; }
    if (onHold) el.style.setProperty('--hold', h.toFixed(2));
    if (TRIGGERS.has(name)) {
      const f = (fills[name] || 0).toFixed(2);
      if (el._fill !== f) { el.style.setProperty('--pull', f); el.dataset.pull = f; el._fill = f; }
    }
  }
}

// Invalid-action shake: rattles the glyph for an action that just failed.
// Keyboard mode has no glyphs, so it is a no-op there by design.
export function shake(action, engine) {
  if (!engine || engine.lastInputDevice !== 'pad') return;
  const name = glyphFor(action, !!(engine.gamepad && engine.gamepad.isXbox));
  if (!name) return;
  const els = document.querySelectorAll('[data-glyph="' + name + '"]');
  for (let i = 0; i < els.length; i++) {
    const el = els[i];
    el.classList.remove('shake');
    void el.offsetWidth; // reflow so repeated failures re-trigger the animation
    el.classList.add('shake');
    clearTimeout(el._shakeT);
    el._shakeT = setTimeout(() => el.classList.remove('shake'), 360);
  }
}
