// node tests/ranks.mjs [url]: every rank of every skill has to buy something, and the
// top ranks of Locks and Systems have to do what the skills screen says they do.
import { chromium } from 'playwright';
const url = process.argv[2] || 'http://127.0.0.1:8474/';
let bad = 0;
const ok = (n, v, d = '') => { if (!v) bad++; console.log((v ? 'PASS ' : 'FAIL ') + n, v ? '' : JSON.stringify(d)); };
const b = await chromium.launch({ channel: 'chrome', args: ['--use-angle=metal', '--mute-audio'] });
const p = await b.newPage({ viewport: { width: 1280, height: 720 } }), log = [];
p.on('pageerror', (e) => log.push(e.message));
await p.addInitScript(() => { navigator.getGamepads = () => []; });
await p.route('**/src/main.js', async (r) => { const x = await r.fetch(); r.fulfill({ response: x, body: await x.text() + '\nwindow.__t={state,world,engine,ai,dialogue,ui,entities,security,skills,items,hacking,storyWorld,save,ctx};' }); });
await p.goto(url + '?autostart=1');
await p.waitForFunction(() => window.__t && window.__rs?.state()?.position, null, { timeout: 180000 });
await p.waitForFunction(() => __t.ui.modal === 'dlg', null, { timeout: 15000 }).catch(() => {});   // Mara speaks first
await p.evaluate(() => { if (__t.ui.modal) __t.dialogue._close(false); __t.engine.paused = false; __t.engine.invulnerable = true; });

// Back to play: calls come in on arrival, and closing a page by hand leaves the game paused.
await p.evaluate(() => { window.play = async (ms = 1500) => { const t = __t; for (let k = 0; k < ms / 150; k++) { if (t.ui.modal === 'dlg') t.dialogue._close(false); if (t.ui.menu) t.ui.hideMenus(); if (!t.ui.modal) t.engine.setPaused(false); await new Promise((r) => setTimeout(r, 150)); } }; });

const empty = await p.evaluate(async () => {
  const { SKILL_AT } = await import('./src/pack_info.js'), out = [];
  for (const [k, at] of Object.entries(SKILL_AT)) for (let l = 0; l < 4; l++) if (JSON.stringify(at(l)) === JSON.stringify(at(l + 1))) out.push(k + ' ' + (l + 1));
  return out;
});
ok('no rank of any skill is empty', !empty.length, empty);

// The rows a terminal shows at a rank, and what clicking one does.
const rows = (term, rank, tab = 1) => p.evaluate(([term, rank, tab]) => {
  const t = __t, def = t.entities.items.find((i) => i.def?.id === term)?.def || { id: term };
  t.state.skills.systems = rank; t.state.flags['hack_' + term] = true;
  t.hacking.show(def, t.state, t.ui); t.hacking.tab = tab; t.hacking._render();
  const out = [...document.querySelectorAll('#term-modal .item-row')].map((e) => e.textContent); t.ui.hideModal(true); return out;
}, [term, rank, tab]);
const press = (term, rank, re) => p.evaluate(([term, rank, re]) => {
  const t = __t, def = t.entities.items.find((i) => i.def?.id === term)?.def || { id: term };
  t.state.skills.systems = rank; t.state.flags['hack_' + term] = true;
  t.hacking.show(def, t.state, t.ui); t.hacking.tab = 1; t.hacking._render();
  const row = [...document.querySelectorAll('#term-modal .item-row')].find((e) => new RegExp(re).test(e.textContent)); if (row) row.click(); t.ui.hideModal(true); return !!row;
}, [term, rank, re]);
const two = await rows('term_causeway', 2), three = await rows('term_causeway', 3);
ok('at Systems 2 the checkpoint terminal reaches only its own camera', two.length > 0 && !two.some((r) => /Gate hall/.test(r)), two);
ok('at Systems 3 it reaches the gate hall machines too', ['Gate hall turret', 'Barrier patrol drone', 'Pump corridor tripwire'].every((n) => three.some((r) => r.includes(n))), three);
ok('each machine is listed once', new Set(three).size === three.length, three);
ok('and can turn the turret from there', await press('term_causeway', 3, 'Gate hall turret — turn it') && await p.evaluate(() => __t.security.getDevice('turret_gate').friendly === true));
ok('at Systems 3 a camera can\'t be made to watch for you', !three.some((r) => /watch for you/.test(r)), three);

await p.evaluate(() => { const t = __t; t.engine.teleport(t.engine.position.clone().set(44, 3.2, -51), 0); t.state.riders.secondLook = false; });
await p.waitForTimeout(900);
await p.evaluate(() => play());
const marks = () => p.evaluate(() => ({ marks: __t.skills.markers.filter((m) => m.visible).length, people: __t.ai.npcs.filter((n) => n.area === 'pump' && !n.gone && n.state !== 'dead').length, area: __t.engine.areaId, live: !__t.engine.paused && !__t.ui.modal, charge: __t.state.charge, tint: __t.ui.el.secondLook.classList.contains('on') }));
const before = await marks();
const turned = await press('term_pump', 4, 'Pump gallery camera — .*watch for you');
await p.evaluate(() => play(600));
const after = await marks();
ok('nobody is marked before the camera is yours', before.area === 'pump' && before.marks === 0, before);
ok('at Systems 4 a camera on your side marks everyone in its area', turned && after.people > 0 && after.marks === after.people, after);
ok('without using charge or tinting the screen', after.live && after.charge >= before.charge && !after.tint, [before, after]);
await p.evaluate(() => __t.security.setDisabled('cam_pump')); await p.waitForTimeout(300);
ok('and stops when the camera is off', (await marks()).marks === 0, await marks());

