// Check the actual pump mesh at the two landings where the west watch
// caught Varga during the terminal run. The guard still sees over cover.
import assert from 'node:assert/strict'
import { chromium } from 'playwright'

const browser=await chromium.launch({channel:'chrome',args:['--use-angle=metal','--mute-audio']})
try{
  const page=await browser.newPage()
  const errors=[]
  page.on('pageerror',e=>errors.push(e.message))
  await page.route('**/src/main.js',async r=>{
    const response=await r.fetch()
    await r.fulfill({response,body:(await response.text())+'\nwindow.__watch={engine,ai,state,entities};'})
  })
  await page.goto(new URL('design/Low-Water.html?autostart=1',process.argv[2]||'http://127.0.0.1:4471/').href)
  await page.waitForFunction(()=>window.__watch?.engine.octree&&window.__rs?.state()?.position,null,{timeout:150000})
  const report=await page.evaluate(()=>{
    const {engine,ai,entities}=window.__watch
    const guard=ai.npcs.find(n=>n.id==='g_west')
    const chit=entities.items.find(i=>i.def.id==='pk_chit_pump2').def.pos
    const lane=[[39.3,-44.8],[39.4,-45],[39.8,-45.5],[40.5,-46],[41,-46.5],[chit[0],chit[2]]]
    const results=lane.map(([x,z])=>{
      engine.teleport({x,y:3.205,z},0)
      const player=engine.position
      const seen=[]
      for(const crouch of [true,false]){
        engine.setInput({crouch})
        for(let t=0;t<30;t++)engine._stepPhysics(1/60)
        guard.yaw=0
        const points=[]
        for(let i=0;i<=36;i++){
          guard.pos.z=-49-i/4
          if(ai._perceive(guard,engine,player)!==null)points.push(guard.pos.z)
        }
        seen.push(points)
      }
      return {x,z,drift:Math.hypot(player.x-x,player.y-3.2,player.z-z),low:seen[0],high:seen[1]}
    })
    engine.setInput(null)
    return results
  })
  assert.deepEqual(errors,[])
  for(const r of report){
    assert(r.drift<0.05,'Blocked pickup lane')
    assert.equal(r.low.length,0,'Crouched player in sight at '+r.x+' / '+r.z)
    assert(r.high.length>0,'West watch lost sight of a standing player')
    console.log('PASS',r.x,r.z,'of 37 patrol positions, visible crouched',r.low.length,'upright',r.high.length)
  }
}finally{await browser.close()}
