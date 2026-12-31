import * as T from 'three';
import { ITEMS } from '../level_data.js';
import { buildPickupMesh } from '../entity_meshes.js';
import { realProp } from '../real_props.js';
import { fittings } from '../adjuster/hardware.js';

function group(parent,x,y,z,yaw=0) {
  const g = new T.Group();
  g.position.set(x,y,z);
  g.rotation.y = yaw;
  parent.add(g);
  return g;
}

// Enamel stencils on the actual equipment. All text is in the world and
// remains legible when a player walks up to it without talking to anyone.
function enamel(parent,x,y,z,width,height,small,large,paint='#f1d59b',base='#18242a') {
  const c = document.createElement('canvas');
  c.width = 1024; c.height = Math.round(1024*height/width);
  const ctx = c.getContext('2d'), h = c.height;
  ctx.fillStyle = base;
  ctx.fillRect(0,0,1024,h);
  ctx.strokeStyle = ctx.fillStyle = paint;
  ctx.lineWidth=3; ctx.strokeRect(12,12,1000,h-24);
  ctx.textAlign='center'; ctx.textBaseline='middle';
  ctx.font='bold '+Math.floor(h*.194)+'px monospace';
  ctx.fillText(small,512,h*.273,904);
  ctx.font='bold '+Math.floor(h*.367)+'px sans-serif';
  ctx.fillText(large,512,h*.64,914);
  for(const sx of [31,993])for(const sy of [31,h-31]){
    ctx.beginPath();ctx.arc(sx,sy,5,0,Math.PI*2);ctx.fill();
  }
  // Salt pitting and the vertical tide stain.
  for(let i=0;i<1770;i++){
    ctx.fillStyle=i%5?'#06070749':'#e1ebee37';
    ctx.fillRect((i*7919)%1024,(i*i*719+i*7)%h, i%7, 1+i%3);
  }
  const film = ctx.createLinearGradient(0,0,0,h);
  film.addColorStop(0,'#ffefdb0f');film.addColorStop(.72,'#0c100c12');film.addColorStop(1,'#5127137a');
  ctx.fillStyle=film;ctx.fillRect(0,0,1024,h);
  const map=new T.CanvasTexture(c);
  map.colorSpace=T.SRGBColorSpace;map.anisotropy=4;
  const plate=new T.Mesh(new T.PlaneGeometry(width,height),new T.MeshStandardMaterial({
    map,emissiveMap:map,emissive:0xffecd3,emissiveIntensity:.41,roughness:.54,metalness:.18,
  }));
  parent.add(plate);
  plate.position.set(x,y,z);
  return plate;
}

export function landing(world) {
  const {scene}=world;
  // Long sleepers carry him from the mud to the bank before the ferry.
  const plank=new T.BoxGeometry(.375,.068,3.73);
  const timber=world._mat({map:world.tex.timber,color:0x927053,roughness:.81});
  for(let i=-1;i<=1;i++){
    const x=2+i*.387, z=16.98+i*.083;
    const board=world._mesh(plank,timber,x,world.groundHeight(x,z),z,{receive:true});
    board.rotation.x=(world.groundHeight(x,z-1.86)-world.groundHeight(x,z+1.86))/3.72;
  }
  const barrier=group(scene,2,0,-33.42);
  enamel(barrier,0,10.43,0,6.65,1.63,'SALTGATE  /  BARRIER OWNER','CALDER MUTUAL');
  const line=new T.MeshBasicMaterial({color:0xc29352});
  for(let i=-1;i<=5;i++){
    if(i===1||i===2)continue;
    world._mesh(new T.BoxGeometry(7.94,.093,.017),line, 2+8*i,8.8,-33.41);
  }
  enamel(barrier,0,8.17,0,3.22,.94,'OSMERE  /  09','HIGH WATER     +8.8 M');
  const lamp=group(barrier,4.15,7.66,.05);
  const panel=fittings();
  panel.box('metal',0x343f40,1.13,2.04,.32,0,0,0,.083);
  panel.box('rubber',0x0c1619,.98,1.9,.28,0,0,.074,.05);
  for(const y of [-.42,.42]){
    panel.dial('metal',0x896d45,.41,.17,0,y,.267);
    panel.dial('rubber',0x12151b,.37,.21,0,y,.303);
    panel.dial('enamel',y>0?0x542621:0x1a3634,.317,.105,0,y,.37);
    for(let i=-2;i<=2;i++)panel.box('metal',0x443f35,.57,.019,.036,0,y+i*.112,.45);
    panel.box('metal',0x596163,.95,.042,.51,0,y+.393,.4);
  }
  lamp.add(panel.finish());
  enamel(lamp,0,-1.24,.19,1.21,.4,'SLUICE   03','NO RETURN');
  // The gear stays on the pier if Varga declines the offer.
  const crate=realProp('wooden_crate_02') || new T.Mesh(new T.BoxGeometry(.89,.75,.83),world._mat({map:world.tex.timber}));
  const bounds = new T.Box3().setFromObject(crate);
  const top=world.groundHeight(-.86,10.14)+.82;
  const c=group(scene,-.86,top,10.14,-.23);
  crate.scale.set(.98/(bounds.max.x-bounds.min.x),.82/(bounds.max.y-bounds.min.y),.78/(bounds.max.z-bounds.min.z));
  crate.position.set(-(bounds.min.x+bounds.max.x)*.5,-bounds.max.y,-(bounds.min.z+bounds.max.z)*.5).multiply(crate.scale);
  c.add(crate);
  const collision=world._proxy(new T.BoxGeometry(.98,.82,.78),group(c,0,-.41,0));
  collision.visual=crate;
  const kit=group(c,0,.012,0);
  for(const [item,x,z,yaw,scale] of [['rivet_pistol',-.093,.02,1.12,1.15],['charge_cell',.268,-.048,-.27,.87]]){
    const model=buildPickupMesh({item,pos:[0,0,0]},ITEMS[item],v=>world._mat(v),world).group;
    model.rotation.y=yaw;model.scale.setScalar(scale);model.position.set(x,0,z);
    kit.add(model);
  }
  enamel(c,-.18,.013,.248,.44,.126,'CALDER MUTUAL   •   ISSUE','4471   /   I. VARGA').rotation.x=-Math.PI/2;
  return {kit,top,...works(world)};
}

