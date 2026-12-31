// The endings, the on-screen narration and Calder's lines as each implant wakes -> narrator.json
// node narrator.mjs GAMEDIR
import fs from 'node:fs';
import path from 'node:path';
const g = path.resolve(process.argv[2]), load = (f) => import(g + '/src/' + f);
const [E, A, B, C, D, W, M, V] = await Promise.all(['story/endings.js', 'story/mudflat.js', 'story/causeway.js', 'story/inner.js', 'story/gate.js', 'wake.js', 'missing.js', 'voice.js'].map(load));
const SAY = [[/\[|\]/g, ''], [/\bB-2\b/g, 'B two'], [/\bInes\b/g, 'Inez'], [/\bMs\./g, 'Miz'], [/\bDr\./g, 'Doctor'], [/\bSgt\.|\bSergeant\b/g, 'Sergeant'], [/OCCUPANTS: 0/g, 'Occupants: zero'], [/ADJUSTED BY: I\. VARGA/g, 'Adjusted by: I. Varga'], [/\b[A-Z][A-Z]+(?: [A-Z]+)*\b/g, (w) => (/^(HUD|I)$/.test(w) ? w : w[0] + w.slice(1).toLowerCase())]];
const out = new Map();
const add = (voice, who, raw, file) => { let t = raw; for (const [a, b] of SAY) t = t.replace(a, b); const key = V.lineKey(who, raw); if (!out.has(key)) out.set(key, { key, voice, who, raw, text: t.trim(), file }); };
for (const list of [...Object.values(E.WATER), ...E.ALL_LINES]) for (const v of list) add('wren', V.NARRATOR, v.t, 'narrator');
for (const e of Object.values(E.RECORD)) for (const t of Object.values(e)) add('wren', V.NARRATOR, t, 'narrator');
for (const c of [A, B, C, D].flatMap((f) => Object.values(f)).filter((v) => v && v.nodes)) for (const n of Object.values(c.nodes)) if (n.who === 'HUD') for (const v of typeof n.say === 'string' ? [{ t: n.say }] : n.say) add('wren', 'HUD', v.t, 'narrator');
const list = [...out.values()];
for (const [id, w] of Object.entries(W.WAKES)) for (const v of ['mara', 'desk']) list.push({ bark: v + '_' + id, voice: v, text: w.say, file: 'barks' });
for (const [k, t] of Object.entries(M.MISSING)) list.push({ key: 'missing_' + k.replace(':', '_'), voice: 'inesf', text: t, file: 'missing' });
fs.writeFileSync('narrator.json', JSON.stringify(list, null, 1));
const words = list.reduce((n, x) => n + x.text.split(/\s+/).length, 0);
console.log(list.length, 'lines', words, 'words, about', Math.round(words / 2.5 / 60), 'minutes of speech');
