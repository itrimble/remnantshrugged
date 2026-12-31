// The actor who supplies both hands in Low Water. Units here are metres.
import * as T from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { reader } from './hardware.js';
import { uniform } from './uniform.js';

const vec = (...coords) => new T.Vector3(...coords);
const at = joint => joint.getWorldPosition(vec());
const turn = joint => joint.getWorldQuaternion(new T.Quaternion());
const axis = (from, to) => at(to).sub(at(from)).normalize();
function basis(along, normal) {
  const x = along.clone().normalize(), z = vec().crossVectors(x, normal).normalize();
  return new T.Quaternion().setFromRotationMatrix(new T.Matrix4().makeBasis(x, vec().crossVectors(z, x), z));
}

function rotate(joint, worldDelta) {
  const q = worldDelta.multiply(turn(joint));
  joint.quaternion.copy(turn(joint.parent).invert()).multiply(q);
}

// Set the forearm across the coat, with the reader facing out. Measure joint
// axes on the unposed hand first, as in the first-person reach calculation.
function sleeve(joint, side, down, reach, fingers, palm, curl) {
  const bone = key => joint(side + '_' + key);
  const upper = bone('UpperArm'), fore = bone('Forearm'), hand = bone('Hand');
  const middle = axis(hand, bone('Finger2'));
  const across = axis(bone('Finger4'), bone('Finger1'));
  const normal = vec().crossVectors(middle, across).normalize().multiplyScalar(side === 'L' ? 1 : -1);
  const closing = vec().crossVectors(middle, normal).normalize();
  for (let i = 1; i <= 4; i++) {
    for (let k = 0; k < 3; k++) {
      rotate(bone('Finger' + i + (k || '')), new T.Quaternion().setFromAxisAngle(closing, curl * (.63 + .13 * i) * [.9, 1.42, .79][k]));
    }
  }
  const align = (part, original, target, facing) => {
    const rotation = basis(target, facing).multiply(basis(original, normal).invert());
    return rotation.multiply(turn(part));
  };
  const wrist = align(hand, middle, fingers, palm);
  const elbow = align(fore, axis(fore, hand), reach, palm);
  const shoulder = align(upper, axis(upper, fore), down, vec(side === 'L' ? -1 : 1, 0, .16));
  upper.quaternion.copy(turn(upper.parent).invert()).multiply(shoulder);
  fore.quaternion.copy(shoulder.invert()).multiply(elbow);
  hand.quaternion.copy(elbow.invert()).multiply(wrist);
}

function pose(root) {
  const joint = name => root.getObjectByName('Bip01_' + name);
  sleeve(joint, 'L', vec(.465, -1, .66), vec(-.97, .12, .34), vec(-1, .12, .10), vec(0, -.28, -1), .62);
  sleeve(joint, 'R', vec(-.16, -1, -.1), vec(.08, -1, .41), vec(.12, -1, .22), vec(.92, 0, -.32), .44);
  rotate(joint('Head'), new T.Quaternion().setFromEuler(new T.Euler(.164, .165, .022, 'YXZ')));
  rotate(joint('L_Thigh'), new T.Quaternion().setFromEuler(new T.Euler(-.08, -.17, .081)));
  rotate(joint('R_Thigh'), new T.Quaternion().setFromEuler(new T.Euler(.09, .21, -.095)));
  root.updateMatrixWorld(true);
  return joint;
}

export async function adjuster(files, speaking=false) {
  const url = name => files ? files[name] : './models/adjuster/' + name;
  const loader = new T.TextureLoader();
  async function texture(name, kind) {
    const t = await loader.loadAsync(url(name + '_' + kind + '.webp'));
    t.flipY = false;
    t.anisotropy = 4;
    if (kind === 'color') t.colorSpace = T.SRGBColorSpace;
    return t;
  }
  async function material(name) {
    const hair = name.endsWith('opacity');
    const [map, normalMap, roughnessMap] = await Promise.all([
      texture(name, 'color'), hair ? null : texture(name, 'normal'), hair ? null : texture(name, 'rough'),
    ]);
    const m = new T.MeshStandardMaterial({ name, map, normalMap, roughnessMap });
    if (hair) {
      m.alphaTest = .32;
      m.side = T.DoubleSide;
      m.alphaToCoverage = true;
    } else {
      const head = name.endsWith('head');
      m.normalScale.setScalar(head ? .68 : .83);
      m.roughness = head ? .77 : .93;
      m.vertexColors = true;
    }
    return m;
  }
  const [gltf, ...surfaces] = await Promise.all([new GLTFLoader().loadAsync(url('body.glb')),
    ...['m013_body', 'm013_head', 'm013_opacity'].map(material)]);
  const root = gltf.scene, parts = [];
  root.traverse(o => {
    if (!o.isMesh) return;
    parts.push(o);
    o.material = surfaces.find(m => m.name === o.material.name);
    if (o.material.vertexColors) tailor(o);
    o.castShadow = o.receiveShadow = true;
    o.frustumCulled = false;
  });
  const joint = pose(root);
  const coat = uniform();
  root.add(coat);
  joint('Spine2').attach(coat);
  const cuff = reader();
  cuff.node.scale.setScalar(.001);
  cuff.node.position.copy(at(joint('L_Hand')));
  cuff.node.quaternion.copy(basis(axis(joint('L_Hand'), joint('L_Forearm')), vec(0, 1, 0)));
  root.add(cuff.node);
  joint('L_Forearm').attach(cuff.node);
  const chest = joint('Spine2'), head = joint('Head');
  const lift = vec(0, .0031, 0).applyQuaternion(turn(chest.parent).invert()).divide(chest.parent.getWorldScale(vec()));
  const start = chest.position.clone(), forward = head.quaternion.clone();
  const yaw = vec(0, 1, 0).applyQuaternion(turn(head).invert());
  const nod = vec(1, 0, 0).applyQuaternion(turn(head).invert());
  const q = new T.Quaternion();
  const expression=speaking ? features(parts.find(p=>p.material.name.endsWith('head'))) : null;
  function breathe(t, speech=0, strain=0, glance=0) {
    const breath = Math.sin(t * 1.74);
    chest.position.copy(start).addScaledVector(lift, breath);
    head.quaternion.copy(forward).multiply(q.setFromAxisAngle(nod, .012 * breath + .139 * glance - .032 * speech))
      .multiply(q.setFromAxisAngle(yaw, .046 * Math.sin(.76 * t) - .067 * strain));
    expression?.(speech,strain);
    for (const mesh of parts) {
      const slot = mesh.morphTargetDictionary?.Blink;
      if (slot !== undefined) mesh.morphTargetInfluences[slot] = Math.max(0, 1 - Math.abs((t % 4.8) - 3.33) / .094);
    }
  }
  return { root, joint, parts, cuff, coat, breathe };
}

