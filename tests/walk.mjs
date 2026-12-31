// A robot plays the level from the pier to an ending the way a person would: it walks,
// opens doors, looks at things and presses F. It never teleports, and it can be hurt.
// ROUTE=talk (the default), peace, witness, force, quiet, kit, pledge, office, hands or terminal. The last two
// earn the same credentials and finish at the shrine or at the Gate node.
// ROUTE=quiet node tests/walk.mjs [url] [picture folder]
// Set CAMPAIGN_ARCHIVE to also cross into High Water and export the player's notebook.
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');
const url = process.argv[2] || 'http://127.0.0.1:8474/', shots = process.argv[3];
const b = await chromium.launch({ headless: true, channel: 'chrome', args: ['--use-angle=metal', '--mute-audio'] });
const terminal = process.env.ROUTE === 'terminal';
const witness = process.env.ROUTE === 'witness';
const answer = { pledge: 'If I have anything to do with it.', office: 'Ask Calder.' }[process.env.ROUTE];
const kit = process.env.ROUTE === 'kit' || !!answer;
const ROUTE = terminal ? 'hands' : witness ? 'peace' : kit ? 'quiet' : process.env.ROUTE || 'talk';
const errors = []; let bad = 0, n = 0;
const p = await b.newPage({ viewport: { width: 1280, height: 720 } });
p.on('pageerror', (e) => errors.push(e.message));
await p.addInitScript(() => { navigator.getGamepads = () => []; });
await p.route('**/src/main.js', async (r) => { const q = await r.fetch(); await r.fulfill({ response: q, body: (await q.text()) + '\nwindow.__t={engine,state,ui,items,dialogue,ai,entities,world,skills};window.__sec=security;' }); });
const archive = process.env.CAMPAIGN_ARCHIVE;
await p.goto((archive ? new URL('design/Low-Water.html', url).href : url) + '?autostart=1');
await p.waitForFunction(() => window.__t && window.__rs?.state()?.position, null, { timeout: 180000 });
await p.evaluate((ROUTE) => {
  const crawls = ROUTE !== 'talk' && ROUTE !== 'peace', low = new Set();
  const { engine, entities, ai, ui } = window.__t, G = 0.4, blocked = new Map();
  const V = engine.position.clone().constructor, ray = engine._ray.clone(), cap = engine.capsule.clone(), R = cap.radius;
  // The floor under a point, or null if a standing person does not fit there.
  const stand = (x, z, y) => {
    ray.origin.set(x, y + 0.75, z); ray.direction.set(0, -1, 0);
    const h = engine.octree.rayIntersect(ray); if (!h) return null;
    const f = y + 0.75 - h.distance; if (f > y + 0.42 || f < y - 2.6) return null;
    cap.start.set(x, f + R + 0.16, z); cap.end.set(x, f + 1.75 - R, z); cap.radius = R * 0.92;
    let c = engine.octree.capsuleIntersect(cap); if (!c || c.depth <= 0.05) return f; if (!crawls) return null;
    cap.start.set(x, f + R + 0.12, z); cap.end.set(x, f + 1.1 - R, z); if (cap.end.y < cap.start.y) cap.end.y = cap.start.y + 0.01;   // on his knees
    c = engine.octree.capsuleIntersect(cap); if (c && c.depth > 0.05) return null; low.add(Math.round(x / G) + ',' + Math.round(z / G) + ',' + Math.round(f)); return f;
  };
  // Someone sneaking has watched the rounds for a while: how much of the time is this spot looked at?
  const SNEAK = ROUTE === 'quiet' || ROUTE === 'hands'; let rounds = [], heat = new Map(), where = null;
  // A stop releases movement, not the crouch key. Taking a screenshot or
  // reading a prompt on the pump landing used to stand him up in view.
  const stopWalking = () => __rs.setInput(SNEAK ? { crouch: true } : null);
  const watched = (x, z) => {
    const area = window.__t.state.area;
    if (where !== area) {
      where = area; heat = new Map(); rounds = [];
      for (const m of ai.npcs) { if (!m.armed || m.gone || m.area !== area || ['dead', 'unconscious'].includes(m.state)) continue;
        const keep = [m.pos.clone(), m.yaw, m.wp, m.pauseT, m._slide, ai._t], poses = [];
        for (let k = 0; k < 40; k++) { for (let q = 0; q < 24; q++) { ai._t += 0.05; ai._patrol(m, 0.05); } poses.push([m.pos.clone(), m.yaw]); }
        m.pos.copy(keep[0]); [, m.yaw, m.wp, m.pauseT, m._slide, ai._t] = keep; rounds.push([m, poses]); }
    }
    const k = Math.round(x) + ',' + Math.round(z); if (heat.has(k)) return heat.get(k);
    const y = engine.position.y, grace = ai.causewayGrace, low = engine.crouchActive; let n = 0; ai.causewayGrace = false; engine.crouchActive = true;   // the few quiet seconds on arrival do not last
    for (const [m, poses] of rounds) { const at = m.pos.clone(), yaw = m.yaw; for (const [q, w] of poses) { m.pos.copy(q); m.yaw = w; if (ai._perceive(m, engine, { x: Math.round(x), y, z: Math.round(z) }) !== null) n += 1 / poses.length; } m.pos.copy(at); m.yaw = yaw; }
    ai.causewayGrace = grace; engine.crouchActive = low; heat.set(k, n); return n;
  };
  // Where a working turret has a clear line to someone crouched. It turns, so anywhere in front of it counts.
  const guns = new Map(), aimed = (x, z) => { const S = window.__sec; let n = 0; for (const d of S.devices) { if (d.kind !== 'turret' || d.dead || d.friendly || d.area !== window.__t.state.area || !S._powered(d) || Math.hypot(x - d.pos.x, z - d.pos.z) > 20.5) continue;
    const k = d.id + Math.round(x * 2) + ',' + Math.round(z * 2) + ',' + Math.round(engine.position.y); if (!guns.has(k)) { const w = Math.abs(((Math.atan2(x - d.pos.x, z - d.pos.z) - d.baseYaw + 9 * Math.PI) % (2 * Math.PI)) - Math.PI); guns.set(k, w < 1.6 && S.fx.hasLOS(new V(d.pos.x, d.pos.y + 1.4, d.pos.z), new V(x, engine.position.y + 0.8, z)) ? 1 : 0); } n += guns.get(k); } return n; };
  // Varga can see a tripwire and a turret, so he avoids them when there is another way.
  const danger = (x, z) => { let c = 0; for (const d of window.__sec.devices) { if (d.dead || d.disarmed) continue;
    if (d.kind === 'tripwire' && Math.abs(x - d.x) < 0.5 && z > Math.min(d.z0, d.z1) - 0.5 && z < Math.max(d.z0, d.z1) + 0.5) c += 40;
    if (d.kind === 'turret' && Math.hypot(x - d.pos.x, z - d.pos.z) < 9) c += 3; }
    if (SNEAK) { c += 14 * watched(x, z) + 5 * aimed(x, z); for (const m of ai.npcs) if (!m.gone && !m.armed && Math.hypot(m.pos.x - x, m.pos.z - z) < 1.1) c += 20;   // round people, not into them
      if (window.__t.state.area === 'pump' && z < -43 && x > 48 && x < 76) c += 4; }   // not along the very edge
    return c; };
  // A camera's cone and the drone's lamp are lit, so he can see where they point and where they will point next.
  const sec = window.__sec, A = new V(), B = new V();
  const lit = (x, y, z, soon = 0) => sec.devices.some((d) => {
    if (d.dead || d.friendly || d.area !== window.__t.state.area || !['camera', 'drone'].includes(d.kind) || !sec._powered(d)) return false;
    const dx = x - d.pos.x, dz = z - d.pos.z, far = Math.hypot(dx, dz); if (far > 16.8) return false;
    const cam = d.kind === 'camera', yaw = !cam ? d.mesh.rotation.y : d.syncSweep ? d.yaw : d.baseYaw + Math.sin((sec.elapsed + soon) * d.sweepSpeed + d.phase) * d.sweepArc;
    if ((Math.sin(yaw) * dx + Math.cos(yaw) * dz) / Math.max(0.001, far) < Math.cos((cam ? 37 : 60) * Math.PI / 180) && (cam || far > 9)) return false;   // a drone that close may turn round
    if (cam) d.head.getWorldPosition(A); else A.set(d.pos.x, d.pos.y + 0.9, d.pos.z);
    return sec.fx.hasLOS(A, B.set(x, y + 0.8, z)); });
  // Someone sneaking watches who is looking: he waits for a head to turn, and steps back when he is noticed.
  const eyes = (x, y, z) => ai.npcs.some((m) => m.armed && !m.gone && !['dead', 'unconscious'].includes(m.state) && m.area === window.__t.state.area && ai._perceive(m, engine, { x, y, z }) !== null);
  const beat = () => { const at = [], on = ai.npcs.filter((m) => m.armed && !m.gone && m.state === 'patrol' && m.area === window.__t.state.area);
    for (const m of on) { const keep = [m.pos.clone(), m.yaw, m.wp, m.pauseT, m._slide, ai._t]; for (let k = 0; k <= 12; k++) { (at[k] ||= []).push([m, m.pos.clone(), m.yaw]); for (let q = 0; q < 10; q++) { ai._t += 0.05; ai._patrol(m, 0.05); } } m.pos.copy(keep[0]); [, m.yaw, m.wp, m.pauseT, m._slide, ai._t] = keep; }
    return (x, y, z, soon) => (at[Math.min(12, Math.round(soon * 2))] || []).some(([m, q, w]) => { const p0 = m.pos.clone(), y0 = m.yaw; m.pos.copy(q); m.yaw = w; const s = ai._perceive(m, engine, { x, y, z }) !== null; m.pos.copy(p0); m.yaw = y0; return s; }); };
  const noticed = () => Math.max(0, ...ai.npcs.filter((m) => m.armed && !m.gone && m.area === window.__t.state.area && !['dead', 'unconscious'].includes(m.state)).map((m) => m.awareness));
  const K = (i, j, y) => i + ',' + j + ',' + Math.round(y / 0.6);
  const plan = (tx, ty, tz, near) => {
    const P = engine.position, s = { i: Math.round(P.x / G), j: Math.round(P.z / G), y: P.y, g: 0 }, open = [s], seen = new Map([[K(s.i, s.j, s.y), 0]]);
    const H = (n) => Math.hypot(n.i * G - tx, n.j * G - tz); s.f = H(s); let best = s, count = 0;
    while (open.length && count++ < 60000) {
      let k = 0; for (let q = 1; q < open.length; q++) if (open[q].f < open[k].f) k = q;
      const c = open.splice(k, 1)[0], d = H(c); if (d + Math.abs(c.y - ty) < H(best) + Math.abs(best.y - ty)) best = c;
      if (d < near && Math.abs(c.y - ty) < 1.7) { best = c; best.hit = true; break; }
      for (const [a, e] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]]) {
        const i = c.i + a, j = c.j + e, y = stand(i * G, j * G, c.y); if (y == null) continue;
        ray.origin.set(c.i * G, c.y + 0.55, c.j * G); ray.direction.set(a, 0, e).normalize(); const wall = engine.octree.rayIntersect(ray); if (wall && wall.distance < Math.hypot(a, e) * G + 0.05) continue;   // not through a box
        if (a && e && (stand((c.i + a) * G, c.j * G, c.y) == null || stand(c.i * G, (c.j + e) * G, c.y) == null)) continue;
        const id = K(i, j, y), g = c.g + Math.hypot(a, e) * G * (1 + (blocked.get(i + ',' + j) || 0) * 12) + Math.abs(y - c.y) + danger(i * G, j * G) + (SNEAK && y < 2.9 && i * G > 48 && i * G < 82 && !window.__t.state.flags.pumpPowerOff ? 60 : 0); /* live water */ if (seen.has(id) && seen.get(id) <= g) continue;
        seen.set(id, g); open.push({ i, j, y, g, f: g + Math.hypot(i * G - tx, j * G - tz), from: c });
      }
    }
    const path = []; for (let c = best; c; c = c.from) path.unshift([c.i * G, c.y, c.j * G]); return { path, hit: !!best.hit };
  };
  const face = (x, z) => { engine.yaw = Math.atan2(engine.position.x - x, engine.position.z - z); };
  const wait = (ms) => new Promise((r) => setTimeout(r, ms)), key = () => { window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyF', key: 'f', bubbles: true })); window.dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyF', key: 'f', bubbles: true })); };
  const at = (e) => { const q = e.pick || (e.picks && e.picks[0]), v = new V(); if (!q) return null; q.updateWorldMatrix(true, false); q.geometry.boundingBox || q.geometry.computeBoundingBox(); q.geometry.boundingBox.getCenter(v); return q.localToWorld(v); };
  window.find = (id) => entities.items.find((e) => e.def.id === id) || who(id);
  const who = (id) => { const m = ai.npcs.find((v) => v.dialogueId === id), t = m && m.rig && entities.npcTargets.find((q) => q.pick === m.rig.pick); return t ? { type: 'npc', pick: t.pick, ent: t.ent, mind: () => ({ state: m.state, gone: !!m.gone, can: t.active() }) } : null; };
  // Look straight at a thing until the game itself offers it.
  const look = async (e) => { for (let k = 0; k < 14; k++) { const v = at(e), c = engine.camera.position; const o = [[0, 0], [0, 0.15], [0, -0.15], [0.1, 0], [-0.1, 0]][k % 5];
    engine.yaw = Math.atan2(c.x - v.x, c.z - v.z) + o[0]; engine.pitch = Math.atan2(v.y - c.y, Math.hypot(v.x - c.x, v.z - c.z)) + o[1]; await wait(90); if (entities.focused && (entities.focused === e || entities.focused === e.ent)) return true; } return false; };
  // Varga fires back at visible attackers with the mouse button.
  window.shots = 0; const v0 = new V();
  const threat = () => { const c = engine.camera.position; let best = null, bd = 26;
    for (const m of ai.npcs) { if (ROUTE === 'quiet' || ROUTE === 'hands' || ROUTE === 'peace') break; if (m.gone || !m.armed || !m.rig || !(m.state === 'alert' || (ROUTE === 'force' && m.faction === 'sluice' && !['dead', 'unconscious'].includes(m.state)))) continue; const d = m.pos.distanceTo(c); if (d > bd) continue; if (m.state !== 'alert' && d > 15) continue; if (entities.doors.some((q) => q.openAmt < 0.5 && ray.origin.copy(c) && ray.direction.copy(m.pos).setY(m.pos.y + 1.15).sub(c).normalize() && ray.intersectBox(q._box, v0) && v0.distanceTo(c) < d)) continue;
      const v = m.pos.clone(); v.y += 1.15; ray.origin.copy(c); ray.direction.copy(v).sub(c).normalize(); const h = engine.octree.rayIntersect(ray); if (h && h.distance < d - 0.6) continue; best = m; bd = d; }
    // A turret or a drone that means him harm is a target too.
    if (!best && ROUTE === 'force') for (const q of window.__sec.devices) { if (!['turret', 'drone'].includes(q.kind) || q.dead || q.friendly || q.area !== window.__t.state.area) continue; const v = q.pos.clone(); v.y += q.kind === 'turret' ? 1.2 : 0.8; const d = v.distanceTo(c); if (d > 24) continue;
      ray.origin.copy(c); ray.direction.copy(v).sub(c).normalize(); const h = engine.octree.rayIntersect(ray); if (h && h.distance < d - 0.6) continue; best = { pos: { x: v.x, y: v.y - 1.2, z: v.z }, id: q.id }; bd = d; }
    return best; };
  const btn = (t) => { for (const el of [document.querySelector('canvas')]) el.dispatchEvent(new MouseEvent(t, { button: 0, buttons: t === 'mousedown' ? 1 : 0, bubbles: true })); };
  const fight = async () => {
    const { state, items } = window.__t, k = state.inventory.findIndex((q) => q.id === 'rivet_pistol'); if (k < 0 || !threat()) return; __rs.setInput(null);
    items.equipByIndex(k, state); const t0 = performance.now(); let m;
    while ((m = threat()) && performance.now() - t0 < 25000 && !ui.modal) {
      const c = engine.camera.position, v = m.pos; engine.yaw = Math.atan2(c.x - v.x, c.z - v.z); engine.pitch = Math.atan2(v.y + 1.2 - c.y, Math.hypot(v.x - c.x, v.z - c.z));
      const g = state.inventory[k]; if (!g || !g.ammo) return; if (g.ammo.mag < 1) { if (!g.ammo.reserve) return; window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyR', key: 'r', bubbles: true })); window.dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyR', key: 'r', bubbles: true })); await wait(1500); continue; }
      await wait(60); btn('mousedown'); await wait(50); btn('mouseup'); window.shots++; await wait(260);
    }
  };
  const chased = () => ai.npcs.some((m) => m.state === 'alert' && m.armed && m.area === window.__t.state.area) || sec.devices.some((d) => d.kind === 'drone' && d.state === 'chase' && !d.dead && !d.friendly && d.area === window.__t.state.area);
  window.walk = async (x, y, z, near = 1.2, limit = 90) => {
    if (SNEAK) limit *= 5;
    const t0 = performance.now(); let tries = 0, safe = null, held = 0, ahead = null, aheadAt = 0, waited = 0;
    while (performance.now() - t0 < limit * 1000) {
      const { path, hit } = plan(x, y, z, near); if (path.length < 2) return { ok: hit, why: 'no way on', at: engine.position.toArray() };
      let still = performance.now(), last = engine.position.clone(); const area = window.__t.state.area;
      for (let i = 1; i < path.length;) {
        const P = engine.position, w = path[i], d = Math.hypot(P.x - w[0], P.z - w[2]);
        if (d < 0.3 && Math.abs(P.y - w[1]) < 1.2) { i++; continue; }
        if (d < 0.45 && P.y - w[1] >= 1.2 && performance.now() - still < 900) {   // above it: keep going the same way until he is off the edge
          const u = path[i - 1]; face(P.x + (w[0] - u[0]) * 4, P.z + (w[2] - u[2]) * 4); __rs.setInput({ moveZ: 1, crouch: SNEAK }); await wait(16);
          if (P.distanceTo(last) > 0.25) { last.copy(P); still = performance.now(); } continue;
        }
        if (ui.modal) { stopWalking(); return { ok: true, talk: true }; }
        const S = window.__t.state; if (S.health > 0 && S.health <= 50 && S.inventory.some((q) => q.id === 'med_kit')) {   // badly hurt: open the pack and use one, then carry on
          stopWalking(); ui.modals.showInv(S, 0); await wait(250); [...document.querySelectorAll('#inv-modal .ps-tile')].find((e) => /med kit/i.test(e.textContent))?.click(); await wait(250);
          if (ui.modal) ui.hideModal(); await wait(200); window.patched = (window.patched || 0) + 1; still = performance.now(); if (S.health <= 50 && window.patched > 8) return { ok: false, why: 'the med kit would not work' }; continue;
        }
        if (SNEAK && window.__t.state.area !== area) { tries--; break; }   // a new place, new guards: look again before going on
        if (threat()) { await fight(); still = performance.now(); }
        if (SNEAK) {
          const t = performance.now(), seen = eyes(P.x, P.y, P.z), near = lit(P.x, P.y, P.z) || lit(P.x, P.y, P.z, 0.8), here = seen || near, hunted = chased();
          if (!ahead || t - aheadAt > 400) { ahead = beat(); aheadAt = t; } let open = false; for (let q = i; q < Math.min(path.length, i + 24); q++) { const u = path[q], soon = (q - i) * 0.21; if (eyes(u[0], u[1], u[2]) || ahead(u[0], u[1], u[2], soon) || ahead(u[0], u[1], u[2], soon + 1) || lit(u[0], u[1], u[2], soon) || lit(u[0], u[1], u[2], soon + 0.5)) { open = true; break; } if (q > i + 2 && watched(u[0], u[2]) < 0.05) break; }   // is the way clear as far as the next good shadow?
          const back = safe && Math.hypot(P.x - safe[0], P.z - safe[1]) > 0.35; if (!here && noticed() < 0.2 && watched(P.x, P.z) < 0.3) safe = [P.x, P.z];
          if (hunted) held = 0;
          else if (here && back && (near || noticed() > 0.3)) { held ||= t; if (t - held < 110000) { face(safe[0], safe[1]); __rs.setInput({ moveZ: 1, crouch: true }); still = t; await wait(16); continue; } }
          else if (!here && waited < 150000 && (open || noticed() > 0.05)) { held ||= t; waited += 60; if (t - held < 110000) { __rs.setInput({ crouch: true }); still = t; await wait(60); continue; } }
          else held = 0;
        }
        face(w[0], w[2]); engine.pitch = 0; const duck = ROUTE === 'quiet' || (SNEAK && !chased()) || [0, 1, 2, 3].some((q) => { const u = path[Math.min(path.length - 1, i + q)]; return low.has(Math.round(u[0] / G) + ',' + Math.round(u[2] / G) + ',' + Math.round(u[1])); });
        __rs.setInput({ moveZ: d < 0.5 ? 0.6 : 1, run: !duck && d > 0.5, crouch: duck }); await wait(16);
        if (P.distanceTo(last) > 0.25) { last.copy(P); still = performance.now(); }
        if (performance.now() - still > (SNEAK ? 1500 : 900)) {   // stuck: a shut door, a person, or a bad corner
          stopWalking(); const door = entities.items.find((e) => e.type === 'door' && e.openAmt < 0.5 && Math.hypot(e.def.pos[0] - P.x, e.def.pos[2] - P.z) < 3);
          if (door) return { ok: false, door: door.def.id, open: door.unlocked, at: P.toArray() };
          blocked.set(Math.round(w[0] / G) + ',' + Math.round(w[2] / G), (blocked.get(Math.round(w[0] / G) + ',' + Math.round(w[2] / G)) || 0) + 1);
          if (SNEAK) { const u = path[Math.max(0, i - 4)]; face(u[0], u[2]); __rs.setInput({ moveZ: 1, crouch: true }); await wait(400); break; }
          __rs.setInput({ moveZ: -1, moveX: tries % 2 ? 1 : -1 }); await wait(260); break;
        }
        if (performance.now() - t0 > limit * 1000) break;
      }
      stopWalking(); const P = engine.position; if (Math.hypot(P.x - x, P.z - z) < near + 0.4 && Math.abs(P.y - y) < 1.9) return { ok: true };
      if (++tries > (SNEAK ? 60 : 14)) break;
    }
    stopWalking(); return { ok: false, why: 'gave up', at: engine.position.toArray() };
  };
  window.use = async (id, limit = 90) => {
    const e = window.find(id); if (!e) return { ok: false, why: 'not in the level' };
      for (let k = 0; k < 6; k++) {
      if (e.type === 'door' && e.openAmt > 0.9) return { ok: true, already: true };
      const v = at(e), y = Math.min(v.y, e.type === 'npc' ? v.y - 0.9 : v.y - 0.8), w = await window.walk(v.x, y, v.z, 2.3 - k * 0.3, limit);
      if (w.door && w.door !== id) return w; if (ui.modal) return { ok: true, opened: ui.modal };
      await fight(); if (await look(e)) { const open = e.openAmt; key(); await wait(500); return { ok: true, opened: ui.modal, prompt: open }; }
    }
    return { ok: false, why: 'the game never offered it', mind: e.mind && e.mind(), at: engine.position.toArray(), thing: at(e).toArray() };
  };
  window.look1 = look; window.hurt = []; let hp = __rs.state().health;
  window.seen = new Set(); setInterval(() => { for (const m of ai.npcs) if (m.state === 'alert' && m.armed) window.seen.add(m.id); }, 100);
  setInterval(() => { const s = __rs.state(); if (s.health < hp - 0.5) { const near = ai.npcs.filter((m) => !m.gone && (m.state === 'alert' || m.state === 'attack' || m.hostile)).map((m) => m.id + ':' + m.state + '@' + Math.round(m.pos.distanceTo(engine.position))); window.hurt.push([Math.round(hp - s.health), s.area, engine.position.toArray().map((v) => +v.toFixed(1)).join(' '), document.getElementById('toast')?.textContent.slice(-110), near.join(' ')]); } hp = s.health; }, 30);
}, ROUTE);
const say = (ok, what, more = '') => { if (!ok) bad++; console.log(ok ? 'PASS' : 'FAIL', what, more); };
const snap = async (w) => shots && p.screenshot({ path: `${shots}/walk-${String(++n).padStart(2, '0')}-${w}.jpg`, type: 'jpeg', quality: 80 });
const st = () => p.evaluate(() => { const s = __rs.state(); return { area: s.area, hp: Math.round(s.health), pos: [s.position.x, s.position.y, s.position.z].map((v) => +v.toFixed(1)), goal: s.objective, ending: s.ending, modal: __t.ui.modal }; });
const picked = new Set();
// Talk like a curious person: prefer what we were told to prefer, then anything not said yet.
async function chat(want = []) {
  const who = (await p.evaluate(() => __rs.line()))?.who; let turns = 0;
  for (; turns < 40; turns++) {
    const l = await p.evaluate(() => __rs.line()); if (!l) break;
    const answers = ROUTE === 'peace' && l.id === 'lineCamp'
      ? ['Forty-three', 'It says zero.', 'Change it.', witness ? 'under water' : '[Close the line.]'] : want;
    let i = l.options.findIndex((o) => answers.some((w) => o.text.includes(w)));
    if (i < 0) i = l.options.findIndex((o) => !picked.has(l.id + l.node + o.text)); if (i < 0) i = l.options.length - 1;
    picked.add(l.id + l.node + l.options[i]?.text); await p.evaluate((k) => __rs.choose(k), i); await p.waitForTimeout(120);
  }
  console.log('     talked to', who, turns, 'turns'); return turns;
}
const close = async () => { for (let i = 0; i < 4 && await p.evaluate(() => __t.ui.modal && __t.ui.modal !== 'dlg' && __t.ui.modal !== 'ending'); i++) { await p.keyboard.press('Escape'); await p.waitForTimeout(250); } };
// Do one thing, opening whatever door is in the way first.
async function heal() {   // use a med kit through the pack, the way a player does it
  for (let k = 0; k < 4; k++) {
    const had = await p.evaluate(() => { const t = __t, i = t.state.inventory.findIndex((q) => q.id === 'med_kit'); if (t.state.health > 65 || i < 0 || t.ui.modal) return null; t.ui.modals.showInv(t.state, 0); return t.state.health; });
    if (had == null) return; await p.waitForTimeout(250);
    await p.evaluate(() => [...document.querySelectorAll('#inv-modal .ps-tile')].find((e) => /med kit/i.test(e.textContent))?.click()); await p.waitForTimeout(250);
    await p.keyboard.press('Escape'); await p.waitForTimeout(300); console.log('     healed', Math.round(had), 'to', (await st()).hp);
  }
}
async function go(id, what, want) {
  await heal();
  for (let k = 0; k < 6; k++) {
    const r = await p.evaluate((i) => window.use(i), id), s = await st();
    if (r.door) { await go(r.door, 'open ' + r.door); await p.waitForTimeout(1600); if (bad > 3) return false; continue; }
    if (s.modal === 'dlg') { const l = await p.evaluate(() => __rs.line()); await snap(l.id); await chat(want); if (!r.opened || r.opened === 'dlg') { if (l.id === id || id.includes(l.id) || r.prompt !== undefined || /shrine|ledger/.test(id)) { say(true, what, JSON.stringify(await st())); return true; } continue; } }
    if (s.modal === 'downed') { await snap('downed'); say(false, what, 'was knocked down ' + JSON.stringify(s)); throw new Error('downed'); }
    if (r.ok) await snap(id); say(r.ok, what, JSON.stringify(r.ok ? s : { ...r, ...s })); return r.ok;
  }
  say(false, what, 'kept being interrupted'); return false;
}
export { p, go, chat, close, st, say, snap };
const code = async (c) => { for (const k of c) await p.keyboard.press(k); await p.keyboard.press('Enter'); await p.waitForTimeout(500); };
const to = async (x, y, z, what, limit) => { for (let k = 0; k < 5; k++) { const r = await p.evaluate((a) => window.walk(...a), [x, y, z, 0.9, limit]); if (r.door) { await go(r.door, 'open ' + r.door); await p.waitForTimeout(1600); continue; } if ((await st()).modal === 'downed') { say(false, what, 'was knocked down ' + JSON.stringify(await st())); throw new Error('downed'); } if (r.talk && (await st()).modal) { if ((await st()).modal === 'dlg') await chat(); else await close(); continue; } say(r.ok, what, JSON.stringify(r.ok ? await st() : { ...r, ...(await st()) })); if (r.ok) await snap(what.replace(/\W+/g, '-')); return r.ok; } say(false, what, 'kept being stopped'); return false; };
// Sit at a terminal: get in, then press the row that says this.
async function node(id, tab, row) {
  await go(id, 'use ' + id);
  const device = p.locator('#term-modal');
  const login = device.locator('.item-row').filter({ hasText: /GET IN WITHOUT A CODE|USE KNOWN/ }).first();
  if (await login.isVisible()) await login.click();
  const sections = device.locator('.term-tab');
  await sections.nth(tab).click({ timeout: 4500 });
  const rows = device.locator('.item-row');
  if (id === 'term_causeway' && tab === 1) {
    const line = rows.filter({ hasText: 'West pump watch' });
    await line.click();
    say(await line.filter({ hasText: /ON · signal at the duct.*disconnect/ }).isVisible(), 'patch the patrol turns into the duct landing');
    await line.click();
    say(await line.filter({ hasText: /OFF · show patrol turns.*patch in/ }).isVisible(), 'the patrol relay can be disconnected');
    await line.click();
    say(await line.filter({ hasText: 'ON · signal' }).isVisible() && !await p.getByText(/West watch disconnected/).count(), 'the last tap agrees with the displayed status');
    await snap('west-watch');
  }
  if (id === 'term_gate') {
    const approach = await p.evaluate(() => {
      const gun = __sec.getDevice('turret_gate').pos.clone();
      gun.y += 1.4;
      const aisle = [[161, -48], [159.3, -47.9], [158, -47.5]];
      const sight = (height) => aisle.map(([x, z]) => __sec.fx.hasLOS(gun, gun.clone().set(x, 3.2 + height, z)));
      return { low: sight(0.8), high: sight(1.25) };
    });
    say(approach.low.every((v) => !v) && approach.high.every(Boolean), 'the rail shields the crouched approach but leaves standing players exposed', JSON.stringify(approach));
    await rows.filter({ hasText: 'Gate hall turret — ONLINE' }).click();
    say(await rows.filter({ hasText: 'Gate hall turret — DISABLED' }).isVisible(), 'the live turret is off');
    say(await rows.filter({ hasText: 'Gate hall turret — turn' }).count() === 0, 'no false offer to turn a disabled turret');
    await snap('security');
  }
  await rows.filter({ hasText: row }).first().click({ timeout: 4500 });
  if (id === 'term_gate') {
    say(await rows.filter({ hasText: 'Targeting hostile guards' }).filter({ hasText: 'stun' }).isVisible(), 'the new ally has stun rounds');
    await p.keyboard.press('Enter');
    await snap('ally');
  }
  const changed = await p.evaluate(([id, tab]) => {
    if (tab === 1) {
      if (id !== 'term_gate') return __sec.getDevice('cam_causeway').dead;
      const drone = __sec.getDevice('drone_gate');
      return drone.friendly && !drone.dead && __sec.getDevice('turret_gate').dead;
    }
    const door = __t.entities.getDoor({ term_causeway: 'door_pump_west', term_pump: 'door_camp_west', term_camp: 'door_camp_gate_blast' }[id]);
    return door.unlocked && door.target > 0.5;
  }, [id, tab]);
  say(changed, id + ': ' + row);
  if (id === 'term_gate' && terminal) {
    await sections.filter({ hasText: 'TALLY' }).click();
    say(await rows.filter({ hasText: 'Motor off. Reset B-2' }).isVisible(), 'the live gauge remembers the breaker');
    await snap('tally');
    await rows.filter({ hasText: 'OPEN THE LAST ENTRY' }).click();
    say(await p.evaluate(() => __rs.line()?.id === 'shrine'), 'the Gate node opens the actual last entry');
    await snap('remote-entry');
    await chat(['Why did you stop?', 'Close Gate Three.', 'go back and push it in']);
    const paused = await st();
    say(!paused.ending && paused.goal.includes('Reset B-2'), 'the powerless drive leaves a way back', paused.goal);
    await go('term_gate', 'return to the same Gate node');
    await sections.filter({ hasText: 'TALLY' }).click();
    await rows.filter({ hasText: 'RETURN TO THE LAST ENTRY' }).click();
    say(await p.evaluate(() => __rs.line()?.node === 'menu'), 'the Tally remembers showing the draft');
    await chat(['ready to decide', 'on the open band']);
    say((await st()).ending === 'open', 'broadcast the entry over the open band');
  }
  await close();
}
const learn = (id) => p.evaluate((i) => __t.skills.buy(__t.state, i), id);
const ROUTES = {
  // File a real claim and put the two crews in touch. No self-defence.
  peace: async () => {
    await go('mara', 'decline the pistol', ['Keep the kit']);
    await go('nadia', 'hear about the last adjuster', ['Another one what', 'I turned down their gun']);
    await go('door_mudflat_gate', 'open the sluice gate');
    await go('kestrel', 'put the nine on the report', ['Who are you keeping out', 'Nine people', 'my report']);
    await go('term_causeway', 'use the watch desk');
    const rows = p.locator('#term-modal .item-row');
    await rows.filter({ hasText: 'USE KNOWN' }).click({ timeout: 4500 });
    await rows.filter({ hasText: 'SEND THE NINE NAMES' }).click({ timeout: 4500 });
    say(await rows.filter({ hasText: 'Even the boy on tea' }).isVisible(), 'Kestrel acknowledges all nine');
    await snap('duty'); await close();
    await go('vance', 'keep Three running', ['a recording', 'kill the channel', 'Write it down', 'Tobias Renn']);
    say(await p.evaluate(() => __t.state.story.b2 === 'iso'), 'Vance isolates the water');
    await go('note_pump_ledger', 'read the pump ledger'); await close();
    if (await go('door_camp_west', 'unlock the camp door')) {
      if ((await st()).modal === 'keypad') await code('2714');
      await p.waitForTimeout(1500);
    }
    await go('oake', 'put the two crews in touch', ['What are they praying for', 'Does the sergeant know', 'You two should talk', '[Leave.]']);
    say(await p.evaluate(() => __t.state.story.allied === 'yes'), 'the pump crew knows about the watch');
    say(await p.evaluate(() => !!__t.state.story.alert) === witness, 'the call to Calder has consequences');
    if (witness) {
      await go('note_oake_sermon', 'read the pump rota on the bulkhead');
      say(await p.locator('.m-body:visible').filter({hasText:/forty at the handles.*three on relief/i}).count()===1, 'the rota accounts for all forty-three');
      await close();
      say((await st()).goal.includes('Calder has alerted'), 'the hall warning reaches the player', (await st()).goal);
      await go('term_camp', 'contest the order at the camp terminal');
      await rows.filter({ hasText: 'USE THE JOINT WATCH SLIP' }).click({ timeout: 4500 });
      await rows.filter({ hasText: 'STOP I. VARGA AT THE HALL' }).click({ timeout: 4500 });
      say(await rows.filter({ hasText: 'his name in my book' }).isVisible(), 'Osei accepts the statement');
      await snap('safety'); await close();
    }
    say((await st()).goal.includes('safety hold'), 'the crews hold fire', (await st()).goal);
    await go('door_camp_gate_blast', 'walk under the joint crossing order'); await p.waitForTimeout(1500);
  },
  talk: async () => {
    await go('mara', 'talk to Mara'); await go('nadia', 'talk to Nadia on the ferry'); await go('pk_med_pier', 'pick up the med kit on the pier');
    await go('door_mudflat_gate', 'open the sluice gate'); await go('kestrel', 'talk to Sergeant Kestrel', ['my report', 'hands', 'Nine people']);
    await go('term_causeway', 'read the checkpoint terminal'); await close();
    await go('pk_rivet_causeway', 'pick up the pistol'); await go('pk_med_pump', 'pick up the med kit in the pump gallery'); await go('vance', 'talk to Dr. Vance'); await go('sw_breaker_b2', 'use breaker B-2'); await close();
    await go('note_pump_ledger', 'cross the channel and read the pump ledger'); await close();
    if (await go('door_camp_west', 'reach the camp door')) { if ((await st()).modal === 'keypad') await code('2714'); await p.waitForTimeout(1500); }
    await go('pk_med_dais', 'pick up the med kit in the camp'); await go('oake', 'talk to Brother Oake');
    if (await go('door_camp_gate_blast', 'reach the blast door')) { if ((await st()).modal === 'keypad') await code('8093'); await p.waitForTimeout(1500); }
  },
  // Shoots every guard he meets and takes what opens the doors.
  force: async () => {
    await go('mara', 'take the pistol from Mara', ['Give me the kit']); await go('door_mudflat_gate', 'open the sluice gate');
    await go('pk_rivet_causeway', 'fight across the checkpoint'); await go('pk_ammo_rivets', 'pick up more rounds'); await go('pk_med_pump', 'pick up the med kit in the pump gallery');
    await go('pk_key_slip', 'take the keycard'); await go('sw_breaker_b2', 'cut the power to the water'); await close(); await go('door_camp_west', 'open the camp with the card'); await p.waitForTimeout(1500);
    await go('pk_med_dais', 'pick up the med kit in the camp'); await go('pk_pass_shrine', 'take the gate pass'); await go('door_camp_gate_blast', 'open the blast door with the pass'); await p.waitForTimeout(1500);
  },
  // A quiet crossing, with an optional stop for Osei’s wrist.
  quiet: async () => {
    if (kit) {
      await go('pk_med_pier', 'collect the med kit on the pier');
      await go('pk_chit_mud', 'find a skill chit'); await learn('systems');
    }
    await go('door_mudflat_gate', 'open the sluice gate');
    if (kit) {
      await go('kestrel', 'send the kit to Osei', ['One of your people is hurt', 'Thanks.']);
      say(await p.evaluate(() => __t.state.story.kestrel === 'bribed'), 'Kestrel took the med kit');
      await go('pk_chit_causeway2', 'find a second'); await learn('systems');
      await node('term_causeway', 1, 'disable');
    }
    await to(31.5, 6.7, -43, 'climb to the ledge over the checkpoint', 150); await to(40.5, 6.7, -43, 'crawl the duct into the pump gallery', 90);
    await to(84.5, 6.7, -43, 'take the upper duct over the water', 150); await to(92, 3.2, -44, 'drop into the camp unseen', 90);
    await to(131, 6.7, -40, 'climb to the service door', 150); await go('door_camp_upper', 'open the service door'); await p.waitForTimeout(1200); await to(138, 3.2, -40, 'crawl into the gate hall', 90);
  },
  // Lets the machines do it: every lock on the way is opened from a terminal.
  hands: async () => {
    await go('pk_med_pier', 'pick up the med kit on the pier'); await go('pk_chit_mud', 'find a skill chit'); await learn('systems'); await go('door_mudflat_gate', 'open the sluice gate'); await go('pk_chit_causeway2', 'find a second'); await learn('systems');
    await node('term_causeway', 1, 'disable'); await node('term_causeway', 2, 'Pump bulkhead'); await to(31.5, 6.7, -43, 'take the dark ramp past the bulkhead', 150); await to(40.5, 6.7, -43, 'crawl the duct into the pump gallery', 90);
    for (const cue of ['Facing the duct', 'Facing away']) {
      await p.locator('#hud .hud-hint').filter({ hasText: cue }).waitFor({ timeout: 35000 });
      const toward = await p.evaluate(() => Math.cos(__t.ai.npcs.find(n => n.id === 'g_west').yaw) >= 0);
      say(toward === (cue === 'Facing the duct'), 'West watch matches the guard · ' + cue);
    }
    await go('pk_chit_pump2', 'find a third'); await learn('systems');
    await go('sw_breaker_b2', 'cut the power to the water'); await close(); await node('term_pump', 2, 'Camp bulkhead'); await go('term_camp', 'reach the camp node'); await close(); await learn('systems'); await node('term_camp', 2, 'Gate blast door');
    await node('term_gate', 1, 'Barrier patrol drone — turn it to your side');
  },
};
const t0 = Date.now();
let logged = false;
try {
  await p.waitForTimeout(1500); if ((await st()).modal === 'dlg') { console.log('     the level opens on', (await p.evaluate(() => __rs.line()))?.who); await chat(); }
  await ROUTES[ROUTE]();
  if (answer) {
    await go('osei', 'answer Osei at the bars', [answer]);
    if (archive) say(await p.evaluate(t => __t.state.flags.saltgateLog.lines.some(l => l.id === 'osei:wrist' && l.reply === t), answer), 'Osei heard the answer', answer);
  }
  if (!terminal) await go('note_final_ledger', 'reach the Tally shrine',
    ROUTE === 'peace' || kit ? ['listening', 'Why did you stop?', 'Close Gate Three', 'ready to decide', 'back pay'] : undefined);
  let s = await st();
  for (let k = 0; !terminal && k < 5 && !s.ending; k++) { await close(); await go('note_final_ledger', 'decide the entry'); s = await st(); }
  say(!!s.ending, 'the level ends', s.ending || s.goal); await p.waitForTimeout(1500); await snap('ending');
  const hurt = await p.evaluate(() => ({ dead: __t.ai.npcs.filter((m) => m.state === 'dead').map((m) => m.id), seen: [...window.seen], shots: window.shots, hits: window.hurt.length }));
  if (ROUTE === 'force') say(hurt.dead.length > 2, 'he fought his way through', hurt.dead.join(' '));
  if (ROUTE === 'peace') {
    say(!hurt.dead.length && !hurt.hits && !hurt.shots && !hurt.seen.length, 'the watch kept its word', JSON.stringify(hurt));
    say(s.ending === 'arrears', 'the nine get their pay claim', s.ending);
  }
  if (kit) {
    say(!hurt.dead.length && !hurt.shots && !hurt.hits, 'the kit reached the guard without a fight', JSON.stringify(hurt));
    say(s.ending === 'arrears', 'the watch got the pay claim', s.ending);
  }
  if (ROUTE === 'quiet' && !kit) say(!hurt.dead.length && !hurt.shots && !hurt.hits && !hurt.seen.length, 'nobody was hurt and no guard saw him', JSON.stringify(hurt));
  if (ROUTE === 'hands') say(!hurt.shots && !hurt.dead.length, 'Varga never fired and nobody died', JSON.stringify(hurt));
  if (archive && s.ending) {
    await damageLog();
    const { walkHandoff } = await import('./campaign/walk-handoff.mjs');
    const summary = await walkHandoff(p, archive, process.env.ROUTE || ROUTE);
    say(true, 'High Water remembers this walk', summary);
    await snap('dawn');
  }
  say(!errors.length, 'no script errors', errors.slice(0, 3).join(' | '));
} catch (e) {
  if (e.message !== 'downed') throw e;
} finally {
  if (!logged && !p.isClosed()) await damageLog();
  console.log(Math.round((Date.now() - t0) / 1000) + ' s');
  await b.close();
}
async function damageLog() {
  logged = true;
  console.log('shots fired', await p.evaluate(() => window.shots), 'people down', await p.evaluate(() => __t.ai.npcs.filter((m) => m.state === 'dead').map((m) => m.id).join(' ')));
  console.log('hurt:\n' + (await p.evaluate(() => window.hurt)).map((h) => '  ' + h.join(' | ')).join('\n'));
}
process.exit(bad ? 1 : 0);
