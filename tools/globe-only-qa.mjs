// Compare what the overhead pass actually drew with the globe readout.
// Leave the identity sets and all provider content in the browser.
import assert from 'node:assert/strict'
import {places,traceFlight} from './flight-trace.mjs'
const [label='hudson',city='ny',size='1512x875',bearing='',elev='8',wait='settle']=process.argv.slice(2)
assert.ok(places[city])
const radius=Number(process.env.RADIUS||1)
const query=new URLSearchParams('replay='+places[city])
if(bearing)query.set('bearing',bearing)
query.set('elevation',elev)
const q=await traceFlight({folder:'globe-only',label,size,radius,
 target:query.toString().slice('replay='.length)+'&pause=1&sun=day&tiles=globe'})
try{
 const {page,expect,shot,record,reset}=q
 if(wait==='settle')await expect(()=>document.getElementById('globeStatus').innerText.includes('Ready'))
 else await q.wait(Number(wait)*1000)
 const before=await record('globe')
 await shot('globe')
 const geometry=await page.evaluate(()=>{
  const w=airQA.world,o=w.overview
  flightTrace.mark()
  return {shownRadius:o.radius,projectedRadius:o.depth*Math.tan(o.view.fovy*.5)*.96,
   agl:w.last.agl,overheadFov:o.camera.fov,same:w.surface===flightTrace.surface}
 })
 assert.equal(before.main+before.passes+before.inspector.mainBefore,0)
 assert.ok(before.globe>0&&before.overhead>0&&geometry.same)
 assert.equal(before.radius,radius)
 if(wait==='settle')assert.ok(Math.abs(geometry.projectedRadius-geometry.shownRadius)<geometry.shownRadius*.003)
 await reset('held')
 await page.locator('#revealFlight').click()
 await expect(()=>airQA.world.activity?.hold&&airQA.world.activity.main.size>0)
 await q.wait(1200)
 await shot('first')
 const orbit=[]
 const visit=async (a,e)=>{
  await page.evaluate(pose=>Object.assign(airQA.world.target,pose),{a,e})
  await expect(()=>{
   const w=airQA.world
   return Math.abs(((w.cam.a-w.target.a+5580)%360)-180)<.15&&Math.abs(w.cam.e-w.target.e)<.1
  })
  await q.wait(170)
 }
 if(process.env.ORBIT){
  const views=[[121,9],[66,8],[42,22],[34,33],[-21,27],[-52,22],[-71,24],[-90,23],[-135,36],[-169,33],[166,25],[141,20],[94,24],[72,27]]
  const restore=await page.evaluate(()=>({...airQA.world.target}))
  for(const [a,e] of views){
   await visit(a,e)
   await shot('orbit'+orbit.length)
   const state=await page.evaluate(()=>flightTrace.read())
   orbit.push({a,e,count:state.main,ready:state.ready})
   assert.ok(state.main>0)
   if(wait==='settle')assert.equal(state.main,state.ready)
  }
  await visit(restore.a,restore.e)
 }
 const held=await record('held')
 assert.equal(held.net.requests,0,'New scenery was requested in memory-only mode')
 assert.equal(held.ready,held.main)
 await reset('full')
 await page.locator('#tileTest').click()
 await q.wait(650)
 await shot('early')
 await q.settle()
 await shot('settled')
 const last=await record('full')
 await q.save({geometry,orbit})
 assert.ok(last.passes&&last.main&&last.covered)
 assert.equal(await page.evaluate(()=>airQA.world.surface===flightTrace.surface),true)
 for(const [counter,observed] of [['main','main'],['drawn','drawn'],['near','near'],['nearDrawn','nearDrawn'],['nearReady','nearReady'],['prepared','ready']]){
  assert.equal(last.inspector[counter],last[observed],counter)
 }
 console.log('Radius',Math.round(geometry.shownRadius),'m, ready',last.ready,'of',last.main,
  'nearby',last.nearReady,'of',last.near,'inner circle',last.innerReady,'of',last.inner)
 if(orbit.length&&!process.env.NO_SHOTS){
  await reset('comparison')
  await visit(orbit[5].a,orbit[5].e)
  await q.settle()
  await shot('orbit5-full')
 }
}finally{await q.browser.close()}
