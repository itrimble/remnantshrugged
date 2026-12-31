// Run from campaign-levels. Photograph the live rig for the instant before
// it loads and for browsers without an available second GL surface.
import { readFile, writeFile } from 'node:fs/promises';
import { chromium } from 'playwright';
import { serve } from '../../scripts/atlas/serve.mjs';

const { server, origin } = await serve(0);
const browser = await chromium.launch({ channel: process.platform === 'darwin' ? 'chrome' : undefined });
try {
  const page = await browser.newPage();
  const map = (await readFile('index.html', 'utf8')).match(/<script type="importmap">.*?<\/script>/s)[0];
  await page.route(origin + '/', r => r.fulfill({ contentType: 'text/html', body: map }));
  await page.goto(origin + '/');
  const pictures = await page.evaluate(async () => {
    const { Lens } = await import('./src/line/lens.js');
    const lens = new Lens();
    const frames = {};
    for (const id of ['mara', 'desk']) {
      lens.draw(await lens.subject(id), 0, 0, 0);
      frames[id] = lens.canvas.toDataURL('image/webp', .94);
    }
    return frames;
  });
  for (const [id, dir] of [['mara', 'people/mara'], ['desk', 'campaign/ida']]) {
    if (!pictures[id].startsWith('data:image/webp;base64,')) throw Error('No WebP encoder');
    await writeFile('models/' + dir + '/line.webp', Buffer.from(pictures[id].split(',')[1], 'base64'));
  }
} finally {
  await browser.close();
  server.closeAllConnections();
  server.close();
}
