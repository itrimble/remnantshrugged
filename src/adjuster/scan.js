// A Calder diagnostic plate. Trace the effect from the reader through
// the posed joints, without relocating any of the riders out of the arm.
import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const v = (x, y, z) => new T.Vector3(x, y, z);
const shift = (p, x, y, z) => p.clone().add(v(x, y, z));

export function scan(actor) {
  const point = name => actor.joint(name).getWorldPosition(v());
  const plate = new T.Group(), groups = new Map();
  const skeleton = [], organs = [], rays = [];
  const center = v(0, 1.43, -.02), sacrum = v(0, .94, -.047);
  const feed = [actor.cuff.node.localToWorld(v(102, 0, 62)), point('L_Forearm'), point('L_UpperArm'), center];
  function oval(group, p, w, h = w, d = w) {
    group.push(new T.SphereGeometry(w, 14, 10).scale(1, h / w, d / w).translate(p.x, p.y, p.z));
  }
  function pipe(group, radius, ...points) {
    group.push(new T.TubeGeometry(new T.CatmullRomCurve3(points), points.length * 5, radius, 7));
  }
  function bone(p, q, r) {
    pipe(skeleton, r, p.clone().lerp(q, .05), p.clone().lerp(q, .96));
    oval(skeleton, p, r * 1.5);
    oval(skeleton, q, r * 1.45);
  }
  const zones = Array.from({ length: 8 }, () => []);
  const path = (...end) => [...feed, ...end];
  for (const s of [-1, 1]) {
    const leg = s === 1 ? 'L_' : 'R_';
    const shoulder = point(leg + 'UpperArm'), elbow = point(leg + 'Forearm'), hand = point(leg + 'Hand');
    const hip = point(leg + 'Thigh'), knee = point(leg + 'Calf'), ankle = point(leg + 'Foot'), toe = point(leg + 'Toe0');
    const eye = point(s === 1 ? 'LEye' : 'REye');
    pipe(skeleton, .009, v(0, 1.451, .054), v(.1 * s, 1.442, .033), shoulder);
    bone(shoulder, elbow, .013);
    for (const j of [-1, 1]) {
      bone(shift(elbow, 0, .008 * j, .007 * j), shift(hand, .009 * j, 0, .009 * j), .007);
      bone(shift(knee, .012 * j, 0, 0), shift(ankle, .013 * j, 0, 0), j === 1 ? .011 : .008);
    }
    for (let i = 0; i <= 4; i++) {
      const finger = leg + 'Finger' + i;
      pipe(skeleton, .0038, hand, point(finger), point(finger + '1'), point(finger + '2'));
    }
    bone(hip, knee, .016);
    pipe(skeleton, .014, ankle, shift(ankle, 0, -.046, .01), shift(toe, 0, .026, 0));
    pipe(skeleton, .018, sacrum, v(.113 * s, .975, -.029), hip, v(s * .056, .87, .05), v(0, .901, .056));
    for (let i = 0; i < 11; i++) {
      const y = 1.425 - .022 * i;
      const size = .61 + .39 * Math.sin((i + .07) * .23);
      pipe(skeleton, .0056, v(0, y, -.074), v(s * .103 * size, y - .014, -.082),
        v(s * .15 * size, y - .047, .005), v(s * .087 * size, y - .073, .068),
        v(s * (.012 + Math.max(0, i - 6) * .018), y - .06, .078));
    }
    oval(skeleton, eye, .018, .015, .018);
    oval(organs, v(.073 * s, 1.319, .012), .054, .102, .048);
    const legPath = path(v(0, 1.22, -.04), sacrum, hip, knee, ankle);
    pipe(zones[0], .0045, ...legPath);
    oval(zones[0], knee, .027);
    pipe(zones[1], .003, ...legPath, shift(toe, 0, .029, 0));
    oval(zones[1], shift(ankle, 0, -.05, .072), .04, .023, .08);
    pipe(zones[2], .004, ...path(v(s * .047, 1.36, .017), v(s * .069, 1.286, .032)));
    oval(zones[2], v(s * .073, 1.319, .012), .054, .102, .048);
    pipe(zones[3], .0035, ...path(point('Neck'), point('Head'), eye));
    oval(zones[3], eye, .022, .017, .025);
    pipe(zones[4], .005, ...(s === 1 ? feed.slice(0, 3) : path(shoulder, elbow, hand)));
    oval(zones[4], shoulder.clone().lerp(elbow, .45), .039, .081, .035);
    pipe(zones[7], .004, ...path(v(s * .123, 1.364, .061), v(s * .087, 1.247, .066), v(0, 1.217, .057)));
  }
  pipe(zones[5], .004, ...path(v(.039, 1.314, .069)));
  oval(zones[5], v(.039, 1.314, .069), .041, .057, .036);
  pipe(zones[6], .004, ...path(point('R_UpperArm'), point('R_Forearm'), point('R_Hand'), point('R_Finger1')));
  oval(zones[6], point('R_Hand'), .026);
  for (let i = 0; i < 23; i++) {
    const y = 1.566 - .027 * i;
    oval(skeleton, v(0, y, -.044 - .032 * Math.cos((y - 1.36) * 11)), .024, .012, .021);
  }
  pipe(skeleton, .011, sacrum, v(0, 1.156, -.022), v(0, 1.39, -.071), point('Neck'), point('Head'));
  oval(skeleton, v(0, 1.702, .011), .075, .087, .081);
  pipe(skeleton, .009, v(-.05, 1.669, .051), v(-.041, 1.614, .084), v(.009, 1.595, .112), v(.058, 1.617, .073), v(.067, 1.67, .035));
  pipe(organs, .009, v(0, 1.544, .038), v(0, 1.425, .025), v(0, 1.361, .017));

  function layer(parts, color, alpha) {
    const m = new T.MeshBasicMaterial({ color, transparent: true, blending: T.AdditiveBlending,
      opacity: alpha, depthWrite: false, toneMapped: false });
    const mesh = new T.Mesh(mergeGeometries(parts), m);
    plate.add(mesh);
    return mesh;
  }
  layer(skeleton, 0xb6e5e7, .27);
  layer(organs, 0x50c8c1, .16);
  for (const zone of zones) {
    const region = layer(zone, 0xffb24a, .9);
    region.material.blending = T.NormalBlending;
    region.renderOrder = 2;
    rays.push(region);
  }
  const silhouette = new T.MeshPhongMaterial({
    transparent: true, depthWrite: false, blending: T.AdditiveBlending, toneMapped: false,
  });
  silhouette.onBeforeCompile = shader => {
    shader.fragmentShader = shader.fragmentShader.replace('#include <opaque_fragment>', `
      float edge = 1.0 - abs(dot(normal, normalize(vViewPosition)));
      float line = 0.86 + 0.14 * cos(1.72 * gl_FragCoord.y);
      gl_FragColor = vec4(0.22, 0.73, 0.91, line * (0.15 + 0.59 * edge * edge));
    `);
  };
  for (const mesh of actor.parts) groups.set(mesh, mesh.material);
  actor.root.add(plate);
  return (visible, index) => {
    plate.visible = visible;
    actor.coat.visible = !visible;
    actor.cuff.node.visible = !visible;
    for (const [part, original] of groups) {
      part.material = visible ? silhouette : original;
      part.visible = !visible || !original.alphaTest;
    }
    rays.forEach((ray, i) => { ray.visible = i === index; });
  };
}