function workshop(world,story) {
  const rec=story.recorder;
  if(!rec) return;
  // The red key goes down on the transport itself. The insert temporarily
  // reuses that same mesh once the recorder is in Varga's possession.
  const deck=fittings();
  deck.box('metal',0xa69572,.235,.015,.146,0,.04,0,.005);
  deck.box('rubber',0x192329,.152,.009,.088,-.03,.049,-.012,.004);
  for (const x of [-.067,.009]) {
    deck.add(new T.CylinderGeometry(.026,.026,.005,16),'metal',0x9d8972,x,.055,-.011);
    deck.add(new T.CylinderGeometry(.017,.017,.005,12),'enamel',0x18232b,x,.059,-.011);
  }
  for(let i=0;i<9;i++)deck.box('rubber',0x0d1519,.04,.004,.003,.079,.049,-.049+i*.012);
  for(let i=0;i<4;i++)deck.box('enamel',0x414944,.032,.015,.02,-.09+i*.038,.052,.053,.002);
  rec.add(deck.finish());
  const press=world._mesh(new T.BoxGeometry(.029,.017,.018),world._mat({color:0xb0341d,emissive:0x4c1608}),-.014,.06,.054,{parent:rec});
  const tag=group(rec,-.033,.052,-.102,.15);
  enamel(tag,0,0,0,.189,.055,'O S M E R E   0 4','T. RENN    /    03','#252520','#bdac80').rotation.x=-Math.PI/2;
  // A bent piece of hull and a hot torch just off Nadia's shoulder.
  const seam=group(world.ferry,.03,1.33,7.64,-.19);
  const iron=fittings();
  iron.box('metal',0x566364,.96,1.01,.055,0,.495,-.05,.008);
  for(const x of [-.433,.425])iron.box('metal',0x9c7147,.054,1.067,.073,x,.518,.014,.009);
  iron.box('metal',0x465656,.72,.12,.06,0,.772,0,.013);
  iron.box('metal',0xba6533,.32,.079,.077,.156,.98,.119,.032,.59);
  iron.box('metal',0xcf9965,.196,.037,.046,.014,.88,.104,.008,.84);
  seam.add(iron.finish());
  const fire=world._mesh(new T.SphereGeometry(.026,10,8), new T.MeshBasicMaterial({
    color:new T.Color(0x8be5ff).multiplyScalar(4)
  }),-.039,.833,.088,{parent:seam});
  const rays=new T.InstancedMesh(new T.BoxGeometry(.006,.051,.006),new T.MeshBasicMaterial({
    color:new T.Color(0xffb453).multiplyScalar(2.6),transparent:true,depthWrite:false
  }),31);
  rays.frustumCulled=false;
  rays.layers.set(2);
  seam.add(rays);
  const temp=new T.Object3D();
  function arc(t,hot) {
    rays.visible=fire.visible=hot;
    if(!hot)return;
    fire.scale.setScalar(.94+.24*Math.sin(28*t));
    for(let i=0;i<31;i++){
      const u=(t*1.6+i*.618)%1, x=Math.sin(i*5.45)*.41;
      temp.position.set(-.039+u*x,.833+u*(.46+.32*Math.cos(i))-1.05*u*u,.088+u*.22);
      temp.rotation.z=-Math.atan2(x,.46+.32*Math.cos(i)-2.1*u);
      temp.scale.setScalar(1-u*.8);
      temp.updateMatrix();
      rays.setMatrixAt(i,temp.matrix);
    }
    rays.instanceMatrix.needsUpdate=true;
  }
  return {press,arc,torch:group(seam,.247,1.05,.118)};
}

