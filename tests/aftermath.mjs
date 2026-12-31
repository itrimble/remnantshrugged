// Killing someone who did nothing has consequences: the body stays, people who saw
// it hide and do not recover, the Guard comes, and the record follows the player.
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');
const url = process.argv[2] || 'http://127.0.0.1:8474/', shots = process.argv[3];
const b = await chromium.launch({ headless: true, channel: 'chrome', args: ['--use-angle=metal', '--autoplay-policy=no-user-gesture-required', '--mute-audio'] });
let bad = 0; const errors = [];
const check = (name, ok, more = '') => { if (!ok) bad++; console.log(ok ? 'PASS' : 'FAIL', name, more); };
async function open() {
  const p = await b.newPage({ viewport: { width: 1280, height: 720 } }); await p.addInitScript(() => { navigator.getGamepads = () => []; });
  p.on('pageerror', (e) => errors.push(e.message));
  await p.route('**/src/main.js', async (r) => { const q = await r.fetch(); await r.fulfill({ response: q, body: (await q.text()) + '\nwindow.__t={engine,ai,state,dialogue,audio,ui,skills,save,ctx,endings,storyHooks,restartArea,storyWorld:()=>storyWorld};' }); });
  await p.goto(url + '?autostart=1'); await p.waitForFunction(() => window.__t && window.__rs?.state()?.position); await p.mouse.click(600, 300); await p.waitForTimeout(400);
  await p.evaluate(() => {
    const t = window.__t; t.engine.invulnerable = true; if (t.ui.modal) t.dialogue._close(false);
    window.who = (id) => t.ai.npcs.find((n) => n.id === id);
    window.by = (id, d = 3) => { const n = who(id), a = Math.atan2(t.engine.position.x - n.pos.x, t.engine.position.z - n.pos.z); t.engine.position.set(n.pos.x + Math.sin(a) * d, n.pos.y + 0.05, n.pos.z + Math.cos(a) * d); t.engine.yaw = a; t.engine.pitch = -0.2; };
    window.shoot = (id) => { const n = who(id); t.ai.damageNpc(n, 500, { lethal: true, fromPos: t.engine.position, state: t.state, ui: t.ui }); t.ai.emitNoise(t.engine.position, 28, 'gunshot'); };
  });
  return p;
}
const shot = (p, n) => (shots ? p.screenshot({ path: shots + n + '.png' }) : null);
try {
  let p = await open();
  await p.evaluate(() => by('npc_nadia', 2.6)); await p.waitForTimeout(300); await shot(p, '1-before');
  await p.evaluate(() => shoot('npc_nadia')); await p.waitForTimeout(250); await shot(p, '2-falling'); await p.waitForTimeout(1600); await shot(p, '3-body');
  const nadia = () => p.evaluate(() => { const n = who('npc_nadia'); return { state: n.state, gone: n.gone, visible: n.mesh.visible }; });
  let n = await nadia(); check('a named person leaves a body', n.state === 'dead' && !n.gone && n.visible, JSON.stringify(n));

  await p.close(); p = await open();
  const crew = 'x_mudflat0', mate = 'x_mudflat1';
  await p.evaluate((id) => by(id, 3), crew); await p.waitForTimeout(200); await p.evaluate((id) => shoot(id), crew);
  await p.waitForTimeout(1500); await shot(p, '4-crew');
  check('people shout', await p.evaluate(() => (window.__t.dialogue.voice.barks || []).length > 0));
  await p.waitForTimeout(13500);
  const m = await p.evaluate((id) => who(id).state, mate); check('a witness hides', m === 'cower', m);
  const w = await p.evaluate(() => window.__t.state.flags.crime); check('the killing is on record', !!w && w.wanted && w.dead.length === 1, JSON.stringify(w));
  check('it is in the work orders', await p.evaluate(() => (window.__t.state.workOrders || []).some((o) => /INCIDENT/.test(o.body))));
  const talk = await p.evaluate(() => { const t = window.__t; const r = t.dialogue.show(who('npc_mara'), t.state, t.ui); const open = !!t.dialogue.active; if (open) t.dialogue._close(false); return { r, open }; });
  check('Mara, who saw it, will not talk', !talk.open, JSON.stringify(talk));
  const came = await p.waitForFunction(() => window.__t.ai.npcs.filter((x) => /^g_resp/.test(x.id) && !x.gone && x.area === 'mudflat').length >= 2, null, { timeout: 20000 }).then(() => true, () => false);
  check('the Guard is sent', came);
  const found = await p.waitForFunction(() => window.__t.ai.npcs.some((x) => /^g_resp/.test(x.id) && x.state === 'alert'), null, { timeout: 40000 }).then(() => true, () => false);
  check('and finds the player', found, JSON.stringify(await p.evaluate(() => window.__t.ai.npcs.filter((x) => /^g_resp/.test(x.id) && !x.gone).map((x) => [x.state, x.pos.x.toFixed(1), x.pos.z.toFixed(1)]))));
  await shot(p, '5-guard');
  await p.waitForTimeout(45000);
  const later = await p.evaluate((id) => who(id).state, mate); check('a minute later the witness is still hiding', later === 'cower' || later === 'flee', later);
  const again = await p.evaluate(([c, m2]) => { const t = window.__t; t.save.write('manual', t.ctx); const was = JSON.stringify(t.state.flags.crime); t.restartArea(); const r = { body: who(c).state, mate: who(m2).state, same: JSON.stringify(t.state.flags.crime) === was }; return r; }, [crew, mate]);
  check('starting the area again does not undo it', again.body === 'dead' && again.mate === 'cower' && again.same, JSON.stringify(again));
  const load = await p.evaluate(async ([c]) => { const t = window.__t; who(c).state = 'patrol'; t.state.flags.crime = null; t.save.restore(t.save.read('manual'), t.ctx); return { body: who(c).state, crime: !!t.state.flags.crime }; }, [crew]).catch((e) => ({ e: e.message }));
  check('a saved game remembers', load.body === 'dead' && load.crime, JSON.stringify(load));
  await p.evaluate(() => { who('x_mudflat2').state = 'patrol'; shoot('x_mudflat2'); }); await p.waitForTimeout(14000);
  const riders = await p.evaluate(() => { const t = window.__t; t.skills.toggleRider(t.state, 'surefoot', t.ui); return { on: Object.values(t.state.riders).some(Boolean), s: t.state.flags.crime.suspended }; });
  check('a second killing suspends the licence', riders.s && !riders.on, JSON.stringify(riders));
  await p.evaluate(() => window.__rs.teleport('causeway')); await p.waitForTimeout(1500);
  const k = await p.evaluate(() => { const x = window.__t; return { grace: x.ai.causewayGrace, prov: who('npc_kestrel').provoked }; }); check('the checkpoint has heard', !k.grace && k.prov, JSON.stringify(k));
  const end = await p.evaluate(() => { const t = window.__t; t.state.story.ending = 'keep'; t.endings.showEpilogue(t.state, t.ui); return { p: t.endings.getCurrent().paras, r: t.endings._summaryRows(t.state).map((r) => r.join(': ')) }; });
  check('the ending names the dead', end.p.some((x) => /Ferry Hand/.test(x)) && end.r.some((x) => /On your record/.test(x)), end.p.at(-1));

  await p.close(); p = await open();
  await p.evaluate(() => { window.__rs.teleport('causeway'); }); await p.waitForTimeout(500);
  await p.evaluate(() => { const t = window.__t; if (t.ui.modal) t.dialogue._close(false); by('g_north', 5); who('g_north').state = 'alert'; shoot('g_north'); }); await p.waitForTimeout(1500);
  check('killing a guard who is fighting you is not murder', !(await p.evaluate(() => window.__t.state.flags.crime))); await shot(p, '6-guard-body');
  await p.close(); p = await open();
  await p.evaluate(() => { window.__rs.teleport('camp'); }); await p.waitForTimeout(600); await p.evaluate(() => { const t = window.__t; if (t.ui.modal) t.dialogue._close(false); by('p_row0_3', 3); shoot('p_row0_3'); }); await p.waitForTimeout(12500); await shot(p, '7-camp');
  const camp = await p.evaluate(() => { const c = {}; for (const x of window.__t.ai.npcs) if (x.area === 'camp' && !x.armed) c[x.state] = (c[x.state] || 0) + 1; return c; });
  check('the camp hides', camp.cower >= 30 && !camp.suspicious, JSON.stringify(camp));
  const pass = await p.evaluate(() => { const t = window.__t; t.dialogue.show(who('npc_oake'), t.state, t.ui); return { pass: t.state.inventory.some((i) => i.id === 'gate_pass'), talk: !!t.dialogue.active, state: who('npc_oake').state }; });
  check('Oake hands over the pass to be rid of you, so the shift can still end', pass.pass && !pass.talk, JSON.stringify(pass));
  check('no errors', !errors.length, errors.slice(0, 3).join(' | '));
} finally { await b.close(); }
process.exit(bad ? 1 : 0);
