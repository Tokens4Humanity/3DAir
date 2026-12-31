// Leave the imagery and vector services live. Remove the finest elevation
// level over a real replay to exercise the worker and both camera passes.
import {execFileSync} from 'node:child_process'
import {mkdir,writeFile} from 'node:fs/promises'
import assert from 'node:assert/strict'
import {flightBrowser,local,qaFolder} from './flight-browser.mjs'
import {trafficFixture} from './flight-fixtures.mjs'

const browser=await flightBrowser()
const out=qaFolder+'/elevation'
const report={revision:execFileSync('git',['rev-parse','--short','HEAD'],{encoding:'utf8'}).trim(),
 replay:'UAL441',second:348,simulatedMissingZoom:12,errors:0,failedRequests:0}
try{
 await mkdir(out,{recursive:true})
 const page=await browser.newPage({viewport:{width:1280,height:720},reducedMotion:'reduce'})
 page.on('pageerror',()=>report.errors++)
 page.on('console',m=>{if(/shader error|GL_INVALID|VALIDATE_STATUS false/i.test(m.text()))report.errors++})
 await page.route('**/api/traffic*',r=>r.fulfill({json:trafficFixture()}))
 const cells=new Set()
 await page.context().route(/^https:\/\/tiles\.mapterhorn\.com\/12\//,r=>{
  report.failedRequests++
  cells.add(new URL(r.request().url()).pathname)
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
  return {coverage:s.covered,failures:s.failed,details:s.qualityStats,terrain:s.selection.length,
   overhead:s.globe.length,buildings:s.buildings,screenHeight:s.sample(a.sample()),probe:w.probe.surface?.points[0],
   agl:w.last.agl,gl:w.aircraft.renderer.getContext().getError(),credits:document.getElementById('credits').innerText}
 }))
 console.log(report)
 assert.ok(report.distinctCells&&report.failedRequests<=report.distinctCells*2)
 assert.ok(report.coverage&&report.terrain&&report.overhead&&report.buildings)
 assert.ok(report.details.coarseElevation>0)
 assert.ok(Math.abs(report.probe-report.screenHeight)<1)
 assert.ok(report.credits.includes('Mapterhorn'))
 assert.equal(report.errors+report.gl,0)
}finally{
 await browser.close()
 await writeFile(out+'/result.json',JSON.stringify(report,null,2))
}
