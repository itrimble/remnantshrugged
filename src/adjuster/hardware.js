// Small machined parts use millimetres. Batch the fixed details by surface so
// the fasteners, insulating rings and lands don't each cost a draw call.
import * as T from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

export function fittings() {
  const node = new T.Group();
  const pieces = new Map();
  function add(geometry, surface, color, x, y, z, tilt = 0) {
    const g = geometry.index ? geometry.toNonIndexed() : geometry;
    const rgb = new T.Color(color), count = g.getAttribute('position').count;
    const values = new Float32Array(3 * count);
    for (let i = 0; i < count; i++) rgb.toArray(values, i * 3);
    g.deleteAttribute('uv');
    g.setAttribute('color', new T.BufferAttribute(values, 3));
    g.rotateZ(tilt).translate(x, y, z);
    if (!pieces.has(surface)) pieces.set(surface, []);
    pieces.get(surface).push(g);
  }
  function box(s, c, w, h, d, x, y, z, bevel = 0, tilt = 0) {
    add(bevel ? new RoundedBoxGeometry(w, h, d, 2, bevel) : new T.BoxGeometry(w, h, d), s, c, x, y, z, tilt);
  }
  function dial(s, c, r, h, x, y, z, sides = 24) {
    add(new T.CylinderGeometry(r, r, h, sides).rotateX(Math.PI / 2), s, c, x, y, z);
  }
  function finish() {
    for (const [finish, list] of pieces) {
      const geometry = mergeGeometries(list);
      const material = new T.MeshStandardMaterial({ vertexColors: true,
        roughness: finish === 'rubber' ? .78 : finish === 'enamel' ? .54 : .36,
        metalness: finish === 'rubber' ? .06 : finish === 'enamel' ? .26 : .64 });
      const part = new T.Mesh(geometry, material);
      part.castShadow = part.receiveShadow = true;
      node.add(part);
    }
    return node;
  }
  return { node, add, box, dial, finish };
}

export function label(width, height, draw) {
  const canvas = document.createElement('canvas');
  canvas.width = 768;
  canvas.height = Math.round(canvas.width * height / width);
  draw(canvas.getContext('2d'), canvas.width, canvas.height);
  const map = new T.CanvasTexture(canvas);
  map.colorSpace = T.SRGBColorSpace;
  map.anisotropy = 8;
  return new T.Mesh(new T.PlaneGeometry(width, height), new T.MeshStandardMaterial({ map, transparent: true, roughness: .45, metalness: .19 }));
}

