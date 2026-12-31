// Compare the open terrain queue and a smaller tile budget at UHD.
// Usage: node tools/terrain-bench.mjs test 'DAL1226&t=453' 12 1270
import {traceFlight} from './flight-trace.mjs'
const [label='ref',target='DAL1226&t=453',batch='12',budget='1270']=process.argv.slice(2)
const q=await traceFlight({folder:'terrain',label,target:target+'&weather=off&pause=1',
 size:'3840x2160',limit:Number(batch),budget:Number(budget)})
try{
 await q.expect(()=>airQA.active.progress===1)
 for(const n of [1,2,3,4]){
  await q.wait(5000)
  await q.record(n)
  if(n===1||n===4)await q.shot(n)
 }
 await q.save({batch,budget})
}finally{await q.browser.close()}
