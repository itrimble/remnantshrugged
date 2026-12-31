// Varga's field case, shoulder sling and enamel licence. The sling is swept
// over the posed jacket, not painted on the coat or pinned to the screen.
import * as T from 'three';
import { fittings, label } from './hardware.js';

const nickel = 0x95a29b, brass = 0xd9a15a, burnish = 0x8c5a32;
const ink = 0x111d23, hide = 0x34221e, seam = 0xb07a44;

function licence() {
  const { box, dial, node, finish } = fittings();
  box('rubber', hide, 77, 49, 8, 0, -3, -1, 4);
  box('metal', brass, 74, 38, 5, 0, 0, 3, 2.5);
  box('enamel', ink, 71, 35, 2, 0, 0, 5, 1);
  for (const x of [-31, 31]) dial('metal', nickel, 1.42, 1, x, 12.5, 6);
  const plate = label(67, 31, (c, w, h) => {
    c.fillStyle = '#e0c794';
    c.font = 'bold 49px monospace';
    c.textAlign = 'center';
    c.fillText('CALDER MUTUAL', w / 2, 69);
    c.fillRect(0, 90, w, 8);
    c.font = 'bold 180px monospace';
    c.fillText('4471', w / 2 + 114, 251);
    c.font = 'bold 51px monospace';
    c.fillText('LOSS ADJUSTER', w / 2 + 112, 321);
    c.lineWidth = 13;
    c.strokeStyle = '#e0c794';
    c.beginPath();
    c.arc(118, 218, 93, 0, 2 * Math.PI);
    c.stroke();
    c.beginPath();
    c.moveTo(54, 208);
    c.lineTo(118, 145);
    c.lineTo(182, 208);
    c.lineTo(54, 208);
    c.fill();
    c.fillRect(49, 230, 138, 11);
    c.fillRect(71, 260, 94, 11);
  });
  plate.position.z = 6.1;
  node.add(plate);
  return finish();
}

function bag() {
  const { box, dial, finish } = fittings();
  box('rubber', hide, 161, 158, 61, 0, -13, -3, 12);
  for (let i = 0; i < 3; i++) box('rubber', 0x50372a, 162, 155, 6, 0, -16, -26 + i * 14, 3);
  box('enamel', ink, 171, 112, 60, 0, 14, 0, 10);
  box('rubber', hide, 169, 87, 10, 0, 27, 32, 4);
  box('metal', burnish, 165, 3, 2, 0, -9, 37.5, 1);
  for (const x of [-49, 49]) {
    box('rubber', 0x191615, 27, 122, 9, x, 1, 39, 3);
    box('metal', brass, 34, 30, 8, x, -21, 46, 3);
    box('rubber', hide, 23, 18, 8, x, -21, 47, 3);
    box('metal', nickel, 5, 20, 4, x, -25, 52, 1);
    for (const y of [48, 36, -49]) dial('metal', brass, 3.3, 2, x, y, 44);
  }
  return finish();
}

// A closed strip over one shoulder and round the opposite hip. Each cross
// section goes round the thin edge so the strap has thickness from behind.
function sling(add) {
  const path = new T.CatmullRomCurve3([
    [-135,1490,30],[-132,1502,-8],[-130,1481,-79],[-102,1410,-133],
    [-40,1320,-148],[42,1190,-135],[122,1060,-108],[163,990,-74],
    [176,952,-19],[164,946,73],[136,990,133],[73,1090,165],
    [13,1190,163],[-37,1293,151],[-90,1380,123],[-127,1454,80],
  ].map(v => new T.Vector3(...v)), true);
  const centers = path.getSpacedPoints(140);
  const rails = centers.map((p, i) => {
    const tangent = path.getTangentAt(i / (centers.length - 1));
    const side = new T.Vector3(1, -.43, 0).addScaledVector(tangent, -(tangent.x - .43 * tangent.y)).normalize();
    const out = side.clone().cross(tangent).normalize();
    return (x, y) => p.clone().addScaledVector(side, x).addScaledVector(out, y);
  });
  const geometry = (x, y, w, h) => {
    const points = [], indices = [];
    rails.forEach((sample, i) => {
      for (const [u, v] of [[-1,-1],[1,-1],[1,1],[-1,1]]) points.push(...sample(x + u * w / 2, y + v * h / 2).toArray());
      if (!i) return;
      for (let j = 0; j < 4; j++) {
        const a = 4 * (i - 1) + j, b = 4 * (i - 1) + (j + 1) % 4;
        indices.push(a, a + 4, b, b, a + 4, b + 4);
      }
    });
    const geom = new T.BufferGeometry();
    geom.setAttribute('position', new T.Float32BufferAttribute(points, 3));
    geom.setIndex(indices);
    geom.computeVertexNormals();
    return geom;
  };
  add(geometry(0, 0, 53, 9), 'rubber', 0x211914, 0, 0, 0);
  add(geometry(0, 5, 46, 3), 'rubber', 0x423128, 0, 0, 0);
  for (const side of [-1, 1]) {
    add(geometry(22 * side, 6.4, 1.35, 1.6), 'rubber', seam, 0, 0, 0);
    add(geometry(17.5 * side, 6.4, 1, 1), 'rubber', 0x160d0a, 0, 0, 0);
  }
}

export function uniform() {
  const { add, box, node, finish } = fittings();
  sling(add);
  const id = licence(), pouch = bag();
  id.position.set(125, 1371, 100);
  id.rotation.set(-.32, .43, -.04, 'YXZ');
  pouch.position.set(191, 935, 57);
  pouch.rotation.set(.03, .91, -.09);
  node.add(id, pouch);
  for (const [x, y, z, tilt] of [[-82,1366,141,.52],[87,1069,168,.57]]) {
    for (const side of [-1, 1]) {
      box('metal', brass, 66, 7, 9, x - 17 * Math.sin(tilt) * side, y + 17 * Math.cos(tilt) * side, z - side * 4, 2, tilt);
      box('metal', brass, 6, 38, 9, x + 30 * Math.cos(tilt) * side, y + 30 * Math.sin(tilt) * side, z, 2, tilt);
    }
    box('metal', nickel, 59, 5, 6, x, y, z + 4, 2, tilt);
    box('rubber', hide, 40, 22, 10, x, y, z, 3, tilt);
  }
  node.scale.setScalar(.001);
  return finish();
}
