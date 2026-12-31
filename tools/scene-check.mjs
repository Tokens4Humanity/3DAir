// Diagnostic for the two draw passes in an actual, settled 4K scene.
// Only this private browser page substitutes draw calls. Leave the last
// picture in place, keep camera updates and time the running frame loop.
import {flightBrowser,local,qaFolder} from './flight-browser.mjs'
import {mkdir,writeFile} from 'node:fs/promises'
import assert from 'node:assert/strict'
const dir=qaFolder+'/scene'
await mkdir(dir,{recursive:true})
const browser=await flightBrowser()
const issues=[]
const start=Date.now()
const log=msg=>console.log(Math.round((Date.now()-start)/100)/10,msg)
browser.on('disconnected',()=>log('Browser disconnected'))
try{
 const page=await browser.newPage({viewport:{width:1920,height:1080},deviceScaleFactor:2})
 page.on('crash',()=>log('Page crashed'))
 page.on('close',()=>log('Page closed'))
 page.on('console',e=>{if(e.text().startsWith('Sample '))log(e.text())})
 page.on('pageerror',err=>issues.push(err.message.split('?')[0].slice(0,128)))
 page.on('console',e=>{if(/rendering interrupted|Flight scene failed|Shader Error|GL_INVALID/i.test(e.text()))issues.push(e.text().split('?')[0].slice(0,130))})
 await page.goto(local+'?replay=RPA5753&t=132&pause=1&sun=day',{waitUntil:'domcontentloaded'})
 await page.waitForFunction(()=>window.airQA?.active?.paused&&airQA.world?.last?.progress>=1&&airQA.world.overview.selected>0,null,{timeout:35000})
 // An unchanged paused view should draw neither camera.
 await page.waitForFunction(()=>airQA.world.surface.settled&&airQA.world.scene.requestRenderMode&&airQA.world.overview.settled,null,{timeout:65000})
 log('Tiles stable')
 const results=await page.evaluate(async()=>{
  const {world:w}=airQA,plane=w.aircraft,s=w.scene
  const size=[s.drawingBufferWidth,s.drawingBufferHeight,plane.renderer.domElement.width,plane.renderer.domElement.height]
  const frame=()=>new Promise(r=>requestAnimationFrame(r))
  const render=plane.render,draw=s.draw,loop=w.draw
  // The clock stays paused. Force real draws so sleeping frames are not
  // counted as a speedup when measuring one layer.
  let calls=0
  w.draw=function(f,t,moving){calls++;return loop.call(this,f,t,moving,false)}
  const steps=[]
  try{
   for(const skip of ['none','aircraft','scenery','none','scenery','aircraft','none']){
    plane.render=skip==='aircraft'?()=>{}:render
    s.draw=skip==='scenery'?function(surface,view,globe,altitude,aircraft){
     this.renderer.setRenderTarget(null)
     this.renderer.clear()
     aircraft()
    }:draw
    await new Promise(r=>setTimeout(r,950))
    const a=await frame(),n=calls
    let t=a
    while(t-a<3100)t=await frame()
    steps.push({skip,fps:+(1000*(calls-n)/(t-a)).toFixed(1),msaa:s.msaaSamples,ready:w.surface.settled,view:w.overview.selected})
    console.log('Sample '+JSON.stringify(steps.at(-1)))
   }
  }finally{plane.render=render;s.draw=draw;w.draw=loop;w.replayFrames.reset()}
  return {size,steps,errors:[s.canvas.getContext('webgl2').getError(),plane.renderer.getContext().getError()]}
 })
 console.log(results)
 await page.waitForTimeout(360)
 await page.screenshot({path:dir+'/full-scene.png'})
 await writeFile(dir+'/scene.json',JSON.stringify({results,issues},null,2))
 assert.deepEqual(results.size,[3840,2160,3840,2160])
 assert.deepEqual(results.errors,[0,0])
 assert.ok(results.steps.every(s=>s.fps>0&&s.msaa===4&&s.ready&&s.view>0))
 assert.deepEqual(issues,[])
}finally{await browser.close()}
