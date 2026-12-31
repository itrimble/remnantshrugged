// Without their model files, guards and people must still appear as the simple built-in figures.
import { createRequire } from 'node:module';
const { chromium } = createRequire('/Users/ian/projects/remnant-shrugged/package.json')('playwright');
const url = process.argv[2] || 'http://127.0.0.1:8474/';
const b = await chromium.launch({ headless: true, channel: 'chrome', args: ['--use-angle=metal'] });
let bad = 0;
try {
  // nothing missing: real people. No people files: sculpted guards. Nothing at all: box figures.
  for (const missing of ['nothing', 'people', 'everything']) {
    const p = await b.newPage(); await p.addInitScript(() => { navigator.getGamepads = () => []; }); const errors = [];
    p.on('pageerror', (e) => errors.push(e.message));
    if (missing === 'everything') await p.route('**/guard.glb', (r) => r.abort());
    if (missing !== 'nothing') await p.route('**/models/people/**', (r) => r.abort());
    await p.route('**/src/main.js', async (r) => { const q = await r.fetch(); await r.fulfill({ response: q, body: (await q.text()) + '\nwindow.__t={ai};' }); });
    await p.goto(url + '?autostart=1');
    await p.waitForFunction(() => window.__t && window.__rs?.state()?.position);
    const g = await p.evaluate(() => { const n = window.__t.ai.npcs.find((x) => x.id === 'g_road'); let m = 0; n.mesh.traverse((o) => { if (o.isMesh) m++; }); const mara = window.__t.ai.npcs.find((x) => x.id === 'npc_mara'); let k = 0; mara.mesh.traverse((o) => { if (o.isMesh) k++; }); return { rifle: !!n.rig.gun, guardPerson: !!n.rig.person, meshes: m, person: !!mara.rig.person, boxes: window.__t.ai.npcs.filter((x) => !x.rig.person).length, maraMeshes: k }; });
    const real = missing === 'nothing';
    const ok = !errors.length && g.rifle === (missing !== 'everything') && g.person === real && g.guardPerson === real
      && g.boxes === (real ? 0 : 70) && g.meshes > (real ? 3 : 15) && g.maraMeshes > (real ? 2 : 15);
    if (!ok) bad++;
    console.log(ok ? 'PASS' : 'FAIL', 'missing: ' + missing, JSON.stringify(g), errors.join('; '));
    await p.close();
  }
} finally { await b.close(); }
process.exit(bad ? 1 : 0);
