// The light shafts belong to their own setting: corner shading must not switch
// them off, and the conversation blur must come and go with the conversation.
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');
const url = process.argv[2] || 'http://127.0.0.1:8474/';
const b = await chromium.launch({ headless: true, channel: 'chrome', args: ['--use-angle=metal'] });
let bad = 0; const errors = [];
const check = (name, ok, more = '') => { if (!ok) bad++; console.log(ok ? 'PASS' : 'FAIL', name, more); };
try {
  const p = await b.newPage(); await p.addInitScript(() => { navigator.getGamepads = () => []; });
  p.on('pageerror', (e) => errors.push(e.message)); p.on('console', (m) => { if (/GL_|WebGL:|Shader Error/.test(m.text())) errors.push(m.text().slice(0, 300)); });
  await p.route('**/src/main.js', async (r) => { const q = await r.fetch(); await r.fulfill({ response: q, body: (await q.text()) + '\nwindow.__t={engine,ai,state,dialogue};' }); });
  await p.goto(url + '?autostart=1'); await p.waitForFunction(() => window.__t && window.__rs?.state()?.position);
  const passes = (g) => p.evaluate(async (g) => { window.__rs.graphics(g); await new Promise((r) => setTimeout(r, 900)); const P = window.__t.engine.post; return { shafts: P.shafts.enabled, depth: P.gtao.enabled, ao: P.gtao.aoEnabled, focus: P.focusPass.enabled, mirror: P.mirror.waters[0].on.value }; }, g);
  let s = await passes({ preset: 'high' }); check('high: shafts and mirror on, no blur while walking', s.shafts && s.ao && s.mirror === 1 && !s.focus, JSON.stringify(s));
  s = await passes({ ao: false }); check('corner shading off keeps the shafts', s.shafts && s.depth && !s.ao, JSON.stringify(s));
  s = await passes({ preset: 'low' }); check('low: none of it runs', !s.shafts && !s.depth && s.mirror === 0, JSON.stringify(s));
  await p.evaluate(() => { window.__rs.graphics({ preset: 'high' }); const t = window.__t, n = t.ai.npcs.find((x) => x.id === 'npc_mara'); t.engine.position.set(n.pos.x + Math.sin(n.yaw) * 2, n.pos.y + 0.05, n.pos.z + Math.cos(n.yaw) * 2); t.dialogue.show(n, t.state, t.dialogue.ui); });
  s = await passes({}); check('talking: background blurred', s.focus, JSON.stringify(s));
  await p.evaluate(() => window.__t.dialogue.stage.end()); s = await passes({}); check('talk over: blur gone', !s.focus, JSON.stringify(s));
  for (const m of ['low', 'ultra', 'high']) await passes({ textureMemory: m });   // surfaces redrawn at other sizes
  check('no drawing errors', !errors.length, errors.slice(0, 3).join(' | '));
} finally { await b.close(); }
process.exit(bad ? 1 : 0);
