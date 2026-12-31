// Start the development server and run this from a keyless checkout.
// Use a real WebGL 2 device. Keep flight screenshots in a private local folder.
import {chromium} from 'playwright'
import {mkdir,writeFile} from 'node:fs/promises'
import assert from 'node:assert/strict'

const base=process.env.APP_URL||'http://127.0.0.1:5183'
const scenario=process.argv[2]||'approach'
const out=process.env.QA_OUT||'.local/scenery'
const test={
 approach:'UAL441&t=348&bearing=0&weather=off',
 globe:'RPA5753&t=132&tiles=globe&globeRadius=2&weather=off',
 clouds:'DAL1420&t=86&bearing=-48&elevation=19',
 coast:'UAL1558&t=70&elevation=22&bearing=-56',
 night:'DAL2702&t=247&sun=night&weather=off',
 recovery:'DAL1420&t=86&weather=off',
 urbanRecovery:'UAL441&t=348&weather=off&bearing=0&elevation=8',
 keyless:'RPA5753&t=132&weather=off&terrain=photo'
}[scenario]
assert.ok(test)
const origin=new URL(base)
assert.ok(['localhost','127.0.0.1','[::1]'].includes(origin.hostname),'Use a local test server')
const browser=await chromium.launch({executablePath:process.env.BROWSER,headless:true,
 args:['--enable-gpu','--use-angle=metal','--mute-audio',...(origin.hostname==='localhost'?['--host-resolver-rules=MAP localhost [::1]']:[])]})
