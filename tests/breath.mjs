// Breath: a new game starts with full lungs, a head under water drains them, and air fills them again.
// node tests/breath.mjs http://127.0.0.1:8474/
import { chromium } from 'playwright';
const b = await chromium.launch({ channel: 'chrome', args: ['--use-angle=metal', '--mute-audio'] }), p = await b.newPage();
await p.addInitScript(() => { navigator.getGamepads = () => []; });
await p.route('**/src/main.js', async (r) => { const q = await r.fetch(); await r.fulfill({ response: q, body: (await q.text()) + '\nwindow.__t={ui,skills,world,dialogue};window.__min=100;{const u=skills.update.bind(skills);skills.update=(...a)=>{const r=u(...a);__min=Math.min(__min,skills.breath);return r;};}' }); });
await p.goto((process.argv[2] || 'http://127.0.0.1:8474/') + '?autostart=1'); await p.waitForFunction(() => window.__t && window.__rs?.state()?.position, null, { timeout: 60000 });
await p.mouse.click(480, 200); await p.waitForTimeout(400); await p.evaluate(() => { if (__t.ui.modal) __t.dialogue._close(false); }); await p.waitForTimeout(2500);
let bad = 0; const check = (n, ok, more = '') => { if (!ok) bad++; console.log(ok ? 'PASS' : 'FAIL', n, more); };
check('a new game starts with full lungs', await p.evaluate(() => __min) === 100, String(await p.evaluate(() => __min)));
await p.evaluate(() => { __t.sea = __t.world.waterLevel; __t.world.waterLevel = 50; }); await p.waitForTimeout(1800);
const low = await p.evaluate(() => { __t.world.waterLevel = __t.sea; return __t.skills.breath; }); check('a head under water drains them', low < 92 && low > 60, low.toFixed(0));
await p.waitForTimeout(1500); check('air fills them again', await p.evaluate(() => __t.skills.breath) === 100);
await b.close(); process.exit(bad ? 1 : 0);
