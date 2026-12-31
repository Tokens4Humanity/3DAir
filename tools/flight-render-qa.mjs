// Compare the same replay and viewport in a fresh local browser.
import assert from 'node:assert/strict'
import {places,traceFlight} from './flight-trace.mjs'

const cameras={newark:places.ewr+'&elevation=8',city:places.ny+'&elevation=8',mountain:places.rockies+'&elevation=19&bearing=-48'}
const verify=process.argv.includes('--verify')
const [place='newark',run='check']=process.argv.slice(2).filter(s=>s!=='--verify')
assert.ok(Object.hasOwn(cameras,place))
const q=await traceFlight({folder:'render',label:place+'-'+run,size:'1536x864',
 target:cameras[place]+'&sun=day&weather=off&pause=1&tiles=1'})
try{
 const {page,reset,wait,record,shot,settle}=q
 await settle()
 await wait(1400)
 const entry=await record('entry')
 assert.equal(entry.mode,'terrain')
 assert.equal(entry.radius,1)
 for(const size of [entry.ground,entry.aircraft])assert.deepEqual(size,[3840,2160])
 assert.equal(entry.contexts,1)
 assert.ok(entry.shared)
 assert.ok(entry.covered&&entry.main&&entry.globe)
 if(verify)await q.expect(()=>airQA.world.scene.requestRenderMode)
 const before=await shot('entry')
 await reset('idle')
 await wait(4000)
 const idle=await record('idle')
 const after=await shot('idle')
 if(verify){
  assert.equal(idle.passes+idle.air+idle.overhead,0,'A settled paused scene was redrawn')
  if(before&&after)assert.ok(before.equals(after),'The paused screenshot changed')
 }
 await page.evaluate(()=>flightTrace.mark())
 for(const phase of ['turn','return']){
  await reset(phase)
  await page.click('#tileTest')
  await settle()
  await wait(1200)
  const p=await record(phase)
  await shot(phase)
  if(verify){
   assert.ok(p.passes&&p.air&&p.main&&p.globe&&p.covered,'Both views need coverage when turning')
   assert.equal(p.inspector.reused,p.reused)
   assert.equal(p.inspector.again,p.again)
  }
 }
 assert.ok(Math.abs((q.phases.turn.angle-entry.angle)-180)<.1)
 assert.ok(Math.abs(q.phases.return.angle-entry.angle)<.1)
 await reset('moving')
 await page.locator('#pause').click()
 await wait(8000)
 const playback=await record('moving')
 await shot('moving')
 assert.ok(playback.passes>30&&playback.air>30)
 await q.save({place,run})
}finally{await q.browser.close()}
