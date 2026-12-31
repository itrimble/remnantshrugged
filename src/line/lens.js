// A second, head-and-shoulders camera for the Calder line. Use a separate
// skeleton. The real broker may still be walking away behind the player.
import * as T from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

const cast = { mara: 'people/mara/', desk: 'people/ida/' };
const vec = (x, y, z) => new T.Vector3(x, y, z);

// The wide-shot mesh ends at the lips. Close the opening behind the teeth
// before the background lamps shine through it in this tighter angle.
function mouth(head, desk) {
  const back = new T.Mesh(new T.SphereGeometry(1, 24, 14), new T.MeshBasicMaterial({ color: 0x2c1014 }));
  back.position.set(0, desk ? 1.544 : 1.541, desk ? .035 : .026);
  back.scale.set(.032, .020, .02);
  head.attach(back);
  const teeth = new T.Mesh(new T.CylinderGeometry(.023, .022, .008, 24, 1, true, -1, 2),
    new T.MeshStandardMaterial({ color: 0xd8c5b4, roughness: .85, emissive: 0x46342b }));
  teeth.position.set(0, desk ? 1.552 : 1.55, desk ? .035 : .026);
  head.attach(teeth);
}

function receiver(head, desk) {
  const shell = new T.Group(), sign = desk ? 1 : -1;
  const dark = new T.MeshStandardMaterial({ color: 0x191d20, roughness: .39, metalness: .2 });
  const brass = new T.MeshStandardMaterial({ color: 0xe7a45d, metalness: .42, roughness: .39 });
  const lit = new T.MeshBasicMaterial({ color: 0x93fff2, toneMapped: false });
  function disc(r, depth, x, m) {
    const p = new T.Mesh(new T.CylinderGeometry(r, r, depth, 28), m);
    p.rotation.z = Math.PI / 2;
    p.position.x = sign * x;
    shell.add(p);
  }
  disc(22, 15, 0, dark);
  disc(20, 4, 8, brass);
  disc(17.8, 3, 11, dark);
  disc(12.6, 1, 13, brass);
  disc(10.9, 2, 14, dark);
  disc(4.2, 1, 15, lit);
  const path = new T.CatmullRomCurve3([vec(sign * 6, -10, 5), vec(sign * 4, -33, 31),
    vec(-sign * 9, -47, 68), vec(-sign * 34, -52, 100)]);
  shell.add(new T.Mesh(new T.TubeGeometry(path, 16, 1.75, 8, false), brass));
  const mic = new T.Mesh(new T.CapsuleGeometry(4.5, 9, 4, 10), dark);
  mic.position.copy(path.getPoint(1));
  mic.quaternion.setFromUnitVectors(vec(0, 1, 0), path.getTangent(1));
  shell.add(mic);
  shell.scale.setScalar(.001);
  shell.position.set((desk ? .086 : .079) * sign, 1.592, -.039);
  shell.rotation.y = -.17 * sign;
  head.attach(shell);
}