// Two small, local blend shapes on Varga's own head. In bind space the lip
// seam sits at 1.614 m. Keep the ears, eyes and nose fixed as the jaw drops.
function features(part) {
  const g=part.geometry;
  const p=g.attributes.position;
  const smooth=T.MathUtils.smoothstep;
  const move=new T.BufferAttribute(new Float32Array(p.count*3),3);
  const wince=move.clone();
  for(let i=0;i<p.count;i++) {
    const x=p.getX(i), y=p.getY(i), z=p.getZ(i);
    const side=Math.abs(x);
    const front=smooth(z,.049,.114);
    const under=front*(1-smooth(side,.033,.073))*smooth(y,1.535,1.57);
    const hinge=under*(1-smooth(y,1.608,1.617));
    const lips=under*(1-smooth(side,.012,.031))*(1-smooth(Math.abs(y-1.614),.002,.012));
    const crease=front*(1-smooth(Math.abs(y-1.694),.005,.025))*(1-smooth(side,.011,.056));
    move.setXYZ(i,-.065*x*lips,-.009*hinge,-.003*hinge+.0019*lips);
    wince.setXYZ(i,-.099*x*crease,-.0038*crease-.0015*lips*smooth(side,.009,.021),.0017*crease-.001*lips);
  }
  move.name='Jaw'; wince.name='Worry';
  for(const [key,attrs] of Object.entries(g.morphAttributes)) {
    if(key==='position')attrs.push(move,wince);
    else for(const name of ['Jaw','Worry']){
      const neutral=attrs[0].clone();
      neutral.array.fill(0);neutral.name=name;
      attrs.push(neutral);
    }
  }
  part.updateMorphTargets();
  return (speech,strain)=>{
    part.morphTargetInfluences[part.morphTargetDictionary.Jaw]=speech;
    part.morphTargetInfluences[part.morphTargetDictionary.Worry]=strain;
  };
}

// Keep the skin and rust shirt intact when dyeing the work coat. The rest
// position travels with the skinned vertices, including through a blink.
function tailor(part) {
  const pos = part.geometry.getAttribute('position');
  const colors = new T.BufferAttribute(new Float32Array(pos.count * 3), 3);
  const head = part.material.name.endsWith('head');
  const ramp = T.MathUtils.smoothstep;
  for (let i = 0; i < pos.count; i++) {
    const x = Math.abs(pos.getX(i)), y = pos.getY(i), z = pos.getZ(i);
    if (head) {
      const edge = 1.621 + .045 * ramp(x, .029, .089) - .024 * ramp(z, .136, .149);
      const chin = (1 - ramp(y, edge - .009, edge + .009)) * ramp(y, 1.55, 1.587) * ramp(z, .015, .074);
      const lips = (1 - ramp(x, .021, .032)) * (1 - ramp(Math.abs(y - 1.613), .008, .013));
      const shade = chin * (1 - lips);
      colors.setXYZ(i, 1 - .55 * shade, .99 - .39 * shade, 1 - .26 * shade);
    } else {
      const hand = ramp(x, .52, .574) * (1 - ramp(y, 1.04, 1.09));
      const shirt = (1 - ramp(x, .042, .084)) * ramp(z, .04, .09) * ramp(y, .85, .96);
      const wool = (1 - Math.max(hand, shirt)) * ramp(y, .72, .86);
      colors.setXYZ(i, 1 - .71 * wool, 1 - .5 * wool, 1 - .24 * wool);
    }
  }
  part.geometry.setAttribute('color', colors);
}
