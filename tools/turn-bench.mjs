// Keep early views and later refinements separate for each turn.
import {traceFlight} from './flight-trace.mjs'
const [label='orbit',target='BAW6RB&t=373&sun=day',size='1512x875',variant='']=process.argv.slice(2)
const q=await traceFlight({folder:'follow-perf',label,target,size,globe:!variant.includes('noglobe')})
try{
 const {page,expect,shot,record}=q
 await expect(()=>performance.now()-airQA.active.flying>7000)
 await record('entry')
 if(!variant.includes('noshot'))await shot('initial')
 for(const [phase,angle] of [['right',94],['back',-52],['left',-167]]){
  await q.reset(phase)
  await page.evaluate(a=>airQA.world.target.a=a,angle)
  for(const [ms,key] of [[435,phase],[1500,phase+'-later'],[3200,null]]){
   await expect(t=>flightTrace.elapsed()>=t,ms)
   if(key&&!variant.includes('noshot'))await shot(key)
  }
  await record(phase)
 }
 await q.save({variant})
}finally{await q.browser.close()}
