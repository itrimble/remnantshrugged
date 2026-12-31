import * as T from 'three';
import { clone } from 'three/addons/utils/SkeletonUtils.js';

// A protected cutaway between two of the people on the pump rail. No AI,
// pick volume or combat target. It exists only during the incoming call.
export function passenger(story) {
  const source=story._npc('p_kneel2')?.rig?.person;
  if(!source?.scene||!source.acts.kneel)return null;
  const body=clone(source.scene);
  const actor=new T.Group();
  actor.add(body);
  const head=body.getObjectByName('Bip01_Head');
  if(!head)return null;
  const mixer=new T.AnimationMixer(body);
  const rest=mixer.clipAction(source.acts.kneel.getClip());
  rest.play();
  mixer.setTime(.21);
  body.traverse(m=>{
    if(!m.isMesh)return;
    m.frustumCulled=false;
    if(/head|opacity/i.test(m.material.name))return;
    const coat=m.material=m.material.clone();
    coat.color.setRGB(2.28,1.11,.21);
    coat.emissiveMap=coat.map;
    coat.emissive.setRGB(.22,.096,.012);
  });
  actor.scale.setScalar(.69);
  head.scale.multiplyScalar(1.21);
  actor.rotation.y=Math.PI+.24;
  actor.position.set(97.16,3.2,-53.19);
  actor.updateMatrixWorld(true);
  // The cap sits in world metres before being attached to the head bone.
  const cap=new T.Group();
  const crown=head.getWorldPosition(new T.Vector3());
  cap.position.copy(crown);
  cap.position.y+=.069;
  cap.rotation.set(.06,-.37,.08);
  const wool=knit();
  const cloth=new T.MeshStandardMaterial({color:0x923c23,roughness:1,map:wool,bumpMap:wool,bumpScale:.0015});
  const hem=new T.MeshStandardMaterial({color:0x723121,roughness:1});
  const cream=new T.MeshStandardMaterial({color:0xb5a580,roughness:1});
  const points=[[.088,-.018],[.091,.012],[.091,.036],[.088,.066],[.085,.079],
    [.075,.094],[.055,.107],[.03,.115],[0,.118]];
  const knitCap=new T.LatheGeometry(points.map(pair=>new T.Vector2(...pair)),80);
  const p=knitCap.attributes.position;
  for(let i=0;i<p.count;i++){
    const angle=Math.atan2(p.getX(i),p.getZ(i));
    const fold=1+Math.sin(angle*9+.8)*.023+Math.sin(angle*16)*.019;
    p.setXYZ(i,p.getX(i)*fold,p.getY(i),1.16*fold*p.getZ(i)-Math.max(0,p.getY(i)-.075)*.31);
  }
  knitCap.computeVertexNormals();
  cap.add(new T.Mesh(knitCap,cloth));
  const band=(y,width,radius,material)=>{
    const m=new T.Mesh(new T.TorusGeometry(radius,width,10,56),material);
    m.rotation.x=Math.PI/2;
    m.position.y=y;
    m.scale.y=1.112;
    cap.add(m);
  };
  band(-.003,.011,.089,hem);
  band(.012,.011,.09,hem);
  band(.026,.006,.094,cream);
  band(.034,.005,.093,hem);
  // One instanced mesh for the rib knit, including the back of the cuff.
  const stitches=new T.InstancedMesh(new T.SphereGeometry(1,5,5),cloth,66);
  const loop=new T.Object3D();
  for(let i=0;i<66;i++){
    const r=i*Math.PI/33;
    loop.position.set(.1*Math.sin(r),.006,.111*Math.cos(r));
    loop.scale.set(.004,.017,.004);
    loop.updateMatrix();
    stitches.setMatrixAt(i,loop.matrix);
  }
  cap.add(stitches);
  head.attach(cap);
  const restPose=head.quaternion.clone();
  const axis=new T.Vector3(0,1,0).applyQuaternion(head.getWorldQuaternion(new T.Quaternion()).invert());
  const look=new T.Quaternion();
  actor.visible=false;
  story.world.scene.add(actor);
  return {
    actor,pose(t,progress) {
      actor.visible=true;
      mixer.setTime(.21+Math.sin(t*1.45)*.092);
      head.quaternion.copy(restPose).multiply(look.setFromAxisAngle(axis,.15-.51*progress));
      actor.position.y=3.2+.005*Math.sin(t*2.1);
    },
  };
}

function knit() {
  const canvas=document.createElement('canvas');
  canvas.width=512;
  canvas.height=192;
  const c=canvas.getContext('2d');
  c.fillStyle='#96897f';c.fillRect(0,0,512,192);
  c.lineCap='round';c.lineWidth=2;
  for(let i=0;i<64;i++)for(let j=0;j<24;j++){
    const x=i*8,y=j*8;
    c.strokeStyle=(i*j*73)%11>5?'#d0beab':'#eedbc4';
    c.beginPath();c.moveTo(x+1,y);c.lineTo(x+4,y+6);c.lineTo(x+7,y);c.stroke();
  }
  return new T.CanvasTexture(canvas);
}
