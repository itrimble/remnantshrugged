import * as T from 'three';
import { ramp } from '../adjuster/reflex.js';
import { reachFor } from '../people.js';

const vec=(...v)=>new T.Vector3(...v);

// A short lean and a reach during a close shot. Use the same solver the
// pump crews use. Preserve the character's current mocap and collision feet.
export function reach(stage,actor,target,yaw,offset,side,lean=.15,grip=0) {
  const rig=actor?.rig, p=rig?.person;
  if(!p)return;
  const bones=[p.spine,p.neck,p.head,...p[side]];
  const fingers=[];
  if(grip) for(let digit=1;digit<=4;digit++) {
    for(const end of ['', '1', '2']) {
      const joint=p[side][2].getObjectByName(p[side][2].name.replace('_Hand','_Finger'+digit+end));
      if(joint) { bones.push(joint); fingers.push(joint); }
    }
  }
  const poses=bones.map(b=>b.quaternion.clone());
  const start=rig.root.position.clone();
  const facing=rig.root.rotation.clone();
  rig.root.position.add(offset);
  // Dialogue and patrol set only yaw on the next frame. Preserve the
  // same Euler angles across the cut, including when yaw exceeds 90°.
  rig.root.rotation.set(0,yaw,0);
  rig.root.updateMatrixWorld(true);
  const bend=(bone,angle)=>{
    const axis=vec(1,0,0).applyAxisAngle(vec(0,1,0),yaw).applyQuaternion(bone.getWorldQuaternion(new T.Quaternion()).invert());
    bone.rotateOnAxis(axis,angle);
  };
  bend(p.spine,lean);
  bend(p.neck,.16);
  bend(p.head,.21);
  reachFor(rig,p[side],target,side==='trigger'?-1:1);
  fingers.forEach((bone,i)=>bone.rotateZ(grip*(i%3===1?.54:.32)));
  rig.root.updateMatrixWorld(true);
  rig.poseCount++;
  stage.restorePose=()=>{
    rig.root.position.copy(start);
    rig.root.rotation.copy(facing);
    bones.forEach((b,i)=>b.quaternion.copy(poses[i]));
    rig.root.updateMatrixWorld(true);
    rig.poseCount++;
  };
}

// Reach in from the service side. Move above the gold pair on the way
// across and return the kneeling pose to gameplay after the insert.
export function drawLeads(stage) {
  const {pull:t,leads,running}=stage.isolation;
  const actor=stage.dialogue.npc;
  if(!running || !actor?.rig?.person)return;
  const across=ramp(t,.245,.425);
  const first=leads[0].localToWorld(vec(0,-.18,0));
  const second=leads[1].localToWorld(vec(0,-.18,0));
  const aim=first.lerp(second,across);
  const out=ramp(t,-.01,-.28)+ramp(t,.68,.83);
  const arc=4*across*(1-across);
  aim.x+=.039+out*.12+arc*.12;
  aim.y+=.027-out*.20+arc*.16;
  aim.z-=out*.32;
  const origin=vec(63.12,3.2,-41.46+across*.29);
  reach(stage,actor,aim,-1.20,origin.sub(actor.rig.root.position),'support',-.62,
    (1-Math.min(1,out))*(1-arc));
}

// Only the accepted back-pay offer moves Kestrel. This is a real sidestep,
// so the next gameplay frame and a saved shift agree about the open lane.
export function passage(game,key,dt) {
  if(key==='kestrel.word'&&!game.officer&&!game.cleared){
    const npc=game.dialogue.npc;
    if(npc&&game.state.story.kestrel==='truth') {
      const origin=npc.pos.clone();
      const target=origin.clone();
      target.x=9.67;
      target.z=-41.23;
      game.officer={npc,origin,target};
    }
  }
  const step=game.officer;
  if(!step)return;
  const {npc,origin,target}=step;
  if(npc.gone||npc.state==='dead'||npc.state==='unconscious'||game.state.story.kestrel!=='truth'){
    game.officer=null;
    return;
  }
  const {voice,spoken}=game.dialogue;
  const t=spoken?(voice.mine?0:voice.seconds()??(voice.busy?0:15)):game.clock;
  // If the player dismisses the answer early, finish the step in live play.
  const progress=key==='kestrel.word'?ramp(t,5.54,6.57):Math.min(1,(step.progress||0)+dt*1.6);
  if(progress===step.progress)return;
  step.progress=progress;
  npc.pos.lerpVectors(origin,target,progress);
  npc.mesh.position.copy(npc.pos);
  if(progress>=1){
    npc.homePos.copy(target);
    game.officer=null;
    game.cleared=true;
  }
}

// A view of the actual camera, two sweeps while the simulation is in dialogue.
// Its gameplay direction, power state and detection cone are never advanced.
export function sweep(stage) {
  const dev=stage.searchlight;
  if(!dev||dev.dead||dev.friendly||dev.disabledUntil>stage.items.security.t || !dev.cone.visible)return;
  const yaw=dev.head.rotation.y,opacity=dev.cone.material.opacity;
  dev.head.rotation.y=.9*Math.cos(stage.u*Math.PI*2);
  dev.cone.material.opacity=.36;
  const light=stage.world._pool[7];
  light.position.set(17-Math.sin(dev.head.rotation.y)*4.66,4.32,-47-Math.cos(dev.head.rotation.y)*4.66);
  light.intensity=10;
  light.distance=5;
  light.color.setHex(0xffdd9c);
  stage.restorePose=()=>{
    dev.head.rotation.y=yaw;
    dev.cone.material.opacity=opacity;
    dev.head.updateMatrixWorld(true);
  };
}
