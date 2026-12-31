// Exercise both active maps in a real browser, with native graphics settings.
import {flightBrowser,local,qaFolder} from './flight-browser.mjs'
import {mkdir} from 'node:fs/promises'
import assert from 'node:assert/strict'
const dir=qaFolder+'/overhead'
await mkdir(dir,{recursive:true})
const browser=await flightBrowser()
const errors=[]
try{
 const page=await browser.newPage({viewport:{width:1512,height:875}})
 const $=s=>page.locator('#'+s),click=s=>$(s).click()
 const wait=ms=>page.waitForTimeout(ms)
 const shot=async label=>{await wait(235);await page.screenshot({path:dir+'/'+label+'.png'})}
 const expect=(fn,v=null)=>page.waitForFunction(fn,v,{timeout:16000})
 page.on('pageerror',err=>errors.push(err.message.split('?')[0].slice(0,100)))
 page.on('console',e=>{
  if(e.text()==='Overhead view unavailable. You can still orbit the aircraft.')return
  if(/overhead view unavailable|rendering interrupted|Flight scene failed|Shader Error|heading symbol|GL_INVALID/i.test(e.text()))errors.push(e.text().split('?')[0].slice(0,135))
 })
 for(const path of ['traffic','find','model-requests','trace','details']){
  await page.route('**/api/'+path+'*',r=>r.fulfill({json:{now:Date.now(),flights:[]}}))
 }
 const read=()=>page.evaluate(()=>{
  const {world:w}=airQA,o=w.overview
  const gl=w.scene.canvas.getContext('webgl2')
  return {draws:o.stats.draws,passes:o.stats.passes,visible:!o.root.hidden,rect:o.bounds,terrain:o.terrain,ground:o.visible.filter(t=>!t.base).length,buildings:o.visible.filter(t=>t.base&&!t.tree).length,
   count:o.selected,credits:document.querySelectorAll('#credits a').length,inset:w.scene.inset?.width,common:w.scene.canvas===w.aircraft.canvas,edge:w.scene.msaaSamples,
   width:gl.drawingBufferWidth,height:gl.drawingBufferHeight,err:gl.getError(),shift:[o.shift.x,o.shift.y],sector:o.wedge.getAttribute('d')?.length}
 })
 const show=()=>expect(()=>airQA.world.overview.active&&airQA.world.overview.selected>0&&airQA.world.last.progress===1)
 const checkHidden=async()=>{
  await expect(()=>!airQA.world.overview.active)
  const a=await read()
  assert.equal(a.visible,false)
  assert.ok(a.common)
  assert.equal(a.count,0)
  await wait(645)
  assert.equal((await read()).passes,a.passes)
 }
 await page.goto(local+'?replay=RPA5753&t=132&sun=day',{waitUntil:'domcontentloaded'})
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
 assert.ok(base.credits>0&&base.inset===896&&base.common)
 await shot('city')
 assert.ok(base.sector>0)
 assert.ok(await $('restoreOverview').isHidden())
 await click('sizeOverview')
 await wait(450)
 assert.ok((await $('lookAround').boundingBox()).width>350)
 await shot('enlarged')
 const checkPosition=async()=>{
  const measured=await page.evaluate(()=>{
   const {world:w,active}=airQA,o=w.overview,f=active.sample()
   // Check both axes against the geodetic normal, independently of the camera's frame builder.
   const lat=f.lat*Math.PI/180,lon=f.lon*Math.PI/180,s=Math.sin(lat),c=Math.cos(lat)
   const u=Math.cos(lon),v=Math.sin(lon),a=6378137,b=6356752.314245
   const h=o.height,r=Math.hypot(a*c,b*s)
   const {eye:p,direction:d,up:n}=o.view
   return {lat:f.lat,lon:f.lon,framePos:Math.hypot(p.x-(a*a/r+h)*c*u,p.y-(a*a/r+h)*c*v,p.z-(b*b/r+h)*s),
    down:d.x*c*u+d.y*c*v+d.z*s,north:-n.x*s*u-n.y*s*v+n.z*c,
    height:h,extent:o.extent,frustum:o.camera.isPerspectiveCamera,reused:o.reuse.last?.reused}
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
 assert.ok(await page.evaluate(()=>airQA.world.cam.e>87&&Math.cos(Math.atan2(-airQA.world.camera.position.x,airQA.world.camera.position.z))>.999))
 await click('sizeOverview')
 await wait(300)
 await shot('top-small')
 for(const [name,x,y,target] of [['west',-.33,0,270],['north',0,-.29,0],['east',.34,0,90],['south',0,.32,180]]){
  const r=await $('lookAround').boundingBox()
  await page.mouse.click(r.x+(.5+x)*r.width,r.y+(.5+y)*r.height)
  await wait(710)
  const heading=await page.evaluate(()=>Math.atan2(-airQA.world.camera.position.x,airQA.world.camera.position.z)*180/Math.PI)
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
 await $('edges').selectOption('4')
 await shot('settings')
 await click('layers')
 await show()
 if(await page.evaluate(()=>airQA.active.paused))await click('pause')
 await wait(450)
 assert.equal((await read()).edge,4)
 await click('layers')
 await $('edges').selectOption('auto')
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
 const west=await page.evaluate(()=>Math.atan2(-airQA.world.camera.position.x,airQA.world.camera.position.z)*180/Math.PI)
 assert.ok(Math.abs((west+360)%360-270)<1.9)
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
 assert.ok(await $('sceneryChoice').isHidden())
 await click('layers')
 await expect(()=>airQA.world.overview.terrain&&airQA.world.overview.visible.some(t=>!t.base))
 await wait(3100)
 const first=await read()
 await shot('terrain-phone')
 assert.equal(first.terrain,true)
 assert.ok(first.inset===896&&first.common&&first.credits>0&&first.ground>0)
 await page.setViewportSize({width:1344,height:809})
 await click('sizeOverview')
 await expect(()=>airQA.world.overview.visible.some(t=>t.base&&!t.tree))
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
 await $('lighting').selectOption('night')
 await click('layers')
 await expect(()=>airQA.world.overview.marker.day<.12)
 await wait(1850)
 await shot('terrain-night')
 await click('layers')
 await $('lighting').selectOption('day')
 await click('layers')
 await expect(()=>airQA.world.overview.marker.day>.9)
 await click('dismissOverview')
 await checkHidden()
 await click('restoreOverview')
 await show()
 await expect(()=>airQA.world.overview.visible.some(t=>!t.base))
 await click('sizeOverview')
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
 assert.ok(last.inset===896&&last.common)
 assert.equal(last.err,0)
 console.log('Zoom',last)
 // Throw after binding the inset render target. The flight must keep
 // running in the same context and restore its viewport and clear policy.
 const restored=await page.evaluate(async()=>{
  const {world:w}=airQA,o=w.overview,s=w.scene,r=s.renderer
  const render=w.surface.render,previous=r.getRenderTarget(),clear=r.autoClear
  const viewport=r.getViewport(s.previous.clone())
  let injected=false
  w.surface.render=function(renderer,view,inset,sun){
   if(inset){
    injected=renderer.getRenderTarget()===s.inset
    throw Error('Simulated inset failure')
   }
   return render.call(this,renderer,view,inset,sun)
  }
  const frame=()=>new Promise(resolve=>requestAnimationFrame(resolve))
  try{
   o.captured=0
   w.replayFrames.reset()
   for(let n=0;n<24&&!o.failed;n++)await frame()
  }finally{w.surface.render=render}
  const before=s.draws
  w.target.a+=35
  for(let n=0;n<24;n++)await frame()
  return [injected,o.failed,!o.active,o.toggle.disabled,s.draws>before+2,
   r.getRenderTarget()===previous,r.autoClear===clear,r.getViewport(s.previous.clone()).equals(viewport)]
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
