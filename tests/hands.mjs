// hands.mjs: Varga's hands, the implants' moves, and the order Calder wakes them in.
// node tests/hands.mjs http://127.0.0.1:8474/
import { chromium } from 'playwright';
const url = process.argv[2] || 'http://127.0.0.1:8474/';
let bad = 0;
const check = (name, ok, more = '') => { if (!ok) bad++; console.log((ok ? 'PASS ' : 'FAIL ') + name + (ok ? '' : ' ' + more)); };
const b = await chromium.launch({ channel: 'chrome', args: ['--use-angle=metal', '--mute-audio'] });
const errors = [];
async function open(block) {
  const p = await b.newPage({ viewport: { width: 960, height: 540 } });
  await p.addInitScript(() => { navigator.getGamepads = () => []; });
  p.on('pageerror', (e) => errors.push(e.message));
  if (block) await p.route('**/models/arms/**', (r) => r.abort());
  await p.route('**/src/main.js', async (r) => { const q = await r.fetch(); await r.fulfill({ response: q, body: (await q.text()) + '\nwindow.__t={engine,ai,state,dialogue,ui,items,skills,teleport,wake,save,ctx:typeof ctx===\'undefined\'?null:ctx};' }); });
  await p.goto(url + '?autostart=1');
  await p.waitForFunction(() => window.__t?.engine.active && window.__rs?.state()?.position, null, { timeout: 60000 });
  await p.keyboard.press('Shift'); await p.waitForTimeout(400);
  await p.evaluate(() => { const t = window.__t; if (t.ui.modal) t.dialogue._close(false); });
  return p;
}
const p = await open(false);
const get = (f) => p.evaluate(f);
const awake = () => get(() => Object.keys(__t.state.flags.awake || {}));
const programs = () => get(() => __t.engine.renderer.info.programs.length);
await p.waitForTimeout(600);
const shaders = await programs();
check('every implant sleeps before the job is taken', (await awake()).length === 0, String(await awake()));
await p.keyboard.press('v'); await p.waitForTimeout(100);
check('a sleeping implant will not switch on', await get(() => !__t.state.riders.surefoot && /asleep/i.test(__t.ui.el.toast.textContent)));
await get(() => { __t.state.story.kit = 'refused'; }); await p.waitForTimeout(500);
check('taking the job wakes Surefoot, gun or no gun', (await awake()).join() === 'surefoot', String(await awake()));
check('and the left arm shows it', await get(() => __t.items.arms.move === 'surefoot' && __t.items.arms.hands.root.visible));
check('it is entered as accepted, and the job in the corner stays the job', await get(() => __t.state.workOrders.some((w) => w.id === 'rider_surefoot' && /ACCEPTED I\. VARGA/.test(w.stamp)) && __t.state.activeWorkOrder !== 'rider_surefoot'));
await p.waitForTimeout(2400);
check('empty hands go out of sight again', await get(() => !__t.items.arms.hands.root.visible));
for (const id of await get(() => ['rivet_pistol', 'line_rifle', 'survey_rifle', 'flare_mortar', 'pry_bar', 'shock_baton', 'foam_canister', 'smoke_canister', 'jammer_pod'])) {
  const r = await p.evaluate((id) => { __t.state.inventory.length = 0; __t.state.inventory.push({ id, name: id, kind: 'tool', weight: 1, slot: 0, n: 2, ammo: { mag: 4, reserve: 9 } }); __t.items.equipBySlot(0, __t.state, true); return new Promise((ok) => setTimeout(() => { try {
    const a = __t.items.arms.hands, vm = __t.items.vms[id], hand = a.arms.R.hand.getWorldPosition(vm.position.clone()), at = vm.getWorldPosition(vm.position.clone());
    ok({ on: a.root.visible && vm.visible, d: hand.distanceTo(at) }); } catch (e) { ok({ on: false, d: e.message }); } }, 420)); }, id).catch((e) => ({ on: false, d: String(e) }));
  check(`a hand is on the ${id}`, r.on && r.d < 0.2, JSON.stringify(r));
}
await get(() => { __t.state.inventory.length = 0; __t.state.inventory.push({ id: 'rivet_pistol', name: 'Rivet pistol', kind: 'tool', weight: 2, slot: 0, ammo: { mag: 8, reserve: 24 } }); __t.items.equipBySlot(0, __t.state, true); });
// Autostart leaves the mouse free. The first click must capture it without
// shooting. A second, deliberate press should fire while the left arm rises.
await p.waitForFunction(() => !__t.items.drawT && !__t.items.stowT && !__t.engine.paused);
check('the mouse is free before capture', await get(() => !document.pointerLockElement));
await p.mouse.click(480, 200);
await p.waitForFunction(() => document.pointerLockElement === __t.engine.canvas);
await p.keyboard.press('v'); await p.waitForTimeout(150);
check('capturing mouse look leaves all eight rounds in the pistol', await get(() => __t.state.inventory[0].ammo.mag === 8));
check('switching on plays the move and does not stop the gun', await get(() => __t.items.arms.move === 'surefoot' && __t.state.riders.surefoot && __t.items.vms.rivet_pistol.visible));
await p.mouse.down();
await p.waitForFunction(() => __t.state.inventory[0].ammo.mag < 8 || !__t.items.arms.move);
check('a shot during a move still fires', await get(() => __t.items.arms.move === 'surefoot' && __t.state.inventory[0].ammo.mag === 7));
await p.mouse.up();
await p.waitForFunction(() => !__t.items.arms.move);
check('finishing the move does not fire again', await get(() => __t.state.inventory[0].ammo.mag === 7));
const steps = [['causeway', 'hush'], ['pump', 'ballast,tidelung'], ['camp', 'secondLook,mend'], ['gate', 'steady,bulwark']];
let known = 1;
for (const [area, ids] of steps) {
  await p.evaluate((a) => { __t.engine.invulnerable = true; __t.teleport(a, false); }, area);
  await p.waitForFunction((want) => { __t.wake.wait = 0; return want.every((i) => (__t.state.flags.awake || {})[i]); }, ids.split(','), { timeout: 15000 }).catch(() => {});
  known += ids.split(',').length;
  const now = await awake();
  check(`reaching the ${area} wakes ${ids}`, ids.split(',').every((i) => now.includes(i)) && now.length === known, now.join());
}
check('nothing new was compiled during play', (await programs()) === shaders, `${shaders} then ${await programs()}`);
await p.evaluate(() => { __t.state.flags.awake = { surefoot: true }; __t.state.area = 'mudflat'; __t.state.health = 40; __t.wake.wait = 0; __t.state.workOrders.push({ id: '4471/3', body: 'x', stamp: '' }); __t.state.story.kestrel = 'truth'; });
const early = await p.evaluate(async () => { const { due } = await import('./src/wake.js'); const st = { area: 'mudflat', health: 40, workOrders: [{ id: '4471/3' }], flags: { awake: { surefoot: true } }, story: { kit: 'taken', kestrel: 'truth', count: 'told' } }; const a = due(st).sort().join(); st.flags.crime = { suspended: true }; const b = due(st).length; st.flags.crime = null; st.story.defied = 'yes'; return { a, b, c: due(st).length }; });
check('what she does can wake one early', early.a === 'ballast,mend,secondLook,steady', early.a);
check('nothing wakes once Calder has cut her off', early.b === 0 && early.c === 0, JSON.stringify(early));
await p.close();
const q = await open(true);
await q.evaluate(() => { __t.state.story.kit = 'taken'; __t.state.inventory.push({ id: 'rivet_pistol', name: 'Rivet pistol', kind: 'tool', weight: 2, slot: 0, ammo: { mag: 8, reserve: 24 } }); __t.items.equipBySlot(0, __t.state, true); });
await q.waitForTimeout(900);
check('without the arm files the tool is still held up and implants still wake', await q.evaluate(() => __t.items.vms.rivet_pistol.visible && !!__t.state.flags.awake.surefoot));
check('no script errors', errors.length === 0, errors.join(' | '));
await b.close();
console.log(bad ? `${bad} failed` : 'all passed');
process.exit(bad ? 1 : 0);
