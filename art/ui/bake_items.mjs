// Draws one picture per item from the game's own models, for the pack screen:
//   node art/ui/bake_items.mjs http://127.0.0.1:8474/ images/items
// Run again after changing how a tool or pickup looks.
import { createRequire } from 'node:module';
import { writeFileSync, mkdirSync } from 'node:fs';
const { chromium } = createRequire(import.meta.url)('playwright');
const [,, url = 'http://127.0.0.1:8474/', out = 'images/items'] = process.argv;
mkdirSync(out, { recursive: true });
const b = await chromium.launch({ headless: true, channel: 'chrome', args: ['--use-angle=metal', '--mute-audio'] });
const p = await b.newPage(); p.on('pageerror', (e) => console.log('ERR', e.message));
await p.route('**/src/main.js', async (r) => { const q = await r.fetch(); await r.fulfill({ response: q, body: (await q.text()) + '\nwindow.__t={engine,world};' }); });
await p.goto(url + '?autostart=1'); await p.waitForFunction(() => window.__t && window.__rs?.state()?.position);
const pics = await p.evaluate(async () => {
  const THREE = await import('three'), { ITEMS } = await import('./src/level_data.js');
  const { buildTool } = await import('./src/viewmodels.js'), { buildPickupMesh } = await import('./src/entity_meshes.js');
  const world = window.__t.world; window.__t.engine.paused = true;
  const W = 512, H = 320, r = new THREE.WebGLRenderer({ alpha: true, antialias: true, preserveDrawingBuffer: true });
  r.setSize(W, H, false); r.toneMapping = THREE.ACESFilmicToneMapping; r.toneMappingExposure = 1.25;
  // a small lit room to reflect, so metal looks like metal
  const room = new THREE.Scene(); room.background = new THREE.Color(0x10151c);
  const panel = (c, k, w, h, x, y, z) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(k), side: 2 })); m.position.set(x, y, z); m.lookAt(0, 0, 0); room.add(m); };
  panel(0xfff0d8, 9, 5, 2, 0, 5, 2); panel(0xbfd4e8, 5, 2, 5, -6, 1, 1); panel(0xffb871, 5, 1.4, 5, 6, 0.5, -2); panel(0xffffff, 2, 8, 1, 0, -1, 6);
  const env = new THREE.PMREMGenerator(r).fromScene(room, 0.03).texture, res = {};
  for (const [id, item] of Object.entries(ITEMS)) {
    const s = new THREE.Scene(); s.environment = env;
    const key = new THREE.DirectionalLight(0xfff2df, 3.2); key.position.set(3, 5, 4); s.add(key);
    const rim = new THREE.DirectionalLight(0x8fc0e8, 2.6); rim.position.set(-4, 2, -4); s.add(rim);
    const held = item.kind === 'tool' || item.kind === 'throw';
    const g = held ? buildTool(id, world) : buildPickupMesh({ item: id, pos: [0, 0, 0] }, item, (o) => world._mat(o), world).group;
    const o = g.group || g, drop = []; if (!held) o.rotation.y = 0;
    o.traverse((m) => { m.layers.set(0); if (!m.isMesh) return; if (m.material.visible === false) drop.push(m); else { m.material = m.material.clone(); if (m.material.isMeshStandardMaterial) { m.material.envMap = env; m.material.envMapIntensity = 1.1; } } });
    drop.forEach((m) => m.removeFromParent());
    const turn = new THREE.Group(); turn.add(o); s.add(turn);
    // tools side on with the business end to the right; everything else from above
    if (item.kind === 'tool') turn.rotation.set(0, -Math.PI / 2 + 0.28, 0); else if (held) turn.rotation.set(0, 0.5, -0.12); else turn.rotation.set(0.75, 0.45, 0, 'XYZ');
    const spin = new THREE.Group(); s.add(spin); spin.add(turn); if (item.kind === 'tool') spin.rotation.z = 0.2;
    s.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(spin, true), c = box.getCenter(new THREE.Vector3()), z = box.getSize(new THREE.Vector3());
    const half = Math.max(z.y / 2, z.x / 2 * H / W) * 1.1, cam = new THREE.OrthographicCamera(-half * W / H, half * W / H, half, -half, 0.01, 20);
    cam.position.set(c.x, c.y, c.z + 5); cam.lookAt(c); r.render(s, cam);
    res[id] = r.domElement.toDataURL('image/webp', 0.9);
  }
  return res;
});
for (const [id, d] of Object.entries(pics)) writeFileSync(`${out}/${id}.webp`, Buffer.from(d.split(',')[1], 'base64'));
console.log(Object.keys(pics).length, 'pictures'); await b.close();
