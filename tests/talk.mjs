// Conversations: the speaker's face is in clear view, nobody stands in front of it,
// everything goes back afterwards, and people with a part to play stay at their post.
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');
const url = process.argv[2] || 'http://127.0.0.1:8474/';
const b = await chromium.launch({ headless: true, channel: 'chrome', args: ['--use-angle=metal', '--mute-audio'] });
let bad = 0; const errors = [], ok = (n, v, d = '') => { if (!v) bad++; console.log(v ? 'PASS' : 'FAIL', n, typeof d === 'string' ? d : JSON.stringify(d)); };
try {
  const p = await b.newPage({ viewport: { width: 1280, height: 720 } }); p.on('pageerror', (e) => errors.push(e.message)); await p.addInitScript(() => { navigator.getGamepads = () => []; });
  await p.route('**/src/main.js', async (r) => { const q = await r.fetch(); await r.fulfill({ response: q, body: (await q.text()) + '\nwindow.__t={engine,ai,state,dialogue,ui,items,teleport};' }); });
  await p.goto(url + '?autostart=1'); await p.waitForFunction(() => window.__t && window.__rs?.state()?.position);
  const face = () => p.evaluate(() => { const t = __t, n = t.dialogue.stage.npc, v = t.engine.position.clone(); n.rig.headBone.getWorldPosition(v); const d = v.distanceTo(t.engine.camera.position); v.y += 0.08; v.project(t.engine.camera);
    const x = (v.x + 1) * 640, y = (1 - v.y) * 360, s = document.querySelector('#dlg-modal .sheet').getBoundingClientRect(); return { x: Math.round(x), y: Math.round(y), d: +d.toFixed(2), tall: Math.round(0.24 / (2 * d * Math.tan(t.engine.camera.fov * Math.PI / 360)) * 720), covered: x > s.left - 40 && x < s.right && y > s.top - 40 }; });
  for (const [id, area] of [['mara', 'mudflat'], ['nadia', 'mudflat'], ['kestrel', 'causeway'], ['vance', 'pump'], ['oake', 'camp'], ['osei', 'gate']]) {
    await p.evaluate(([i, a]) => { const t = __t; if (t.ui.modal) t.dialogue._close(false); t.engine.invulnerable = true; t.teleport(a, false); const n = t.ai.npcs.find((q) => q.dialogueId === i); t.engine.position.set(n.pos.x + Math.sin(n.baseYaw) * 2.4, n.pos.y + 0.05, n.pos.z + Math.cos(n.baseYaw) * 2.4); }, [id, area]);
    await p.waitForTimeout(700);
    await p.evaluate((i) => { const t = __t; if (t.ui.modal) t.dialogue._close(false); const n = t.ai.npcs.find((q) => q.dialogueId === i), m = window.other = t.ai.npcs.find((q) => q !== n && q.area === n.area && !q.gone && !q.dialogueId);
      if (m) { m.pos.set(n.pos.x + (t.engine.position.x - n.pos.x) * 0.4, n.pos.y, n.pos.z + (t.engine.position.z - n.pos.z) * 0.4); m.mesh.position.copy(m.pos); } __rs.talk(i); }, id);
    await p.waitForTimeout(1300); const f = await face(), away = await p.evaluate(() => !window.other || !window.other.mesh.visible);
    ok(id + ': the face is large, high and not covered', f.tall > 90 && f.y > 60 && f.y < 340 && f.x > 200 && f.x < 640 && !f.covered, f);
    ok(id + ': nobody stands in the way', away);
    const back = await p.evaluate(() => { __t.dialogue._close(false); return { other: !window.other || window.other.mesh.visible, page: !document.body.classList.contains('portrait') }; }); await p.waitForTimeout(900);
    ok(id + ': everything goes back afterwards', back.other && back.page && await p.evaluate(() => __t.engine.camera.fov > 60 || !!__t.ui.modal), back);
  }
  const post = await p.evaluate(async () => { const t = __t; if (t.ui.modal) t.dialogue._close(false); t.teleport('pump', false); await new Promise((r) => setTimeout(r, 500)); if (t.ui.modal) t.dialogue._close(false); const n = t.ai.npcs.find((q) => q.dialogueId === 'vance'); n.pos.copy(n.homePos); n.state = 'patrol';
    t.engine.position.set(n.pos.x + 4, n.pos.y + 0.1, n.pos.z); t.ai.emitNoise(t.engine.position, 28, 'gunshot'); await new Promise((r) => setTimeout(r, 300)); const during = n.state; for (let i = 0; i < 40 && n.state !== 'patrol'; i++) { if (t.ui.modal) t.dialogue._close(false); await new Promise((r) => setTimeout(r, 300)); }
    return { during, after: n.state, moved: +n.pos.distanceTo(n.homePos).toFixed(2) }; });
  ok('Vance ducks at a shot, stays by his breaker, and settles again', post.during === 'cower' && post.after === 'patrol' && post.moved < 0.6, post);
  ok('no errors', !errors.length, errors.slice(0, 3).join(' | '));
} finally { await b.close(); }
process.exit(bad ? 1 : 0);