const brass = 0xdca65b, edge = 0xf1cf8e, steel = 0x799298, dark = 0x253039;
export function reader() {
  const { node, add, dial, box, finish } = fittings();
  // The cuff is elliptical. The long axis runs from the wrist to the elbow.
  function band(x, width, rise, surface, color) {
    const g = new T.CylinderGeometry(1, 1, width, 40).rotateZ(Math.PI / 2).scale(1, 51 + rise, 47 + rise);
    add(g, surface, color, x, 0, -4);
  }
  for (const start of [29, 185]) {
    band(start, 31, 1.4, 'rubber', 0x181a1d);
    band(start, 26, 2.5, 'enamel', 0x37484c);
    for (const side of [-1, 1]) {
      band(start + side * 10.8, 2.2, 3, 'metal', brass);
      band(start + side * 7.6, 1.7, 3, 'rubber', 0x111a1c);
    }
    band(start, 10, 3, 'metal', dark);
    box('metal', steel, 21, 49, 19, start, 0, 39, 4);
    box('rubber', 0x091518, 17, 45, 14, start, 0, 45, 3);
    for (const side of [-1, 1]) {
      dial('metal', brass, 5, 2.4, start, side * 14, 53, 8);
      box('enamel', dark, 7, 1.4, 1, start, side * 14, 54.2, 0, side * .52);
    }
  }
  box('rubber', 0x181d1c, 147, 81, 22, 107, 0, 36, 9);
  box('metal', brass, 145, 76, 19, 107, 0, 41, 8);
  box('enamel', dark, 142, 72, 15, 107, 0, 46, 7);
  box('metal', steel, 125, 63, 7, 107, 0, 52, 3.5);
  box('rubber', 0x0d1517, 121, 60, 6, 107, 0, 54, 3);
  for (const y of [-1, 1]) {
    box('metal', steel, 111, 4, 4, 107, y * 36, 44, 2);
    for (const x of [41, 173]) dial('metal', edge, 2.1, 1.5, x, y * 26, 54, 6);
  }
  for (let i = 0; i < 11; i++) box('metal', i % 5 ? steel : brass, 1.4, 5, .85, 158, -15 + i * 3, 57, 0, Math.PI * .5);
  const lamps = [];
  const bulb = new T.SphereGeometry(6.4, 16, 8).scale(1, 1, .36);
  const ring = new T.TorusGeometry(9, .99, 5, 20);
  const lenses = new T.InstancedMesh(bulb, new T.MeshBasicMaterial({ toneMapped: false }), 8);
  const bezels = new T.InstancedMesh(ring, new T.MeshBasicMaterial({ toneMapped: false }), 8);
  node.add(lenses, bezels);
  for (let i = 0; i < 8; i++) {
    const x = 63 + (i % 4) * 25, y = i < 4 ? 13 : -13;
    dial('metal', i % 2 ? brass : edge, 11.8, 3.2, x, y, 58, 12);
    dial('rubber', 0x0c151b, 10.2, 2, x, y, 60);
    dial('metal', steel, 7.5, 1.3, x, y, 61);
    lenses.setMatrixAt(i, new T.Matrix4().makeTranslation(x, y, 61.6));
    bezels.setMatrixAt(i, new T.Matrix4().makeTranslation(x, y, 61));
    lamps.push(new T.Vector3(x, y, 61.6));
    dial('metal', brass, 2.95, 1.3, x, y, 63.8, 12);
    dial('enamel', 0x132329, 1.8, .68, x, y, 64.6, 16);
  }
  // The small unmarked contact beside the bank has no addressable switch.
  dial('metal', brass, 3.6, 2, 185, 0, 53);
  dial('enamel', 0x641d14, 2.6, 2, 185, 0, 54);
  const stamp = label(90, 6, (c, w, h) => {
    c.fillStyle = '#ffdc99';
    c.font = 'bold 42px monospace';
    c.textAlign = 'center';
    c.fillText('C A L D E R   /   4 4 7 1', w / 2, h - 6);
  });
  stamp.position.set(106, 32.9, 55);
  node.add(stamp);
  // The governor is in the reader's frame, including in the inspection
  // camera. Its graduations run down the outer lip of the brass housing.
  const pressure = governor({ node, add, box });
  finish();
  function set(channels, selected) {
    for (let i = 0; i < lamps.length; i++) {
      const s = channels[i], active = s === 'On', awake = s === 'Off';
      lenses.setColorAt(i, new T.Color(active ? 0x88fff3 : awake ? 0xffb742 : 0x13252a));
      bezels.setColorAt(i, new T.Color(i === selected ? 0xffde8c : active ? 0x45fada : 0x685436));
    }
    lenses.instanceColor.needsUpdate = bezels.instanceColor.needsUpdate = true;
  }
  set([], -1);
  return { node, set, lamps, pressure };
}

function governor({ node, add, box }) {
  const y = 43, z = 43;
  const tube = (radius, length) => new T.CylinderGeometry(radius, radius, length, 18).rotateZ(Math.PI / 2);
  box('rubber', 0x0b1116, 112, 17, 13, 107, y - 3, z - 4, 4);
  for (const x of [56, 158]) {
    add(tube(9.6, 18), 'metal', dark, x, y, z);
    for (const dx of [-7, -3, 6]) add(tube(10, 2), 'metal', brass, x + dx, y, z);
  }
  for (const dy of [-7, 7]) add(tube(1.45, 92), 'metal', steel, 107, y + dy, z + 4);
  for (let i = 0; i <= 12; i++) {
    box('metal', i % 3 ? steel : edge, 1.2, i % 3 ? 2.2 : 4.7, 1, 68 + 6.5 * i, y + 6, z + 6);
  }
  const piston = new T.Mesh(tube(7, 10), new T.MeshStandardMaterial({ color: brass, metalness: .5, roughness: .32 }));
  const stem = new T.Mesh(tube(3.5, 1), new T.MeshStandardMaterial({ color: steel, metalness: .6, roughness: .29 }));
  const charge = new T.Mesh(tube(5.6, 1), new T.MeshBasicMaterial({ color: 0xc4792e, toneMapped: false }));
  node.add(piston, charge, stem);
  function set(stroke, color, energy) {
    const x = 142 - stroke * 70;
    piston.position.set(x, y, z);
    stem.scale.x = 150 - x;
    stem.position.set((150 + x) / 2, y, z);
    charge.scale.x = x - 64;
    charge.position.set((64 + x) / 2, y, z);
    charge.material.color.setHex(color).multiplyScalar(.45 + .75 * energy);
  }
  set(0, 0xd39a45, 0);
  return set;
}
