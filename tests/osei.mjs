// Exercise a real Saltgate conversation with and without the recorded voice.
// Walk tests establish how to reach the checkpoint. Here the speaker and the
// camera stay put so a whole gesture and an interruption can be compared.
import assert from 'node:assert/strict'
import { chromium } from 'playwright'

const url = process.argv[2] || 'http://127.0.0.1:4471/'
const browser = await chromium.launch({ headless: true, channel: 'chrome',
  args: ['--use-angle=metal', '--autoplay-policy=no-user-gesture-required', '--mute-audio'] })
try {
  const p = await browser.newPage({ viewport: { width: 1280, height: 720 } })
  const faults = []
  p.on('pageerror', e => faults.push(e.message))
  p.on('response', r => {
    if (r.status() >= 400 && /models|voices/.test(r.url())) faults.push(r.url())
  })
  await p.addInitScript(() => { navigator.getGamepads = () => [] })
  await p.route('**/src/main.js', async r => {
    const response = await r.fetch()
    await r.fulfill({ response, body: await response.text() + '\nwindow.__t={engine,state,dialogue,ai};' })
  })
  await p.goto(new URL('design/Low-Water.html?autostart=1', url).href)
  await p.waitForFunction(() => window.__t && window.__rs?.state()?.position, null, { timeout: 90000 })
  await p.mouse.click(400, 300)
  await p.evaluate(async () => {
    const { state, ai, engine, dialogue } = window.__t
    await dialogue.voice.ready
    if (dialogue.ui.modal) dialogue._close(false)
    state.story.kestrel = 'bribed'
    __rs.teleport('gate')
    const n = ai.npcs.find(n => n.id === 'npc_osei')
    engine.position.set(n.pos.x + Math.sin(n.yaw) * 1.8, n.pos.y + 0.02, n.pos.z + Math.cos(n.yaw) * 1.8)
    engine.setPaused(true)
    const actor = n.rig.person
    const local = bone => n.rig.root.worldToLocal(bone.getWorldPosition(n.pos.clone()))
    const tip = actor.scene.getObjectByName('Bip01_L_Finger22')
    const knuckle = actor.scene.getObjectByName('Bip01_R_Finger2')
    const nose = actor.scene.getObjectByName('Bip01_MNose')
    window.take = () => ({
      at: n.cuffAt, node: dialogue.active?.nodeId, heard: dialogue.voice.playing,
      grip: n.rig.gun.worldToLocal(knuckle.getWorldPosition(n.pos.clone())).length(),
      turn: local(nose).x - local(actor.head).x,
      height: local(actor.support[2]).y, other: local(actor.trigger[2]).y,
      span: local(tip).distanceTo(local(actor.support[2])),
    })
  })
  for (const mode of ['voiced', 'silent', 'leave']) {
    await p.evaluate(mode => {
      const { dialogue } = __t
      if (dialogue.ui.modal) dialogue._close(false)
      __rs.graphics({ voices: mode === 'voiced' ? 0.8 : 0 })
      if (!__rs.talk('osei')) throw Error('Could not speak to Osei')
    }, mode)
    const sample = async sec => {
      const frame = await p.waitForFunction(sec => {
        const view = window.take()
        return view.at >= sec && view
      }, sec, { timeout: 15000 })
      return frame.jsonValue()
    }
    const start = await sample(0.75)
    assert.equal(start.node, 'wrist')
    assert.equal(!!start.heard, mode === 'voiced')
    const shut = await sample(3.02)
    assert.ok(shut.height > start.height + 0.23)
    assert.ok(Math.abs(shut.other - start.other) < 0.10)
    assert.ok(Math.max(start.grip, shut.grip) < 0.06, 'The other glove is gripping the prop')
    if (mode === 'voiced' && process.argv[3]) await p.screenshot({ path: process.argv[3] + 'wrist.jpg', quality: 93 })
    if (mode !== 'leave') {
      const open = await sample(3.76)
      assert.ok(open.span > shut.span + 0.012)
      const back = await sample(5.1)
      assert.ok(Math.abs(back.height - start.height) < 0.09)
      assert.ok(shut.turn > back.turn + 0.01, 'Osei looks at her glove and back to Varga')
    }
    await p.evaluate(() => __t.dialogue._close(false))
    await p.waitForFunction(y => {
      const view = window.take()
      return view.at === undefined && Math.abs(view.height - y) < 0.09
    }, start.height, { timeout: 5000 })
    console.log('PASS', mode, 'Osei raises her hand and returns to the fore-end')
  }
  await p.evaluate(() => {
    __t.state.story.kestrel = 'truth'
    __rs.talk('osei')
  })
  await p.waitForFunction(() => window.take().node === 'bars')
  assert.equal(await p.evaluate(() => window.take().at), undefined)
  console.log('PASS no med kit, no wrist gesture')
  assert.deepEqual(faults, [])
  console.log('PASS models, voices and scripts')
} finally {
  await browser.close()
}
