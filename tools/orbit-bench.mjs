import {traceFlight} from './flight-trace.mjs'
const [label='orbit',target='DAL2702&t=170',batch='12']=process.argv.slice(2)
const q=await traceFlight({folder:'orbit',label,target:target+'&pause=1',limit:Number(batch)})
try{
 await q.settle()
 await q.record('entry')
 await q.reset('tail')
 await q.page.evaluate(()=>airQA.world.pose('tail'))
 for(const [i,ms] of [900,1300,2200,3100].entries()){
  await q.wait(ms)
  await q.shot(i)
  await q.record(i)
 }
 await q.save({batch})
}finally{await q.browser.close()}
