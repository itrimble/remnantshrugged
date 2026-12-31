// Shared by the Low Water pack and the later campaign's field kit. The model
// and its WebGL context are acquired on first inspection, never during boot.
import { viewStyle } from './view_style.js';
import { ports, effects } from './ports.js';

const views = ['Portrait', 'Body', 'Scan', 'Cuff'];
let pending;
function element(tag, style, text) {
  const node = document.createElement(tag);
  node.className = style;
  if (text) node.textContent = text;
  return node;
}

export function inspection({ files, channels, selected, choose, expression = 'writing', pose = {} }) {
  if (!document.getElementById('adjuster-style')) {
    const style = document.createElement('style');
    style.id = 'adjuster-style';
    style.textContent = viewStyle;
    document.head.append(style);
  }
  const card = element('section', 'adjuster');
  card.setAttribute('aria-label', 'I. Varga · licence 4471');
  const lens = element('div', 'aj-lens'), tools = element('div', 'aj-tools');
  const plate = element('div', 'aj-plate'), caption = element('span', 'aj-caption');
  const poster = element('img', 'aj-poster');
  poster.src = files ? files['portrait.webp'] : './models/adjuster/portrait.webp';
  poster.alt = 'I. Varga, loss adjuster, wearing the Calder reader on his forearm.';
  const print = element('img', 'aj-print');
  print.alt = 'I. Varga with his claim form and forearm reader.';
  print.draggable = false;
  print.onload = () => { card.dataset.expression = expression; };
  const filename = expression + '.webp';
  if (!files || files[filename]) print.src = files ? files[filename] : './models/adjuster/' + filename;
  const marker = element('i', 'aj-reticle');
  const help = element('span', 'aj-help', 'Drag to turn');
  const stamp = element('div', 'aj-stamp');
  stamp.append(element('b', '', 'I. Varga'), element('span', '', 'Loss adjuster'));
  const number = element('div', 'aj-number');
  number.append(element('span', '', 'Licence'), element('b', '', '4471'));
  plate.append(stamp, number);
  lens.append(element('div', 'aj-dial'), poster, print, marker, caption, help);
  card.append(lens, plate, tools);

  const buttons = views.map((name, i) => {
    const b = element('button', 'aj-mode', name);
    b.type = 'button';
    b.addEventListener('click', () => mode(i));
    tools.appendChild(b);
    return b;
  });
  const reset = element('button', 'aj-mode aj-reset', '↺');
  reset.type = 'button';
  reset.title = 'Face forward';
  reset.setAttribute('aria-label', reset.title);
  reset.addEventListener('click', () => turn(0, true));
  tools.append(reset);
  pose.turn ??= 0;
  pose.mode ??= 0;
  let dirty = true, focus = selected, live, points;
  // A front-facing licence photograph and a turnable live inspection.
  // Opening the reader must never activate the selected circuit.
  function face() {
    const flat = pose.mode === 0 && !pose.turn;
    card.classList.toggle('is-file', flat);
    help.textContent = flat ? 'Drag for 3D' : 'Drag to turn';
  }
  function mode(i) {
    pose.mode = i;
    pose.turn = 0;
    card.dataset.view = views[i].toLowerCase();
    face();
    buttons.forEach((b, n) => b.setAttribute('aria-pressed', String(i === n)));
    select(focus);
  }
  function select(index) {
    focus = index;
    card.dataset.channel = String(index + 1);
    caption.textContent = pose.mode === 2 ? effects[ports[index]] : 'Port 0' + (index + 1);
    live?.actor.cuff.set(channels, index);
    dirty = true;
  }
  function turn(delta, reset = false) {
    const n = reset ? 0 : pose.turn + delta;
    pose.turn = pose.mode === 3 ? Math.min(.85, Math.max(-.85, n)) : n;
    face();
    dirty = true;
  }
  const saved = pose.turn;
  mode(pose.mode);
  pose.turn = saved;
  face();
  let drag;
  lens.addEventListener('pointerdown', event => {
    if (!event.isPrimary || event.button !== 0 || !live) return;
    drag = { x: event.clientX, start: event.clientX };
    lens.setPointerCapture(event.pointerId);
  });
  lens.addEventListener('pointermove', event => {
    if (!drag || !event.isPrimary) return;
    turn((event.clientX - drag.x) * 5 / lens.clientWidth);
    drag.x = event.clientX;
  });
  lens.addEventListener('lostpointercapture', () => { drag = null; });
  lens.addEventListener('pointerup', event => {
    if (!drag || !event.isPrimary) return;
    const tap = Math.abs(event.clientX - drag.start) < 5;
    drag = null;
    if (tap && card.classList.contains('is-file') && card.dataset.expression) {
      const rect = lens.getBoundingClientRect();
      const x = (event.clientX - rect.left) / rect.width, y = (event.clientY - rect.top) / rect.height;
      if (x > .44 && x < .75 && y > .7 && y < .91) mode(3);
      return;
    }
    if (!tap || !points) return;
    const rect = lens.getBoundingClientRect();
    const x = event.clientX - rect.left, y = event.clientY - rect.top;
    const nearest = points.map(([a, b]) => Math.hypot(x - a * rect.width, y - b * rect.height));
    if (Math.min(...nearest) < Math.max(16, .039 * rect.width)) {
      const i = nearest.indexOf(Math.min(...nearest));
      choose(i);
      if (pose.mode !== 3) mode(3);
    }
  });
  function start(stage) {
    if (!card.isConnected) return;
    live = stage;
    select(focus);
    const canvas = live.renderer.domElement;
    canvas.setAttribute('aria-label', 'Varga · drag horizontally to rotate');
    canvas.setAttribute('role', 'img');
    lens.insertBefore(canvas, marker);
    const reduced = matchMedia('(prefers-reduced-motion: reduce)');
    let last = -Infinity, width = 0, height = 0;
    const size = new ResizeObserver(([entry]) => {
      const rect = entry.contentRect;
      const factor = Math.min(2, Math.max(1.5, devicePixelRatio), 1500 / Math.max(rect.width, rect.height, 1));
      width = Math.round(rect.width * factor);
      height = Math.round(rect.height * factor);
      dirty = true;
    });
    size.observe(lens);
    function paint(now) {
      if (!card.isConnected || canvas.parentNode !== lens) { size.disconnect(); return; }
      const picture = card.classList.contains('is-file') && card.dataset.expression;
      const animate = !picture && !reduced.matches && pose.mode < 2 && now - last >= 40;
      if (width && height && (dirty || animate)) {
        last = now;
        dirty = false;
        const elapsed = reduced.matches ? 0 : now / 1000;
        points = live.frame(width, height, card.dataset.view, pose.turn, elapsed, focus);
        const aim = points?.[focus];
        marker.hidden = !aim || (pose.mode === 0 && Math.cos(pose.turn) < .35);
        if (aim) {
          marker.style.left = aim[0] * 100 + '%';
          marker.style.top = aim[1] * 100 + '%';
        }
        card.classList.add('is-live');
      }
      requestAnimationFrame(paint);
    }
    requestAnimationFrame(paint);
  }
  pending ??= import('./studio.js').then(module => module.studio(files));
  pending.then(start).catch(error => {
    pending = null;
    console.warn('Showing the still portrait of Varga', error);
    card.classList.add('is-still');
    tools.hidden = true;
  });
  return { card, select, cycle: () => mode((pose.mode + 1) % views.length), turn };
}
