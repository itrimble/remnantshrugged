// Draws Ines's left forearm, palm up, for the implants screen:
//   node art/ui/bake_arm.mjs http://127.0.0.1:8474/ images/arm.webp
import { createRequire } from 'node:module';
import { writeFileSync } from 'node:fs';
const { chromium } = createRequire(import.meta.url)('playwright');
const [,, url = 'http://127.0.0.1:8474/', out = 'images/arm.webp'] = process.argv;
const b = await chromium.launch({ headless: true, channel: 'chrome', args: ['--use-angle=metal', '--mute-audio'] });
const p = await b.newPage(); p.on('pageerror', (e) => console.log('ERR', e.message));
await p.goto(url); await p.waitForFunction(() => window.__rs);
const pic = await p.evaluate(async () => {
  const THREE = await import('three'), { Hands } = await import('./src/hands.js');
  const W = 1600, H = 520, r = new THREE.WebGLRenderer({ alpha: true, antialias: true, preserveDrawingBuffer: true });
  r.setSize(W, H, false); r.toneMapping = THREE.ACESFilmicToneMapping; r.toneMappingExposure = 0.8;
  const s = new THREE.Scene(), eye = new THREE.PerspectiveCamera(); s.add(eye);
  const key = new THREE.DirectionalLight(0xffe2c0, 5); key.position.set(-1, 3, 1.6); s.add(key);
  const rim = new THREE.DirectionalLight(0x7fb2dd, 6); rim.position.set(1, -3, 0.6); s.add(rim, new THREE.AmbientLight(0x93a4b8, 2.2));
  const h = new Hands(eye), V = (x, y, z) => new THREE.Vector3(x, y, z);
  h.pose('L', { at: V(0.3, -0.12, -0.42), f: V(1, 0.4, 0), p: V(0, 0.2, 1), c: [0.25, 0.2, 0.22, 0.26, 0.3], t: 0.1 }); h.apply('L');
  h.root.visible = true; h.root.traverse((o) => { o.layers.set(0); o.frustumCulled = false; });
  s.updateMatrixWorld(true);
  const cam = new THREE.OrthographicCamera(-0.26, 0.26, 0.26 * H / W, -0.26 * H / W, 0.01, 5); cam.position.set(0.137, -0.178, 0.6); cam.rotation.z = 0.37;   // the forearm lies level
  r.render(s, cam);
  return r.domElement.toDataURL('image/webp', 0.9);
});
writeFileSync(out, Buffer.from(pic.split(',')[1], 'base64')); await b.close();
