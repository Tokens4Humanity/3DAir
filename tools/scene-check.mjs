// Diagnostic for the two renderers in an actual, settled 4K scene.
// Only this private browser page substitutes draw calls. Leave the last
// picture in place, keep camera updates and time the running frame loop.
import {chromium} from 'playwright'
import {mkdir,writeFile} from 'node:fs/promises'
import assert from 'node:assert/strict'
const dir='.local/qa/webgpu'
await mkdir(dir,{recursive:true})
const browser=await chromium.launch({channel:'chrome',headless:true})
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
 await page.goto('http://127.0.0.1:5183/?resolution=4k&replay=RPA5753&t=132&pause=1&sun=day',{waitUntil:'domcontentloaded'})
 await page.waitForFunction(()=>window.airQA?.active?.paused&&airQA.world?.last?.progress>=1&&airQA.world.overview.selected>0,null,{timeout:35000})
 // A single tilesLoaded frame can occur between successive refinements
 // of the overhead camera. Require a stable selection across five redraws.
 await page.waitForFunction(()=>{
  const {photo,overview}=airQA.world
  const prev=window.tileCheck
  if(!photo.tilesLoaded||!prev||prev.count!==overview.selected)
   window.tileCheck={count:overview.selected,at:overview.stats.draws}
  return photo.tilesLoaded&&overview.selected>0&&overview.stats.draws-window.tileCheck.at>=5
 },null,{timeout:65000})
 log('Tiles stable')
 const results=await page.evaluate(async()=>{
  const {world:w}=airQA,plane=w.aircraft,earth=w.widget,s=w.scene
  const size=[s.drawingBufferWidth,s.drawingBufferHeight,plane.renderer.domElement.width,plane.renderer.domElement.height]
  const frame=()=>new Promise(r=>requestAnimationFrame(r))
  const draw=plane.draw,render=earth.render,loop=w.draw
  let calls=0
  w.draw=function(...args){calls++;return loop.apply(this,args)}
  const steps=[]
  try{
   for(const skip of ['none','aircraft','scenery','none','scenery','aircraft','none']){
    plane.draw=skip==='aircraft'?()=>{}:draw
    earth.render=skip==='scenery'?()=>{}:render
    await new Promise(r=>setTimeout(r,950))
    const a=await frame(),n=calls
    let t=a
    while(t-a<3100)t=await frame()
    steps.push({skip,fps:+(1000*(calls-n)/(t-a)).toFixed(1),msaa:s.msaaSamples,ready:w.photo.tilesLoaded,view:w.overview.selected})
    console.log('Sample '+JSON.stringify(steps.at(-1)))
   }
  }finally{plane.draw=draw;earth.render=render;w.draw=loop}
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
