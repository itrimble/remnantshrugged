// node tests/details.mjs [url]: hair, hands on rifles, the ferry ramp, and what the paperwork says.
import { chromium } from 'playwright';
const url = process.argv[2] || 'http://127.0.0.1:8474/';
let bad = 0;
const ok = (n, v, d = '') => { if (!v) bad++; console.log((v ? 'PASS ' : 'FAIL ') + n, v ? '' : JSON.stringify(d)); };
const b = await chromium.launch({ channel: 'chrome', args: ['--use-angle=metal', '--mute-audio'] });
const p = await b.newPage({ viewport: { width: 1280, height: 720 } }), log = [];
p.on('pageerror', (e) => log.push(e.message));
await p.addInitScript(() => { navigator.getGamepads = () => []; });
await p.route('**/src/main.js', async (r) => { const x = await r.fetch(); r.fulfill({ response: x, body: await x.text() + '\nwindow.__t={state,world,engine,ai,dialogue,ui,entities};' }); });
await p.goto(url + '?autostart=1');
await p.waitForFunction(() => window.__t && window.__rs?.state()?.position, null, { timeout: 180000 });
await p.waitForFunction(() => __t.ai.npcs.filter((n) => n.rig?.person).length > 20, null, { timeout: 60000 });
await p.waitForTimeout(2500);

// ---- hair ----
const hair = await p.evaluate(() => {
  const out = [];
  for (const n of __t.ai.npcs) {
    const ms = n.rig?.person?.meshes; if (!ms) continue;
    const head = ms.find((m) => /head/i.test(m.material.name)), strands = ms.filter((m) => /opacity/i.test(m.material.name));
    if (!head) continue;
    const Q = head.geometry.attributes.position, M = head.geometry.attributes.normal;
    for (const h of strands) {
      const P = h.geometry.attributes.position, N = h.geometry.attributes.normal; let inward = 0;
      for (let i = 0; i < P.count; i += 7) {
        let best = 0, near = Infinity;
        for (let j = 0; j < Q.count; j++) { const d = (P.getX(i) - Q.getX(j)) ** 2 + (P.getY(i) - Q.getY(j)) ** 2 + (P.getZ(i) - Q.getZ(j)) ** 2; if (d < near) { near = d; best = j; } }
        if (N.getX(i) * M.getX(best) + N.getY(i) * M.getY(best) + N.getZ(i) * M.getZ(best) < 0) inward++;
      }
      if (inward || h.material.color.getHex() !== 0xffffff) out.push([n.id, inward, h.material.color.getHexString()]);
    }
  }
  return out;
});
ok('hair is lit from outside the head and keeps its own colour', !hair.length, hair.slice(0, 6));

// ---- hands ----
const hands = () => p.evaluate(() => {
  const V = __t.engine.position.clone().constructor, out = [];
  for (const n of __t.ai.npcs) {
    if (!n.rig?.gun || !n.rig.person || n.gone || ['dead', 'unconscious'].includes(n.state)) continue;
    const g = n.rig.gun, tip = (side, i) => { let t = null; n.rig.person.scene?.traverse?.((o) => { if (o.name === `Bip01_${side}_Finger${i}2`) t = o; }); if (!t) n.mesh.traverse((o) => { if (o.name === `Bip01_${side}_Finger${i}2`) t = o; }); return g.worldToLocal(t.getWorldPosition(new V())); };
    g.updateWorldMatrix(true, false);
    // fingers 2 to 4 have to end up beside the metal: the pistol grip for one hand, the fore-end for the other
    const far = (v, at) => Math.hypot(v.x - at[0], v.y - at[1], at[2] === null ? 0 : v.z - at[2]);
    const r = Math.max(...[2, 3, 4].map((i) => far(tip('R', i), [0, -0.03, 0]))), l = Math.max(...[2, 3, 4].map((i) => far(tip('L', i), [0, 0.045, null])));
    out.push([n.id, +r.toFixed(3), +l.toFixed(3)]);
  }
  return out;
});
const carry = await hands(), loose = (list) => list.filter(([, r, l]) => r > 0.075 || l > 0.075);
ok('everyone with a rifle has both hands closed on it', carry.length > 8 && !loose(carry).length, loose(carry));

