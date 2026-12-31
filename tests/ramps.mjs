// Start each pass just outside a ramp. Move the player using the game's
// fixed physics steps, with no jump or correction onto the landing.
// The low tunnels are crouch-only. Test all three speeds on the decks.
import assert from 'node:assert/strict'
import { chromium } from 'playwright'

const browser=await chromium.launch({ channel:'chrome', args:['--use-angle=metal','--mute-audio'] })
try{
  const page=await browser.newPage()
  const errors=[]
  page.on('pageerror',e=>errors.push(e.message))
  await page.route('**/src/main.js',async route=>{
    const response=await route.fetch()
    await route.fulfill({response,body:(await response.text())+'\nwindow.__ramp=engine;'})
  })
  await page.goto(new URL('design/Low-Water.html?autostart=1',process.argv[2]||'http://127.0.0.1:4471/').href)
  await page.waitForFunction(()=>window.__ramp?.octree&&window.__rs?.state()?.position,null,{timeout:150000})
  const outcomes=await page.evaluate(()=>{
    const engine=window.__ramp
    const rows=[]
    const ramps=[
      ['checkpoint',22,3.2,-52.5,22,6.7,-44.5],
      ['guardhouse',7.2,3.2,-39.3,-1,6.7,-39.3],
      ['tunnel',34,1,-59.3,30,3.2,-59.3],
      ['pump',75,3.2,-41.5,83,6.7,-43],
      ['sluice',88,1,-56.25,94,3.2,-56.25],
      ['west trench',132,1.4,-60,128,3.2,-60],
      ['camp',113,3.2,-40,122,6.7,-40],
      ['east trench',134.4,1.4,-60,138,3.2,-60],
      ['balcony',143,3.2,-37,137,6.7,-40.5],
    ]
    for(const [name,x0,y0,z0,x1,y1,z1] of ramps){
      const distance=Math.hypot(x1-x0,z1-z0)
      const dx=(x1-x0)/distance,dz=(z1-z0)/distance
      for(const lane of name==='checkpoint'?[-0.5,-0.25,0,0.25,0.5]:[-0.32,0,0.32]){
        for(const mode of y0<2?['crouch']:['crouch','walk','run']){
          for(const uphill of [true,false]){
            const start=uphill?-0.45:distance+0.5
            const yaw=Math.atan2(-dx,-dz)+(uphill?0:Math.PI)
            engine.teleport({x:x0+start*dx+lane*dz,y:(uphill?y0:y1)+0.015,z:z0+start*dz-lane*dx},yaw)
            engine.setInput({moveZ:1,crouch:mode==='crouch',run:mode==='run'})
            const p=engine.position
            const along=()=>(p.x-x0)*dx+(p.z-z0)*dz
            let frames=0
            while(frames<900&&(uphill?along()<distance+0.4:along()>-0.4)){
              engine._stepPhysics(1/60)
              frames++
            }
            engine.setInput({crouch:mode==='crouch'})
            for(let i=0;i<30;i++)engine._stepPhysics(1/60)
            const offset=(p.x-x0)*dz-(p.z-z0)*dx
            const ok=frames<900&&Math.abs(p.y-(uphill?y1:y0))<0.04&&Math.abs(offset)<0.62
            rows.push({name,lane,mode,uphill,ok,frames,at:p.toArray().map(n=>n.toFixed(3))})
          }
        }
      }
    }
    engine.setInput(null)
    return rows
  })
  for(const row of outcomes)console.log(row.ok?'PASS':'FAIL',row.name,row.uphill?'up':'down',row.mode,row.lane,row.frames,row.at.join(','))
  assert.deepEqual(errors,[])
  assert(outcomes.every(r=>r.ok))
}finally{
  await browser.close()
}
