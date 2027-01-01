import {choose} from './choose.mjs'
/** Real WebGL and DOM, with the recorded traffic fixture used only for
 * deterministic UI testing. This route interception is never shipped. */
import {chromium} from 'playwright'
import assert from 'node:assert/strict'
import fs from 'node:fs/promises'
import path from 'node:path'
if(process.argv.includes('--phone')){
 await import('./phone-qa.mjs')
 process.exit(0)
}
// A split-screen tablet still gets the complete touch controls in Air mode.
const narrowTouch=process.argv.includes('--narrow')
const directory='.local/qa/'+(narrowTouch?'test-narrow':'test-ui')
await fs.mkdir(directory,{recursive:true})
const browser=await chromium.launch({channel:'chrome',headless:true})
const view=narrowTouch?{width:390,height:844}:{width:1440,height:890}
const page=await browser.newPage({viewport:view,isMobile:narrowTouch,hasTouch:narrowTouch,deviceScaleFactor:1})
page.setDefaultTimeout(7500)
const errors=[]
const safe=x=>x.replace(/eyJ[\w.-]{30,}/g,'[token]').replace(/\?[^\s]+/g,'').slice(0,275)
page.on('pageerror',e=>errors.push(safe(e.message)))
page.on('console',e=>{if(e.type()==='error'||/Regional night lighting unavailable|Overhead view unavailable|rendering interrupted|GL_INVALID|heading symbol/i.test(e.text()))errors.push(safe(e.text()))})
const loc=s=>page.locator(s)
const press=key=>page.keyboard.press(key)
const click=selector=>narrowTouch?loc(selector).tap():loc(selector).click()
const shot=async label=>{await page.screenshot({path:path.join(directory,label+'.png')});console.log('PASS',label)}
const wait=ms=>page.waitForTimeout(ms)
const state=fn=>page.evaluate(fn)
const ready=()=>page.waitForFunction(()=>window.airQA?.world?.last?.progress>=1,null,{timeout:37000})
const hidden=async s=>assert.equal(await loc(s).isVisible(),false,s)
const visible=async s=>assert.equal(await loc(s).isVisible(),true,s)
const fit=async s=>{
 const r=await loc(s).boundingBox()
 assert(r&&r.x>=-.2&&r.y>=-.2&&r.x+r.width<=view.width+.5&&r.y+r.height<=view.height+.5,s+' outside viewport '+JSON.stringify(r))
}
const checkReturned=async()=>{
 await page.waitForFunction(()=>!window.airQA.active&&window.airQA.atlas.map.dragging.enabled())
 await hidden('#back');await visible('#searchBox');await hidden('#card')
 await visible('#creator')
}
const region=JSON.parse(await fs.readFile('.local/inspect/ny.json'))
const rec=JSON.parse(await fs.readFile('public/data/dal988.json')).points
const current=f=>({...f,at:Date.now()-400})
let queries=[]
await page.route('**/api/**',async route=>{
 const u=new URL(route.request().url()),id=u.searchParams.get('q')
 if(u.pathname==='/api/model-requests')return route.fulfill({json:{ok:true,entries:[]}})
 // The roads worker consumes binary geometry. Only mock the JSON traffic APIs.
 if(!['/api/traffic','/api/find','/api/trace','/api/details','/api/stations'].includes(u.pathname))return route.continue()
 let json={}
 if(u.pathname==='/api/traffic'){
  const now=Date.now(),flights=region.flights.map(current)
  json={now,flights}
 }
 if(u.pathname==='/api/find'){
  queries.push([u.searchParams.get('by'),id])
  const f=region.flights.find(a=>[a.call,a.reg,a.id].includes(id))||rec.find(a=>[a.call,a.reg,a.id].includes(id))
  json={now:Date.now(),flights:f?[current(f)]:[]}
 }
 if(u.pathname==='/api/trace')json={points:[]}
 return route.fulfill({json})
})
try{
 await page.goto('http://127.0.0.1:5183/',{waitUntil:'domcontentloaded'})
 await page.waitForFunction(()=>window.airQA?.atlas.visible().length>4)
 await wait(1500)
 await fit('#lookup');await fit('#mapButtons');await fit('#live');await fit('#displayControls')
 assert.equal(await loc('#brand').innerText(),'3DAir')
 assert.equal((await loc('footer #creator').innerText()).replace(/\s+/g,' '),'Created by Tokens4Humanity')
 await fit('#sources');await fit('#creator')
 await shot('start')
 if(!narrowTouch){
  await press('/')
  assert(await state(()=>document.activeElement.id==='query'))
  await loc('#query').fill('N782YX')
  await page.waitForFunction(()=>document.querySelector('#matches').textContent.includes('United Express'))
  assert.match(await loc('#matches').textContent(),/Embraer 175/)
  await press('ArrowDown');assert.equal(await loc('#query').getAttribute('aria-activedescendant'),'result-0')
  await shot('registration')
  await press('Escape')
  await hidden('#matches')
  await click('#query');await loc('#query').fill('KJFK')
  await page.waitForFunction(()=>document.querySelector('#matches').textContent.includes('JFK · KJFK'))
  await shot('airport')
  await press('Escape')
  await click('#query');await loc('#query').fill('ZZZ9998');await press('Enter')
  await page.waitForFunction(()=>document.querySelector('#message').textContent.includes('No live match'))
  await shot('not-found')
  assert.deepEqual(queries.slice(-2),[['call','ZZZ9998'],['reg','ZZZ9998']])
  await click('#query');await loc('#query').fill('DL 988')
  assert.match(await loc('#matches').textContent(),/DAL988/)
  await press('Enter');await page.waitForFunction(()=>window.airQA.active!=null)
  await click('#back');await checkReturned()
  assert.deepEqual(queries.at(-1),['call','DAL988'])
  await wait(1100);await checkReturned()
  console.log('PASS cancel while loading')
  await click('#regions');await fit('#matches')
  assert.equal(await loc('#matches button').count(),8)
  await press('Escape')
  await click('#plus');await click('#minus')
  await click('#settings')
  await loc('#allTraffic').check();await loc('#spacing').uncheck();await loc('#labels').check()
  await wait(250);await shot('options')
  await loc('#allTraffic').uncheck();await loc('#labels').uncheck();await loc('#spacing').check()
  await click('#settings')
  await wait(420)
  const target=await state(()=>window.airQA.atlas.visible().find(t=>t.valid&&t.x>160&&t.x<1180&&t.y>130&&t.y<700))
  assert(target,'expected an interactive aircraft')
  await page.mouse.move(target.x,target.y);await wait(140)
  await visible('#hover');await fit('#hover');await shot('hover')
  await page.mouse.click(target.x,target.y)
  await page.waitForFunction(()=>window.airQA.active)
  await press('Escape');await checkReturned()
  await wait(500)
  await click('#query');await loc('#query').fill('N782YX');await press('Enter')
  await ready()
  await page.waitForFunction(()=>document.getElementById('flightNote').textContent.includes('matched E75L'))
  assert.equal(await state(()=>window.airQA.active.id.paint),'UAL')
  await shot('registration-flight')
  await click('#back');await checkReturned()
 }
 await click('#settings');await click('#replay')
 await visible('#matches');await fit('#matches');await shot('replays')
 const replay=narrowTouch?'United 1558':'Delta 1226'
 await loc('#matches button').filter({hasText:replay})[narrowTouch?'tap':'click']()
 await ready();await wait(1300)
 await fit('#card');await fit('#credits');await fit('#flightTools')
 await hidden('#sources')
 await click('#pause')
 const frozen=await state(()=>window.airQA.active.ms)
 await wait(500);assert.equal(await state(()=>window.airQA.active.ms),frozen)
 await click('#fold');await hidden('.readings');await visible('#scrub');await click('#fold');await visible('.readings')
 await loc('#scrub').fill(narrowTouch?'.74':'.97')
 await wait(1500)
 assert(Math.abs(await state(()=>window.airQA.active.ms/window.airQA.active.duration)-(narrowTouch?.74:.97))<.002)
 await shot('seek')
 await click('#pause');await wait(500);await click('#pause')
 assert(await state(()=>window.airQA.active.paused))
 await click('#view');await fit('#cameras');await shot('camera-menu')
 await click('[data-camera=tail]');await wait(1200)
 assert(Math.abs(await state(()=>window.airQA.world.cam.a)+153)<1)
 await shot('chase')
 if(narrowTouch){
  const session=await page.context().newCDPSession(page)
  const event=(type,points)=>session.send('Input.dispatchTouchEvent',{type,touchPoints:points.map(([x,y],id)=>({x,y,id}))})
  await event('touchStart',[[132,345],[230,345]])
  await event('touchMove',[[112,345],[254,345]])
  await event('touchMove',[[105,345],[271,345]])
  await event('touchEnd',[])
  await wait(420)
  assert((await state(()=>window.airQA.world.target.z))<1)
  await event('touchStart',[[110,290]])
  await event('touchMove',[[151,325]])
  await event('touchMove',[[180,337]])
  await event('touchEnd',[])
  assert((await state(()=>window.airQA.world.target.a))<-155)
  await shot('touch')
 }else{
  await loc('#orbit').focus()
  await press('ArrowRight');await press('ArrowUp');await press('=')
  assert(await state(()=>window.airQA.world.target.a>-153&&window.airQA.world.target.e<11&&window.airQA.world.target.z<1))
  await page.mouse.dblclick(760,415);await wait(950)
  assert(Math.abs(await state(()=>window.airQA.world.cam.a)+52)<1)
  await click('#expand')
  await page.waitForFunction(()=>document.fullscreenElement!=null)
  await click('#expand');await page.waitForFunction(()=>!document.fullscreenElement)
 }
 await click('#layers');await fit('#sceneSettings')
 await choose(page,'lighting','day')
 await loc('#clouds').uncheck();await loc('#paint').uncheck();await choose(page,'flightResolution','4k')
 await wait(950);await shot('bare')
 assert(await state(()=>!window.airQA.world.aircraft.painted&&!window.airQA.world.atmo.enabled&&Math.max(window.airQA.world.aircraft.canvas.width,window.airQA.world.aircraft.canvas.height)<=3840&&window.airQA.world.resolution==='4k'))
 await loc('#paint').check();await choose(page,'flightResolution','1080p')
 if(!narrowTouch){
  await choose(page,'lighting','night')
  await click('#layers')
  await page.waitForFunction(()=>{
   const {lights,roads}=window.airQA.world.atmo.night
   return lights.shown&&lights.center.z>.99&&roads.shown&&roads.center.z>.99&&!!roads.release
  },null,{timeout:24000})
  const release=await state(()=>window.airQA.world.atmo.night.roads.release)
  assert.match(release,/^\d{4}-\d{2}-\d{2}\.\d+$/)
  console.log('Roads',release)
  await shot('night')
  await click('#layers')
 }
 await choose(page,'lighting','golden')
 await loc('#clouds').check()
 await click('#sceneSettings .about');await visible('#info');await fit('#info')
 await shot('attribution')
 await click('#flightStats summary')
 await loc('#flightStats dl').filter({hasText:'Recorded flight'}).waitFor()
 const snapshot=await loc('#flightStats dl').innerText()
 assert.match(snapshot,/WebGL 2/)
 assert.match(snapshot,/\d+ × \d+ · \d+ fps/)
 assert.doesNotMatch(snapshot,/undefined|NaN|Last quota|requests left/)
 await fit('#flightStats')
 await shot('signal')
 await click('#close')
 await click('#view');await click('#clean')
 await hidden('#card');await visible('#credits')
 if(narrowTouch)await page.touchscreen.tap(188,309);else await press('h')
 await visible('#card')
 if(!narrowTouch){
  await click('#layers');await choose(page,'scenery','terrain')
  await page.waitForFunction(()=>window.airQA.world.scene.globe.show&&window.airQA.world.buildings!=null,null,{timeout:18000})
  await click('#layers');await wait(3500);await shot('terrain')
  assert.ok(await state(()=>window.airQA.world.overview?.active&&window.airQA.world.overview?.groundCount>0),errors.join('\n')||'Missing terrain camera')
  await click('#layers');await choose(page,'scenery','photo')
  await click('#layers')
 }
 await click('#back');await checkReturned()
 await wait(750);await shot('return')
 assert.deepEqual(errors,[])
 console.log('ALL CHECKS PASSED',narrowTouch?'narrow tablet':'desktop')
}catch(e){
 console.error(safe(e.stack),errors)
 await shot('failed');process.exitCode=1
}finally{await browser.close()}
