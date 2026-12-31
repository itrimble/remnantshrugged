// Sound follows what happens: feet, doors, shots, hurt and machines each make
// their own sound once, in the right place, and never change what guards notice.
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');
const url = process.argv[2] || 'http://127.0.0.1:8474/';
const b = await chromium.launch({ headless: true, channel: 'chrome', args: ['--use-angle=metal', '--autoplay-policy=no-user-gesture-required', '--mute-audio'] });
let bad = 0; const errors = [];
const check = (name, ok, more = '') => { if (!ok) bad++; console.log(ok ? 'PASS' : 'FAIL', name, more); };
async function open(before) {
  const p = await b.newPage({ viewport: { width: 960, height: 540 } });
  await p.addInitScript(() => { navigator.getGamepads = () => []; });
  p.on('pageerror', (e) => errors.push(e.message));
  if (before) await before(p);
  await p.route('**/src/main.js', async (r) => { const q = await r.fetch(); await r.fulfill({ response: q, body: (await q.text()) + '\nwindow.__t={engine,ai,state,audio,entities,items,fx,security,skills,ui,dialogue,world,foley,surfaces,feel,damagePlayer};' }); });
  await p.goto(url + '?autostart=1'); await p.waitForFunction(() => window.__t && window.__rs?.state()?.position);
  await p.evaluate(async () => {
    const t = window.__t; if (t.ui.modal) t.dialogue._close(false);
    t.audio.unlock(); if (t.audio.ctx) await t.audio.ctx.resume(); await t.audio.sfx.ready;
    window.S = t.audio.sfx; window.mark = 0;
    window.from = () => { window.mark = window.S.log.length ? window.S.log[window.S.log.length - 1] : null; };
    window.heard = (re) => { const l = window.S.log, i = window.mark ? l.indexOf(window.mark) + 1 : 0; return l.slice(i).filter((x) => !re || new RegExp(re).test(x.id)); };
    window.shut = () => { const t = window.__t; for (let i = 0; i < 5 && t.ui.modal; i++) { if (t.ui.modal === 'dlg') t.dialogue._close(false); else t.ui.hideModal(true); } if (t.ui.menu) { t.ui.hideMenu ? t.ui.hideMenu() : 0; t.ui.menu = null; } t.engine.paused = false; };
    window.__t.engine.onLockLost = null;                             // a browser without a window drops the mouse now and then
    // Game time runs slow on a busy machine, so wait for the thing itself, not for a clock.
    window.until = async (f, ms = 12000) => { const t0 = performance.now(); while (!f() && performance.now() - t0 < ms) await new Promise((r) => setTimeout(r, 30)); await new Promise((r) => setTimeout(r, 350)); };
    window.still = () => { window.__t.ai._keep = window.__t.ai._keep || window.__t.ai.update; window.__t.ai.update = () => {}; };
  });
  await p.mouse.click(480, 270); await p.waitForTimeout(1500);
  await p.evaluate(() => { const t = window.__t; if (t.engine.paused) t.engine.paused = false; });
  return p;
}
const ids = (l) => l.map((x) => x.id);
const go = async (p, area) => { await p.evaluate((a) => { window.__rs.teleport(a); window.still(); }, area); await p.waitForTimeout(500); await p.evaluate(() => window.shut()); await p.waitForTimeout(500); };
try {
  const p = await open();
  const bank = await p.evaluate(async () => {
    const S = window.S, out = { n: 0, clips: 0, broken: [], noSource: [], odd: [] }; if (!S.bank) return out;
    for (const [id, e] of Object.entries(S.bank.events)) {
      out.n++; if (!['ready', 'placeholder', 'needed', 'derived', 'synth'].includes(e.status)) out.odd.push(id + ':' + e.status);
      for (const c of e.clips) { out.clips++; const r = await fetch('sounds/' + c); const d = r.ok && await S.audio.ctx.decodeAudioData(await r.arrayBuffer()).catch(() => null); if (!d || d.duration < 0.01) out.broken.push(c); }
    }
    return out;
  });
  check('every clip in the library plays', bank.n > 100 && !bank.broken.length, `${bank.n} events, ${bank.clips} clips, broken: ${bank.broken.slice(0, 5)}`);
  check('every event says whether it is finished', !bank.odd.length, bank.odd.slice(0, 5).join(' '));

  // feet
  const walk = async (keys, ms = 2600) => { await p.evaluate(() => window.from()); for (const k of keys) await p.keyboard.down(k); await p.waitForTimeout(ms); for (const k of [...keys].reverse()) await p.keyboard.up(k); await p.waitForTimeout(250); return p.evaluate(() => window.heard('^step').filter((x) => !x.pos)); };
  await go(p, 'causeway');
  const w = await walk(['KeyW']), r = await walk(['KeyS', 'ShiftLeft']);
  const gap = (l) => (l.length > 2 ? (l[l.length - 1].t - l[1].t) / (l.length - 2) : 0);
  check('walking and running sound different', w.length > 2 && r.length > 2 && ids(w).every((x) => /walk$/.test(x)) && ids(r).slice(1).some((x) => /sprint$/.test(x)), `walk ${w.length} ${w[0]?.id}, run ${r.length} ${r[r.length - 1]?.id}`);
  check('running feet come faster', gap(r) > 0 && gap(r) < gap(w), `${gap(w).toFixed(2)} s, ${gap(r).toFixed(2)} s`);
  const floors = await p.evaluate(() => {
    const t = window.__t, out = {};
    for (const a of ['mudflat', 'causeway', 'pump', 'camp', 'gate']) { const s = t.world.spawns && t.world.spawns[a]; if (s) out[a] = t.surfaces.floor({ x: s.pos.x ?? s.pos[0], y: s.pos.y ?? s.pos[1], z: s.pos.z ?? s.pos[2] }); }
    let wet = null; for (let x = -40; x < 40 && !wet; x += 2) for (let z = -30; z < 40; z += 2) { const y = t.world.groundHeight(x, z); if (t.world.isWading({ x, y, z })) { wet = { x, y, z }; break; } }
    out.water = wet && t.surfaces.floor(wet); out.void = t.surfaces.floor({ x: 0, y: 900, z: 0 }); return out;
  });
  check('the floor decides the footstep', new Set(Object.values(floors)).size >= 3 && floors.water === 'water' && floors.void === 'concrete', JSON.stringify(floors));

  // doors
  const door = await p.evaluate(async () => {
    const t = window.__t, out = {}, wait = (ms) => new Promise((r) => setTimeout(r, ms));
    const free = setInterval(() => window.shut(), 40);          // people start talking when he comes near
    for (const d of t.entities.doors) {
      const area = t.world.areaAt({ x: d.def.pos[0], y: d.def.pos[1], z: d.def.pos[2] }); if (t.state.area !== area) { window.__rs.teleport(area); window.still(); await wait(200); window.shut(); }
      t.engine.position.set(d.def.pos[0] + 1.6, d.def.pos[1] + 0.05, d.def.pos[2] + 1.6); await wait(300); window.shut(); await window.until(() => t.state.area === area && !t.ui.modal, 3000);
      const was = d.unlocked; window.from(); t.entities.focused = d; d.unlocked = false; await wait(60); window.from();
      if (!d.def.key) { t.entities.focused = d; const keep = t.ui.showKeypad; t.ui.showKeypad = () => {}; t.entities.interact ? t.entities.interact(t.engine, t.state, t.ui) : 0; t.ui.showKeypad = keep; }
      await wait(200); const locked = window.heard('^door').map((x) => x.id);
      window.from(); d.unlocked = true; d.target = 1; await window.until(() => d.openAmt === 1); const open = window.heard('^door').map((x) => x.id);
      window.from(); d.target = 0; await window.until(() => d.openAmt === 0); const shut = window.heard('^door').map((x) => x.id);
      const at = window.heard('^door')[0]; out[d.def.id] = { locked, open, shut, near: !!at && !!at.pos && Math.hypot(at.pos.x - d.def.pos[0], at.pos.z - d.def.pos[2]) < 0.1, left: window.S.loops.has(d) }; d.unlocked = was;
    }
    clearInterval(free);
    return out;
  });
  const D = Object.values(door), once = (l) => new Set(l).size === l.length;
  check('doors: opening and shutting sound different, each part once', D.length > 2 && D.every((d) => d.open.length && d.shut.some((x) => /latch$/.test(x)) && !d.open.some((x) => /latch$/.test(x)) && once(d.open) && once(d.shut)), JSON.stringify(D.find((d) => !once(d.open) || !once(d.shut) || !d.open.length || !d.shut.some((x) => /latch$/.test(x))) || D[0]));
  check('doors: a locked one has its own sound', D.some((d) => d.locked.includes('door.locked')) && !D.some((d) => d.open.includes('door.locked')), JSON.stringify(D.map((d) => d.locked)));
  check('doors: hand doors and powered doors differ', D.some((d) => d.open.some((x) => /manual/.test(x))) && D.some((d) => d.open.some((x) => /motor/.test(x))), Object.keys(door).join(' '));
  check('doors are heard at the door, and their motors stop', D.every((d) => d.near && !d.left), JSON.stringify(D.map((d) => [d.near, d.left])));

  // shots
  await go(p, 'causeway');
  const shot = await p.evaluate(async () => {
    const t = window.__t, i = t.items, wait = (ms) => new Promise((r) => setTimeout(r, ms)), out = {};
    t.state.inventory.length = 0; i.addPickup({ item: 'rivet_pistol', id: 'g_t', pos: [0, 0, 0] }, t.state, t.ui); i.equipByIndex(0, t.state); await wait(400);
    const def = { gun: true, semi: true, dmg: 30, mag: 8, noise: 18, rate: 0.2, spread: 0, skill: 'sidearms' };
    t.engine.pitch = -0.7; await wait(120); window.from();
    i._gun(i.activeTool(t.state), def, t.engine, t.state, t.ui); await window.until(() => window.heard('^impact').length && window.heard('casing').length);
    out.floor = window.heard().map((x) => ({ id: x.id, d: x.pos && Math.hypot(x.pos.x - t.engine.position.x, x.pos.z - t.engine.position.z) }));
    out.holes = t.fx.bullets.holes.filter((h) => h.m.visible).length; out.brass = t.fx.bullets.cases.filter((h) => h.m.visible).length;
    window.from(); i.activeTool(t.state).ammo.mag = 0; i.activeTool(t.state).ammo.reserve = 0; i.reloadT = i.cool = 0; i._use(i.activeTool(t.state), def, t.engine, t.state, t.ui); await wait(200); out.dry = window.heard().map((x) => x.id);
    window.from(); const e = t.engine.camera.position.clone(), far = e.clone(); far.x += 1; far.z -= 14; const dir = far.clone().set(0, 0, 1);
    t.fx.fireBolt(far, dir, { hostile: true, dmg: 1, speed: 95, sfx: 'rifle.line.fire' }); await window.until(() => window.heard('pass').length, 5000);
    out.pass = window.heard('^(bullet|rifle)').map((x) => ({ id: x.id, dx: x.pos.x - e.x, dz: Math.abs(x.pos.z - e.z) })); return out;
  });
  const f = ids(shot.floor);
  check('a shot: the gun, then where it lands, once each', f.filter((x) => x === 'rivet.fire').length === 1 && f.filter((x) => /^impact/.test(x)).length === 1 && shot.floor.find((x) => /^impact/.test(x.id)).d > 0.5, JSON.stringify(shot.floor));
  check('it leaves a hole and a spent case', shot.holes === 1 && shot.brass === 1, `${shot.holes} ${shot.brass}`);
  check('an empty gun clicks', shot.dry.includes('gun.dry') && !shot.dry.includes('rivet.fire'), shot.dry.join(' '));
  const pass = shot.pass.filter((x) => x.id === 'bullet.pass');
  check('a near miss is heard going by, on its side', pass.length === 1 && pass[0].dx > 0.7 && pass[0].dz < 1.7 && shot.pass.some((x) => x.id === 'rifle.line.fire'), JSON.stringify(shot.pass));

  // hurt
  const hurt = await p.evaluate(async () => {
    const t = window.__t, wait = (ms) => new Promise((r) => setTimeout(r, ms)), out = {};
    const n = t.ai.npcs.find((x) => x.id === 'g_road'); t.engine.position.set(n.pos.x + 2, n.pos.y + 0.05, n.pos.z + 2); t.ai.update = t.ai._keep; await wait(300);
    window.from(); t.ai.damageNpc(n, 5, { lethal: true, how: 'bullet', fromPos: t.engine.position, state: t.state, ui: t.ui }); await wait(500); await wait(300); out.hit = window.heard('^(npc.pain|npc.death|bullet|body)').map((x) => x.id);
    window.from(); t.ai.damageNpc(n, 999, { lethal: true, how: 'bullet', fromPos: t.engine.position, state: t.state, ui: t.ui }); await window.until(() => window.heard('^body.weapon').length); await wait(500); out.kill = window.heard('^(npc.pain|npc.death|bullet|body)').map((x) => ({ id: x.id, t: x.t }));
    window.still(); t.state.health = 100; await wait(500); window.from(); t.damagePlayer(4, 'test', n.pos); await wait(400); out.me = window.heard('^(player|body)').map((x) => x.id);
    window.from(); t.damagePlayer(9999, 'test', n.pos); await wait(900); out.end = window.heard('^(player|body)').map((x) => x.id); out.loops = window.S.loops.size; return out;
  });
  const k = hurt.kill.map((x) => x.id), at = (re) => hurt.kill.find((x) => re.test(x.id))?.t;
  check('a hit: the round and the cry, no death', hurt.hit.includes('bullet.flesh') && hurt.hit.filter((x) => /pain/.test(x)).length === 1 && !hurt.hit.some((x) => /death|body/.test(x)), hurt.hit.join(' '));
  check('a death: one cry, then one fall, later', k.filter((x) => /death/.test(x)).length === 1 && k.filter((x) => x === 'body.fall').length === 1 && at(/fall/) - at(/death/) > 0.3, JSON.stringify(hurt.kill));
  check('being hurt and being killed sound different', hurt.me.includes('player.hit') && !hurt.me.includes('player.death') && hurt.end.filter((x) => x === 'player.death').length <= 1 && !hurt.end.includes('player.pain'), JSON.stringify([hurt.me, hurt.end]));
  check('nothing keeps running once he is down', hurt.loops === 0, String(hurt.loops));
  await p.close();

  // machines and implants
  const q = await open(); await go(q, 'pump');
  const m = await q.evaluate(async () => {
    const t = window.__t, wait = (ms) => new Promise((r) => setTimeout(r, ms)), out = {}; await wait(900);
    out.run = [...window.S.loops.values()].map((l) => l.id); window.from(); t.state.flags.pumpPowerOff = true; await wait(700); out.off = window.heard('^breaker').map((x) => x.id); out.after = [...window.S.loops.values()].map((l) => l.id);
    t.state.charge = 100; t.state.flags.awake = Object.assign({}, t.state.flags.awake, { surefoot: true }); window.from(); t.skills.primeRider(t.state, 'surefoot'); await wait(250); out.prime = window.heard('^rider').map((x) => x.id);
    window.from(); t.skills.toggleRider(t.state, 'surefoot', t.ui); await wait(250); out.on = window.heard('^rider').map((x) => x.id); window.from(); t.skills.toggleRider(t.state, 'surefoot', t.ui); await wait(250); out.offr = window.heard('^rider').map((x) => x.id);
    t.skills.toggleRider(t.state, 'surefoot', t.ui); await wait(100); window.from(); t.state.charge = 0.001; await wait(400); out.empty = window.heard('^rider').map((x) => x.id); window.__rs.teleport('camp'); window.still(); await wait(200); window.shut(); await wait(700); out.gone = [...window.S.loops.values()].map((l) => l.id); return out;
  });
  check('live water hums until the breaker is thrown', m.run.includes('hum.electric') && m.off.join() === 'breaker.off' && !m.after.includes('hum.electric'), JSON.stringify([m.run, m.off, m.after]));
  check('machines stop when he leaves', !m.gone.some((x) => /pump|hum/.test(x)), m.gone.join(' '));
  check('choosing, starting, stopping and running dry are four sounds', m.prime.join() === 'rider.prime' && m.on.includes('rider.on') && m.offr.includes('rider.off') && m.empty.includes('rider.empty') && !m.empty.includes('rider.off'), JSON.stringify([m.prime, m.on, m.offr, m.empty]));
  await q.close();

  // guards: the same walk, heard, silent, and with no library at all
  const noise = async (volume, before) => {
    const g = await open(before); await go(g, 'causeway');
    const out = await g.evaluate(async (v) => {
      const t = window.__t, got = []; t.audio.setVolume(v); const e = t.ai.emitNoise.bind(t.ai); t.ai.emitNoise = (pos, r, kind) => { got.push(kind + ':' + (+r).toFixed(3)); e(pos, r, kind); };
      const wait = (ms) => new Promise((r) => setTimeout(r, ms)), key = (type, code) => window.dispatchEvent(new KeyboardEvent(type, { code, bubbles: true }));
      key('keydown', 'KeyW'); await wait(1900); key('keydown', 'ShiftLeft'); await wait(1700); key('keyup', 'ShiftLeft'); key('keyup', 'KeyW'); await wait(200); return { kinds: [...new Set(got)].sort().join(' '), n: got.length };
    }, volume); await g.close(); return out;
  };
  const loud = await noise(0.7), mute = await noise(0), none = await noise(0.7, (g) => g.route('**/sounds/bank.json', (r) => r.fulfill({ status: 404, body: '' })));
  check('guards hear the same with the sound off or missing', loud.n > 3 && loud.kinds === mute.kinds && loud.kinds === none.kinds && Math.abs(loud.n - mute.n) <= 1 && Math.abs(loud.n - none.n) <= 1, JSON.stringify([loud, mute, none]));
  const real = errors.filter((e) => !/404/.test(e));
  check('no errors', !real.length, real.slice(0, 3).join(' | '));
} finally { await b.close(); }
process.exit(bad ? 1 : 0);
