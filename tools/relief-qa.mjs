// A controlled change of ground illumination on the same resident terrain.
// Keep the sky, atmosphere, aircraft and survey fixed while turning just
// the terrain sun. The last view must reproduce the first one.
import {mkdir,writeFile} from 'node:fs/promises'
import {execFileSync} from 'node:child_process'
import assert from 'node:assert/strict'
import sharp from 'sharp'
import {flightBrowser,local,qaFolder,sceneryRequest} from './flight-browser.mjs'
import {trafficFixture} from './flight-fixtures.mjs'

const out=qaFolder+'/relief'
const report={revision:execFileSync('git',['rev-parse','--short','HEAD'],{encoding:'utf8'}).trim(),
 test:'DAL1420',second:86,artificialLight:true,errors:0}
const browser=await flightBrowser()
try{
 await mkdir(out,{recursive:true})
 const page=await browser.newPage({viewport:{width:1280,height:720},reducedMotion:'reduce'})
 page.on('pageerror',()=>report.errors++)
 page.on('console',m=>{if(/shader error|GL_INVALID|VALIDATE_STATUS false/i.test(m.text()))report.errors++})
 await page.route('**/api/traffic*',r=>r.fulfill({json:trafficFixture()}))
 // Do not include the independently updated north-up viewport in the crop.
 await page.addInitScript(()=>localStorage.setItem('3dair.overview','off'))
 await page.goto(local+'?replay=DAL1420&t=86&pause=1&sun=day&weather=off&bearing=-48&elevation=19',{waitUntil:'domcontentloaded'})
 await page.waitForFunction(()=>{
  const w=window.airQA?.world
  return w?.scene?.requestRenderMode&&w.surface.settled&&airQA.active?.progress===1
 },null,{timeout:50000})
 await page.waitForTimeout(700)
 await page.addStyleTag({content:'#viewer > :not(#world):not(#credits){display:none!important} #world:after{content:"3DAir   /   Terrain light test";position:fixed;top:14px;left:14px;color:white;background:#101a2bb8;padding:6px 9px;font:500 13px system-ui;z-index:50}'})
 Object.assign(report,await page.evaluate(()=>{
  const w=airQA.world,s=w.surface,render=s.render
  s.render=function(renderer,view,overhead,sun){
   const light=sun.clone()
   if(window.reverse)light.set(-sun.x,-sun.y,sun.z)
   return render.call(this,renderer,view,overhead,light)
  }
  return {memory:s.memoryBytes,terrain:s.selection.length,buildings:s.buildings,
   light:w.atmo.light.toArray(),coverage:s.covered,failures:s.failed,
   credits:document.getElementById('credits').innerText}
 }))
 let reads=0
 page.context().on('request',r=>{if(sceneryRequest(r))reads++})
 const capture=async(name,reverse)=>{
  const start=await page.evaluate(value=>{
   const w=airQA.world
   window.reverse=value
   w.replayFrames.reset()
   return w.scene.draws
  },reverse)
  await page.waitForFunction(last=>airQA.world.scene.draws>last&&airQA.world.scene.requestRenderMode,start)
  const png=await page.screenshot({path:out+'/'+name+'.png'})
  return sharp(png).removeAlpha().greyscale().raw().toBuffer()
 }
 const first=await capture('day',false)
 const second=await capture('opposite',true)
 const last=await capture('return',false)
 let rise=0,fall=0,drift=0,sum=0,n=0
 for(let y=235;y<652;y++)for(let x=12;x<1260;x++){
  if(x>325&&x<960)continue
  const i=y*1280+x,d=second[i]-first[i]
  if(d>4)rise++
  if(d< -4)fall++
  if(Math.abs(last[i]-first[i])>2)drift++
  sum+=Math.abs(d)
  n++
 }
 Object.assign(report,{samples:n,lighter:rise/n,darker:fall/n,meanChange:sum/n,changedOnReturn:drift,reads})
 console.log(report)
 assert.ok(report.coverage&&report.terrain&&!report.buildings&&!report.errors)
 assert.ok(report.lighter>.03&&report.darker>.03,'Both sides of the relief need to respond')
 assert.equal(report.changedOnReturn,0)
 assert.equal(reads,0)
}finally{
 await browser.close()
 await writeFile(out+'/result.json',JSON.stringify(report,null,2))
}
