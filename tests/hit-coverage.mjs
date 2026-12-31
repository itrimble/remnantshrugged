import {createRequire} from "node:module"
const {chromium}=createRequire("/Users/ian/projects/remnant-shrugged/package.json")("playwright")
const b=await chromium.launch({headless:true,channel:"chrome",args:["--use-angle=metal"]});const p=await b.newPage({viewport:{width:1280,height:720}}); await p.addInitScript(() => { navigator.getGamepads = () => []; });
await p.route("**/src/main.js",async r=>{const q=await r.fetch();await r.fulfill({response:q,body:(await q.text())+"\nwindow.__t={engine,ai,items,state,fx};"})})
try{await p.goto((process.argv[2]||"http://127.0.0.1:8474/")+"?autostart=1");await p.waitForFunction(()=>window.__t&&window.__rs?.state()?.position);await p.waitForTimeout(1500)
const r=await p.evaluate(async()=>{const THREE=await import("three");const {ai}=window.__t,out=[];const rc=new THREE.Raycaster();rc.layers.enableAll()
for(const n of ai.npcs){if(n.gone)continue;n.mesh.updateMatrixWorld(true);const saved=ai.npcs;let vis=0,hit=0,ghost=0;const miss={legs:0,body:0,head:0};const yaw=n.yaw
for(const a of [0,Math.PI/2,Math.PI*.75]){const d=new THREE.Vector3(-Math.sin(yaw+a),0,-Math.cos(yaw+a)),s=new THREE.Vector3(d.z,0,-d.x)
for(let y=.03;y<2;y+=.05)for(let x=-.6;x<=.6;x+=.05){const o=new THREE.Vector3(n.pos.x,n.pos.y+y,n.pos.z).addScaledVector(d,-5).addScaledVector(s,x);rc.set(o,d);rc.far=10
const m=rc.intersectObject(n.mesh,true).filter(h=>h.object.visible&&h.object.isMesh&&h.object.material.visible!==false&&!(h.object.material.transparent&&h.object.material.opacity<.5)).length>0
ai.npcs=[n];const h=ai.hitCheck(rc.ray,10);ai.npcs=saved
if(m){vis++;if(h)hit++;else miss[y<.6?"legs":y<1.45?"body":"head"]++}else if(h)ghost++}}
out.push({id:n.id,kneel:!!n.kneel,pct:Math.round(100*hit/vis),miss,ghost,vis})}return out})
for(const x of r)console.log(JSON.stringify(x))}finally{await b.close()}
