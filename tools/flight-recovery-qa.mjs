// Exercise the shared WebGL context on a local dev server. The map uses
// recorded traffic. Failure and race cases interrupt preparation or the first draw.
import assert from 'node:assert/strict'
import {mkdir} from 'node:fs/promises'
import {flightBrowser,local,qaFolder} from './flight-browser.mjs'
import {trafficFixture} from './flight-fixtures.mjs'

const out=qaFolder+'/flight-recovery'
await mkdir(out,{recursive:true})
const browser=await flightBrowser()
try{
 const page=await browser.newPage({viewport:{width:1280,height:720},reducedMotion:'reduce'})
 const errors=[]
 page.on('pageerror',e=>errors.push(e.name+': '+e.message.split('http')[0].slice(0,120)))
 await page.route('**/api/traffic*',route=>route.fulfill({json:trafficFixture()}))
 const shot=name=>page.screenshot({path:out+'/'+name+'.png'})
 const load=async()=>{
  await page.goto(local+'?replay=UAL441&t=348&pause=1&sun=day&weather=off&bearing=0')
  await page.waitForFunction(()=>window.airQA?.active?.progress===1&&airQA.world.surface.covered,null,{timeout:60000})
 }
 const lost=()=>page.evaluate(()=>{
  const w=airQA.world,gl=w.aircraft.renderer.getContext()
  window.loss=gl.getExtension('WEBGL_lose_context')
  return new Promise(resolve=>{
   gl.canvas.addEventListener('webglcontextlost',()=>resolve(),{once:true})
   loss.loseContext()
  })
 })
 const restore=()=>page.evaluate(()=>loss.restoreContext())
 const onMap=async interrupted=>{
  await page.waitForFunction(()=>!airQA.active&&!document.querySelector('#viewer').classList.contains('follow'))
  assert.equal(await page.locator('#message').textContent()==='3D rendering interrupted.',interrupted)
 }
 const settled=()=>page.waitForFunction(()=>{
  const {active:a,world:w}=airQA
  return a?.flying&&!w.lost&&w.surface.covered&&w.overview.active&&w.overview.selected&&w.scene.requestRenderMode
 },null,{timeout:55000})
 const hold=()=>page.evaluate(()=>{
  const w=airQA.world,prepare=w.prepareAircraft
  window.waiting=false
  w.prepareAircraft=function(){
   w.prepareAircraft=prepare
   return new Promise(resolve=>{window.finishOld=()=>resolve(false);window.waiting=true})
  }
 })
 await load()
 await settled()
 await shot('newark')
 await page.evaluate(()=>{
  const {world:w,active:a}=airQA
  window.saved={a,ms:a.ms,cam:{...w.cam},surface:w.surface,draws:w.scene.draws}
 })
 await lost()
 assert.ok(await page.evaluate(()=>airQA.active===saved.a&&airQA.world.lost),'lost the active flight')
 await restore()
 await settled()
 assert.ok(await page.evaluate(()=>{
  const {world:w,active:a}=airQA
  return a===saved.a&&a.ms===saved.ms&&a.paused&&w.surface===saved.surface&&
   Object.keys(saved.cam).every(k=>w.cam[k]===saved.cam[k])&&w.scene.draws>saved.draws&&
   !w.aircraft.preparing&&w.aircraft.env&&w.aircraft.renderer.getContext().getError()===0
 }))
 await shot('restored')
 console.log('Paused replay, camera, shared surface and inset restored')

 // A second loss invalidates the unfinished first restoration.
 await page.click('#pause')
 await page.waitForFunction(()=>airQA.active.ms>saved.ms+100)
 await lost()
 const time=await page.evaluate(()=>airQA.active.ms)
 await hold()
 await restore()
 await page.waitForFunction(()=>window.waiting)
 await lost()
 await page.waitForTimeout(350)
 assert.equal(await page.evaluate(()=>airQA.active.ms),time)
 await restore()
 await page.waitForFunction(savedTime=>!airQA.world.lost&&airQA.active.ms>savedTime,time,{timeout:25000})
 await page.evaluate(()=>finishOld())
 await page.click('#pause')
 await settled()
 assert.ok(await page.evaluate(()=>airQA.active===saved.a&&airQA.world.surface===saved.surface))
 console.log('Playing replay froze across two losses and ignored a stale result')

 await lost()
 await hold()
 await restore()
 await page.waitForFunction(()=>window.waiting)
 await page.click('#back')
 await page.evaluate(()=>finishOld())
 await onMap(false)
 console.log('Leaving during restoration stayed on the map')

 // Interrupt an opening before it can publish the aircraft.
 await hold()
 await page.evaluate(()=>{void airQA.replay('UAL441',348)})
 await page.waitForFunction(()=>window.waiting)
 await lost()
 await onMap(true)
 await page.evaluate(()=>finishOld())
 await restore()
 await page.waitForFunction(()=>!airQA.world.aircraft.renderer.getContext().isContextLost())
 await onMap(true)
 console.log('Opening loss returned to the map')

 await load()
 await lost()
 await page.evaluate(()=>{airQA.world.prepareAircraft=async()=>{throw Error('Simulated link failure')}})
 await restore()
 await onMap(true)
 console.log('Failed preparation returned to the map')

 await load()
 await lost()
 await page.evaluate(()=>{
  const s=airQA.world.scene,draw=s.draw
  s.draw=function(){
   s.draw=draw
   window.triedFrame=true
   throw Error('Simulated render target failure')
  }
 })
 await restore()
 await page.waitForFunction(()=>window.triedFrame)
 assert.ok(await page.evaluate(()=>!airQA.active),'failed first frame left the flight open')
 await onMap(true)
 console.log('Failed first restored frame returned to the map')

 await load()
 await lost()
 await page.waitForFunction(()=>!airQA.active,null,{timeout:22000})
 await onMap(true)
 await shot('timeout')
 await restore()
 await page.waitForFunction(()=>!airQA.world.aircraft.renderer.getContext().isContextLost())
 await onMap(true)
 assert.deepEqual(errors,[])
 console.log('Timeout returned to the map and ignored a late restoration')
}finally{await browser.close()}
