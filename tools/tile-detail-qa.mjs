// Record visible tile projections, uploads and transfers throughout entry.
import assert from 'node:assert/strict'
import {places,traceFlight} from './flight-trace.mjs'
const [label='audit',city='hill',wait='42',mode='on',motion='paused']=process.argv.slice(2)
const advance=Number(process.env.ADVANCE||0)
assert.ok(places[city]&&['on','off','1'].includes(mode))
assert.ok(advance>=0&&advance<=120&&(!advance||motion==='paused'))
const q=await traceFlight({folder:'radius',label,globe:mode!=='off',radius:Number(process.env.RADIUS||1),
 target:places[city]+'&tiles=1'+(motion==='paused'?'&pause=1':'')})
try{
 await q.expect(ms=>performance.now()-airQA.active.flying>=ms,Number(wait)*1000)
 if(advance)await q.settle()
 const first=await q.record('entry')
 await q.shot('entry')
 assert.ok(first.main>0)
 assert.equal(first.globe>0,mode!=='off')
 if(advance){
  await q.reset('playback')
  await q.page.click('#pause')
  await q.wait(advance*1000)
  const play=await q.record('playback')
  assert.ok(play.passes>0)
  await q.shot('playback')
 }
 await q.save({city,wait,motion,advance})
}finally{await q.browser.close()}
