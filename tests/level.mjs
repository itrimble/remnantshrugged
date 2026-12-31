// node tests/level.mjs [url]: the props, the missing replies and the spoken endings.
import { chromium } from 'playwright';
const url = process.argv[2] || 'http://127.0.0.1:8474/';
let bad = 0;
const ok = (n, v, d = '') => { if (!v) bad++; console.log((v ? 'PASS ' : 'FAIL ') + n, v ? '' : JSON.stringify(d)); };
const b = await chromium.launch({ channel: 'chrome', args: ['--use-angle=metal', '--autoplay-policy=no-user-gesture-required'] });
const open = async (block) => {
  const p = await b.newPage({ viewport: { width: 1280, height: 720 } }), log = [];
  p.on('pageerror', (e) => log.push(e.message));
  await p.addInitScript(() => { navigator.getGamepads = () => []; });
  if (block) await p.route(block, (r) => r.abort());
  await p.route('**/src/main.js', async (r) => { const x = await r.fetch(); r.fulfill({ response: x, body: await x.text() + '\nwindow.__t={state,world,dialogue,ui,endings,entities};' }); });
  await p.goto(url);
  await p.waitForFunction(() => window.__t && window.__rs, null, { timeout: 180000 });
  await p.waitForTimeout(2000);
  await p.keyboard.press('Enter'); await p.waitForTimeout(1500);
  return { p, log };
};
const count = (p) => p.evaluate(() => { let n = 0; __t.world.scene.traverse((o) => { if (o.name.startsWith('real_')) n++; }); return n; });

const { p, log } = await open();
ok('ten kinds of prop stand in the level', await count(p) === 10, await count(p));
ok('props block nobody', await p.evaluate(() => !__t.world.colliders.some((c) => c.name.startsWith('real_'))));
await p.evaluate(() => { __t.ui.hideModal(true); __rs.talk('mara'); });
const node = (id) => p.evaluate((n) => {
  __t.dialogue._enterNode(n); __t.dialogue._render();
  return { rows: [...document.querySelector('.dlg-opts').children].map((e) => e.className.includes('dlg-gap')), options: __rs.line().options.length };
}, id);
const gap = await node('riders2');
ok('a missing reply leaves an empty line', gap.rows.filter(Boolean).length === 1 && gap.options === 1, gap);
const none = await node('hello2');
ok('other replies have no gap', !none.rows.includes(true), none);
ok('the gap is gone once she has refused Calder', await p.evaluate(() => {
  const d = __t.state.story.defied; __t.state.story.defied = 'yes'; __t.dialogue._enterNode('riders2'); __t.dialogue._render();
  const n = document.querySelectorAll('.dlg-gap').length; __t.state.story.defied = d; return n === 0;
}));
const read = await p.evaluate(() => {
  __t.dialogue.reset(); __t.ui.hideModal(true);
  const v = __t.endings.voice, said = [], say = v.say, stop = v.stop; let stops = 0;
  v.say = (who, t) => { said.push(who + ':' + t[0]); return true; }; v.stop = () => { stops++; };
  __t.state.story.ending = 'keep'; __t.endings.showEpilogue(__t.state, __t.ui);
  const n = __t.endings.current.paras.length, first = said.length;
  __t.endings.rerender(); const redrawn = said.length;
  for (let i = 1; i < n; i++) __t.endings._advance();
  const credit = document.querySelector('#ending-modal').textContent.includes('Built with Fish Audio');
  const heard = said.length; __t.endings._advance(); v.say = say; v.stop = stop;
  return { n, first, redrawn, heard, stops, credit, who: said.every((s) => s.startsWith('Narrator:')) };
});
ok('each part of an ending is read out once', read.first === 1 && read.redrawn === 1 && read.heard === read.n && read.who, read);
ok('the reading stops at the summary', read.stops > 0, read);
ok('the voices are credited on screen', read.credit, read);
ok('no script errors', !log.length, log);
await p.close();
const f = await open('**/models/props/**');
ok('without the prop files the game still starts', await count(f.p) === 0 && !f.log.length, f.log);
await b.close();
console.log(bad ? bad + ' failed' : 'all passed');
process.exit(bad ? 1 : 0);
