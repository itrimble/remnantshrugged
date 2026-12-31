// All shots are views of the level the player is in. A single presentation
// can borrow the lens. Collision, aiming, the listener and save data continue
// to use the player's original camera. Choice rows stay live throughout.
import * as T from 'three';
import { yard } from './yard.js';
import { docket } from './docket.js';
import { Isolation } from './isolation.js';
import { passage, reach, sweep, drawLeads } from './blocking.js';
import { passenger } from './family.js';
import { stairwell } from './hall_sound.js';
import { ramp } from '../adjuster/reflex.js';
import { adjuster } from '../adjuster/actor.js';
import { ports, stateOf } from '../adjuster/ports.js';
import { approach } from '../people.js';

const TRACK = 3.91, WALK = 2.06;
const v = (x=0,y=0,z=0) => new T.Vector3(x,y,z);
const style = `
#landfall {position:fixed;inset:0;pointer-events:none;z-index:46;display:flex;align-items:center;justify-content:center;
  font:clamp(24px,3.2vw,66px)/1.1 var(--serif);letter-spacing:.17em; color:#f8efda;
  background:linear-gradient(#030507 0 6.75%,transparent 6.85% 93.15%,#030507 93.25%);}
#landfall[hidden]{display:none}
#landfall small {position:absolute;right:4vw;bottom:1.95vh;color:#dedcd5;letter-spacing:.06em;font:12px var(--mono)}
body.landfall :is(#work-order,#hud,#lock-prompt,#reticle,#toast,#focus-prompt){visibility:hidden}
`;

export class Opening {
  constructor({engine,world,state,dialogue,audio,storyWorld,dock,items,ui}) {
    Object.assign(this,{engine,world,state,dialogue,audio,storyWorld,items,ui});
    this.yard=yard(world,storyWorld,dock);
    this.docket=docket();
    this.isolation=new Isolation(world,storyWorld,audio);
    this.searchlight=items.security.devices.find(d=>d.id==='cam_causeway');
    this.reduced=items.arms.reduced;
    this.saveCamera=new T.PerspectiveCamera();
    this.focus=v();
    this.source=v();
    this.shot=null;
    this.keyPos=v(); this.keyColor=new T.Color();
    this.mask=document.createElement('div');
    this.mask.id='landfall';
    this.mask.hidden=true;
    this.mask.innerHTML='<span>OSMERE. 23:14.</span><small>Space · Skip</small>';
    const css=document.createElement('style');
    css.textContent=style;
    document.head.append(css);
    document.body.append(this.mask);
    this.engine.insert=this;
    engine.canvas.addEventListener('pointerdown',()=>this.endIntro());
  }

  prepare() {
    if(!this.ready) this.ready=adjuster(undefined,true).then(actor=>{
      this.actor=actor;
      this.walk=approach(actor.root);
      actor.root.visible=false;
      this.world.scene.add(actor.root);
      return actor;
    }).catch(()=>null);
    return this.ready;
  }

  start() {
    this.prepare();
    this.intro=0;
    this.source.copy(this.engine.position);
    this.heading=this.engine.yaw;
    this.mask.hidden=false;
    this.mask.firstElementChild.style.opacity=0;
    this.mask.style.backgroundColor='#030507';
    this.mask.style.opacity=1;
    this.mask.lastElementChild.textContent=this.ui.dev==='pad'?'Confirm · Skip':'Space · Skip';
    document.body.classList.add('landfall');
    this.audio.own('door.gate.latch',{gain:-4,rate:.59});
    this.audio.own('impact.water',{gain:-17,rate:.91,delay:.48});
    this.audio.own('impact.water',{gain:-21,rate:1.23,delay:1.05});
  }

  endIntro() {
    if(this.intro==null)return;
    this.intro=null;
    this.walk?.stop();
    this.shot=null;
    this.mask.hidden=true;
    document.body.classList.remove('landfall');
  }

  reset() {
    this.endIntro();
    this.docket.clear();
    this.isolation.reset(this.state);
    this.shot=this.turn=null;
    this.clock=0;
    this.lips=0;
    this.officer=null;
    this.cleared=this.state.story.kestrel==='truth';
    const sergeant=this.storyWorld._npc('npc_kestrel');
    if(sergeant) sergeant.homePos.set(this.cleared?9.67:10.5,3.2,this.cleared?-41.23:-41.5);
  }

  skip(key) {
    if(this.intro==null)return false;
    this.endIntro();
    return ['Space','Enter','confirm','interact'].includes(key);
  }

