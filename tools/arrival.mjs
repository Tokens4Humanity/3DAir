// Capture the descent from a fixed recording with the actual terrain queue.
import {traceFlight} from './flight-trace.mjs'
const [label='flyin',target='DAL1226&t=560']=process.argv.slice(2)
const q=await traceFlight({folder:'arrival',label,target,size:'1512x880'})
try{
 for(let i=0;i<14;i++){
  await q.wait(112)
  await q.shot(i)
 }
 await q.record('arrival')
 await q.save()
}finally{await q.browser.close()}
