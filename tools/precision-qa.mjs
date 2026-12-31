// Isolate coordinate jitter from real roll, fan and camera motion. Carry
// the real exterior along sampled positions from a replay in a fixed pose.
// A second draw to a transparent target uses the *same* renderer, lens
// and exterior. Compare the alpha silhouette, independent of the terrain.
import assert from 'node:assert/strict'
import {mkdir,writeFile} from 'node:fs/promises'
import {execFileSync} from 'node:child_process'
import {flightBrowser,local,qaFolder} from './flight-browser.mjs'
import {trafficFixture} from './flight-fixtures.mjs'

const out=qaFolder+'/precision'
await mkdir(out,{recursive:true})
const report={revision:execFileSync('git',['rev-parse','--short','HEAD'],{encoding:'utf8'}).trim(),
 replay:'DAL1420',from:86,to:102,step:.25,pose:'fixed',viewport:{width:1280,height:720},errors:0}
const browser=await flightBrowser()
try{
 const page=await browser.newPage({viewport:report.viewport,reducedMotion:'reduce'})
 page.on('pageerror',()=>report.errors++)
 page.on('console',m=>{if(/shader error|GL_INVALID|VALIDATE_STATUS false/i.test(m.text()))report.errors++})
 await page.route('**/api/traffic*',r=>r.fulfill({json:trafficFixture()}))
 const response=await page.goto(local+'?replay='+report.replay+'&t='+report.from+
  '&pause=1&weather=off&sun=day&bearing=81&elevation=24&zoom=.42',{waitUntil:'domcontentloaded'})
 if(new URL(local).hostname==='localhost')assert.equal((await response.serverAddr()).ipAddress.replace(/[\[\]]/g,''),'::1')
 await page.waitForFunction(()=>window.airQA?.active?.progress===1&&airQA.world.surface.settled&&airQA.world.scene.requestRenderMode,null,{timeout:60000})
 await page.addStyleTag({content:'#world:after{content:"3DAir  /  Stabilization test · fixed pose";position:fixed;left:50%;transform:translateX(-50%);top:18px;padding:6px 10px;color:white;background:#14263bc9;border-radius:5px;font:13px system-ui;z-index:40}'})
 await page.screenshot({path:out+'/start.png'})
 Object.assign(report,await page.evaluate(async({viewport,from,to,step})=>{
  const {active:a,world:w}=airQA,{aircraft:p}=w,r=p.renderer
  const {width,height}=viewport,size=width*height
  const pixels=new Uint8Array(4*size),mask=new Uint8Array(size)
  const target=w.scene.ground.clone()
  target.samples=0
  target.setSize(width,height)
  const sample=a.sample,start=sample(),origin=w.surface.frame.center.clone()
  let frame=start,count=0,coverage=0,maxPixels=0,travel=0,maxOffset=0,maxAngle=0
  a.sample=()=>frame
  for(let time=from;time<=to;time+=step){
   a.ms=time*1000
   const {lat,lon}=sample()
   frame={...start,lat,lon}
   const draws=w.scene.draws
   w.replayFrames.reset()
   do{await new Promise(requestAnimationFrame)}while(w.scene.draws===draws)
   travel=Math.max(travel,origin.distanceTo(w.surface.frame.center))
   maxOffset=Math.max(maxOffset,p.camera.position.distanceTo(w.camera.position))
   maxAngle=Math.max(maxAngle,p.camera.quaternion.angleTo(w.camera.quaternion))
   const previous=r.getRenderTarget()
   try{
    r.setRenderTarget(target)
    r.clear()
    r.render(p.scene,p.camera)
    r.readRenderTargetPixels(target,0,0,width,height,pixels)
   }finally{r.setRenderTarget(previous)}
   let changed=0
   for(let i=0;i<size;i++){
    const opaque=Number(pixels[4*i+3]>127)
    if(count===0){mask[i]=opaque;coverage+=opaque}
    else if(opaque!==mask[i])changed++
   }
   maxPixels=Math.max(maxPixels,changed)
   count++
  }
  target.dispose()
  return {count,zoom:w.cam.z,coverage:coverage/size,maxPixels,travel,maxOffset,maxAngle,
   gl:r.getContext().getError(),main:w.surface.selection.length,overhead:w.surface.globe.length}
 },report))
 await page.waitForFunction(()=>airQA.world.surface.settled&&airQA.world.scene.requestRenderMode,null,{timeout:45000})
 await page.screenshot({path:out+'/end.png'})
 console.log(report)
 assert.ok(report.travel>3500&&report.count===65&&report.zoom===.42)
 assert.ok(report.main&&report.overhead&&report.coverage>.03&&report.coverage<.95)
 assert.ok(report.maxOffset<1e-7&&report.maxAngle<1e-7)
 assert.equal(report.maxPixels,0)
 assert.equal(report.errors+report.gl,0)
}finally{
 await browser.close()
 await writeFile(out+'/result.json',JSON.stringify(report,null,2))
}