await p.evaluate(() => { window.__aim = setInterval(() => { for (const n of __t.ai.npcs) if (n.rig?.gun) n.telegraph = 1; }, 8); });
await p.waitForTimeout(2500);
const aim = await hands();
await p.evaluate(() => { clearInterval(window.__aim); for (const n of __t.ai.npcs) if (n.rig?.gun) n.telegraph = 0; });
ok('and both hands stay closed on it when they take aim', aim.length > 8 && !loose(aim).length, loose(aim));

// ---- the ferry ramp ----
const ramp = await p.evaluate(() => {
  const { world, engine } = __t, V = engine.position.clone().constructor;
  const hull = world.colliders.find((c) => c.geometry.parameters?.width === 6.4 && c.geometry.parameters?.depth === 22);
  hull.updateMatrixWorld(true);
  const ray = engine._ray.clone(), at = (x, z) => { const v = new V(x, 1.3, z).applyMatrix4(hull.matrixWorld); ray.origin.set(v.x, v.y + 1, v.z); ray.direction.set(0, -1, 0); const h = engine.octree.rayIntersect(ray); return h ? h.position.y - v.y : -9; };
  const steps = []; for (let x = -0.6; x <= 0.61; x += 0.2) steps.push(+at(x, 11.06).toFixed(3));
  let over = 0, where = null; for (let x = -0.9; x <= 0.91; x += 0.15) for (let z = 9.5; z < 10.95; z += 0.1) { const h = at(x, z); if (h > over) { over = h; where = [x, z]; } }
  return { steps, over: +over.toFixed(3), where };
});
ok('the ramp meets the deck level across its whole width', ramp.steps.every((s) => Math.abs(s) < 0.06), ramp);
ok('no part of the ramp comes up through the deck', ramp.over < 0.05, ramp);