const report={test,scenario,errors:0,shaders:0,contexts:0,frames:[],hosts:[]}
const page=await browser.newPage({viewport:{width:1280,height:720}})
await mkdir(out,{recursive:true})
const hosts=new Set()
page.on('pageerror',()=>report.errors++)
page.on('console',m=>{
 if(/shader error|validate_status false|GL_INVALID|WebGL: INVALID_/i.test(m.text()))report.shaders++
})
page.context().on('request',req=>{
 const url=new URL(req.url())
 if(url.protocol==='https:')hosts.add(url.hostname)
})
const capture=async name=>{
 await page.screenshot({path:out+'/'+scenario+'-'+name+'.png'})
 const frame=await page.evaluate(()=>{
  const {world:w,active:a}=airQA,s=w.surface,o=w.overview
  const g=w.aircraft.renderer.getContext()
  return {time:Math.round(performance.now()),phase:w.activity?.phase,
   draws:w.scene.draws,earth:s.selection.length,globe:o.selected,passes:o.stats.passes,
   buildings:s.buildings,quality:s.qualityStats,estimated:s.estimated,coverage:s.covered,failed:s.failed,
   sky:w.atmo.volume.mode,weather:w.atmo.decks.length,lit:w.atmo.night.lights.shown,
   water:w.atmo.water.shown,shadow:w.atmo.shadow.captures,position:w.last,paused:a.paused,
   tex:w.aircraft.renderer.info.memory.textures,gl:g.getError(),credits:document.getElementById('credits').innerText}
 })
 report.frames.push({name,...frame})
 console.log(name,frame.earth,frame.globe,frame.draws,frame.buildings,frame.gl,frame.failed)
 assert.equal(frame.gl,0)
 assert.ok(frame.credits.includes('Mapterhorn'))
 return frame
}
const settled=async()=>{
 await page.evaluate(()=>{frameTrace.idle=null})
 await page.waitForFunction(()=>{
  const {world:w}=airQA,t=frameTrace
  if(!w.scene.requestRenderMode||!w.surface.settled||w.surface.held||!w.surface.covered){
   t.idle=null
   return false
  }
  if(t.idle?.draws!==w.scene.draws)t.idle={start:performance.now(),draws:w.scene.draws}
  return performance.now()-t.idle.start>850
 },null,{timeout:45000})
}
try{
 await page.addInitScript(()=>{
  window.frameTrace={contexts:new Set(),steps:[]}
  const prototype=HTMLCanvasElement.prototype,context=prototype.getContext
  prototype.getContext=function(type,...args){
   const value=context.call(this,type,...args)
   if(value&&type==='webgl2')frameTrace.contexts.add(value)
   return value
  }
  function trace(){
   const a=window.airQA?.active
   if(a?.flying&&a.progress<1)frameTrace.steps.push(a.progress)
   requestAnimationFrame(trace)
  }
  requestAnimationFrame(trace)
 })
 if(scenario==='keyless'){
  const config=await page.request.get(origin.origin+'/api/config')
  assert.equal(Boolean((await config.json()).googleKey),false,'Run this scenario without a configured browser key')
 }
 const r=await page.goto(base+'/?replay='+test+'&pause=1'+(scenario==='night'?'':'&sun=day'),{waitUntil:'domcontentloaded'})
 if(origin.hostname==='localhost')assert.equal((await r.serverAddr()).ipAddress.replace(/[\[\]]/g,''),'::1')
 await page.waitForFunction(()=>window.airQA?.active?.progress===1||document.querySelector('#message')?.textContent.includes('Unable to open 3D'),null,{timeout:45000})
 assert.equal(await page.evaluate(()=>airQA.world.surface?.kind),'terrain','A fresh checkout must reach open terrain')
 const {steps,count}=await page.evaluate(()=>({steps:frameTrace.steps,count:frameTrace.contexts.size}))
 report.contexts=count
 report.steps=steps.length
 assert.equal(count,1)
 if(scenario==='globe'){
  await page.waitForFunction(()=>airQA.world.overview.settled&&document.querySelector('#globeStatus').innerText.includes('Ready'))
  const preview=await capture('preview')
  assert.equal(preview.earth,0)
  assert.ok(preview.globe>0)
  assert.equal(await page.evaluate(()=>airQA.world.overview.radiusScale),2)
  await page.click('#revealFlight')
  await page.waitForFunction(()=>airQA.world.activity?.hold)
  await page.waitForTimeout(600)
  await capture('held')
  assert.equal(await page.evaluate(()=>airQA.world.activity.mainBefore),0)
  await page.click('#tileTest')
 }else{
  assert.ok(steps.length>8&&steps.every((x,i)=>i===0||x>=steps[i-1]),'One continuous descent')
 }
 await settled()
 const first=await capture('settled')
 assert.ok(first.earth&&first.globe&&first.coverage)
 if(scenario==='approach'){
  assert.ok(first.buildings>100&&first.shadow>0)
  assert.ok(Math.abs(first.position.agl-128)<10)
  await page.waitForTimeout(1000)
  assert.equal(await page.evaluate(()=>airQA.world.scene.draws),first.draws)
  await page.keyboard.press('o')
  await page.waitForFunction(()=>!airQA.world.overview.active)
  await settled()
  const hidden=await capture('closed')
  await page.keyboard.press('ArrowRight')
  await page.waitForTimeout(1200)
  assert.equal(await page.evaluate(()=>airQA.world.overview.stats.passes),hidden.passes)
  await page.click('#restoreOverview')
  await page.waitForFunction(()=>airQA.world.overview.active)
  await page.keyboard.press('t')
  await page.locator('#tileTest').click()
  await page.waitForFunction(()=>airQA.world.activity?.phase==='away')
  await settled()
  await capture('turn')
  await page.click('#tileTest')
  await page.waitForFunction(()=>airQA.world.activity?.phase==='back')
  await settled()
  await capture('return')
  report.tiles=await page.evaluate(()=>airQA.world.activity.read())
  assert.ok(report.tiles.reused>0)
 }
 if(scenario==='clouds')assert.ok(first.weather>0&&first.sky==='3d')
 if(scenario==='coast')assert.ok(first.water)
 if(scenario==='night')assert.ok(first.lit)
 if(scenario==='keyless'){
  assert.ok(first.buildings>0&&first.credits.includes('Overture'))
  assert.equal(await page.locator('#sceneryChoice').isVisible(),false)
 }
 if(scenario==='recovery'||scenario==='urbanRecovery'){
  await page.evaluate(()=>{window.loss=airQA.world.aircraft.renderer.getContext().getExtension('WEBGL_lose_context');loss.loseContext()})
  await page.waitForFunction(()=>airQA.world.lost)
  await page.waitForTimeout(1200)
  await page.evaluate(()=>loss.restoreContext())
  await page.waitForFunction(()=>!airQA.world.lost)
  await settled()
  const restored=await capture('restored')
  assert.ok(restored.earth>0&&restored.draws>first.draws)
  if(scenario==='urbanRecovery'){
   assert.equal(restored.buildings,first.buildings)
   assert.ok(first.quality.crowns&&first.quality.cargo&&first.quality.shadowPasses)
   assert.equal(restored.quality.crowns,first.quality.crowns)
   assert.equal(restored.quality.cargo,first.quality.cargo)
   assert.ok(restored.quality.shadowPasses>first.quality.shadowPasses)
   if(first.quality.skylinePasses)assert.ok(restored.quality.skylinePasses>first.quality.skylinePasses)
  }
 }
 await page.click('#back')
 await page.waitForFunction(()=>!airQA.active)
 await page.waitForTimeout(220)
 assert.equal(report.errors+report.shaders,0)
 assert.ok(!hosts.has('tile.googleapis.com'))
}finally{
 report.hosts=[...hosts].sort()
 await writeFile(out+'/'+scenario+'.json',JSON.stringify(report,null,1))
 await browser.close()
}