  update(dt,time) {
    const e=this.engine, a=this.dialogue.active;
    this.time=time;
    this.yard.update(this.state,time,a);
    this.shot=null;
    this.lips=(this.lips||0)+((a && this.dialogue.spoken ? this.dialogue.voice.mouth(true) : 0)-(this.lips||0))*(1-Math.exp(-32*dt));
    if(this.intro!=null) {
      const p=e.position;
      const moved=Math.hypot(p.x-this.source.x,p.z-this.source.z)>.035 ||
        Math.abs(e.yaw-this.heading)+Math.abs(e.pitch)>.08;
      if(!e.active||moved||this.ui.modal||this.ui.menu||e.paused) this.endIntro();
      else {
        const t=this.intro+=dt;
        this.mask.style.backgroundColor='rgba(3,5,7,'+ramp(t,2.19,1.1)+')';
        this.mask.firstElementChild.style.opacity=ramp(t,.19,.7)*ramp(t,2.43,1.45);
        this.mask.style.opacity=ramp(t,5.97,5.43);
        if(t<TRACK) this.take('ferry',t/TRACK);
        else if(t<TRACK+WALK && this.actor) {
          this.take('shoulder',(t-TRACK)/WALK);
          // The right heel lands at 0.32 seconds, the left 0.61 s later.
          for(const heel of [.32,.93,1.55]) {
            if(this.walk && !this.reduced.matches && t-dt<TRACK+heel && t>=TRACK+heel)
              this.audio.own('step.wood.walk',{gain:-4});
          }
        }
        else this.endIntro();
      }
    }
    const key=a&&e.active&&this.ui.modal==='dlg' ? a.id+'.'+a.nodeId : '';
    this.docket.update(dt,key,this.turn===key?this.clock:0,this);
    this.isolation.update(this,dt,key);
    passage(this,key,dt);
    if(!key) {this.turn=null;return;}
    if(this.turn!==key){
      this.turn=key;
      this.clock=0;
      if(key==='lineCamp.hello') stairwell(this.audio);
      if(key==='nadia.tape') this.audio.own('terminal.key',{gain:-6,rate:.8});
      if(a.id==='mara'||a.id==='nadia'||a.id==='kestrel'||a.id==='vance') this.prepare();
    }
    this.clock+=dt;
    this.dialogueShot(key);
  }

  dialogueShot(key) {
    const {voice,spoken}=this.dialogue;
    const t=spoken ? voice.seconds() : this.clock;
    if(this.yard.press) this.yard.press.position.y=key==='nadia.tape'?.06-.012*ramp(t??0,.04,.18):.06;
    if(t==null) return;
    if(voice.mine && spoken){
      if(this.actor && ['mara.why','nadia.after','vance.sat','vance.iso','kestrel.word'].includes(key)) this.take('varga',Math.min(1,t*.32));
      if(key==='lineCamp.told' || key==='lineCamp.empty') this.take('family',t*.37);
      return;
    }
    const cut=(name,from,until)=>{
      if(t>=from && t<until)this.take(name,(t-from)/(until-from));
    };
    switch(key){
      case 'mara.hello':
        cut('plank',1.3,4.1); cut('barrier',10.3,15.35); cut('signal',15.35,19.98);
        cut('ferry',22,26); cut('kit',33.1,38.9);break;
      case 'mara.stakes': cut('storm',.07,5.81);break;
      case 'mara.why': cut('broker',.06,4.76);break;
      case 'mara.hello2': case 'mara.accept_clean': cut('kit',.02,2.2);break;
      case 'nadia.hello': cut('torch',.1,2.52);cut('coat',5.42,7.06);cut('eyes',7.06,8.71);break;
      case 'nadia.renn': cut('recorder',2.84,7.06);break;
      case 'nadia.gives': case 'nadia.squeeze': cut('recorder',.47,4);break;
      case 'nadia.tape':
        cut('recorder',0,.98);
        if(this.actor)cut('varga',.98,6.57);
        cut('recorder',12.9,17.3);cut('ferry',24.8,30.3);break;
      case 'nadia.after': if(this.state.story.nadia==='friend')cut('locker',4.1,8.21);break;
      case 'kestrel.hello': cut('road',1.85,6.92);break;
      case 'kestrel.hands': cut('hands',.65,3.04);cut('wheel',6.2,12.4);cut('road',20.8,26);break;
      case 'kestrel.three': cut('wheel',.13,2.6);cut('motor',2.6,7.5);cut('road',15,21);break;
      case 'kestrel.word': cut('hands',.62,3.06);cut('aside',5.19,7.97);break;
      case 'vance.hello':cut('gallery',.04,1.27);break;
      case 'vance.live':case 'vance.duct':cut('gallery',1.09,4.3);cut('hover',4.3,7.4);break;
      case 'vance.sat':cut('eyes',.12,5.5);break;
      case 'vance.look':cut('drum',.63,2.96);break;
      case 'vance.confess':cut('leads',4.37,10.8);cut('drum',13.2,16.8);break;
      case 'vance.iso':cut('leads',.1,6.54);cut('water',6.54,9.04);cut('motor',9.04,13.05);cut('eyes',13.05,16.34);break;
      case 'lineCamp.hello':cut('choir',0,4.08);break;
      case 'lineCamp.told': case 'lineCamp.empty': case 'lineCamp.refused': case 'lineCamp.zero':
        cut('family',0,3.71);break;
    }
  }

