// Aiming: the sights sit on the middle of the screen, the survey rifle shows its
// telescope and nothing else does, and the telescope gets out of the way.
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');
const url = process.argv[2] || 'http://127.0.0.1:8474/';
const b = await chromium.launch({ headless: true, channel: 'chrome', args: ['--use-angle=metal', '--mute-audio'] });
let bad = 0; const errors = [];
const check = (name, ok, more = '') => { if (!ok) bad++; console.log(ok ? 'PASS' : 'FAIL', name, more); };
try {
  const p = await b.newPage({ viewport: { width: 1280, height: 720 } }); p.on('pageerror', (e) => errors.push(e.message)); await p.addInitScript(() => { navigator.getGamepads = () => []; });
  await p.route('**/src/main.js', async (r) => { const q = await r.fetch(); await r.fulfill({ response: q, body: (await q.text()) + '\nwindow.__t={engine,state,ui,items,dialogue,ai,skills};' }); });
  await p.goto(url + '?autostart=1'); await p.waitForFunction(() => window.__t && window.__rs?.state()?.position);
  await p.evaluate(() => { const t = window.__t; if (t.ui.modal) t.dialogue._close(false); t.ai.update = () => {};
    window.hold = (id) => { t.items._mouseAim = false; t.state.inventory.length = 0; t.items.addPickup({ item: id, id: 'g_' + id, pos: [0, 0, 0] }, t.state, t.ui); t.items.equipByIndex(0, t.state); };
    window.at = (id, y, z) => { const g = t.items.vms[id], c = t.engine.camera; c.updateMatrixWorld(true); const v = g.position.clone().set(0, y, z); g.localToWorld(v); v.project(c); return [v.x, v.y]; };
    window.now = () => ({ scoped: document.body.classList.contains('scoped'), seen: getComputedStyle(document.getElementById('scope') || document.body).display, gun: t.items.vms[t.state.inventory[0].id].visible, hands: t.items.arms.hands.root.visible, fov: Math.round(t.engine.camera.fov) }); });
  const now = () => p.evaluate(() => window.now()), aim = async (on, ms = 1200) => { await p.evaluate((v) => { window.__t.items._mouseAim = v; }, on); await p.waitForTimeout(ms); };
  for (const [id, pts] of [['line_rifle', [[0.083, 0.02], [0.083, -0.625]]], ['flare_mortar', [[0.112, -0.2]]]]) {
    await p.evaluate((i) => window.hold(i), id); await p.waitForTimeout(400); await aim(true);
    const off = await p.evaluate(([i, l]) => Math.max(...l.flatMap(([y, z]) => window.at(i, y, z).map(Math.abs))), [id, pts]);
    check(id + ': the sights sit on the aim point', off < 0.045, off.toFixed(3)); const s = await now(); check(id + ': no telescope', !s.scoped && s.gun && s.hands, JSON.stringify(s));
  }
  await p.evaluate(() => window.hold('survey_rifle')); await p.waitForTimeout(500); let s = await now(); check('survey rifle at the hip: gun and hands, no telescope', !s.scoped && s.gun && s.hands, JSON.stringify(s));
  await aim(true); s = await now(); check('aiming brings the telescope up, close in', s.scoped && s.seen === 'block' && !s.gun && !s.hands && s.fov <= 24, JSON.stringify(s));
  const mag = await p.evaluate(() => window.__t.state.inventory[0].ammo.mag); await p.evaluate(() => { const t = window.__t, i = t.items; i._use(i.activeTool(t.state), { gun: true, semi: true, dmg: 75, mag: 4, noise: 28, rate: 0.2, spread: 0.35, skill: 'longArms' }, t.engine, t.state, t.ui); }); await p.waitForTimeout(150);
  check('it fires through the telescope', await p.evaluate(() => window.__t.state.inventory[0].ammo.mag) === mag - 1 && (await now()).scoped);
  await p.evaluate(() => window.__t.ui.modals.showInv(window.__t.state, 0)); await p.waitForTimeout(200); s = await now(); check('the pack covers it', s.seen === 'none', JSON.stringify(s));
  await p.keyboard.press('Escape'); await p.waitForTimeout(300); await p.keyboard.press('r'); await p.waitForTimeout(300); s = await now(); check('reloading lowers it', !s.scoped && s.gun, JSON.stringify(s));
  await aim(true, 2600); check('and it comes back after', (await now()).scoped); await aim(false, 500); s = await now(); check('letting go puts the gun back in her hands', !s.scoped && s.gun && s.hands, JSON.stringify(s));
  check('no errors', !errors.length, errors.slice(0, 3).join(' | '));
} finally { await b.close(); }
process.exit(bad ? 1 : 0);
