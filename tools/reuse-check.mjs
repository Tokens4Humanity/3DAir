// Keep object identities in the page. Compare original flight tiles,
// globe-only contributions, returned generations and new arrivals.
import assert from 'node:assert/strict'
import {places,traceFlight} from './flight-trace.mjs'
const [label='start',city='ny',state='on',wait='10',pause='moving',target='128',size='1512x875']=process.argv.slice(2)
assert.ok(places[city])
const q=await traceFlight({folder:'reuse',label,size,globe:state!=='off',
 target:places[city]+'&tiles=1&sun=day&elevation=8'+(pause==='paused'?'&pause=1':'')})
try{
 const {page,expect,record,shot}=q
 await expect(ms=>performance.now()-airQA.active.flying>=ms,Number(wait)*1000)
 await page.evaluate(()=>flightTrace.mark())
 const first=await record('before')
 assert.equal(first.globe>0,state!=='off')
 await shot('before')
 await q.reset('turn')
 await page.evaluate(angle=>{airQA.world.target.a=angle},Number(target))
 for(const [ms,name] of [[335,'first'],[1230,'refine'],[3850,'after']]){
  await expect(t=>flightTrace.elapsed()>=t,ms)
  await shot(name)
  await record(name)
 }
 await q.save({city,wait,pause,target})
 assert.ok(q.phases.after.main>0)
}finally{await q.browser.close()}
