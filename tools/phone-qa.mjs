// Real tracker and Lab on the local dev server. Use recorded fixes for live
// traffic so this regression check cannot spend the provider's daily budget.
import {devices} from 'playwright'
import {flightBrowser,local,qaFolder} from './flight-browser.mjs'
import assert from 'node:assert/strict'
import {readFile,mkdir} from 'node:fs/promises'

const port=process.env.QA_PORT||'5183'
assert.match(port,/^\d{1,5}$/)
const origin=process.env.QA_PORT?'http://127.0.0.1:'+port:new URL(local).origin
const folder=qaFolder+'/test-phone'
await mkdir(folder,{recursive:true})
const first=JSON.parse(await readFile('public/data/dal2702.json')).points[0]
const browser=await flightBrowser(new URL(origin).hostname==='localhost')
try{
 for(const name of ['Pixel 7','iPhone SE']){
  const page=await browser.newPage({...devices[name],reducedMotion:'reduce'})
  const issues=[],assets=[]
  const shot=label=>page.screenshot({path:folder+'/'+name.replaceAll(' ','-')+'-'+label+'.png',scale:'css'})
  const tap=q=>page.locator(q).tap()
  const checkAircraft=async()=>{
   await page.waitForFunction(()=>{
    const {active,atlas}=window.airQA
    const {x,y}=atlas.focusAt(active.sample())
    return document.elementFromPoint(x,y)?.closest('#map')!=null
   })
  }
  page.on('pageerror',error=>issues.push(error.name))
  page.on('request',req=>{
   const u=new URL(req.url())
   if(/cesium|googleapis/.test(u.host)||/\/(cesium|models|paint|mechanisms|sound|fleet\/[agt])\/|\/(three|aircraft|air-mode|world|engine-audio)\b/.test(u.pathname))assets.push(u.pathname)
  })
  let followed=false
  await page.route('**/api/**',route=>{
   const u=new URL(route.request().url())
   if(u.pathname==='/api/config'){
    if(u.searchParams.get('map')!=='1')issues.push('missing map config')
    return route.continue()
   }
   if(u.searchParams.get('follow')===first.id)followed=true
   const f={...first,at:Date.now()-400,lat:40.67,lon:-73.82}
   return route.fulfill({json:{now:Date.now(),flights:[f],points:[],dailyLimit:6000}})
  })
  await page.goto(origin)
  await page.waitForFunction(()=>window.airQA?.atlas.visible().length)
  const {x,y}=await page.evaluate(()=>window.airQA.atlas.visible()[0])
  await page.touchscreen.tap(x,y)
  await page.locator('#viewer.mapFlight #card').waitFor()
  await checkAircraft()
  assert.match(page.url(),/flight=A69F88/)
  await shot('selected')
  await page.waitForRequest(r=>r.url().includes('follow='+first.id),{timeout:10000}).catch(()=>assert.ok(followed))
  await tap('#back')
  await tap('#settings')
  await tap('#replay')
  await page.locator('#matches button').filter({hasText:'Republic 5753'}).tap()
  await page.waitForFunction(()=>window.airQA.active?.ms>180)
  await tap('#pause')
  await tap('#back')
  await page.goto(origin+'/?replay=RPA5753&t=132&pause=1&tiles=globe&globeRadius=2&bearing=-28')
  await page.locator('#viewer.mapFlight #card').waitFor()
  await checkAircraft()
  assert.equal(await page.locator('#elapsed').textContent(),'2:12')
  assert.equal(await page.locator('#flightTools').isVisible(),false)
  assert.equal(await page.locator('#modelNotice').isVisible(),false)
  assert.equal(new URL(page.url()).search,'?replay=RPA5753&t=132&pause=1')
  await page.locator('#scrub').fill('.4')
  await page.waitForFunction(()=>document.querySelector('#elapsed').textContent==='2:28')
  await page.mouse.move(90,185)
  await page.mouse.down()
  await page.mouse.move(173,226,{steps:10})
  await page.mouse.up()
  assert.equal(await page.locator('#centerPlane').getAttribute('aria-pressed'),'false')
  await tap('#centerPlane')
  assert.equal(await page.locator('#centerPlane').getAttribute('aria-pressed'),'true')
  await checkAircraft()
  await shot('replay')
  await page.evaluate(()=>{
   Object.defineProperty(document,'hidden',{value:true,configurable:true})
   document.dispatchEvent(new Event('visibilitychange'))
   delete document.hidden
   document.dispatchEvent(new Event('visibilitychange'))
  })
  await page.locator('#scrub').fill('1')
  assert.equal(await page.locator('#elapsed').textContent(),'6:11')
  await tap('#pause')
  assert.equal(await page.locator('#elapsed').textContent(),'0:00')
  for(const time of ['0:01','0:02']){
   await page.waitForFunction(t=>document.querySelector('#elapsed').textContent===t,time,{timeout:1800})
  }
  await tap('#pause')
  await page.locator('#scrub').fill('.4')
  await page.setViewportSize({width:568,height:320})
  await page.locator('#card.compact').waitFor()
  await tap('#fold')
  await page.locator('#card:not(.compact)').waitFor()
  await checkAircraft()
  await shot('landscape')
  assert.deepEqual(assets,[])
  assert.ok(await page.evaluate(()=>!window.Cesium&&!window.airQA.world&&!window.airQA.sound))
  await page.setViewportSize(devices[name].viewport)
  await tap('#lab')
  await page.locator('#aircraft[data-ready="e170/DAL"]').waitFor()
  assert.ok(assets.length)
  await shot('lab')
  assert.deepEqual(issues,[])
  await page.close()
  console.log(name+' passed live selection, replay, rotation, follow and Aircraft Lab')
 }
}finally{await browser.close()}
