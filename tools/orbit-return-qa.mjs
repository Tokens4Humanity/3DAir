// Two complete orbits with real held-mouse drags. Count resident versions
// and HTTP transfers independently, including the early return frame.
import assert from 'node:assert/strict'
import {places,traceFlight} from './flight-trace.mjs'

const [label='orbit',city='ewr',ceiling='auto']=process.argv.slice(2)
assert.ok(places[city])
const q=await traceFlight({folder:'spin',label,target:places[city]+'&sun=day&elevation=8&pause=1&tiles=1',
 budget:ceiling,radius:Number(process.env.RADIUS||1)})
try{
 const {page,wait,record,shot,reset}=q
 await q.settle()
 await wait(900)
 await page.evaluate(()=>{flightTrace.mark();airQA.world.activity.turn()})
 const initial=await record(0)
 await shot(0)
 for(let n=1;n<=8;n++){
  await reset('orbit'+n)
  await page.mouse.move(594,419)
  await page.mouse.down()
  await page.mouse.move(875.25,419,{steps:10})
  await page.mouse.up()
  await wait(520)
  if(n%4===0)await shot(n+'-early')
  await wait(n<=4?4250:1800)
  const frame=await record(n)
  assert.ok(Math.abs((frame.angle-initial.angle)-90*n)<1.5)
  assert.ok(frame.main>0)
  assert.equal(frame.reused,frame.inspector.reused)
  assert.equal(frame.again,frame.inspector.again)
  await shot(n)
 }
 await q.save({city,ceiling})
}finally{await q.browser.close()}
