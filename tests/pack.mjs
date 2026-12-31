// The pack, skills and implants screens: a picture for everything, arrows move
// between tiles, Q and E change screen, and a finger can look without using.
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');
const url = process.argv[2] || 'http://127.0.0.1:8474/';
const b = await chromium.launch({ headless: true, channel: 'chrome', args: ['--use-angle=metal', '--mute-audio'] });
let bad = 0; const errors = [];
const check = (name, ok, more = '') => { if (!ok) bad++; console.log(ok ? 'PASS' : 'FAIL', name, more); };
async function open(opts) {
  const c = await b.newContext(opts), p = await c.newPage(); await p.addInitScript(() => { navigator.getGamepads = () => []; });
  p.on('pageerror', (e) => errors.push(e.message)); p.on('response', (r) => { if (r.status() >= 400 && /images/.test(r.url())) errors.push(r.url()); });
  await p.route('**/src/main.js', async (r) => { const q = await r.fetch(); await r.fulfill({ response: q, body: (await q.text()) + '\nwindow.__t={engine,state,ui,items,dialogue};' }); });
  await p.goto(url + '?autostart=1' + (opts.hasTouch ? '&touch=0' : '')); await p.waitForFunction(() => window.__t && window.__rs?.state()?.position);
  await p.evaluate(() => {
    const t = window.__t, s = t.state; if (t.ui.modal) t.dialogue._close(false);
    s.inventory.length = 0; t.items.equipped = -1;
    for (const id of ['pry_bar', 'rivet_pistol', 'med_kit', 'smoke_canister', 'gate_pass']) t.items.addPickup({ item: id, id: 't_' + id, pos: [0, 0, 0] }, s, t.ui);
    s.health = 50; s.charge = 80; s.flags.skillPoints = 1; s.flags.note_note_pump_warning = true; s.flags.awake = { surefoot: true, hush: true }; s.flags.primedRider = 'surefoot';
    window.sel = () => { const m = t.ui.modals; return { tab: m._invTab, i: m._invSel, title: document.querySelector('.ps-side h3')?.textContent, on: document.querySelectorAll('.ps-tile.sel').length, tiles: document.querySelectorAll('.ps-tile').length, modal: t.ui.modal, hp: s.health, bag: s.inventory.map((x) => x.id).join() }; };
    t.ui.modals.showInv(s, 0);
  });
  return p;
}
try {
  let p = await open({ viewport: { width: 1280, height: 720 } });
  const sel = () => p.evaluate(() => window.sel()), key = async (...k) => { for (const x of k) await p.keyboard.press(x); return sel(); };
  const missing = await p.evaluate(async () => { const { ITEMS } = await import('./src/level_data.js'), out = []; for (const id of Object.keys(ITEMS)) { const i = new Image(); i.src = `./images/items/${id}.webp`; await i.decode().catch(() => out.push(id)); } return out; });
  check('every item has a picture', !missing.length, missing.join());
  let s = await sel(); check('opens on the first tile', s.i === 0 && s.on === 1 && s.tiles === 6, JSON.stringify(s));
  s = await key('ArrowRight'); check('right moves along', s.title === 'Rivet pistol' && s.tab === 0, s.title);
  s = await key('ArrowRight'); check('and stops at the edge', s.title === 'Rivet pistol', s.title);
  s = await key('ArrowDown'); check('down goes to the next row', /Med kit|Smoke/.test(s.title), s.title);
  s = await key('ArrowLeft', 'ArrowDown'); check('down again reaches the papers', s.title === 'Gate pass', s.title);
  s = await key('ArrowRight', 'Enter'); check('a note opens to read', s.modal === 'note', s.modal);
  s = await key('Escape'); check('and closes back to the same tile', s.modal === 'inv' && s.title === 'Pump gallery warning', JSON.stringify(s));
  await key('ArrowUp', 'ArrowUp'); s = await key('ArrowLeft', 'ArrowLeft'); s = await key('ArrowRight', 'Enter');
  check('enter puts the tool in your hand', await p.evaluate(() => window.__t.state.inventory[window.__t.items.equipped]?.id === 'rivet_pistol' && /In hand/.test(document.querySelector('.ps-tile.sel').textContent)));
  s = await key('ArrowLeft', 'KeyX'); check('X drops', !s.bag.includes('pry_bar'), s.bag);
  s = await key('KeyE'); check('E: eight skills', s.tab === 1 && s.tiles === 8, JSON.stringify(s));
  await key('ArrowDown', 'Enter'); check('enter learns the picked skill', await p.evaluate(() => window.__t.state.skills.wiring === 1 && window.__t.state.flags.skillPoints === 0));
  s = await key('KeyE'); check('E again: eight implants on the arm', s.tab === 2 && s.tiles === 8 && await p.evaluate(() => document.querySelectorAll('.ps-node:not(.ninth)').length === 8));
  await key('ArrowRight', 'Enter'); check('enter switches it on', await p.evaluate(() => window.__t.state.riders.hush && document.querySelector('.ps-tile.sel').classList.contains('live')));
  await key('KeyV'); check('V chooses it', await p.evaluate(() => window.__t.state.flags.primedRider === 'hush' && /Chosen/.test(document.querySelector('.ps-tile.sel').textContent)));
  s = await key('ArrowRight', 'ArrowRight', 'Enter'); check('one asleep says how to wake it and stays off', await p.evaluate(() => !window.__t.state.riders.secondLook && /To wake it/.test(document.querySelector('.ps-side').textContent)), s.title);
  const cut = await p.evaluate(() => [...document.querySelectorAll('.ps-name')].filter((n) => n.scrollWidth > n.clientWidth + 1).map((n) => n.textContent)); check('no name is cut off', !cut.length, cut.join());
  s = await key('Escape'); check('escape closes', s.modal === null || s.modal === undefined || s.modal === '', String(s.modal));
  await p.close();

  p = await open({ viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true });
  const med = () => p.evaluate(() => { const r = [...document.querySelectorAll('.ps-tile')].find((t) => /Med kit/.test(t.textContent)); r.scrollIntoView({ block: 'center' }); const q = r.getBoundingClientRect(); return [q.left + q.width / 2, q.top + q.height / 2]; });
  await p.touchscreen.tap(...await med()); await p.waitForTimeout(150); s = await p.evaluate(() => window.sel()); check('first tap only looks', s.title === 'Med kit' && s.hp === 50 && s.bag.includes('med_kit'), JSON.stringify(s));
  await p.touchscreen.tap(...await med()); await p.waitForTimeout(150); s = await p.evaluate(() => window.sel()); check('second tap uses it', s.hp > 50 && !s.bag.includes('med_kit'), JSON.stringify(s));
  const fits = await p.evaluate(() => { const a = [...document.querySelectorAll('.ps-act')].map((x) => x.getBoundingClientRect()); return a.length > 0 && a.every((r) => r.bottom <= innerHeight && r.right <= innerWidth && r.height >= 40); }); check('buttons fit a phone and a thumb', fits);
  check('no errors', !errors.length, errors.slice(0, 3).join(' | '));
} finally { await b.close(); }
process.exit(bad ? 1 : 0);
