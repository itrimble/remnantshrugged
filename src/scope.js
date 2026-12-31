// scope.js: what the survey rifle's telescope shows. A round field with the rest
// dark, fine cross hairs and a surveyor's scale. The gun is out of sight while
// it is up. A plain page layer, so it costs the renderer nothing.
let el = null, shown = false;
function build() {
  const ticks = [];
  for (let i = -8; i <= 8; i++) if (i) { const p = 500 + i * 44, l = i % 4 ? 9 : 20; ticks.push(`M${p} ${500 - l}V${500 + l}M${500 - l} ${p}H${500 + l}`); }
  const st = document.createElement('style');
  st.textContent = `#scope { position: fixed; inset: 0; z-index: 14; pointer-events: none; display: none;
    background: radial-gradient(circle at 50% 50%, transparent 0 39vmin, rgba(3, 5, 8, 0.55) 42vmin, #020304 44.5vmin); }
  #scope svg { position: absolute; left: 50%; top: 50%; width: 88vmin; height: 88vmin; transform: translate(-50%, -50%); filter: drop-shadow(0 0 1px rgba(190, 215, 235, 0.75)); }
  body.scoped #hud :is(.hud-area, .hud-obj, .hud-hint, .hud-prompts) { visibility: hidden; }
  body.scoped #scope { display: block; } body.scoped #reticle, body:has(.menu.on, .modal.on) #scope { display: none; }`;
  document.head.appendChild(st);
  el = document.createElement('div'); el.id = 'scope'; el.setAttribute('aria-hidden', 'true');
  el.innerHTML = '<svg viewBox="0 0 1000 1000" fill="none" stroke="#06080b" stroke-linecap="square">'
    + '<path stroke-width="7" d="M20 500H140M860 500H980M500 860V980"/><path stroke-width="1.6" d="M140 500H482M518 500H860M500 40V482M500 518V860"/>'
    + '<path stroke-width="1.6" d="' + ticks.join('') + '"/><circle cx="500" cy="500" r="3" fill="#ff5a4a" stroke="none"/>'
    + '<circle cx="500" cy="500" r="488" stroke="#0a0d11" stroke-width="16"/><circle cx="500" cy="500" r="478" stroke="rgba(160,200,232,0.22)" stroke-width="2"/></svg>';
  document.body.appendChild(el);
}
export function showScope(on) {
  if (on === shown) return on;
  if (!el) build();
  shown = on; document.body.classList.toggle('scoped', on); return on;
}
