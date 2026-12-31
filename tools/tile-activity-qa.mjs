import {flightBrowser,local,qaFolder,sceneryRequest} from './flight-browser.mjs'
import {mkdir} from 'node:fs/promises'
import assert from 'node:assert/strict'
import {replayAt} from '../src/motion.js'
import ual from '../public/data/ual441.json' with {type:'json'}

const dir=qaFolder+'/tile-ui/'
await mkdir(dir,{recursive:true})
const browser=await flightBrowser()
const issues=[]
try{
 const page=await browser.newPage({viewport:{width:1512,height:875}})
 const $=s=>page.locator('#'+s),click=s=>$(s).click()
 const wait=ms=>page.waitForTimeout(ms)
 const shot=async label=>{await wait(250);await page.screenshot({path:dir+label+'.png'})}
 const expect=(fn,v=null)=>page.waitForFunction(fn,v,{timeout:35000})
 page.on('pageerror',err=>issues.push(err.message.split('?')[0].slice(0,100)))
 page.on('console',e=>{if(/overhead view unavailable|rendering interrupted|Flight scene failed|Shader Error|GL_INVALID/i.test(e.text()))issues.push(e.text().split('?')[0].slice(0,125))})
 for(const path of ['traffic','find','model-requests','trace','details']){
  await page.route('**/api/'+path+'*',r=>r.fulfill({json:{now:Date.now(),flights:[]}}))
 }
 let traffic=0
 page.context().on('request',request=>{if(sceneryRequest(request))traffic++})
 await page.addInitScript(()=>localStorage.setItem('3dair.overview','off'))
 await page.goto(local+'?replay=RPA5753&t=132&pause=1&sun=day&tiles=globe',{waitUntil:'domcontentloaded'})
 await expect(()=>document.getElementById('globeStatus').innerText.includes('Ready'))
 const globe=await $('globeStatus').innerText()
 assert.ok(globe.includes('0 flight tiles'))
 assert.ok(await $('flightTools').isHidden())
 const pre=await page.evaluate(()=>{
  const w=airQA.world
  return {draws:w.overview.stats.draws,active:w.overview.active,complete:w.overview.complete,primary:w.surface.selection.length>0,kept:localStorage.getItem('3dair.overview')}
 })
 assert.ok(pre.active&&!pre.primary&&pre.kept==='off')
 await shot('globe')
 const b=await $('lookAround').boundingBox()
 await page.mouse.click(b.x+b.width*.22,b.y+b.height*.24)
 await wait(820);await shot('rotate')
 const before=traffic
 await click('revealFlight')
 await expect(()=>airQA.world.activity?.hold&&airQA.world.activity.main.size>0)
 await expect(()=>document.getElementById('tileActivity').innerText.includes('Paused'))
 await shot('held')
 const angles=()=>page.evaluate(()=>{let {a,e}=airQA.world.cam;return {a,e}})
 for(const [name,dx,dy] of [['right',93,0],['up',0,-93],['left',-93,0],['down',0,93]]){
  const first=await angles()
  await page.mouse.move(739,425)
  await page.mouse.down()
  await page.mouse.move(739+dx,425+dy,{steps:10})
  await wait(670)
  const after=await angles()
  await shot(name)
  await page.mouse.up()
  assert.ok(dx?Math.sign(dx)*(after.a-first.a)>18:Math.sign(dy)*(after.e-first.e)>15)
  console.log(name,after)
 }
 await $('orbit').focus()
 for(const [key,axis,sign] of [['ArrowUp','e',-1],['ArrowRight','a',1],['ArrowDown','e',1],['ArrowLeft','a',-1]]){
  const before=(await angles())[axis]
  await page.keyboard.press(key)
  await wait(450)
  assert.ok(((await angles())[axis]-before)*sign>5,key)
 }
 await click('activityInfo')
 await shot('held-help')
 await click('activityInfo')
 for(const [width,height] of [[320,568],[667,375]]){
  await page.setViewportSize({width,height})
  await shot('held-'+width)
  const action=await $('tileTest').boundingBox(),card=await $('card').boundingBox()
  assert.ok(action.y+action.height<=card.y)
 }
 await page.setViewportSize({width:1512,height:875})
 await wait(330)
 assert.equal(traffic,before)
 assert.equal(await $('tileTest').innerText(),'Load full detail')
 await click('tileTest')
 await expect(()=>airQA.world.activity&&!airQA.world.activity.hold&&airQA.world.surface.settled)
 await wait(2250)
 await shot('full')
 assert.ok(traffic>before)
 await click('activityInfo');await shot('full-help');await click('activityInfo')
 console.log((await $('tileActivity').innerText()).replaceAll('\n',' '))
 const initialAngle=await angles()
 await click('tileTest');await wait(3000);await shot('out')
 assert.equal(await $('tileTest').innerText(),'Return')
 assert.ok(Math.abs((await angles()).a-initialAngle.a)>179)
 await click('tileTest');await wait(2400);await shot('back')
 const returned=await page.evaluate(()=>airQA.world.activity.read())
 console.log('Return',returned)
 assert.ok(returned.reused>returned.original*.9)
 assert.ok(Math.abs((await angles()).a-initialAngle.a)<.1)
 await click('closeActivity')
 assert.ok(await $('tileActivity').isHidden())
 await click('layers');await shot('layers');await click('showActivity')
 await wait(460)
 assert.ok(await $('tileActivity').isVisible())
 assert.ok((await page.evaluate(()=>airQA.world.activity.read().only))>0)
 await shot('watch')
 const finished=await page.evaluate(()=>airQA.world.overview.stats.draws)
 await wait(2050)
 const later=await page.evaluate(()=>airQA.world.overview.stats.draws)
 console.log('Globe',globe,pre,'idle',finished,later)
 assert.ok(later-finished<=1)
 await page.keyboard.press('o');await shot('closed')
 assert.ok(await $('overview').isHidden())
 assert.ok((await $('tileActivity').innerText()).includes('Off'))
 await click('restoreOverview')
 await expect(()=>airQA.world.overview.active&&airQA.world.activity.globe.size>0)
 await click('sizeOverview');await wait(670)
 assert.ok(await page.evaluate(()=>airQA.world.overview.stats.draws)>later)
 await shot('enlarged');await click('sizeOverview')
 await page.keyboard.press('t');assert.ok(await $('tileActivity').isHidden())
 await page.keyboard.press('t');assert.ok(await $('tileActivity').isVisible())
 await page.keyboard.press('h');assert.ok(await $('tileActivity').isHidden())
 await page.keyboard.press('h');await wait(300)
 await click('pause');await wait(1200)
 const start=await page.evaluate(()=>airQA.world.overview.stats.draws)
 await wait(1200)
 assert.ok(await page.evaluate(()=>airQA.world.overview.stats.draws)>start)
 await click('pause')
 for(const [width,height] of [[390,844],[320,568],[667,375],[844,390],[1280,720]]){
  await page.setViewportSize({width,height})
  await wait(335);await shot('size-'+width)
  const bounds=await page.evaluate(()=>['tileActivity','card','overview'].map(id=>{const el=document.getElementById(id),r=el.getBoundingClientRect();return {x:r.x,y:r.y,r:r.right,b:r.bottom,scroll:el.scrollHeight-el.clientHeight,overflow:el.scrollWidth-el.clientWidth}}))
  const [tile,card,overview]=bounds
  console.log(width,'bounds',JSON.stringify(bounds))
  assert.ok(tile.b<=card.y+1&&tile.r<=overview.x+1&&tile.overflow<2)
 }
 await page.setViewportSize({width:1512,height:875})
 await click('layers')
 assert.ok(await $('sceneryChoice').isHidden())
 assert.ok(await $('activityChoice').isVisible())
 assert.ok(await $('showActivity').isChecked())
 await click('layers')
 const popup=page.waitForEvent('popup')
 await click('globeTest')
 const launched=await popup
 await launched.waitForLoadState('domcontentloaded')
 const p=new URL(launched.url()).searchParams
 assert.equal(p.get('tiles'),'globe')
 assert.equal(p.get('pause'),'1')
 assert.equal(p.get('replay'),'RPA5753')
 await launched.close()
 await click('back')
 assert.ok(await $('tileActivity').isHidden())
 await wait(650)
 await shot('map')
 // Exercise live-mode controls with a moving fixture. Keep actual scenery
 // requests and the renderer, without consuming the regional traffic quota.
 const followStart=Date.now()
 const follow=route=>{
  const now=Date.now(),f={...replayAt(ual.points,348000+now-followStart),at:now-350}
  return route.fulfill({json:{now,flights:[f],remaining:300}})
 }
 await page.route('**/api/find*',follow)
 await page.route('**/api/traffic*',follow)
 await page.goto(local+'?flight=UAL441&sun=day&tiles=globe',{waitUntil:'domcontentloaded'})
 await expect(()=>window.airQA?.active?.flying&&airQA.world.activity?.globe.size>0&&document.getElementById('globeStatus').innerText.includes('Following flight'))
 const entry=await page.evaluate(()=>airQA.active.sample().lat)
 await shot('moving-globe')
 assert.equal(await page.evaluate(()=>airQA.world.activity.mainBefore),0)
 await click('revealFlight')
 await expect(()=>airQA.world.activity?.phase==='reveal'&&airQA.world.activity.main.size>0)
 await wait(1200)
 assert.equal(await page.evaluate(()=>airQA.world.activity.hold),false)
 assert.notEqual(await page.evaluate(()=>airQA.active.sample().lat),entry)
 assert.ok(!(await $('tileActivity').innerText()).includes('Load full detail'))
 await shot('moving-reveal')
 await page.keyboard.press('t')
 await click('back')
 await expect(()=>!airQA.active&&!airQA.world.surface&&!airQA.world.activity)
 assert.deepEqual(issues,[])
 console.log('Verified')
}finally{await browser.close()}
