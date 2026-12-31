// surfaces.js: real scanned detail over the game's drawn surfaces. The drawing
// keeps the seams, stripes and palette; the scan (CC0, Poly Haven) adds the
// grain, scratches, stains and rust, in colour, relief and shine. If the
// pictures are missing the drawn surfaces are used as they are.

// drawn surface: [scan, times it repeats per tile, colour, relief, shine]
const WEAR = {
  mud: ['mud', 1, 0.8, 0.9, 0.6], seawall: ['concrete', 1, 0.75, 0.9, 0.6], panel: ['boards', 1, 0.7, 0.9, 0.6],
  floor: ['worn', 1, 0.8, 0.9, 0.8], ceil: ['boards', 1, 0.7, 0.8, 0.5], hull: ['rust', 1, 0.55, 0.8, 0.7],
  girder: ['rust', 1, 0.5, 0.8, 0.7], sheet: ['plate', 1, 0.7, 0.9, 0.7], timber: ['wood', 1, 0.7, 0.9, 0.6],
  asphalt: ['asphalt', 1, 0.6, 0.55, 0.5], canvas: ['cloth', 2, 0.6, 0.8, 0.5],
};
const scans = {};
await Promise.all([...new Set(Object.values(WEAR).map((w) => w[0]))].map(async (name) => {
  try {
    const [color, normal, rough] = await Promise.all(['color', 'normal', 'rough'].map(async (kind) => {
      const img = new Image(); img.src = new URL(`../models/surfaces/${name}_${kind}.webp`, import.meta.url).href;
      await img.decode(); return img;
    }));
    scans[name] = { color, normal, rough };
  } catch { /* keep the drawn surface */ }
}));

function lay(drawn, scan, times, alpha, size) {
  const c = document.createElement('canvas'); c.width = c.height = size;
  if (drawn.width !== drawn.height) c.height = Math.round(size * drawn.height / drawn.width);
  const ctx = c.getContext('2d');
  ctx.drawImage(drawn, 0, 0, c.width, c.height);
  ctx.globalCompositeOperation = 'overlay'; ctx.globalAlpha = alpha;
  const step = c.width / times;
  for (let y = 0; y < c.height; y += step) for (let x = 0; x < c.width; x += step) ctx.drawImage(scan, x, y, step, step);
  return c;
}

// Wrap each surface's own redraw function, so the texture-memory setting keeps
// working. `plain` leaves the undecorated version for deriving relief from.
export function weather(T, regen, pairs) {
  const wrap = (draw, over) => { const f = (s) => over(draw(s), s); f.plain = draw; return f; };
  for (const key in WEAR) {
    const [name, times, color, relief, shine] = WEAR[key], scan = scans[name];
    if (!scan) continue;
    const parts = [[T[key], scan.color, color], [T[key + 'N'], scan.normal, relief], [T[key + 'Rough'], scan.rough, shine]];
    for (const [tex, pic, alpha] of parts) {
      if (!tex) continue;
      const one = regen.find((r) => r[0] === tex), two = pairs.find((p) => p[0] === tex || p[1] === tex);
      if (one) one[1] = wrap(one[1], (d, s) => lay(d, pic, times, alpha, s));
      else if (two) {
        const at = two[0] === tex ? 0 : 1;
        two[2] = wrap(two[2], (d, s) => d.map((c, i) => (i === at ? lay(c, pic, times, alpha, s) : c)));
      } else continue;
      if (tex.__rsCap) for (const t of one ? [tex] : [two[0], two[1]]) t.__rsCap = 1024;
      for (const t of one ? [tex] : [two[0], two[1]]) t.__rs = 0;    // draw it again at the first size asked for
    }
  }
}
