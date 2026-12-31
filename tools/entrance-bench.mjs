import {traceFlight} from './flight-trace.mjs'
const [label='entry',target='DAL2702&t=170&pause=1&sun=day',motion='on',size='1540x906',run='entry']=process.argv.slice(2)
const q=await traceFlight({folder:'entrance',label,target,motion,size,baseline:run==='baseline'})
try{
 const short=run==='near'||run==='baseline',large=Number(size.split('x')[1])>=1700
 const shots=short?[2900,5100,9500]:run==='descent'?[2900,6200,11400,18700,26000,33700,42300,50000,56500]:
  large?[1290,2910,6850,12500,21600]:[380,985,1570,2240,2860,3610,4420,5580,7190]
 for(const [i,ms] of shots.entries()){
  await q.expect(t=>performance.now()-airQA.active.flying>=t,ms)
  await q.shot(i)
 }
 await q.expect(t=>performance.now()-airQA.active.flying>=t,short?9600:large?24900:8200)
 const phase=await q.record('entry')
 console.log('Camera start',phase.start3D,'ms, at aircraft',phase.atAircraft,'ms, web payload',phase.payload)
 await q.save({motion,run})
}finally{await q.browser.close()}