function works(world) {
  const stand=group(world.scene,9.39,3.2,-43.38,Math.PI/2);
  world._proxy(new T.BoxGeometry(1.13,1.58,1.06),group(stand,0,.80,.31));
  const base=fittings();
  base.box('metal',0x374548,.87,1.51,.4,0,.72,0,.05);
  base.box('metal',0xaf9156,.93,.1,.46,0,1.44,0,.015);
  base.box('rubber',0x141e20,.8,.34,.042,0,1.188,.22,.023);
  base.dial('metal',0x81847f,.27,.4,0,.764,.29);
  base.dial('metal',0x47575c,.208,.44,0,.764,.29);
  stand.add(base.finish());
  const spindle=group(stand,0,.764,.554);
  const wheel=fittings();
  wheel.add(new T.TorusGeometry(.53,.049,8,40),'metal',0xaa4e29,0,0,0);
  wheel.dial('metal',0xb38d52,.135,.13,0,0,0,8);
  wheel.dial('enamel',0x333a3c,.066,.171,0,0,0,6);
  for(let i=0;i<3;i++)wheel.box('metal',0x93604a,1.03,.042,.056,0,0,0,.008,i*Math.PI/3);
  wheel.dial('metal',0x9f8655,.034,.309,.53,0,.111);
  wheel.dial('rubber',0x342d27,.042,.175,.53,0,.205);
  spindle.add(wheel.finish());
  enamel(stand,0,1.67,.17,1.18,.348,'SALTGATE    /    MANUAL','01      02      04');
  const motor=group(world.scene,9.82,3.2,-45.51,Math.PI/2);
  world._proxy(new T.BoxGeometry(1.64,1.55,1.57),group(motor,0,.783,.02));
  const parts=fittings();
  parts.box('metal',0x384448,1.62,.22,1.22,0,.11,0,.067);
  parts.dial('metal',0x516565,.642,1.28,0,.84,0,36);
  for(let i=0;i<10;i++)parts.dial('metal',0x344647,.7,.054,0,.84,-.58+.11*i,32);
  parts.dial('metal',0xab8d61,.618,.098,0,.84,.645,32);
  parts.dial('rubber',0x101a23,.53,.032,0,.84,.708);
  parts.dial('metal',0x816338,.15,.083,0,.84,.72,12);
  motor.add(parts.finish());
  const fan=fittings();
  for(let i=0;i<4;i++)fan.box('metal',0x879899,1.035,.082,.036,0,0,0,.008,i*Math.PI/4);
  const rotor=group(motor,0,.84,.735);
  rotor.add(fan.finish());
  const screen=fittings();
  for(let i=-5;i<=5;i++)screen.box('metal',0x544b40,.032,Math.sqrt(1.13-i*i*.04),.024,i*.1,.84,.78);
  motor.add(screen.finish());
  enamel(motor,0,1.71,.42,1.21,.315,'SUPPLY    /    B–2','03    MOTOR');
  const green=world._mesh(new T.BoxGeometry(.28,.062,.05),new T.MeshBasicMaterial({color:0x6de5c8}),0,.19,.659,{parent:motor});
  const plate=group(world.scene,62.86,3.655,-40.58,Math.PI/2);
  enamel(plate,0,.246,0,.646,.121,'GALLERY       MOTOR       GALLERY','L 1           G 3           L 2');
  enamel(plate,0,-.012,0,.62,.231,'UNAUTHORISED ISOLATION','LICENCE REVOKED','#251914','#ebb374');
  return {rotor,green,stand,motor};
}

export function yard(world,story,flat) {
  const shop=workshop(world,story);
  return {
    ...flat, ...shop,
    update(state,time,active) {
      flat.kit.visible=state.story.kit!=='taken';
      const live=state.story.b2!=='cut';
      flat.green.visible=live;
      if(live) flat.rotor.rotation.z=time*3.7;
      shop?.arc(time,state.area==='mudflat' && !state.story.nadia &&
        (active?.id!=='nadia'||active.nodeId==='hello'));
    },
  };
}
