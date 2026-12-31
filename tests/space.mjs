// People who run from a shot must not end up standing inside each other, and
// wading must not cost breath: only smoke, or having your head under, does.
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');
const url = process.argv[2] || 'http://127.0.0.1:8474/';
const b = await chromium.launch({ headless: true, channel: 'chrome', args: ['--use-angle=metal', '--mute-audio'] });
let bad = 0; const errors = [];
const check = (name, ok, more = '') => { if (!ok) bad++; console.log(ok ? 'PASS' : 'FAIL', name, more); };
try {
  const p = await b.newPage(); await p.addInitScript(() => { navigator.getGamepads = () => []; });
  p.on('pageerror', (e) => errors.push(e.message));
  await p.route('**/src/main.js', async (r) => { const q = await r.fetch(); await r.fulfill({ response: q, body: (await q.text()) + '\nwindow.__t={engine,ai,state,ui,skills,world,dialogue,fx};' }); });
  await p.goto(url + '?autostart=1'); await p.waitForFunction(() => window.__t && window.__rs?.state()?.position);
  await p.evaluate(() => {
    const t = window.__t; t.engine.invulnerable = true; if (t.ui.modal) t.dialogue._close(false);
    // the closest two people who are up, in this place
    window.closest = (area) => {
      const up = t.ai.npcs.filter((n) => n.area === area && !n.gone && n.state !== 'dead' && n.state !== 'unconscious');
      let d = 99, who = ''; for (let i = 0; i < up.length; i++) for (let j = 0; j < i; j++) { const k = Math.hypot(up[i].pos.x - up[j].pos.x, up[i].pos.z - up[j].pos.z); if (k < d) { d = k; who = up[i].id + ' ' + up[j].id; } }
      return { d: Math.round(d * 100) / 100, who };
    };
    window.start = t.ai.npcs.map((n) => ({ n, x: n.pos.x, y: n.pos.y, z: n.pos.z, state: n.state, hide: n.hide }));
    window.reset = () => { for (const s of window.start) { s.n.pos.set(s.x, s.y, s.z); s.n.state = s.state; s.n.hide = s.hide; s.n.fleeT = 0; } };
    window.panic = (area, x, z, secs) => {
      window.reset(); const e = t.engine, was = [e.areaId, e.position.clone(), t.ai._area];
      e.areaId = area; e.position.set(x, 3.25, z);
      for (const n of t.ai.npcs) if (n.area === area && !n.gone && !n.armed) { n.state = 'flee'; n.hide = true; n.fleeT = 5 + (n.id.length % 5) / 2; }
      for (let i = 0; i < secs * 60; i++) t.ai.update(1 / 60, e, t.state, t.ui);
      e.areaId = was[0]; e.position.copy(was[1]); t.ai._area = was[2];
      return window.closest(area);
    };
  });
  for (const area of ['mudflat', 'causeway', 'pump', 'camp', 'gate']) { const c = await p.evaluate((a) => window.closest(a), area); check(area + ': nobody starts too close', c.d > 0.8, JSON.stringify(c)); }
  for (const [area, spots] of Object.entries({ mudflat: [[-4, 4], [4, 8]], causeway: [[8, -52], [14, -56]], pump: [[62, -41], [46, -51], [80, -58], [68, -60]], camp: [[110, -44], [125, -45]] })) {
    for (const [x, z] of spots) { const c = await p.evaluate(([a, x, z]) => window.panic(a, x, z, 9), [area, x, z]); check(`${area}: apart after running from ${x},${z}`, c.d >= 0.6, JSON.stringify(c)); }
  }
  // two people already stacked, as in a game saved before this was fixed
  const s = await p.evaluate(() => { window.reset(); const t = window.__t, v = t.ai.npcs.filter((n) => n.area === 'pump' && n.faction === 'neutral').slice(0, 2); for (const n of v) { n.pos.set(84.9, 3.2, -39.1); n.state = 'cower'; n.hide = true; }
    const e = t.engine, a = e.areaId; e.areaId = 'pump'; for (let i = 0; i < 180; i++) t.ai.update(1 / 60, e, t.state, t.ui); e.areaId = a; return window.closest('pump'); });
  check('stacked people step apart', s.d >= 0.6, JSON.stringify(s));

  const breathe = (where, crouch, smoke) => p.evaluate(async ([where, crouch, smoke]) => {
    const t = window.__t, e = t.engine; window.reset(); t.state.flags.pumpPowerOff = true; t.skills.breath = 100;
    e.areaId = t.state.area = where[3]; e.position.set(...where.slice(0, 3)); e.velocity.set(0, 0, 0);
    if (smoke) t.fx.spawnSmoke(e.position.clone());
    let low = 100;
    if (crouch) e.keys.add('ControlLeft');
    const end = performance.now() + 2500; while (performance.now() < end) { await new Promise((r) => requestAnimationFrame(r)); low = Math.min(low, t.skills.breath); }
    e.keys.delete('ControlLeft');
    return { low: Math.round(low), wading: t.world.isWading(e.position), y: Math.round(e.position.y * 100) / 100, eye: Math.round(e.camera.position.y * 100) / 100 };
  }, [where, crouch, smoke]);
  let r = await breathe([64, 1.05, -51, 'pump'], false); check('standing in the channel costs no breath', r.wading && r.low === 100, JSON.stringify(r));
  r = await breathe([64, 1.05, -51, 'pump'], true); check('crouching in the channel costs no breath', r.wading && r.low === 100, JSON.stringify(r));
  r = await breathe([82, 1.05, -56.4, 'pump'], true); check('nor does the low passage', r.wading && r.low === 100, JSON.stringify(r));
  r = await breathe([46, 3.25, -40, 'pump'], false, true); check('smoke still does', r.low < 95, JSON.stringify(r));
  check('no errors', !errors.length, errors.slice(0, 2).join(' | '));
} finally { await b.close(); }
process.exit(bad ? 1 : 0);
