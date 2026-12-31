import {createRequire} from "node:module"
const {chromium}=createRequire("/Users/ian/projects/remnant-shrugged/package.json")("playwright")
const O="/private/tmp/claude-501/s/478041683964/scratchpad/checkin/",URL=process.argv[2]||"http://127.0.0.1:8474/"
const b=await chromium.launch({headless:true,channel:"chrome",args:["--use-angle=metal","--ignore-gpu-blocklist"]});const errs=[]
async function run(name,area,id,h,far){const p=await b.newPage({viewport:{width:1280,height:720}}); await p.addInitScript(() => { navigator.getGamepads = () => []; });p.on("pageerror",e=>errs.push(e.message))
// expose the live objects to the test only, through the served copy
await p.route("**/src/main.js",async r=>{const q=await r.fetch();await r.fulfill({response:q,body:(await q.text())+"\nwindow.__t={engine,ai,items,state,fx};"})})
await p.goto(URL+"?autostart=1");await p.waitForFunction(()=>window.__t&&window.__rs?.state()?.position);await p.waitForTimeout(1200)
await p.evaluate(()=>window.__rs.talk("mara"));await p.waitForTimeout(400)
for(let i=0;i<8;i++){const o=await p.evaluate(()=>[...document.querySelectorAll(".dlg-choice")].map(x=>x.textContent));if(!o.length)break;const k=o.findIndex(t=>/Give me the kit/.test(t));await p.evaluate(i=>window.__rs.choose(i),k<0?0:k);await p.waitForTimeout(250)}
if(area!=="mudflat"){await p.evaluate(a=>window.__rs.teleport(a),area);await p.waitForTimeout(400)}
await p.evaluate(()=>{for(let i=0;i<30&&document.querySelector("#dlg-modal.on");i++)window.__rs.choose(0)})
await p.evaluate(([id,far])=>{const t=window.__t,n=t.ai.npcs.find(x=>x.id===id);t.state.health=100;const y=n.yaw;t.engine.position.set(n.pos.x+Math.sin(y)*far,n.pos.y+.05,n.pos.z+Math.cos(y)*far)},[id,far]);await p.waitForTimeout(250)
if(!await p.evaluate(()=>!!document.pointerLockElement)){await p.mouse.click(640,360);await p.waitForTimeout(400)}
const aim=()=>p.evaluate(([id,h])=>{const t=window.__t,e=t.engine,n=t.ai.npcs.find(x=>x.id===id),c=e.camera.position,m=n.rig.person&&h<.5?n.rig.root.getObjectByName(h<.2?'Bip01_L_Foot':'Bip01_L_Calf').matrixWorld.elements:h<.5?n.rig.kneeL.matrixWorld.elements:null,X=m?m[12]:n.pos.x,Y=m?m[13]-(h<.2?.02:.08):n.pos.y+h,Z=m?m[14]:n.pos.z,dx=X-c.x,dz=Z-c.z;e.yaw=Math.atan2(-dx,-dz);e.pitch=Math.atan2(Y-c.y,Math.hypot(dx,dz))},[id,h])
const get=()=>p.evaluate(id=>{const t=window.__t,n=t.ai.npcs.find(x=>x.id===id);return{hp:n.hp,st:n.state,mag:t.items.activeTool(t.state)?.ammo?.mag,modal:document.querySelector(".modal.on")?.id||"",lock:!!document.pointerLockElement,toast:document.querySelector("#toast")?.textContent.slice(-70)}},id)
console.log(name,"before",JSON.stringify(await get()))
for(let n=0;n<3;n++){await aim();await p.waitForTimeout(60);await aim();if(n===0)await p.screenshot({path:O+`s-${name}-pre.png`});await aim();await p.mouse.down();await p.waitForTimeout(50);const mk=await p.evaluate(()=>document.querySelector("#hitmarker").className);await p.mouse.up();if(n===0)await p.screenshot({path:O+`s-${name}-hit.png`});await p.waitForTimeout(330);console.log("  shot",n+1,"marker:",mk||"none",JSON.stringify(await get()))}
await p.waitForTimeout(500);await p.screenshot({path:O+`s-${name}-end.png`});await p.close()}
try{for(const a of [["mara-foot","mudflat","npc_mara",.1,3],["guard-far","causeway","g_north",.3,12],["mara-chest","mudflat","npc_mara",1.2,3],["mara-belly","mudflat","npc_mara",.9,3],["mara-leg","mudflat","npc_mara",.35,3],["mara-face","mudflat","npc_mara",1.62,3],["guard","causeway","g_road",1.2,4],["kestrel","causeway","npc_kestrel",1.2,3],["pilgrim","camp","p_watch1",1.2,4]])await run(...a)}finally{await b.close()}console.log("errors",JSON.stringify([...new Set(errs)]))