// ---- strongboxes ----
const boxes = await p.evaluate(() => (__t.storyWorld.strongboxes || []).map((x) => ({ id: x.id, area: x.area, pos: x.group.position.toArray(), label: x.ent.label(), near: Math.min(...__t.entities.items.filter((i) => i.def?.pos).map((i) => Math.hypot(i.def.pos[0] - x.group.position.x, i.def.pos[2] - x.group.position.z))) })));
ok('there are three strongboxes, one in each of the last three areas', boxes.map((x) => x.area).sort().join() === 'camp,gate,pump', boxes);
ok('none stands on top of anything else you can use', boxes.every((x) => x.near > 1.2), boxes);
ok('the label says what it takes', boxes.length && boxes.every((x) => /needs Locks rank 4/.test(x.label)), boxes);
for (const [i, x] of boxes.entries()) {
  // walk up to it, look at it, and press the button the player presses
  const r = await p.evaluate(async (i) => {
    const t = __t, x = t.storyWorld.strongboxes[i], g = x.group, w = (ms) => new Promise((r) => setTimeout(r, ms)), out = {};
    const f = [Math.sin(g.rotation.y), Math.cos(g.rotation.y)];
    t.state.inventory.length = 0; t.items.equipped = -1;
    t.engine.teleport(t.engine.position.clone().set(g.position.x + f[0] * 1.5, 3.2, g.position.z + f[1] * 1.5), g.rotation.y); await w(500);
    await play();
    t.engine.pitch = -0.72; await w(300); out.modal = t.ui.modal;
    out.moved = Math.hypot(t.engine.position.x - (g.position.x + f[0] * 1.5), t.engine.position.z - (g.position.z + f[1] * 1.5));
    out.seen = t.entities.focused === x.ent;
    t.state.skills.locks = 3; t.entities.interact(t.engine, t.state, t.ui); await w(200); out.shut = !t.state.flags['box_' + x.id] && !t.state.inventory.length;
    t.state.skills.locks = 4; t.entities.interact(t.engine, t.state, t.ui); await w(700);
    out.got = t.state.inventory.map((e) => e.id); out.first = t.state.inventory.map((e) => e.id + (e.count || 1)).join(); out.open = !!t.state.flags['box_' + x.id]; out.lid = x.lid.rotation.x;
    await w(200); t.entities.interact(t.engine, t.state, t.ui); out.after = t.entities.focused?.label?.() || ''; out.twice = t.state.inventory.map((e) => e.id + (e.count || 1)).join() ;
    return out;
  }, i);
  ok(x.id + ': can be reached and looked at', r.moved < 0.6 && r.seen, r);
  ok(x.id + ': stays shut at Locks 3, opens at Locks 4, gives its things once', r.shut && r.open && r.got.length >= 2 && Math.abs(r.lid) > 0.5 && r.twice === r.first && r.after === '', r);
}
const full = await p.evaluate(async () => {
  const t = __t, x = (t.storyWorld.strongboxes || [])[0]; if (!x) return null;
  delete t.state.flags['box_' + x.id]; delete t.state.flags['boxleft_' + x.id]; t.state.skills.locks = 4; t.state.inventory.length = 0;
  t.state.inventory.push({ id: 'ballast_test', name: 'Weight', kind: 'use', weight: 999 });
  x.ent.act(t.engine, t.state, t.ui); const kept = t.state.inventory.length === 1;
  t.state.inventory.length = 0; const label = x.ent.label(); x.ent.act(t.engine, t.state, t.ui);
  return { kept, label, later: t.state.inventory.length };
});
ok('with a full pack the things wait in the box', full && full.kept && full.later >= 2, full);
const saved = await p.evaluate(async () => {
  const t = __t, x = (t.storyWorld.strongboxes || [])[0]; if (!x) return null;
  t.save.write('auto', t.ctx); t.state.flags['box_' + x.id] = false; t.storyWorld.sync(t.state);
  await new Promise((r) => setTimeout(r, 600)); const shut = Math.abs(x.lid.rotation.x);
  t.save.restore(t.save.read('auto'), t.ctx); await new Promise((r) => setTimeout(r, 900));
  return { shut, open: Math.abs(x.lid.rotation.x), flag: t.state.flags['box_' + x.id] };
});
ok('a saved game remembers an open box', saved && saved.shut < 0.05 && saved.open > 0.5 && saved.flag, saved);
ok('no errors', !log.length, log.slice(0, 3));
await b.close();
process.exit(bad ? 1 : 0);
