import test from 'node:test'
import assert from 'node:assert/strict'
import {countFrame,flightStats,rendererName} from '../src/flight-stats.js'

test('the flight meter excludes background time and reports the observed cadence',()=>{
 const a={}
 for(let i=0;i<=40;i++)countFrame(a,i*25)
 assert.equal(a.fps,40)
 countFrame(a,5000)
 assert.equal(a.fps,undefined)
 for(let i=1;i<=25;i++)countFrame(a,5000+i*40)
 assert.equal(a.fps,25)
})
test('browser-reported software rendering stays distinct from a missing GPU name',()=>{
 const gl=name=>({getExtension:()=>({UNMASKED_RENDERER_WEBGL:1}),getParameter:()=>name})
 assert.equal(rendererName(null),'')
 assert.equal(rendererName({getExtension:()=>null}),'')
 assert.equal(rendererName(gl('ANGLE (Apple, ANGLE Metal Renderer: Apple M4 Pro, Unspecified Version)')),'Apple M4 Pro via Metal')
 assert.equal(rendererName(gl('ANGLE GLES SwiftShader')),'Software renderer')
})
test('turn diagnostics separate reuse, a return to familiar ground, an inactive inset and a renderer failure',()=>{
 const overview={toggle:{checked:true},reuse:{last:null}}
 const w={mode:'photo',surface:{pending:0,processing:0},overview,scene:{drawingBufferWidth:1440,drawingBufferHeight:900}}
 const stat=()=>Object.fromEntries(flightStats(w,{replay:true}))
 for(const mode of ['photo','terrain']){
  w.mode=mode
  overview.failed=false;overview.toggle.checked=true;overview.reuse.last=null
  assert.equal(stat().Overhead,'3D camera · north up')
  assert.equal(stat()['Last turn'],undefined)
  overview.reuse.last={total:10,reused:4}
  assert.equal(stat()['Last turn'],'4 of 10 new tiles first seen overhead')
  overview.reuse.last={total:0,reused:0}
  assert.equal(stat()['Last turn'],'No new tiles')
  overview.toggle.checked=false
  assert.equal(stat().Overhead,'Off')
  assert.equal(stat()['Last turn'],undefined)
  overview.failed=true
  assert.equal(stat().Overhead,'Unavailable')
 }
})
test('flight snapshots distinguish an old fix from a slow request, a replay and a quota limit',()=>{
 const now=100000
 const w={mode:'photo',scene:{drawingBufferWidth:3780,drawingBufferHeight:2187},
  surface:{pending:17,processing:4}}
 const a={track:{current:{at:93500}},fps:45,lastRequest:115,cadence:3000,remaining:380,ageAtReceipt:780}
 const facts=Object.fromEntries(flightStats(w,a,now))
 assert.equal(facts.Image,'3780 × 2187 · 45 fps')
 assert.equal(facts['3D tiles'],'13 loading · 4 processing')
 assert.equal(facts.Position,'6.5 s old · 0.8 s on arrival')
 assert.equal(facts.Traffic,'115 ms response · 3 s interval')
 assert.equal(facts.Quota,'380 requests left')
 assert.equal(Object.fromEntries(flightStats(w,a,now,now+9500)).Traffic,'Rate limited · retry in 10 s')
 const replay=Object.fromEntries(flightStats({...w,mode:'terrain'},{...a,replay:true},now))
 assert.equal(replay.Ground,'Terrain and buildings')
 assert.equal(replay['3D tiles'],'13 loading · 4 processing')
 assert.equal(replay.Position,'Recorded flight')
 for(const k of ['Traffic','Quota'])assert.ok(!(k in replay))
})
