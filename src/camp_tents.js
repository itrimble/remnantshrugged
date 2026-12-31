// camp_tents.js — Extra 24: enclosed, furnished Pilgrim Camp A-frame tents.
// Extra 13's even-canvas exterior (uniform low warm emissive, no orange
// bullseye) and warm tentGlow liner stay; the pitched roofs now sit on
// grounded side skirts, a closed rear wall + gable and tied-back front flaps,
// so each tent reads as a real shelter. Lived-in bedding, blanket stacks and
// supplies are non-colliding so routes, kneelers and pickups stay clear.
// Zero PointLights: lantern cores are layer-2 emissive meshes + atmo halos.
import * as THREE from 'three';

const DECK = 3.2;
const TENTS = [
  [96, -43.5, 0.3],
  [104, -42, -0.2],
  [112, -62, Math.PI + 0.1],   // tent 3 opens south toward the hall/dais
];

export function buildCampTents(world) {
  const t = world.tex;
  const outerMat = world._mat({ map: t.canvas, roughness: 1, color: 0xb0a384, emissive: 0xb86224, emissiveIntensity: 0.06, side: THREE.DoubleSide });
  const innerMat = world._mat({ map: t.canvas, roughness: 1, color: 0xc8b28e, emissive: 0xffffff, emissiveMap: t.tentGlow, emissiveIntensity: 0.3 });
  const poleMat = world._mat({ color: 0x3a3226, roughness: 0.9 });
  const timber = world._mat({ map: t.timber, roughness: 0.95 });
  const groundMat = world._mat({ map: t.canvas, roughness: 1, color: 0x8f8672 });
  const cloth = [0x5a6148, 0x8a5a3c, 0x4c5a6a, 0xb0a384].map((c) => world._mat({ color: c, roughness: 1 }));
  const lanternMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(0xffb040).multiplyScalar(2.0) });
  const gable = new THREE.Shape();
  gable.moveTo(-1.76, 0.93); gable.lineTo(1.76, 0.93); gable.lineTo(0, 2.35); gable.closePath();
  const gableGeo = new THREE.ShapeGeometry(gable);
  for (const [tx, tz, ry] of TENTS) {
    const g = new THREE.Group();
    g.position.set(tx, DECK, tz);
    g.rotation.y = ry;
    for (const s of [-1, 1]) {
      const slope = new THREE.Mesh(new THREE.BoxGeometry(2.34, 0.05, 3.6), outerMat);
      slope.position.set(s * 0.9, 1.65, 0);
      slope.rotation.z = -s * 0.69;
      const liner = new THREE.Mesh(new THREE.PlaneGeometry(2.30, 3.56), innerMat);
      liner.position.set(0, -0.028, 0);
      liner.rotation.x = Math.PI / 2;
      liner.userData.noShadow = true;
      slope.add(liner);
      g.add(slope);
      // grounded canvas side skirt: eaves down flush to the deck
      const skirt = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.93, 3.6), outerMat);
      skirt.position.set(s * 1.76, 0.465, 0);
      g.add(skirt);
    }
    const ridge = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 3.7, 6), poleMat);
    ridge.position.set(0, 2.4, 0);
    ridge.rotation.x = Math.PI / 2;
    g.add(ridge);
    for (const px of [-1.6, 1.6]) for (const pz of [-1.6, 1.6]) {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.06, 1.1, 6), poleMat);
      post.position.set(px, 0.55, pz);
      g.add(post);
    }
    // closed rear wall + triangular gable with a rear pole to the ridge
    const rear = new THREE.Mesh(new THREE.BoxGeometry(3.52, 0.93, 0.06), outerMat);
    rear.position.set(0, 0.465, 1.76);
    g.add(rear);
    const gableM = new THREE.Mesh(gableGeo, outerMat);
    gableM.position.set(0, 0, 1.76);
    g.add(gableM);
    const rearPole = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.05, 2.4, 6), poleMat);
    rearPole.position.set(0, 1.2, 1.76);
    g.add(rearPole);
    // tied-back front entrance flaps: wide ~2.2 m open mouth to the hall
    for (const s of [-1, 1]) {
      const flap = new THREE.Mesh(new THREE.BoxGeometry(0.5, 1.0, 0.05), outerMat);
      flap.position.set(s * 1.42, 0.5, -1.74);
      flap.rotation.y = s * 0.55;
      g.add(flap);
    }
    // caged storm lantern on a cord to the ridge + soft floor glow pool
    const lan = new THREE.Mesh(new THREE.SphereGeometry(0.07, 8, 6), lanternMat);
    lan.position.set(0, 1.5, 0);
    lan.layers.set(2);
    g.add(lan);
    const capM = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.11, 0.05, 8), poleMat);
    capM.position.set(0, 1.6, 0);
    g.add(capM);
    const lbase = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.07, 0.04, 8), poleMat);
    lbase.position.set(0, 1.4, 0);
    g.add(lbase);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
      const strut = new THREE.Mesh(new THREE.BoxGeometry(0.014, 0.22, 0.014), poleMat);
      strut.position.set(sx * 0.075, 1.5, sz * 0.075);
      g.add(strut);
    }
    const cord = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.78, 5), poleMat);
    cord.position.set(0, 2.0, 0);
    g.add(cord);
    const pool = new THREE.Mesh(new THREE.PlaneGeometry(3.2, 3.5), new THREE.MeshBasicMaterial({
      map: t.glow, color: 0xff9a3c, transparent: true, opacity: 0.28,
      blending: THREE.AdditiveBlending, depthWrite: false,
    }));
    pool.rotation.x = -Math.PI / 2;
    pool.position.set(0, 0.028, 0);
    pool.userData.noAO = true; pool.userData.noShadow = true;
    g.add(pool);
    // lived-in bedding: woven groundsheet + two pallets, blankets, rolled pillows
    const sheet = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.025, 3.2), groundMat);
    sheet.position.set(0, 0.0125, 0);
    g.add(sheet);
    let ci = 0;
    for (const s of [-1, 1]) {
      const mat = new THREE.Mesh(new THREE.BoxGeometry(0.85, 0.08, 1.8), cloth[ci++ % 4]);
      mat.position.set(s * 1.15, 0.06, -0.45);
      g.add(mat);
      const blanket = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.06, 1.15), cloth[ci++ % 4]);
      blanket.position.set(s * 1.13, 0.13, -0.62);
      blanket.rotation.y = s * 0.06;
      g.add(blanket);
      const roll = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.5, 9), cloth[ci++ % 4]);
      roll.rotation.z = Math.PI / 2;
      roll.position.set(s * 1.15, 0.16, 0.28);
      g.add(roll);
      const band = new THREE.Mesh(new THREE.CylinderGeometry(0.115, 0.115, 0.06, 9), poleMat);
      band.rotation.z = Math.PI / 2;
      band.position.set(s * 1.15, 0.16, 0.28);
      g.add(band);
    }
    // folded blanket stack on a low crate + supply crate, tins and jug (rear)
    const crate = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.28, 0.38), timber);
    crate.position.set(1.25, 0.14, 1.35);
    g.add(crate);
    for (let k = 0; k < 3; k++) {
      const slab = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.07, 0.32), cloth[(k + 1) % 4]);
      slab.position.set(1.25, 0.315 + k * 0.07, 1.35);
      slab.rotation.y = (k - 1) * 0.08;
      g.add(slab);
    }
    const sup = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.3, 0.35), timber);
    sup.position.set(0.55, 0.15, 1.5);
    g.add(sup);
    for (const jx of [0.42, 0.68]) {
      const tin = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.12, 8), world.mats.brass);
      tin.position.set(jx, 0.36, 1.5);
      g.add(tin);
    }
    const jug = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.09, 0.24, 9), cloth[3]);
    jug.position.set(0.55, 0.42, 1.5);
    g.add(jug);
    world.scene.add(g);
    world.atmo.halo(tx, 4.7, tz, 0xffb040, 1.5, 0.3);
    // pulsing exterior brazier lantern just outside each tent mouth
    const bx = tx + 1.95 * Math.cos(ry) - 1.6 * Math.sin(ry);
    const bz = tz - 1.95 * Math.sin(ry) - 1.6 * Math.cos(ry);
    world._mesh(new THREE.CylinderGeometry(0.16, 0.2, 0.5, 8), poleMat, bx, DECK + 0.25, bz);
    const core = new THREE.MeshBasicMaterial({ color: new THREE.Color(0xffa040).multiplyScalar(2.2) });
    world.atmo.pulse(core, 0xffa040, 2.6 + tx * 0.01, tx);
    world._mesh(new THREE.SphereGeometry(0.1, 8, 6), core, bx, DECK + 0.58, bz);
    world.atmo.halo(bx, DECK + 0.6, bz, 0xffa040, 1.4, 0.3);
  }
  // extra folded-blanket & crate cluster in the south bay between tents 1-2
  const cx = 99.5, cz = -39.5;
  world._mesh(new THREE.BoxGeometry(0.5, 0.32, 0.42), timber, cx, DECK + 0.16, cz);
  for (let k = 0; k < 3; k++) {
    world._mesh(new THREE.BoxGeometry(0.44, 0.07, 0.36), cloth[k % 4], cx, DECK + 0.355 + k * 0.07, cz);
  }
  world._mesh(new THREE.BoxGeometry(0.34, 0.24, 0.3), timber, cx + 0.62, DECK + 0.12, cz + 0.18);
  world._mesh(new THREE.CylinderGeometry(0.08, 0.1, 0.26, 9), cloth[2], cx + 0.62, DECK + 0.37, cz + 0.18);
}
