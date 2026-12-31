import * as T from 'three';
import { ramp } from '../adjuster/reflex.js';

// The tram tape is wrapped in the plane of the actual metacarpals. Measure
// that plane once before animation starts, so it follows the grip and flex.
const vector=(...v)=>new T.Vector3(...v);
function basis(y,x) {
  const z=vector().crossVectors(x,y).normalize();
  return new T.Quaternion().setFromRotationMatrix(new T.Matrix4().makeBasis(
    vector().crossVectors(y,z).normalize(),y,z));
}

export function tramTape(person) {
  const hand=person.support[2];
  const local=i=>hand.worldToLocal(person.fingers[3*i].joint.getWorldPosition(vector()));
  const axis=local(1).add(local(2)).normalize();
  const across=local(0).sub(local(3));
  const q=basis(axis,across);
  const scale=1/hand.getWorldScale(vector()).x;
  const g=new T.Group();
  g.quaternion.copy(q);
  g.scale.setScalar(scale);
  hand.add(g);
  const c=document.createElement('canvas');
  c.width=512;c.height=64;
  const ctx=c.getContext('2d');
  ctx.fillStyle='#dac397';ctx.fillRect(0,0,512,64);
  ctx.fillStyle='#9d4429';ctx.fillRect(0,7,512,7);
  ctx.font='bold 27px monospace';ctx.textAlign='center';ctx.fillStyle='#322a22';
  for(let i=0;i<3;i++)ctx.fillText('OM  •  06',i*171+86,45);
  ctx.fillStyle='#847053';ctx.fillRect(0,54,512,2);
  for(let i=0;i<1100;i++){
    ctx.fillStyle=i%4?'#6f3b253d':'#53282066';
    ctx.fillRect(i*7919%512,i*i*127%67,1+i%3,2+i%5);
  }
  const texture=new T.CanvasTexture(c);
  texture.colorSpace=T.SRGBColorSpace;
  texture.anisotropy=4;
  const mat=new T.MeshStandardMaterial({map:texture,roughness:.84});
  for(const [height,rx,rz,tilt] of [[.033,.046,.029,.19],[.057,.049,.027,-.105]]) {
    const band=new T.Mesh(new T.CylinderGeometry(1,1,.029,36,1,true),mat);
    band.scale.set(rx,1,rz);
    band.position.set(0,height,-.002);band.rotation.z=tilt;
    band.castShadow=true;
    g.add(band);
  }
  return g;
}

const wrist=vector(),palm=vector(),up=vector(0,0,1);
const q=new T.Quaternion(),orient=new T.Quaternion();
const show=basis(vector(-.16,.65,.74).normalize(),vector(-1,-.13,0));
const cradle=basis(vector(-.68,.64,.36).normalize(),vector(0,0,1));

// A single hand comes up while the other carries the weight of the rifle.
// Lower the wrist before closing the fingers back around the fore-end.
export function showPalm(rig,p,elapsed,grab) {
  const t=elapsed??-1;
  const amount=ramp(t,0,.76)*ramp(t,3.64,3.04);
  wrist.set(.052,-.026,.237);
  rig.root.worldToLocal(rig.gun.localToWorld(wrist));
  wrist.lerp(palm.set(.28,1.35+.038*Math.sin(2.5*t),.465),amount);
  wrist.x+=.24*amount*(1-amount);
  wrist.z+=.22*amount*(1-amount);
  grab(rig,p.support,rig.root,wrist,1,0);
  const hand=p.support[2];
  hand.parent.getWorldQuaternion(orient).invert();
  hand.quaternion.copy(orient).multiply(rig.gun.getWorldQuaternion(q)).multiply(cradle);
  hand.quaternion.slerp(orient.multiply(rig.root.getWorldQuaternion(q)).multiply(show),amount);
  hand.quaternion.multiply(q.copy(p.tape.quaternion).invert());
  const loosen=ramp(t,.12,.87)*ramp(t,3.52,2.64);
  for(let i=0;i<p.fingers.length;i++){
    const f=p.fingers[i];
    const curl=(i%3===1?1.18:.65)*(1-loosen)+loosen*(.06+i*.018);
    f.joint.quaternion.copy(f.rest).multiply(q.setFromAxisAngle(up,curl));
  }
  hand.updateMatrixWorld(true);
}
