// Spoken dialogue: every line has a recording, the right one is heard, it stops
// when the player moves on, the mouth follows it, and the volume is obeyed.
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');
const url = process.argv[2] || 'http://127.0.0.1:8474/';
const b = await chromium.launch({ headless: true, channel: 'chrome', args: ['--use-angle=metal', '--autoplay-policy=no-user-gesture-required', '--mute-audio'] });
let bad = 0; const errors = [];
const check = (name, ok, more = '') => { if (!ok) bad++; console.log(ok ? 'PASS' : 'FAIL', name, more); };
try {
  const p = await b.newPage(); await p.addInitScript(() => { navigator.getGamepads = () => []; });
  p.on('pageerror', (e) => errors.push(e.message));
  p.on('response', (r) => { if (r.status() >= 400 && /voices/.test(r.url())) errors.push(r.status() + ' ' + r.url()); });
  await p.route('**/src/main.js', async (r) => { const q = await r.fetch(); await r.fulfill({ response: q, body: (await q.text()) + '\nwindow.__t={engine,ai,state,dialogue,audio};' }); });
  await p.goto(url + '?autostart=1'); await p.waitForFunction(() => window.__t && window.__rs?.state()?.position);
  await p.mouse.click(400, 300);
  const all = await p.evaluate(async () => {
    const V = await import('./src/voice.js'), E = await import('./src/story_engine.js');
    const j = await (await fetch('voices/lines.json')).json().catch(() => ({ lines: {} }));
    const silent = []; let n = 0; const files = new Set();
    for (const [id, c] of Object.entries(E.CONVS)) for (const [k, node] of Object.entries(c.nodes)) {
      const who = typeof node.who === 'string' ? [node.who] : Array.isArray(node.who) ? node.who.map((w) => w.t) : [c.name, ...(c.alt ? [c.alt.name] : [])];
      for (const w of who) for (const t of typeof node.say === 'string' ? [node.say] : (node.say || []).map((x) => x.t)) {
        if (w === 'HUD' || !t.replace(/\[[^\]]+\]/g, '').trim()) continue;
        n++; const f = j.lines[V.lineKey(w, t)]; if (f) files.add(f); else silent.push(id + '/' + k + '/' + w);
      }
    }
    let mine = 0; const mute = [];
    for (const [id, c] of Object.entries(E.CONVS)) for (const [k, node] of Object.entries(c.nodes)) for (const o of node.opts || []) {
      if (!o.t.replace(/\[[^\]]+\]/g, '').trim()) continue;
      mine++; const f = j.lines[V.lineKey('Varga', o.t)]; if (f) files.add(f); else mute.push(id + '/' + k + ': ' + o.t);
    }
    for (const f of Object.values(j.barks || {})) files.add(f);
    const broken = []; const ctx = new OfflineAudioContext(1, 1, 24000);
    for (const f of files) { const d = await ctx.decodeAudioData(await (await fetch('voices/' + f)).arrayBuffer()).catch(() => null); if (!d || d.duration < 0.2) broken.push(f); }
    return { n, silent, broken, mine, mute, files: files.size };
  });
  check('every spoken line has a recording', all.n > 100 && !all.silent.length, `${all.n} lines, ${all.silent.length} silent ${all.silent.slice(0, 4)}`);
  check('every answer Varga gives has a recording', all.mine > 100 && !all.mute.length, `${all.mine} answers, ${all.mute.length} silent ${all.mute.slice(0, 4)}`);
  check('every recording plays', all.files > 0 && !all.broken.length, `${all.files} files, broken: ${all.broken.slice(0, 4)}`);
  // Varga is a man with a very low voice: about 60 Hz. The first cast was a woman at 143 Hz.
  const pitch = await p.evaluate(async () => {
    const j = await (await fetch('voices/lines.json')).json(), ctx = new OfflineAudioContext(1, 1, 16000), all = [];
    for (const f of Object.values(j.lines).filter((f) => /^(varga|ines|missing)\//.test(f)).filter((f, i) => i % 4 === 0)) {
      const x = (await ctx.decodeAudioData(await (await fetch('voices/' + f)).arrayBuffer())).getChannelData(0), v = [];
      for (let s = 0; s + 2048 < x.length; s += 1600) {
        const corr = (k) => { let c = 0; for (let i = s; i + k < s + 2048; i++) c += x[i] * x[i + k]; return c; };
        const e = corr(0); if (e < 1) continue;
        let best = 0, at = 0; for (let k = 45; k <= 355; k++) { const c = corr(k); if (c > best) { best = c; at = k; } }
        if (best > 0.3 * e) v.push(16000 / at);
      }
      if (v.length > 2) all.push(v.sort((a, b) => a - b)[v.length >> 1]);
    }
    all.sort((a, b) => a - b); return { n: all.length, middle: Math.round(all[all.length >> 1]), high: Math.round(all[Math.floor(all.length * 0.9)]) };
  });
  check('Varga sounds like a man', pitch.n > 40 && pitch.middle < 100 && pitch.high < 130, JSON.stringify(pitch));
  const her = await p.evaluate(async () => {
    const E = await import('./src/story_engine.js'), A = await (await fetch('src/aftermath.js')).text();
    return (JSON.stringify(E.CONVS) + A).match(/Ines|M(s|iz)\. ?Varga|She\\?'s (a killer|killed)|SHE DID OPEN/g) || [];
  });
  check('nobody calls him Ines, Ms. or she', !her.length, her.join(', '));
  const talk = (id) => p.evaluate((id) => { const t = window.__t; if (t.dialogue.ui.modal) t.dialogue._close(false); return window.__rs.talk(id); }, id);
  const now = () => p.evaluate(() => { const v = window.__t.dialogue.voice; return { key: v?.playing, heard: v?.heard?.length || 0, node: window.__t.dialogue.active?.nodeId }; });
  const wait = (f, a) => p.waitForFunction(f, a, { timeout: 5000 }).then(() => true, () => false);
  await p.evaluate(() => { const t = window.__t, n = t.ai.npcs.find((x) => x.id === 'npc_mara'); t.engine.position.set(n.pos.x + Math.sin(n.yaw) * 2, n.pos.y + 0.05, n.pos.z + Math.cos(n.yaw) * 2); });
  await talk('mara');
  const want = await p.evaluate(async () => { const V = await import('./src/voice.js'); const l = window.__rs.line(); return V.lineKey(l.who, l.text); });
  const right = await wait((k) => window.__t.dialogue.voice?.playing === k, want);
  check('the line on screen is the line heard', right, JSON.stringify(await now()));
  const jaw = await p.evaluate(async () => { const n = window.__t.ai.npcs.find((x) => x.id === 'npc_mara'), a = []; for (let i = 0; i < 90; i++) { await new Promise(requestAnimationFrame); a.push(n.mouth); } return { max: Math.max(...a), min: Math.min(...a) }; });
  check('the mouth follows the voice', jaw.max > 0.25 && jaw.min < 0.12, JSON.stringify(jaw));
  const mine = await p.evaluate(async () => { const V = await import('./src/voice.js'); const t = window.__t.dialogue; const o = t.active.opts ? t.active.opts[0] : null; const text = (o && (o.t || o.text)) || document.querySelector('.dlg-opt, [data-opt]')?.textContent; window.__rs.choose(0); return { text, l: window.__rs.line(), keys: Object.keys((await (await fetch('voices/lines.json')).json()).lines) }; });
  await wait(() => window.__t.dialogue.voice?.playing); const ans = await p.evaluate(() => { const v = window.__t.dialogue.voice; return { file: v.lines[v.playing], mouth: v.mouth() }; });
  check('Varga says the answer first, and nobody else moves their mouth', /^varga\//.test(ans.file || '') && ans.mouth === 0, JSON.stringify(ans));
  const reply = await p.evaluate(async (l) => (await import('./src/voice.js')).lineKey(l.who, l.text), mine.l);
  check('then the reply is heard', await p.waitForFunction((k) => window.__t.dialogue.voice?.playing === k, reply, { timeout: 15000 }).then(() => true, () => false), JSON.stringify(await now()));
  await p.evaluate(() => window.__t.dialogue._close(false)); await p.waitForTimeout(200);
  const shut = await p.evaluate(() => ({ key: window.__t.dialogue.voice?.playing, mouth: window.__t.ai.npcs.find((x) => x.id === 'npc_mara').mouth }));
  check('leaving stops the voice', shut.key === null && shut.mouth === undefined, JSON.stringify(shut));
  await talk('mara'); let left = '';
  for (let i = 0; i < 12; i++) {
    left = await p.evaluate(() => { const d = window.__t.dialogue, o = window.__rs.line().options || []; let k = o.findIndex((x) => /Yes\. Give|Fine\. Give|call you/.test(x.text)); if (k < 0) k = 0; window.__rs.choose(k); return d.active ? '' : 'closed'; });
    if (left) break;
  }
  check('Varga’s last words play out after the talk closes', !!left && await wait(() => /^varga\//.test(window.__t.dialogue.voice.lines[window.__t.dialogue.voice.playing] || '')), left + JSON.stringify(await now()));
  await p.evaluate(() => window.__rs.graphics({ voices: 0 })); const h = (await now()).heard; await talk('mara'); await p.waitForTimeout(500);
  check('voices at 0% stay silent', (await now()).heard === h && h > 0, JSON.stringify(await now()));
  const set = await p.evaluate(() => { window.__rs.graphics({ voices: 0.6 }); return JSON.parse(localStorage.getItem('rs_settings_v1')).voices; });
  check('the voice volume is saved', set === 0.6, String(set));
  check('no errors', !errors.length, errors.slice(0, 3).join(' | '));
} finally { await b.close(); }
process.exit(bad ? 1 : 0);
