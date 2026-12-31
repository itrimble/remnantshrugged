// The ledger line at the lower left: small when nothing is happening, and it
// speaks up for breath, being seen, low health, an empty gun and a new device.
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');
const url = process.argv[2] || 'http://127.0.0.1:8474/';
const b = await chromium.launch({ headless: true, channel: 'chrome', args: ['--use-angle=metal', '--mute-audio'] });
let bad = 0; const errors = [];
const check = (name, ok, more = '') => { if (!ok) bad++; console.log(ok ? 'PASS' : 'FAIL', name, more); };
try {
  const p = await b.newPage({ viewport: { width: 1280, height: 720 } }); p.on('pageerror', (e) => errors.push(e.message));
  p.on('response', (r) => { if (r.status() >= 400) errors.push(r.url()); }); await p.addInitScript(() => { navigator.getGamepads = () => []; });
  await p.route('**/src/main.js', async (r) => { const q = await r.fetch(); await r.fulfill({ response: q, body: (await q.text()) + '\nwindow.__t={engine,state,ui,items,dialogue,skills,ai};' }); });
  await p.goto(url + '?autostart=1'); await p.waitForFunction(() => window.__t && window.__rs?.state()?.position);
  await p.evaluate(() => { const t = window.__t; if (t.ui.modal) t.dialogue._close(false); t.ai.getPlayerExposure = () => 'hidden'; t.ai.update = () => { t.ai.maxAwareness = 0; }; t.skills.breath = 100; t.state.flags.awake = { surefoot: true };
    window.see = () => { const v = (s) => { const e = document.querySelector('#hud ' + s); return !!e && e.checkVisibility({ visibilityProperty: true, opacityProperty: true }) && e.getBoundingClientRect().height > 1; }, x = (s) => document.querySelector('#hud ' + s)?.textContent;
      const r = document.getElementById('hud').getBoundingClientRect(); return { keys: v('.hud-prompts'), area: v('.hud-area'), brth: v('.hg.brth'), eye: v('.hg.eye'), hint: x('.hud-hint'), vit: x('.hg.vit b'), low: !!document.querySelector('#hud .hg.vit.low'), eyeT: x('.hg.eye b'), tool: x('.hud-tool'), pic: document.querySelector('#hud .hud-tool img')?.naturalWidth > 0, rider: x('.hud-rider'), h: Math.round(r.height), w: Math.round(r.width) }; }; });
  const see = async (ms = 250) => { await p.waitForTimeout(ms); return p.evaluate(() => window.see()); };
  let s = await see(700); check('new: keys, place and the implant lesson show', s.keys && s.area && /eight implants/.test(s.hint) && /Empty hands/.test(s.tool), JSON.stringify(s));
  await p.evaluate(() => { const h = window.__t.ui.hud; h._keys = h._areaT = h._newsT = h._lesson = 0; });
  s = await see(1500); check('settled: under a sixth of the screen high, two readings and no words about keys', !s.keys && !s.area && !s.brth && !s.eye && !s.hint && s.h < 120, JSON.stringify(s));
  await p.evaluate(() => { const t = window.__t; t.items.addPickup({ item: 'rivet_pistol', id: 'x', pos: [0, 0, 0] }, t.state, t.ui); t.items.equipByIndex(0, t.state); });
  s = await see(600); check('the tool in hand is a picture with its rounds', s.pic && /^\d+ \/ \d+$/.test(s.tool), s.tool);
  await p.evaluate(() => { window.__t.state.inventory[0].ammo.mag = 0; }); check('an empty gun turns red', await p.waitForFunction(() => document.querySelector('#hud .hud-tool b.dry')).then(() => true, () => false));
  await p.evaluate(() => { const t = window.__t; t.state.health = 22; t.engine.crouchActive = true; t.engine._crouchHeld = true; Object.defineProperty(t.engine, 'crouchActive', { get: () => true, set() {}, configurable: true }); });
  s = await see(); check('low health turns red, and crouching brings up the eye', s.low && s.eye && s.eyeT === 'Hidden', JSON.stringify(s));
  await p.evaluate(() => { window.__t.ai.update = () => { window.__t.ai.maxAwareness = 0.5; }; }); s = await see(); check('someone looking: noticed', s.eyeT === 'Noticed', s.eyeT);
  await p.evaluate(() => { window.__t.ai.getPlayerExposure = () => 'alert'; }); s = await see(); check('someone sure: seen', s.eyeT === 'Seen', s.eyeT);
  await p.evaluate(() => { const o = window.__t.ui.opts; o.getBreath = () => 60; }); s = await see(); check('breath shows while it drains', s.brth, JSON.stringify(s));
  await p.evaluate(() => { const st = window.__t.state; st.flags.awake = { surefoot: true, hush: true }; st.flags.primedRider = 'hush'; }); s = await see(); check('the chosen implant is named', s.rider === 'Hush off', s.rider);
  await p.evaluate(() => { window.__t.state.riders.hush = true; }); s = await see(); check('and lights when it is on', s.rider === 'Hush on' && await p.evaluate(() => document.querySelector('#hud .hud-rider').classList.contains('on')), s.rider);
  s = await see(); check('everything at once still fits on its line', s.w <= 700 && s.h < 130, s.w + ' x ' + s.h);
  await p.evaluate(() => { window.__t.engine.lastInputDevice = 'pad'; }); s = await see(500); check('picking up a controller brings the hints back', s.keys, JSON.stringify(s));
  await p.evaluate(() => { Object.defineProperty(window.__t.state, 'objective', { get: () => 'Something new to do', set() {}, configurable: true }); }); check('a new objective is marked', await p.waitForFunction(() => /new to do/.test(document.querySelector('#hud .hud-obj.news')?.textContent || ''), null, { timeout: 3000 }).then(() => true, () => false));
  check('no errors', !errors.length, errors.slice(0, 3).join(' | '));
} finally { await b.close(); }
process.exit(bad ? 1 : 0);