// ---- paperwork ----
const paper = await p.evaluate(async () => {
  const W = await import('./src/work_orders.js'), K = await import('./src/wake.js'), S = await import('./src/story_world.js'), L = await import('./src/level_data.js');
  const st = (o) => ({ area: 'pump', health: 100, flags: {}, story: {}, workOrders: [], ...o }), r = {};
  let s = st(); W.recordWorkOrder(s, 'WORK ORDER 4471/3 · Open breaker B-2 · ACCEPTED I. VARGA 00:41');
  s.story.b2 = 'cut'; W.syncWorkOrders(s); r.signed = s.workOrders[0].ticked; s.story.b2 = ''; W.syncWorkOrders(s); r.undone = s.workOrders[0].ticked;
  s = st(); W.recordWorkOrder(s, 'NOTE FILED · I. VARGA 23:31'); r.late = s.workOrders[0].stamp;
  s.area = 'camp'; W.recordWorkOrder(s, 'NOTE FILED · I. VARGA 23:31'); r.once = s.workOrders.length + s.workOrders[0].stamp;
  s = st({ area: 'mudflat' }); W.recordWorkOrder(s, 'NOTE FILED · I. VARGA 23:31'); r.first = s.workOrders[0].stamp;
  const c = { area: 'camp', oake: 'threat' }; r.goal = S.objectiveFor({ story: c, flags: {} }); r.goalRead = S.objectiveFor({ story: c, flags: { note_note_oake_sermon: true } });
  const say = (id, o) => K.spoken ? K.spoken(st(o), id).say : K.WAKES[id].say;
  r.well = say('mend', { health: 100 }); r.hurt = say('mend', { health: 30 });
  r.blank = say('steady', { story: { count: 'refused' } }); r.told = say('steady', { story: { count: 'told' } });
  const src = async (f) => (await fetch('src/' + f)).text();
  r.reloc = (await Promise.all(['level_data.js', 'hacking.js', 'materials.js', 'story_world.js'].map(src))).join('\n').match(/[^\n]*(?:SUMP|G3 DRIVE)[^\n]*4471[^\n]*/g);
  r.sign = /addSign\([^\n]*G3 DRIVE/.test(await src('props.js'));
  r.title = [/Pilgrim Camp/.test(await src('hud.js')), /Pilgrim Camp/.test(await src('main.js'))];
  return r;
});
ok('pulling the breaker signs the order, pushing it back in takes that away', paper.signed && !paper.undone, paper);
ok('the tape is filed once, at the time it was heard', paper.first.endsWith('23:31') && !paper.late.endsWith('23:31') && paper.once === '1' + paper.late, paper);
ok('the goal names the door code only after the sermon was read', !/8093/.test(paper.goal) && /8093/.test(paper.goalRead), paper);
ok('Mend says you are bleeding only when you are', !/bleeding/.test(paper.well) && /bleeding/.test(paper.hurt), paper);
ok('Steady gives thanks for the headcount only if one was given', !/headcount/.test(paper.blank) && /headcount/.test(paper.told), paper);
ok('the relocated motor supply has its own order number', !paper.reloc, paper.reloc);
ok('the sign over the breaker keeps the secret', !paper.sign);
ok('the fourth area is called the turbine hall', !paper.title.some(Boolean));

// searching the ferry files the tape too
const found = await p.evaluate(() => {
  const { state } = __t, w = __rs.storyWorld || null; state.story.nadia = 'dead'; state.story.renn = '';
  const t = __t.entities.secTargets.find((e) => /recorder/i.test((typeof e.ent?.label === 'function' ? e.ent.label() : '') || '')); if (!t) return 'no recorder';
  t.ent.act(__t.engine, state, __t.ui); return (state.workOrders || []).map((o) => o.body);
});
ok('taking the recorder from the ferry files it as well', Array.isArray(found) && found.includes('NOTE FILED'), found);

// ---- every implant message, in both voices ----
const wake = await p.evaluate(async () => {
  const { WAKES } = await import('/src/wake.js'), { barks } = await (await fetch('/voices/lines.json')).json(), gone = [];
  for (const [id, w] of Object.entries(WAKES)) for (const m of [id, w.alt?.id].filter(Boolean)) for (const v of ['mara', 'desk']) {
    const f = barks[v + '_' + m], r = f && await fetch('/voices/' + f); if (!r?.ok || (await r.arrayBuffer()).byteLength < 8000) gone.push(v + '_' + m);
  }
  return gone;
});
ok('every implant message has a recording from Mara and from the desk', !wake.length, wake);

// ---- the file Calder chose him from ----
const file = await p.evaluate(async () => {
  const t = __t, w = (ms) => new Promise((r) => setTimeout(r, ms)), it = t.entities.items.find((i) => i.def?.id === 'note_harrow'); if (!it) return null;
  const q = it.group.position; if (t.ui.modal) t.ui.hideModal(true); t.engine.invulnerable = true; t.engine.teleport(q.clone().set(q.x, 3.2, q.z - 1.6), Math.PI);
  for (let k = 0; k < 14; k++) { if (t.ui.modal === 'dlg') t.dialogue._close(false); if (t.ui.menu) t.ui.hideMenus(); if (!t.ui.modal) t.engine.setPaused(false); await w(150); }
  t.engine.pitch = -0.55; await w(300); const seen = t.entities.focused === it; window.__shot = true; await w(400);
  if (seen) t.entities.interact(t.engine, t.state, t.ui); await w(200);
  const text = document.querySelector('#note-modal')?.textContent || document.body.innerText; t.ui.hideModal(true);
  t.ui.modals._invState = t.state; return { seen, reads: /HARROW STREET TENEMENT/.test(text) && /ASSESSMENT: SUITABLE/.test(text), kept: t.ui.modals._noteDefs(t.state).some((n) => n.id === 'note_harrow' && n.def) };
});
ok('his file can be found in the gate hall, read, and read again from the pack', file && file.seen && file.reads && file.kept, file);
ok('no script errors', !log.length, log);
await b.close();
console.log(bad ? bad + ' FAILED' : 'ALL PASS'); process.exit(bad ? 1 : 0);