  take(name,fraction) {
    this.shot=name;
    this.u=this.reduced.matches?.5:ramp(fraction,0,1);
  }

  frame() {
    const u=this.u, y=this.yard;
    const lens=(x,h,z,a,b,c,fov=39,k=0)=>{
      this.engine.camera.position.set(x,h,z);
      this.focus.set(a,b,c);
      this.fov=fov;
      this.lamp=k;
    };
    const at=(origin,eye,aim,fov,k)=>{
      const p=origin.localToWorld(v(...eye)), q=origin.localToWorld(v(...aim));
      lens(p.x,p.y,p.z,q.x,q.y,q.z,fov,k);
    };
    switch(this.shot){
      case 'ferry': lens(-2.1-u*1.9,1.43+.54*u,4.33-u*1.09,-13.5,4.63,-4.36,48,8.2);break;
      case 'plank':at(this.world.gangway.board,[.53,1.17,-1.56+u*.29],[0,0,.22],46,4.75);break;
      case 'barrier':lens(-4+u*2,5.8,-18-u,2,9.22,-33.4,42);break;
      case 'signal':lens(4.1,7,-28.86-u*.61,6.15,7.43,-33,38,4.8);break;
      case 'storm':lens(-7+u,6.5,6,-15,13.59,-20,52);break;
      case 'kit':at(y.kit,[-.16+.13*u,.93,.63],[0,.043,.04],43,2.1);break;
      case 'torch':{
        const aim=y.torch.getWorldPosition(v());
        const n=this.dialogue.npc;
        if(n)reach(this,n,aim,-1.78,v(-.35,-.05,-.05),'support',.22);
        at(this.world.ferry,[-.64+.23*u,2.31,9.21],[.29,2.48,7.72],48,.82);break;
      }
      case 'recorder':at(this.storyWorld.recorder,[.063,.37,.324-u*.069],[0,.051,-.03],42,.51);break;
      case 'locker':at(this.world.ferry,[1.08+.13*u,2.57,7.93+u*.17],[2.41,2.45,8.2],48,1.92);break;
      case 'road':lens(11.79+u*.74,5.36,-53.55,17,4.52,-49.88,59);sweep(this);break;
      case 'aside':lens(11.25,4.46,-38.62-u*.4,9.64,4.19,-41.67,45,4.32);break;
      case 'wheel':at(y.stand,[.66,1.33,3.36-u*.44],[0,1.04,.43],42,5.8);break;
      case 'motor':at(y.motor,[-.93,1.48,3.54-u*.44],[0,.94,.23],41,6.8);break;
      case 'gallery':lens(56.8+1.83*u,4.1,-48.4,61.63,3.43,-41.9,52);break;
      case 'hover':{
        const handle=this.storyWorld._breaker.lever.localToWorld(v(-.05,.39,.19+.08*Math.cos(Math.PI*2*u)));
        reach(this,this.dialogue.npc,handle,1.25,v(.07,0,.15),'support',-.27);
        lens(62.71+.09*u,4.19,-41.78,61.85,3.98,-41.2,51,1.4);
        break;
      }
      case 'water':lens(61.42+1.2*u,1.85,-46.8,65.04,2.15,-54.27,58);break;
      case 'leads':
        if(this.turn==='vance.iso')drawLeads(this);
        lens(63.59-u*.065,4.33,-40.52,62.79,4.004,-40.60,61,.85);
        break;
      case 'drum':lens(59.2+.26*u,4.24,-43.26,60.19,3.64,-41.91,47,1.92);break;
      case 'choir':lens(91.48+u*1.2,4.45,-50,102,5.16,-51,59);break;
      case 'family':{
        if(this.state.flags.campScattered||this.state.flags.campViolence)return false;
        if(this.child===undefined)this.child=passenger(this.storyWorld);
        this.child?.pose(this.time,u);
        lens(97.81+u*.1,4.11,-52.23,97.18,3.97,-53.37,37,1.77);
        break;
      }
      case 'hands': {
        const n=this.dialogue.npc, person=n?.rig?.person;
        if(!person)return false;
        const hand=person.support[2].getWorldPosition(v());
        hand.y+=.036;
        const eye=v(.09,-.14,.57-.08*u).applyAxisAngle(v(0,1,0),n.yaw).add(hand);
        lens(eye.x,eye.y,eye.z,hand.x,hand.y,hand.z,40,.32);
        break;
      }
      case 'broker':case 'eyes': {
        const n=this.dialogue.npc;
        const head=n?.rig?.headBone?.getWorldPosition(v());
        if(!head) return false;
        head.y+=.075;
        const q=this.engine.camera.position.clone().sub(head);
        q.y=.02;
        q.normalize().multiplyScalar((this.shot==='eyes'?.92:1.61)-u*.21);
        lens(head.x+q.x,head.y+.043,head.z+q.z,head.x,head.y-.041,head.z,34,this.shot==='eyes'?.43:1.74);
        break;
      }
      case 'varga':case 'coat':case 'shoulder': {
        const actor=this.actor;
        if(!actor)return false;
        const shoulder=this.shot==='shoulder', coat=this.shot==='coat';
        actor.root.visible=true;
        const pos=this.engine.position;
        actor.root.position.set(pos.x,pos.y,pos.z);
        actor.root.rotation.y=this.engine.yaw+Math.PI+(shoulder?0:.29-.19*u);
        if(shoulder) {
          if(!this.reduced.matches) this.walk?.advance(this.intro-TRACK,WALK);
          const p=actor.root.position;
          p.y=this.world.groundHeight(p.x,p.z)+.035;
        }
        actor.cuff.set(ports.map(id=>stateOf(this.state,id)), -1);
        const tape=this.turn==='nadia.tape';
        const tense=this.turn==='nadia.after'||this.turn==='vance.iso';
        const expression=tape?ramp(u,.13,.6):tense?.86:0;
        actor.breathe(this.time,this.lips,expression,tape?1-ramp(u,.12,.67):tense?.17:.04);
        const f=actor.joint('Head').getWorldPosition(v());
        const h=f.y+.072-pos.y;
        if(shoulder) {
          at(actor.root,[.61,.68+u*.66,-2.58+1.49*u],[.04,1.13+.36*u,.86],49,3.1);
        }
        else if(coat)at(actor.root,[-.08,1.41,.99],[0,1.32,0],39,1.22);
        else at(actor.root,[-.2,h+.035,1.09-.18*u],[0,h-.056,0],32,1.58);
        break;
      }
      default:return false;
    }
    return true;
  }

