// Compare layers with a fixed clock and forced submissions, then restore
// the unmodified viewer. These local substitutions never ship to players.
import assert from 'node:assert/strict'
import {traceFlight} from './flight-trace.mjs'
const q=await traceFlight({folder:'layers',label:'uhd',size:'3840x2160',
 target:(process.argv[2]||'DAL1226&t=453')+'&pause=1'})
try{
 await q.settle()
 const {page,reset,wait,record}=q
 await page.evaluate(()=>{
  const w=airQA.world,p=w.aircraft,s=w.scene
  const render=p.render,loop=w.draw,compose=s.compose,earth=w.surface.render,resize=s.resize
  const shadows=p.renderer.shadowMap.enabled,clouds=w.atmo.enabled
  window.substitute=mode=>{
   const samples=mode==='MSAA1'?1:mode==='MSAA2'?2:4
   s.resize=mode?function(){resize.call(this,samples)}:resize
   w.draw=mode?function(f,t,moving){return loop.call(this,f,t,moving,false)}:loop
   p.render=mode==='No plane'?()=>{}:render
   p.renderer.shadowMap.enabled=mode==='No shadows'?false:shadows
   w.atmo.enabled=mode==='Clear'?false:clouds
   s.compose=mode==='No sky'?()=>{}:compose
   w.surface.render=mode==='No ground'?()=>{}:earth
   w.replayFrames.reset()
  }
 })
 for(const mode of ['Warm','Base','MSAA2','MSAA1','No plane','No sky','Clear','No shadows','No ground','Restored']){
  await page.evaluate(mode=>substitute(mode),mode)
  await wait(1100)
  await reset(mode)
  await wait(2250)
  const state=await record(mode)
  assert.ok(state.calls>0)
 }
 await page.evaluate(()=>substitute(null))
 await q.save()
}finally{await q.browser.close()}
