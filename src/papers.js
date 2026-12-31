// papers.js: the writing on paper in the world. A page shows the words the player
// reads when they pick it up, laid out on a canvas once, when the level is built.
import * as THREE from 'three';

function texture(w, h, draw) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d'));
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  return t;
}

function wrap(g, text, width) {
  const lines = []; let line = '';
  for (const word of text.split(/\s+/)) {
    const next = line ? line + ' ' + word : word;
    if (line && g.measureText(next).width > width) { lines.push(line); line = word; } else line = next;
  }
  lines.push(line);
  return lines;
}

const HAND = '"Bradley Hand", "Segoe Print", "Noteworthy", cursive', TYPED = '"Courier New", Courier, monospace';
const PENNED = ['note_tally_omen', 'note_sluice_log', 'note_oake_sermon'];

export function noteTexture(def) {
  const W = 800, H = 1000, M = 62;
  return texture(W, H, (g) => {
    let r = 7; for (const c of def.id) r = (r * 31 + c.charCodeAt(0)) >>> 0;
    const rnd = () => ((r = (r * 1664525 + 1013904223) >>> 0) / 4294967296);
    g.fillStyle = '#e4ddc9'; g.fillRect(0, 0, W, H);
    for (let i = 0; i < 26; i++) {                       // damp and handling
      const x = rnd() * W, y = rnd() * H, s = 30 + rnd() * 170, d = g.createRadialGradient(x, y, 0, x, y, s);
      d.addColorStop(0, 'rgba(112,84,46,' + (0.03 + rnd() * 0.07).toFixed(3) + ')'); d.addColorStop(1, 'rgba(112,84,46,0)');
      g.fillStyle = d; g.fillRect(0, 0, W, H);
    }
    const pen = PENNED.includes(def.id), face = pen ? HAND : TYPED;
    g.fillStyle = '#231f1a'; g.textBaseline = 'top';
    g.font = 'bold 46px ' + (pen ? HAND : 'Georgia, serif');
    let y = 92;
    for (const l of wrap(g, def.title, W - M * 2)) { g.fillText(l, M, y); y += 54; }
    g.font = 'italic 25px Georgia, serif'; g.fillStyle = '#5b5143';
    for (const l of wrap(g, def.by, W - M * 2)) { g.fillText(l, M, y); y += 32; }
    y += 12; g.fillRect(M, y, W - M * 2, 3); y += 26;
    let size = 44, lines;                                // as large as the page allows
    do { size -= 1; g.font = (pen ? 'bold ' : '') + size + 'px ' + face; lines = wrap(g, def.body, W - M * 2); } while (size > 18 && lines.length * size * 1.3 > H - y - 50);
    for (const l of lines) {
      g.fillStyle = pen ? '#1d2b4a' : '#26221d';
      g.save(); g.translate(M + (pen ? rnd() * 5 : 0), y); if (pen) g.rotate((rnd() - 0.5) * 0.008);
      g.fillText(l, 0, 0); g.restore();
      y += size * 1.3;
    }
  });
}

// A card or a chit: a name, a line under it, and a bar code.
export function labelTexture(title, sub, paper, ink) {
  return texture(480, 312, (g) => {
    g.fillStyle = paper; g.fillRect(0, 0, 480, 312);
    g.strokeStyle = ink; g.lineWidth = 6; g.strokeRect(14, 14, 452, 284);
    g.fillStyle = ink; g.textAlign = 'center'; g.textBaseline = 'middle';
    let s = 62; do { g.font = 'bold ' + --s + 'px Georgia, serif'; } while (g.measureText(title.toUpperCase()).width > 410);
    g.fillText(title.toUpperCase(), 240, 100);
    s = 30; do { g.font = --s + 'px "Courier New", monospace'; } while (g.measureText(sub).width > 410);
    g.fillText(sub, 240, 160);
    for (let x = 90, i = 0; x < 390; i++) { const w = 2 + (i * 7 % 5) * 2; g.fillRect(x, 200, w, 66); x += w + 3 + (i * 3 % 4); }
  });
}
