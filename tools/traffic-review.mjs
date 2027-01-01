import {chromium} from 'playwright'
import assert from 'node:assert/strict'
import fs from 'node:fs/promises'
import {diff,greatCircle,aircraftAltitude as alt,project} from '../src/motion.js'
const [name='traffic',source='atl-normalized',a='EDV5128',b='DAL1214',screen='4k']=process.argv.slice(2)
const fixture=JSON.parse(await fs.readFile('.local/inspect/'+source+'.json'))
const own=fixture.flights.find(f=>f.call===a),oth=fixture.flights.find(f=>f.call===b)
const x=project(own,fixture.now),y=project(oth,fixture.now)
const {km,bearing}=greatCircle(x,y)
const angle=diff(x.heading,bearing+180+18)
const elevation=Math.atan2(alt(x)-alt(y),km*1000)*180/Math.PI-6
console.log('camera',angle,elevation,a,b,km)
const browser=await chromium.launch({channel:'chrome',headless:true,args:['--enable-gpu','--use-angle=metal']})
const page=await browser.newPage({viewport:screen==='4k'?{width:3840,height:2160}:{width:1512,height:890},reducedMotion:'reduce'})
const errors=[]
page.on('pageerror',err=>{errors.push(err.message);console.log(err.message.split('?')[0].slice(0,320))})
page.on('console',e=>{if(['warning','error'].includes(e.type()))console.log(e.text().split('?')[0].slice(0,220))})
const snaps=[]
const shot=async n=>{
 const detail=await page.evaluate(()=>{
  let {nearby:n,aircraft:ac}=window.airQA.world
  const w=window.airQA.world
  return {tiles:[w.photo?.statistics?.selected,w.photo?.statistics?.numberOfPendingRequests,w.photo?.tilesLoaded,w.failedTiles],slots:n.slots.map(s=>[s.track?.current?.call,s.shown,s.failed,s.captures,s.n,Array.from(Object.values(s.bounds))]),labels:[...document.querySelectorAll('.geolabel.traffic')].map(e=>e.innerText),width:ac.canvas.width,draw:ac.renderer.info.render.triangles}
 })
 snaps.push(detail);console.log(n,JSON.stringify(detail))
 await page.screenshot({path:'.local/qa/'+name+'-'+n+'.png'})
}
try{
 const shift=Date.now()-fixture.now
 fixture.now+=shift
 fixture.flights.forEach(f=>f.at+=shift)
 await page.route('**/api/traffic?*',r=>r.fulfill({json:fixture}))
 await page.route('**/api/details?*',r=>r.fulfill({json:{}}))
 await page.route('**/api/trace?*',r=>r.fulfill({json:{points:[]}}))
 await page.goto('http://127.0.0.1:5183/?resolution='+(screen==='4k'?'4k':'1080p'),{waitUntil:'domcontentloaded'})
 await page.waitForFunction(()=>window.airQA?.atlas.records().length>0)
 await page.evaluate(async({own,angle,elevation,now})=>{
  const {world:w,select}=window.airQA
  document.getElementById('names3d').checked=true
  await select(own)
  // Freeze the recorded aircraft samples only. Cesium still needs real time
  // to schedule imagery. This fixture never enters the app distribution.
  const aq=window.airQA
  for(const tr of [aq.active.track,...Array.from(w.nearby.source.tracks.values(),p=>p.track)]){
   const report=tr.sample(now)
   tr.sample=()=>report
  }
  w.atmo.enabled=false;w.atmo.lighting='day'
  w.cam={a:angle,e:elevation,z:1.55};w.target={...w.cam}
 },{own,angle,elevation,now:fixture.now})
 await page.waitForFunction(id=>window.airQA.world.nearby.slots.some(s=>s.track?.current?.id===id&&s.shown&&s.bounds.w>0),oth.id,{timeout:16000})
 await page.waitForFunction(()=>window.airQA.world.photo?.tilesLoaded,null,{timeout:11500}).catch(()=>{})
 await page.waitForTimeout(1800)
 await shot('traffic')
 assert.ok(snaps[0].slots.some(x=>x[0]===b&&x[1]&&!x[2]))
 await page.locator('#layers').click()
 await page.locator('#names3d').uncheck()
 await page.locator('#layers').click()
 await page.waitForTimeout(350)
 await shot('no-labels')
 // Move the real orbit controller enough to change direction while retaining
 // the second aircraft. Verify projection follows the pointer immediately.
 await page.mouse.move(911,422);await page.mouse.down()
 await page.mouse.move(937,420,{steps:9});await page.mouse.up()
 await page.mouse.wheel(0,-270)
 await page.waitForTimeout(730)
 await shot('orbit')
 const slot=val=>val.slots.find(s=>s[0]===b)?.at(-1)
 assert.ok(Math.abs(slot(snaps[2])[0]-slot(snaps[0])[0])>.04)
 assert.ok(slot(snaps[2])[3]<slot(snaps[0])[3])
 await page.locator('#layers').click()
 await page.locator('#nearby').uncheck()
 await page.locator('#layers').click()
 await page.waitForTimeout(500)
 await shot('solo')
 assert.ok(snaps.at(-1).slots.every(s=>!s[0]&&!s[1]&&!s.at(-1)[3]))
 await page.click('#back')
 await page.evaluate(()=>window.airQA.replay('DAL988',140))
 assert.equal(await page.locator('#trafficChoice').isVisible(),false)
 assert.ok(await page.evaluate(()=>!window.airQA.world.nearby.source.tracks.size))
 assert.equal(errors.length,0)
} catch(e){console.error(e.message.slice(0,260));await shot('failed');process.exitCode=1}
finally{await browser.close()}
