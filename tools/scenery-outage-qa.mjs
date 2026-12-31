// Remove a level of elevation data or all high-resolution aerial imagery.
// The replay, cameras, coarser services and worker remain live.
import {execFileSync} from 'node:child_process'
import {mkdir,writeFile} from 'node:fs/promises'
import assert from 'node:assert/strict'
import {flightBrowser,local,qaFolder} from './flight-browser.mjs'
import {trafficFixture} from './flight-fixtures.mjs'

const browser=await flightBrowser()
const imagery=process.argv.includes('imagery')
const out=qaFolder+(imagery?'/imagery':'/elevation')
const report={revision:execFileSync('git',['rev-parse','--short','HEAD'],{encoding:'utf8'}).trim(),
 ...(imagery?{replay:'DAL1420',second:86,simulatedMissingImagery:11}:
  {replay:'UAL441',second:348,simulatedMissingZoom:12}),errors:0,failedRequests:0}
try{
 await mkdir(out,{recursive:true})
 const page=await browser.newPage({viewport:{width:1280,height:720},reducedMotion:'reduce'})
 page.on('pageerror',()=>report.errors++)
 page.on('console',m=>{if(/shader error|GL_INVALID|VALIDATE_STATUS false/i.test(m.text()))report.errors++})
 await page.route('**/api/traffic*',r=>r.fulfill({json:trafficFixture()}))
 // A globe may independently supply the missing parent.
 if(imagery)await page.addInitScript(()=>localStorage.setItem('3dair.overview','off'))
 const cells=new Set(),overlap=new Map()
 report.repeatedAirImages=0
 const pattern=imagery?/^https:\/\/(?:tiles\.mapterhorn\.com\/imagery|basemap\.nationalmap\.gov\/[^?]+\/tile)\/1[1-9]\//:
  /^https:\/\/tiles\.mapterhorn\.com\/12\//
 await page.context().route(pattern,r=>{
  report.failedRequests++
  const address=new URL(r.request().url())
  cells.add(address.pathname)
  if(imagery){
   const id=address.host+address.pathname
   const n=(overlap.get(id)??0)+1
   overlap.set(id,n)
   // The map and flight worker are separate consumers. More than two
   // failures in the same cooldown indicate repeated parent reads.
   if(n>2)report.repeatedAirImages++
  }
  return r.fulfill({status:503,body:''})
 })
 const r=await page.goto(local+'?replay='+report.replay+'&t='+report.second+
  '&pause=1&weather=off&sun=day&bearing=0&elevation=88',{waitUntil:'domcontentloaded'})
 if(new URL(local).hostname==='localhost')assert.equal((await r.serverAddr()).ipAddress.replace(/[\[\]]/g,''),'::1')
 await page.waitForFunction(()=>window.airQA?.world.scene&&airQA.active?.progress===1)
 await page.waitForFunction(()=>{
  const {world:w}=airQA
  return w.scene.draws>0&&!w.probe.busy&&!w.surface.pending
 },null,{timeout:35000})
 await page.waitForTimeout(600)
 await page.screenshot({path:out+'/blocked.png'})
 report.distinctCells=cells.size
 Object.assign(report,await page.evaluate(()=>{
  const {active:a,world:w}=airQA,s=w.surface
  const terrain=s.selection.filter(t=>!t.base)
  return {finest:Math.max(0,...terrain.map(t=>t.z)),coverage:s.covered,failures:s.failed,details:s.qualityStats,terrain:s.selection.length,
   overhead:s.globe.length,buildings:s.buildings,screenHeight:s.sample(a.sample()),probe:w.probe.surface?.points[0],
   agl:w.last.agl,gl:w.aircraft.renderer.getContext().getError(),credits:document.getElementById('credits').innerText}
 }))
 console.log(report)
 assert.ok(report.distinctCells)
 assert.ok(report.coverage&&report.terrain)
 if(imagery){
  assert.ok(!report.overhead&&report.failures>0&&report.finest<report.simulatedMissingImagery)
  assert.equal(report.repeatedAirImages,0)
  // Successful coverage with a coarser parent should come to rest.
  const before=report.failedRequests
  await page.waitForTimeout(1200)
  assert.equal(report.failedRequests,before)
  await page.waitForFunction(()=>airQA.world.scene.requestRenderMode,null,{timeout:5000})
  await page.context().unroute(pattern)
  await page.waitForTimeout(15100)
  await page.keyboard.press('ArrowRight')
  await page.waitForFunction(()=>{
   const s=airQA.world.surface
   return s.settled&&!s.failed&&s.selection.some(t=>t.z>=11)
  },null,{timeout:30000})
  report.recovered=await page.evaluate(()=>airQA.world.surface.selection.length)
  await page.screenshot({path:out+'/recovered.png'})
 }else{
  assert.ok(report.overhead&&report.buildings&&report.failedRequests<=report.distinctCells*2)
  assert.ok(report.details.coarseElevation>0)
  assert.ok(Math.abs(report.probe-report.screenHeight)<1)
 }
 assert.ok(report.credits.includes('Mapterhorn'))
 assert.equal(report.errors+report.gl,0)
}finally{
 await browser.close()
 await writeFile(out+'/result.json',JSON.stringify(report,null,2))
}
