import * as T from 'three';
import { ramp } from '../adjuster/reflex.js';

// Viewed from the back, left and right supply the gallery. The amber
// connector stays seated when only those two cables are lifted.
export function connector(world,lead) {
  const {blue}=lead.userData;
  const radius=blue?.049:.074;
  const band=world._mat({color:0x977659,metalness:.7,roughness:.42});
  const braid=world._mat({color:0x25292b,metalness:.2,roughness:.65});
  const seal=world._mat({color:blue?0x427ea7:0xd0983a,roughness:.63});
  const disc=(r,height,y,m)=>{
    const g=new T.CylinderGeometry(r,r,height,24);
    world._mesh(g,m,0,y,0,{parent:lead});
  };
  disc(radius*1.11,.068,-.148,band);
  disc(radius*1.04,.034,-.173,braid);
  disc(radius*.82,.025,-.203,seal);
  disc(radius*.6,.01,-.216,braid);
  disc(radius*.36,.012,-.218,band);
  for(let i=0;i<3;i++)disc(radius*1.03,.011,-.055-.021*i,braid);
  // Sockets remain fixed to the junction block.
  const socket=world._mesh(new T.CylinderGeometry(radius*1.22,radius*1.22,.047,16),braid,
    62.765,4.12,lead.position.z);
  socket.rotation.z=Math.PI/2;
  lead.userData.side=Math.sign(lead.position.z+40.6);
}

export function lift(lead,k) {
  if(!lead.userData.blue)return;
  lead.position.x=62.62+.113*k;
  lead.position.y=4.12+.134*k;
  lead.rotation.z=Math.PI/2-.58*k;
  lead.rotation.y=-.286*lead.userData.side*k;
  lead.material.color.setHex(k>.6?0x162b35:0x2a6e8f);
  lead.material.emissiveIntensity=.9-.84*k;
}

// The decision changes collision and shock damage immediately. This short
// residual charge is visual only. Skipping, loading or leaving snaps to rest.
export class Isolation {
  constructor(world,story,audio) {
    this.world=world;
    this.audio=audio;
    this.leads=story._leads;
  }
  reset(state) {
    this.running=false;
    this.before=state.story.b2;
    this.world.setPumpPower(!!state.flags.pumpPowerOff);
    for(const lead of this.leads)lift(lead,this.before==='iso'?1:0);
  }
  update(game,dt,key) {
    const {dialogue,state}=game;
    const b2=state.story.b2;
    if(this.before!==b2) {
      this.before=b2;
      this.running=b2==='iso' && state.area==='pump';
      this.vance=key==='vance.iso';
      this.time=0;
      this.marks=0;
    }
    if(!this.running)return;
    if((this.vance&&key!=='vance.iso')||state.area!=='pump')return this.reset(state);
    this.time+=dt;
    let t=this.time;
    if(this.vance) {
      const {spoken,voice}=dialogue;
      const elapsed=spoken?(voice.mine?0:voice.seconds()??(voice.busy?0:16)):this.time;
      // Let him finish identifying the motor pair before moving either
      // gallery lead. The manual Wiring route uses the shorter, live timing.
      t=(elapsed-4.16)*.32;
    }
    this.pull=t;
    for(const lead of this.leads) {
      const delay=lead.userData.side<0?0:.43;
      lift(lead,ramp(t,delay,delay+.245));
    }
    if(t>.16&&this.marks===0){
      this.marks++;
      this.audio.own('door.manual.latch',{gain:-10,rate:1.26});
    }
    if(t>.58&&this.marks===1){
      this.marks++;
      this.audio.own('door.power.latch',{gain:-10,rate:.94});
    }
    const energy=ramp(t,1.40,.67);
    this.world.pumpWater.material.emissiveIntensity=.05+.35*energy;
    this.world._pumpChannelLight.intensity=2.5+11.5*energy;
    if(t>=1.40)this.reset(state);
  }
}
