// Sodium inspection lamp and the cold working lights over the quay.
import * as T from 'three';
import { adjuster } from './actor.js';
import { scan } from './scan.js';

function lamps(scene) {
  const key = new T.DirectionalLight(0xffdbac, 3.25);
  key.position.set(-1.65, 2.88, 1.5);
  key.target.position.set(0, 1.24, 0);
  key.castShadow = true;
  key.shadow.mapSize.set(1536, 1536);
  Object.assign(key.shadow.camera, { left: -.69, right: .69, top: .8, bottom: -.8, near: .3, far: 5 });
  key.shadow.normalBias = .0016;
  key.shadow.bias = -.0002;
  const rim = new T.DirectionalLight(0x71ddee, 4.4);
  rim.position.set(1.16, .4, -1.62);
  const edge = new T.DirectionalLight(0xffa24a, 3);
  edge.position.set(-.9, .33, -1.3);
  scene.add(key, key.target, rim, edge, new T.HemisphereLight(0xc0dcff, 0x695746, .86));
}

export async function studio(files) {
  const actor = await adjuster(files);
  const renderer = new T.WebGLRenderer({ alpha: true, antialias: true, powerPreference: 'low-power' });
  renderer.outputColorSpace = T.SRGBColorSpace;
  renderer.toneMapping = T.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.04;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = T.PCFSoftShadowMap;
  const scene = new T.Scene();
  lamps(scene);
  const camera = new T.PerspectiveCamera(27, 1, .05, 8);
  const body = new T.Group();
  scene.add(body);
  body.add(actor.root);
  let plate;
  function frame(w, h, view = 'portrait', angle = 0, seconds = 0, selected = 0) {
    if (renderer.domElement.width !== w || renderer.domElement.height !== h) renderer.setSize(w, h, false);
    camera.aspect = w / h;
    const full = view === 'body' || view === 'scan';
    const height = full ? Math.max(2.035, .82 / camera.aspect) : Math.max(.95, .7 / camera.aspect);
    const center = full ? .905 : 1.885 - height * .5;
    const d = height * .5 / Math.tan(camera.fov * Math.PI / 360);
    camera.position.set(0, center + .025, d);
    camera.lookAt(0, center, 0);
    camera.updateProjectionMatrix();
    actor.breathe(view === 'scan' || view === 'cuff' ? 0 : seconds);
    if (view === 'scan' && !plate) {
      body.rotation.y = 0;
      body.updateMatrixWorld(true);
      plate = scan(actor);
    }
    plate?.(view === 'scan', selected);
    renderer.shadowMap.enabled = view !== 'scan';
    body.rotation.y = (view === 'scan' ? -.12 : -.49) + angle;
    if (view === 'cuff') {
      body.updateMatrixWorld(true);
      const target = actor.cuff.node.localToWorld(new T.Vector3(107, 0, 49));
      camera.position.copy(target).add(new T.Vector3(0, .095, Math.max(.38, .635 / camera.aspect)));
      camera.lookAt(target);
    }
    renderer.render(scene, camera);
    if (view === 'scan' || Math.cos(angle) < .35) return null;
    return actor.cuff.lamps.map(lamp => {
      const point = actor.cuff.node.localToWorld(lamp.clone()).project(camera);
      return [.5 + point.x / 2, .5 - point.y / 2];
    });
  }
  return { renderer, scene, actor, body, camera, frame };
}
