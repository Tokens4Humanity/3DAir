// A → B → A. Use the same camera, globe state, movement and hold intervals
// in both runs. Record early detail separately from the end of each leg.
import assert from 'node:assert/strict'
import {places,traceFlight} from './flight-trace.mjs'

const [label='demo',city='ny',globe='on',motion='paused',budget='auto',size='1512x875',start='12',hold='6',end='5']=process.argv.slice(2)
assert.ok(places[city]&&['on','off'].includes(globe)&&['moving','paused'].includes(motion))
const paused=motion==='paused'
const q=await traceFlight({folder:'roundtrip',label,size,globe:globe==='on',budget,radius:Number(process.env.RADIUS||1),
 target:places[city]+'&sun=day&elevation=8&tiles=1'+(paused?'&pause=1':'')})
try{
 const {page,expect,wait,shot,record,reset}=q
 await expect(ms=>performance.now()-airQA.active.flying>=ms,Number(start)*1000)
 await expect(()=>airQA.active.progress===1&&airQA.world.activity.main.size>0)
 await page.evaluate(()=>flightTrace.mark())
 const initial=await record('A')
 assert.equal(initial.globe>0,globe==='on')
 await shot('A')
 for(const [name,time] of [['B',hold],['return',end]]){
  await reset(name)
  await page.click('#tileTest')
  await wait(580)
  await shot(name+'-early')
  await expect(t=>flightTrace.elapsed()>=t,Number(time)*1000)
  const phase=await record(name)
  await shot(name)
  if(paused){
   assert.equal(phase.reused,phase.inspector.reused)
   assert.equal(phase.again,phase.inspector.again)
  }
 }
 await q.save({city,motion,budget,start,hold,end})
 assert.ok(initial.main&&q.phases.return.main)
 assert.ok(Math.abs(initial.angle-q.phases.return.angle)<.5)
}finally{await q.browser.close()}
