// Local dev browser check. A valid read-only ion configuration is needed
// for the two Google surfaces. Never print configuration or provider URLs.
import assert from 'node:assert/strict'
import {chromium} from 'playwright'
import {choose} from './choose.mjs'

const host='http://127.0.0.1:5183'
const replay=host+'/?replay=RPA5753&t=132&pause=1&weather=off&sun=day'
const browser=await chromium.launch({channel:'chrome',args:['--enable-gpu','--use-angle=metal','--mute-audio']})
const page=await browser.newPage({viewport:{width:1440,height:810},reducedMotion:'reduce'})
page.setDefaultTimeout(45000)
let errors=0,config=0,cesium=0,google=0,ion=0
const assets=new Set()
page.on('pageerror',()=>errors++)
page.on('request',req=>{
 const {hostname,pathname,search}=new URL(req.url())
 if(pathname==='/api/config'&&!search)config++
 if(pathname==='/cesium/Cesium.js')cesium++
 if(hostname.endsWith('.cesium.com'))ion++
 if(hostname==='api.cesium.com')assets.add(pathname)
 if(hostname==='tile.googleapis.com')google++
})
const value=id=>page.locator('#'+id).evaluate(el=>el.value)
const click=id=>page.locator('#'+id).click()
const open=url=>page.goto(url,{waitUntil:'domcontentloaded'})
async function ready(engine,mode){
 await page.waitForFunction(([engine,mode])=>{
  const {world:w,active:a}=window.airQA??{}
  return a?.flying&&!a.switching&&w?.last?.progress===1&&w.engine===engine&&w.mode===mode
 },[engine,mode])
 assert.equal(await value('flightEngine'),engine)
 assert.equal(await page.locator('#sceneryChoice').evaluate(el=>el.hidden),engine==='open')
 assert.equal(await value('scenery'),mode)
 const q=new URL(page.url()).searchParams
 assert.equal(q.get('engine'),engine)
 assert.equal(q.get('replay'),'RPA5753')
 assert.equal(q.get('t'),'132')
 assert.equal(q.get('pause'),'1')
}
async function buffers(resolution){
 await choose(page,'flightResolution',resolution)
 const [width,height]=resolution==='4k'?[3840,2160]:[1920,1080]
 await page.waitForFunction(([w,h])=>{
  const {scene,aircraft}=airQA.world
  return [scene.canvas,aircraft.canvas].every(c=>c.width===w&&c.height===h)
 },[width,height])
 assert.equal(new URL(page.url()).searchParams.get('resolution'),resolution)
}
const snapshot=()=>page.evaluate(()=>{
 const {active:a,world:w}=airQA
 return [a.track.current.id,a.ms,a.paused,w.target,w.aircraft.painted,w.atmo.lighting,w.atmo.enabled,w.overview.radiusScale]
})
async function directions(){
 const pos=()=>page.evaluate(()=>[airQA.world.target.a,airQA.world.target.e])
 for(const [x,y,key] of [[100,0,'Right'],[-100,0,'Left'],[0,-60,'Up'],[0,60,'Down']]){
  const i=x?0:1,sign=Math.sign(x||y)
  const before=await pos()
  await page.mouse.move(700,400)
  await page.mouse.down()
  await page.mouse.move(700+x,400+y,{steps:5})
  await page.mouse.up()
  const after=await pos()
  assert.equal(Math.sign(after[i]-before[i]),sign)
  await page.locator('#orbit').focus()
  await page.keyboard.press('Arrow'+key)
  assert.equal(Math.sign((await pos())[i]-after[i]),sign)
 }
}
try{
 await open(host)
 await page.locator('#engine').waitFor()
 assert.equal(await value('engine'),'cesium')
 assert.equal(await page.locator('#engine span').textContent(),'Cesium ion (Full)')
 assert.equal(await value('resolution'),'1080p')
 await click('engine')
 await page.keyboard.type('opti')
 await page.keyboard.press('Enter')
 assert.equal(await value('engine'),'open')
 assert.equal(await page.locator('#displayControls input').count(),0)
 await page.evaluate(()=>localStorage.setItem('3dair.openGoogle','1'))
 await open(replay)
 await ready('open','terrain')
 assert.deepEqual([config,cesium,ion,google],[0,0,0,0])
 await buffers('4k')
 await buffers('1080p')
 await directions()
 const initial=await snapshot()
 await click('layers')
 assert.ok(await page.locator('#scenery').isHidden())
 await click('layers')
 assert.deepEqual([config,cesium,ion,google],[0,0,0,0])
 await choose(page,'flightEngine','cesium')
 await ready('cesium','photo')
 assert.ok(assets.has('/v1/assets/2275207/endpoint'))
 assert.ok(google>0)
 assert.deepEqual(await snapshot(),initial)
 await choose(page,'scenery','terrain')
 await ready('cesium','terrain')
 await choose(page,'scenery','photo')
 await ready('cesium','photo')
 await buffers('4k')
 await buffers('1080p')
 await directions()
 await choose(page,'flightEngine','open')
 await ready('open','terrain')
 assert.deepEqual(await snapshot(),initial)
 await click('back')
 assert.equal(await value('engine'),'open')
 console.log('Passed both engines, both resolutions, orbit directions, ion access and replay continuity.')
 // Start a new document with the old hybrid URL and a saved preference.
 // The app must normalize the link before it requests configuration or tiles.
 config=cesium=ion=google=0
 await open(replay+'&engine=open&terrain=photo')
 await ready('open','terrain')
 assert.equal(new URL(page.url()).searchParams.get('terrain'),'terrain')
 assert.deepEqual([config,cesium,ion,google],[0,0,0,0])
 console.log('Passed old links and saved preferences without any Cesium or Google 3D requests.')
 // A locator auto-waits for a transition to finish, which can hide an
 // unclickable Map button. Hold the script until a real click cancels.
 const script='**/cesium/Cesium.js'
 const pending=page.waitForRequest(script)
 let release
 const gate=new Promise(resolve=>{release=resolve})
 await page.route(script,async route=>{await gate;await route.continue()},{times:1})
 await choose(page,'flightEngine','cesium')
 await pending
 const button=await page.locator('#back').boundingBox()
 await page.mouse.click(button.x+button.width/2,button.y+button.height/2)
 const cancelled=await page.evaluate(()=>!airQA.active&&!airQA.world)
 release()
 assert.equal(cancelled,true)
 await page.waitForFunction(()=>window.Cesium)
 assert.equal(await value('engine'),'open')
 assert.equal(await page.locator('#earth canvas').count(),0)
 assert.equal(errors,0)
 console.log('Passed cancellation during engine startup and ignored the delayed script.')
}finally{await browser.close()}