  render() {
    const {camera,post}=this.engine;
    const recorder=this.shot==='recorder'&&this.storyWorld.recorder;
    const carried=recorder && !recorder.visible;
    if(carried) recorder.visible=true;
    const previous=this.saveCamera;
    const light=this.world._pool[7];
    const oldFocus=post.focus, vm=post.vmPass.enabled;
    const power=light.intensity, reach=light.distance, falloff=light.decay;
    this.keyPos.copy(light.position);this.keyColor.copy(light.color);
    previous.copy(camera,false);
    try {
      if(!this.frame())return post.render();
      post.vmPass.enabled=false;
      camera.fov=this.fov;
      camera.lookAt(this.focus);
      camera.updateProjectionMatrix();
      if(this.intro==null){
        if(document.body.classList.contains('portrait'))camera.projectionMatrix.elements[8]=.46;
        else camera.projectionMatrix.elements[9]=-.39;
        camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
      }
      if(this.lamp){
        light.position.copy(camera.position).lerp(this.focus,.18);
        light.position.y+=.22; light.position.x-=.153;
        light.color.setHex(0xffdbad);light.distance=8;light.intensity=this.lamp;light.decay=1.55;
      }
      post.focus=this.shot==='shoulder'?this.actor.joint('Spine2').getWorldPosition(v()):
        ['ferry','gallery','water','road','choir','storm'].includes(this.shot)?null:this.focus;
      camera.updateMatrixWorld();
      post.render();
    } finally {
      if(carried) recorder.visible=false;
      if(this.restorePose){this.restorePose();this.restorePose=null;}
      if(this.actor)this.actor.root.visible=false;
      if(this.child)this.child.actor.visible=false;
      light.position.copy(this.keyPos);light.color.copy(this.keyColor);
      light.intensity=power;light.distance=reach;light.decay=falloff;
      post.vmPass.enabled=vm;
      post.focus=oldFocus;
      camera.copy(previous,false);
      camera.updateMatrixWorld();
    }
  }
}
