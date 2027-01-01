import {choose} from './choose.mjs'
// Exercise both active maps in a real browser, with native graphics settings.
import {chromium} from 'playwright'
import {mkdir} from 'node:fs/promises'
import assert from 'node:assert/strict'
const dir='.local/qa/overhead'
await mkdir(dir,{recursive:true})
const browser=await chromium.launch({channel:'chrome',headless:true})
const errors=[]
try{
 const page=await browser.newPage({viewport:{width:1512,height:875}})
 const $=s=>page.locator('#'+s),click=s=>$(s).click()
 const wait=ms=>page.waitForTimeout(ms)
 const shot=async label=>{await wait(235);await page.screenshot({path:dir+'/'+label+'.png'})}
 const expect=(fn,v=null)=>page.waitForFunction(fn,v,{timeout:16000})
 page.on('pageerror',err=>errors.push(err.message.split('?')[0].slice(0,100)))
 page.on('console',e=>{
  if(e.text()==='Overhead view unavailable Simulated inset failure')return
  if(/overhead view unavailable|rendering interrupted|Flight scene failed|Shader Error|heading symbol|GL_INVALID/i.test(e.text()))errors.push(e.text().split('?')[0].slice(0,135))
 })
 for(const path of ['traffic','find','model-requests','trace','details']){
  await page.route('**/api/'+path+'*',r=>r.fulfill({json:{now:Date.now(),flights:[]}}))
 }
 const read=()=>page.evaluate(()=>{
  const {world:w}=airQA,o=w.overview
  const gl=w.scene.canvas.getContext('webgl2')
  return {draws:o.stats.draws,passes:o.stats.passes,visible:!o.root.hidden,rect:o.bounds,terrain:o.terrain,ground:o.groundCount,buildings:o.buildingCount,
   count:o.selected,credits:o.credits.size,clip:w.aircraft.canvas.style.clipPath.length,edge:w.scene.msaaSamples,
   width:gl.drawingBufferWidth,height:gl.drawingBufferHeight,err:gl.getError(),shift:[o.shift.x,o.shift.y],sector:o.wedge.getAttribute('d')?.length}
 })
 const show=()=>expect(()=>airQA.world.overview.active&&airQA.world.overview.selected>0&&airQA.world.last.progress===1)
 const checkHidden=async()=>{
  await expect(()=>!airQA.world.overview.active)
  const a=await read()
  assert.equal(a.visible,false)
  assert.equal(a.clip,0)
  assert.equal(a.count,0)
  await wait(645)
  assert.equal((await read()).passes,a.passes)
 }
 await page.goto('http://127.0.0.1:5183/?resolution=4k&replay=RPA5753&t=132&sun=day',{waitUntil:'domcontentloaded'})
 await expect(()=>window.airQA?.active?.flying)
 await show()
 await wait(2800)
 await expect(()=>airQA.world.overview.marker.captures>0)
 const rendered=await page.evaluate(()=>{
  const {world:w}=airQA,marker=w.overview.marker
  const pixels=marker.ctx.getImageData(0,0,160,160).data
  return marker.root.classList.contains('rendered')&&marker.serial===w.aircraft.serial&&
   marker.paint===w.aircraft.painted&&pixels.filter((v,i)=>i%4===3&&v>125).length>1450
 })
 assert.ok(rendered)
 const base=await read()
 console.log('Initial',base)
 assert.equal(base.edge,1)
 assert.equal(base.err,0)
 assert.ok(base.credits>0&&base.clip>0)
 await shot('city')
 assert.ok(base.sector>0)
 assert.ok(await $('restoreOverview').isHidden())
 await click('sizeOverview')
 await wait(450)
 assert.ok((await $('lookAround').boundingBox()).width>350)
 await shot('enlarged')
 const checkPosition=async()=>{
  const measured=await page.evaluate(()=>{
   const {world:w,active}=airQA, o=w.overview,C=w.C,V=C.Cartesian3
   const cart=C.Cartographic.fromCartesian(o.camera.positionWC)
   const f=active.sample(),pos=V.fromDegrees(f.lon,f.lat,cart.height)
   const normal=C.Ellipsoid.WGS84.geodeticSurfaceNormal(pos,new V())
   const north=new V(-Math.cos(cart.longitude)*Math.sin(cart.latitude),-Math.sin(cart.longitude)*Math.sin(cart.latitude),Math.cos(cart.latitude))
   return {lat:f.lat,lon:f.lon,framePos:V.distance(pos,o.camera.positionWC),down:V.dot(normal,o.camera.directionWC),north:V.dot(north,o.camera.upWC),
    height:cart.height,extent:o.extent,frustum:o.camera.frustum instanceof C.PerspectiveFrustum,reused:o.reuse.last?.reused}
  })
  console.log('Overhead alignment',measured)
  assert.ok(measured.down<-.99999&&measured.north>.99999&&measured.frustum)
  return measured
 }
 const start=await checkPosition()
 await wait(1650)
 const end=await checkPosition()
 assert.ok(Math.hypot(start.lat-end.lat,start.lon-end.lon)>.0005)
 await click('pause')
 await expect(()=>airQA.world.scene.msaaSamples===4)
 await wait(1050)
 assert.ok((await checkPosition()).framePos<.01)
 await $('lookAround').click()
 await wait(1300)
 await shot('top')
 assert.ok(await page.evaluate(()=>airQA.world.cam.e>87&&Math.cos(airQA.world.scene.camera.heading)>.999))
 await click('sizeOverview')
 await wait(300)
 await shot('top-small')
 for(const [name,x,y,target] of [['west',-.33,0,270],['north',0,-.29,0],['east',.34,0,90],['south',0,.32,180]]){
  const r=await $('lookAround').boundingBox()
  await page.mouse.click(r.x+(.5+x)*r.width,r.y+(.5+y)*r.height)
  await wait(710)
  const heading=await page.evaluate(()=>airQA.world.scene.camera.heading*180/Math.PI)
  assert.ok(Math.abs(((heading-target+540)%360)-180)<1.9,heading+' vs '+target)
  await shot(name)
 }
 const turned=await checkPosition()
 assert.ok(turned.reused>=0)
 await click('layers')
 await page.locator('#sceneSettings .about').click()
 await page.locator('#flightStats summary').click()
 await shot('reuse')
 const info=await $('flightStats').innerText()
 console.log(info)
 assert.ok(info.includes('Last turn')&&info.includes('north up'))
 await click('close')
 await show()
 await page.keyboard.press('h')
 await checkHidden()
 await shot('hidden')
 await page.keyboard.press('h')
 await show()
 await click('dismissOverview')
 await checkHidden()
 assert.ok(await $('restoreOverview').isVisible())
 assert.equal(await $('showOverview').isChecked(),false)
 await shot('dismissed')
 await page.reload({waitUntil:'domcontentloaded'})
 await expect(()=>window.airQA?.active?.flying&&airQA.world?.last?.progress===1)
 await checkHidden()
 await click('restoreOverview')
 await show()
 await shot('restore')
 await $('scrub').focus()
 await page.keyboard.press('o')
 await checkHidden()
 await page.keyboard.press('o')
 await show()
 await click('dismissOverview')
 await click('layers')
 await $('showOverview').check()
 await $('clouds').uncheck()
 await expect(()=>airQA.world.atmo.decks.length===0)
 assert.ok(await page.evaluate(()=>airQA.world.atmo.water.enabled))
 await $('clouds').check()
 await expect(()=>airQA.world.atmo.decks.length>0)
 assert.ok(await page.evaluate(()=>airQA.world.atmo.decks.every((v,i,a)=>i===0||v.x>=a[i-1].x)))
 await $('water').uncheck()
 await expect(()=>!airQA.world.atmo.water.shown)
 await $('water').check()
 await expect(()=>airQA.world.atmo.water.center.z>.99)
 await choose(page,'edges','4')
 await shot('settings')
 await click('layers')
 await show()
 if(await page.evaluate(()=>airQA.active.paused))await click('pause')
 await wait(450)
 assert.equal((await read()).edge,4)
 await click('layers')
 await choose(page,'edges','auto')
 await click('layers')
 await wait(400)
 assert.equal((await read()).edge,1)
 await click('pause')
 await page.setViewportSize({width:1280,height:720})
 await wait(480)
 await click('layers')
 await checkHidden()
 await shot('short-settings')
 await click('layers')
 await show()
 await $('lookAround').focus()
 await page.keyboard.press('ArrowLeft')
 await wait(690)
 const west=await page.evaluate(()=>airQA.world.scene.camera.heading*180/Math.PI)
 assert.ok(Math.abs(west-270)<1.9)
 await page.setViewportSize({width:390,height:844})
 await wait(950)
 await shot('phone')
 const phone=await read()
 console.log('Phone',phone)
 assert.ok(phone.rect.r<390&&phone.rect.t>54&&phone.rect.b<300)
 await click('dismissOverview')
 await checkHidden()
 await shot('phone-closed')
 await click('restoreOverview')
 await show()
 await click('sizeOverview')
 await wait(400)
 await shot('phone-enlarged')
 await page.keyboard.press('Escape')
 await expect(()=>!airQA.world.overview.large)
 await click('layers')
 await checkHidden()
 await shot('phone-settings')
 await choose(page,'scenery','terrain')
 await click('layers')
 await expect(()=>airQA.world.overview.terrain&&airQA.world.scene.globe.show&&airQA.world.overview.groundCount>0)
 await wait(3100)
 const first=await read()
 await shot('terrain-phone')
 assert.equal(first.terrain,true)
 assert.ok(first.clip>0&&first.credits>0&&first.ground>0)
 await page.setViewportSize({width:1344,height:809})
 await click('sizeOverview')
 await expect(()=>airQA.world.overview.buildingCount>0)
 await wait(2350)
 await checkPosition()
 await shot('terrain')
 const mounted=await read()
 assert.ok(mounted.passes>first.passes&&mounted.buildings>0&&mounted.err===0)
 const cell=await $('lookAround').boundingBox()
 await page.mouse.click(cell.x+cell.width*.83,cell.y+cell.height*.5)
 await wait(1420)
 await shot('terrain-turn')
 assert.ok((await checkPosition()).reused>=0)
 await click('layers')
 await choose(page,'lighting','night')
 await click('layers')
 await expect(()=>airQA.world.overview.marker.day<.12)
 await wait(1850)
 await shot('terrain-night')
 await click('layers')
 await choose(page,'lighting','day')
 await click('layers')
 await expect(()=>airQA.world.overview.marker.day>.9)
 await click('dismissOverview')
 await checkHidden()
 await click('restoreOverview')
 await show()
 await expect(()=>airQA.world.overview.groundCount>0)
 await click('sizeOverview')
 await click('layers')
 await choose(page,'scenery','photo')
 await click('layers')
 await show()
 await expect(()=>!airQA.world.overview.terrain&&!airQA.world.overview.groundPass.overhead.length)
 // Cesium can enqueue environment-map work during a secondary traversal.
 // Verify the real scene computes it exactly once, outside that traversal.
 const computed=await page.evaluate(async()=>{
  const {world:w}=airQA,photo=w.photo,o=w.overview,s=w.scene
  const original=photo.updateForPass
  let submitted=false,calls=0,correct=false
  try{
   photo.updateForPass=function(state,options){
    const result=original.call(this,state,options)
    if(o.rendering&&!submitted){
     options.commandList.push({pass:w.C.Pass.COMPUTE,execute(engine){
      calls++;correct=engine===s._computeEngine&&!o.rendering
     }})
     submitted=true
    }
    return result
   }
   o.captured=0
   for(let i=0;i<8;i++)await new Promise(r=>requestAnimationFrame(r))
   return [submitted,calls,correct,!!o.failed]
  }finally{photo.updateForPass=original}
 })
 assert.deepEqual(computed,[true,1,true,false])
 await wait(1200)
 await shot('reopened')
 await page.setViewportSize({width:804,height:390})
 await wait(500)
 await shot('landscape')
 await page.setViewportSize({width:1512,height:875})
 await wait(800)
 await page.mouse.move(840,429)
 await page.mouse.wheel(0,-1950)
 await wait(510)
 for(let i=0;i<5;i++){await page.mouse.wheel(0,-700);await wait(65)}
 await wait(670)
 await shot('detail')
 const last=await read()
 assert.ok(last.clip>0)
 assert.equal(last.err,0)
 console.log('Zoom',last)
 // A secondary pass cannot be allowed to break the primary camera. Throw
 // after Cesium has switched cameras and begun modifying the frame state.
 const restored=await page.evaluate(async()=>{
  const {world:w}=airQA,photo=w.photo,o=w.overview,s=w.scene
  const host='tile.googleapis.com:443',servers=w.C.RequestScheduler.requestsByServer
  const limit=servers[host],fovea=photo.foveatedScreenSpaceError,ratio=s.frameState.pixelRatio
  const credit=s.frameState.creditDisplay,pass=photo.updateForPass
  let restricted=false
  w.turnTime=performance.now()
  o.captured=0
  photo.updateForPass=function(state,options){
   if(o.rendering){
    restricted=servers[host]===18
    state.camera=o.camera
    state.commandList=o.commands
    throw Error('Simulated inset failure')
   }
   return pass.call(this,state,options)
  }
  const frame=()=>new Promise(r=>requestAnimationFrame(r))
  for(let n=0;n<12&&!o.failed;n++)await frame()
  photo.updateForPass=pass
  const from=s.frameState.frameNumber
  for(let n=0;n<12;n++)await frame()
  const state=s.frameState
  return [o.failed,!o.active,!o.rendering,o.toggle.disabled,state.frameNumber>from+2,
   state.creditDisplay===credit,photo.foveatedScreenSpaceError===fovea,state.camera===s.camera,
   state.commandList!==o.commands,servers[host]===limit,state.pixelRatio===ratio,restricted]
 })
 assert.ok(restored.every(Boolean),JSON.stringify(restored))
 await shot('recovered')
 await click('restoreOverview')
 await show()
 await shot('retried')
 assert.ok(await $('message').isHidden())
 await click('back')
 await checkHidden()
 assert.ok(await $('restoreOverview').isHidden())
 await shot('map')
 assert.deepEqual(errors,[])
 console.log('Overhead interaction, visibility, attribution and renderer checks passed')
}finally{
 if(errors.length)console.warn(errors)
 await browser.close()
}