async function subject(id) {
  const at = './models/' + cast[id];
  const loader = new T.TextureLoader();
  const { scene: root } = await new GLTFLoader().loadAsync(at + 'body.glb');
  const meshes = [];
  root.traverse(o => { if (o.isMesh) meshes.push(o); });
  await Promise.all(meshes.map(async part => {
    const name = part.material.name, hair = name.endsWith('opacity');
    const map = await loader.loadAsync(at + name + '_color.webp');
    map.flipY = false;
    map.colorSpace = T.SRGBColorSpace;
    const m = new T.MeshStandardMaterial({ map, roughness: .72 });
    if (hair) {
      m.alphaTest = .38;
      m.alphaToCoverage = true;
      m.side = T.DoubleSide;
    } else if (id === 'mara' && name.endsWith('head')) {
      m.normalMap = await loader.loadAsync(at + name + '_normal.webp');
      m.normalMap.flipY = false;
      m.normalScale.setScalar(.64);
    }
    part.material = m;
    part.castShadow = part.receiveShadow = true;
    part.frustumCulled = false;
  }));
  const bone = name => root.getObjectByName('Bip01_' + name);
  root.updateMatrixWorld(true);
  function axis(b, direction) {
    return direction.applyQuaternion(b.getWorldQuaternion(new T.Quaternion()).invert());
  }
  function pivot(name, direction) {
    const b = bone(name), rest = b.quaternion.clone(), local = axis(b, direction);
    return angle => b.quaternion.copy(rest).multiply(q.setFromAxisAngle(local, angle));
  }
  // The facial skeleton works in centimetres. Store offsets relative to each
  // parent so even a raised eyebrow follows a turning head.
  function slide(name, direction) {
    const b = bone(name), base = b.position.clone(), delta = axis(b.parent, direction).multiplyScalar(.1);
    return mm => b.position.copy(base).addScaledVector(delta, mm);
  }
  const q = new T.Quaternion();
  for (const [side, sign] of [['L', -1], ['R', 1]]) pivot(side + '_UpperArm', vec(0, 0, 1))(1.29 * sign);
  const jaw = pivot('MJaw', vec(1, 0, 0));
  const upper = slide('MUpperLip', vec(0, 1, 0));
  const chest = slide('Spine2', vec(0, 1, 0));
  const neck = pivot('Neck', vec(0, 1, 0));
  const head = bone('Head'), neutral = head.quaternion.clone();
  const nod = axis(head, vec(1, 0, 0)), lean = axis(head, vec(0, 0, 1));
  const sides = ['L', 'R'].map(side => ({
    lid: slide(side + 'EyeBlinkTop', vec(0, -1, .065)),
    lower: slide(side + 'EyeBlinkBottom', vec(0, 1, 0)),
    eye: pivot(side + 'Eye', vec(0, 1, 0)),
    brow: slide(side + 'InnerEyebrow', vec(0, 1, 0)),
    corner: slide(side + 'MouthCorner', vec(side === 'L' ? 1 : -1, .7, 0)),
  }));
  const desk = id === 'desk';
  mouth(head, desk);
  receiver(head, desk);
  root.rotation.y = desk ? -.31 : .37;
  function pose(t, open, blink, listen, hard, bright) {
    const breath = Math.sin(1.73 * t);
    const turn = .062 * Math.sin(t * .88) + .029 * Math.cos(t * .41);
    const glance = Math.max(0, Math.min(1, Math.cos(1.83 * t + 1.87) * 9 - 7.3));
    chest(2.5 * breath);
    neck((desk ? .19 : -.23) + turn + .022 * glance);
    head.quaternion.copy(neutral)
      .multiply(q.setFromAxisAngle(nod, .064 + .019 * breath + .027 * open + .033 * listen))
      .multiply(q.setFromAxisAngle(lean, -.026 - .049 * listen + .023 * Math.sin(t * 1.26)));
    jaw((.127 - .065 * bright) * open);
    upper((1.62 + .6 * bright) * open);
    for (const side of sides) {
      side.lid(10.8 * blink);
      side.lower(2.6 * blink);
      side.eye((desk ? .11 : -.138) - turn + .068 * glance);
      side.brow(.32 + 1.04 * listen - 1.37 * hard + .8 * open);
      side.corner((desk ? 1.15 : .5) - hard + open * (2.5 * bright - .93));
    }
  }
  return { root, pose };
}

export class Lens {
  constructor() {
    const r = this.renderer = new T.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'low-power' });
    this.canvas = r.domElement;
    // Three sets display:block inline, which would defeat the hidden attribute
    // and leave the previous caller above a replacement still in WebKit.
    this.canvas.style.removeProperty('display');
    r.setSize(480, 336, false);
    r.toneMapping = T.ACESFilmicToneMapping;
    r.shadowMap.enabled = true;
    r.shadowMap.type = T.PCFSoftShadowMap;
    const s = this.scene = new T.Scene();
    const c = this.camera = new T.PerspectiveCamera(24, 480 / 336, .2, 2);
    c.position.set(0, 1.596, .856);
    c.lookAt(0, 1.567, 0);
    const lamp = (tint, power, x, y, z) => {
      const l = new T.DirectionalLight(tint, power);
      l.position.set(x, 1.58 + y, z);
      l.target.position.set(0, 1.58, 0);
      s.add(l, l.target);
      return l;
    };
    const key = lamp(0xffe1bd, 3.25, .8, .64, 1.1);
    key.castShadow = true;
    key.shadow.mapSize.set(512, 512);
    Object.assign(key.shadow.camera, { left: -.32, right: .32, top: .26, bottom: -.26, near: .5, far: 2.5 });
    key.shadow.normalBias = .001;
    key.shadow.bias = -.00035;
    lamp(0x73e6ff, 4.5, -.61, .42, -.57);
    lamp(0xffb064, 2.7, .62, .29, -.8);
    s.add(new T.HemisphereLight(0xb5efff, 0x9d7e68, .97));
    this.people = new Map();
  }

  subject(id) {
    if (!this.people.has(id)) this.people.set(id, subject(id));
    return this.people.get(id);
  }

  draw(actor, t, open, blink, listen = 0, hard = 0, bright = 0) {
    if (this.actor !== actor) {
      if (this.actor) this.scene.remove(this.actor.root);
      this.scene.add(actor.root);
      this.actor = actor;
    }
    actor.pose(t, open, blink, listen, hard, bright);
    this.renderer.render(this.scene, this.camera);
  }
}
