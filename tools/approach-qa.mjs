// Run against npm run dev. The real approach uses the bundled track.
// The rollout and departure inject synthetic fixes in this page only.
import {chromium} from 'playwright'
import {localHeights} from '../server/runways.mjs'
import fs from 'node:fs/promises'
import assert from 'node:assert/strict'
const dir='.local/qa/landing-gear'
const base=process.env.AIR_ORIGIN||'http://127.0.0.1:5183'
await fs.mkdir(dir,{recursive:true})
const browser=await chromium.launch({channel:'chrome',headless:true,args:['--enable-gpu','--use-angle=metal','--mute-audio']})
const issues=[]
try{
 const page=await browser.newPage({viewport:{width:1630,height:940},reducedMotion:'reduce'})
 page.on('pageerror',err=>issues.push(err.message.split('?')[0]))
 const snap=name=>page.screenshot({path:dir+'/'+name+'.png'})
 async function start(params){
  await page.goto(base+'/?replay=RPA5753&sun=day&pause=1&weather=off&'+params)
  await page.waitForFunction(()=>window.airQA?.active?.flying&&airQA.world?.last?.progress>=1&&
   Number.isFinite(airQA.world.last.agl)&&airQA.world.aircraft.rig?.started)
 }
 const read=()=>page.evaluate(()=>{
  const w=airQA.world,r=w.aircraft.rig
  return {time:Math.round(airQA.active.ms/1000),ft:Math.round(w.last.agl/.3048),gear:r.state?.gear,
   target:r.command?.gear,model:r.meta.airframe,visible:r.surfaces.filter(s=>s.node.userData.station&&s.node.visible).length,
   gap:w.last.alt-w.last.ground-w.aircraft.groundOffset,radius:w.overview.radiusScale,
   gl:w.aircraft.renderer.getContext().getError()}
 })
 await start('t=350&bearing=-52&elevation=-9&zoom=.89')
 await page.waitForTimeout(3000)
 const up=await read()
 assert.equal(up.radius,1)
 assert.equal(up.model,'e170')
 assert.equal(up.gear,0)
 await snap('approach')
 await page.click('#pause')
 await page.waitForFunction(()=>airQA.world.aircraft.rig.state.gear>.4)
 const mid=await read()
 assert.ok(mid.gear<1&&mid.target===1)
 await snap('extending')
 await page.waitForFunction(()=>airQA.world.aircraft.rig.state.gear===1)
 const down=await read()
 assert.equal(down.visible,3)
 assert.equal(down.gl,0)
 assert.ok(down.time-mid.time>=2)
 await page.waitForFunction(()=>airQA.active.paused)
 await snap('extended')
 console.log('Recorded RPA5753',JSON.stringify([up,mid,down]))
 await page.locator('#scrub').fill('0.875')
 await page.waitForFunction(()=>airQA.world.aircraft.rig.state.gear===0)
 await page.locator('#scrub').fill('1')
 await page.waitForFunction(()=>airQA.world.aircraft.rig.state.gear===1)

 // Keep the ground flag absent. A low aircraft must deploy even if the
 // feed still identifies it as airborne while it slows on the strip.
 const at=1798375474148
 const row={id:'AB25ED',call:'RPA5683',reg:'N818MD',type:'E170',category:'A3',
  lat:40.77506,lon:-73.87925,track:32,heading:32,gs:35,rate:0,baro:31,roll:0,turn:0,at}
 const fix={...row,...localHeights(row)}
 fix.geo=fix.baro+fix.undulation/.3048
 assert.equal(fix.runway?.airport,'KLGA')
 assert.equal(fix.runway.end,'04')
 let points=[fix,{...fix,at:at+60000}]
 await page.route('**/data/rpa5753.json',r=>r.fulfill({json:{points}}))
 await start('bearing=-37&elevation=12&zoom=.85')
 await page.locator('#call').filter({hasText:'RPA5683'}).waitFor()
 await page.waitForTimeout(6200)
 await page.locator('#layers').click()
 await page.getByText('Flight data and credits',{exact:true}).click()
 await page.locator('#flightInfo').filter({hasText:'Landing gear is down (estimated from height and motion).'}).waitFor()
 await snap('position')
 await page.locator('#close').click()
 await page.waitForTimeout(3500)
 await snap('runway')
 await page.mouse.move(892,392)
 await page.mouse.down()
 await page.mouse.move(762,350,{steps:10})
 await page.mouse.up()
 await page.waitForTimeout(3600)
 await snap('runway-side')
 const roll=await read()
 console.log('Synthetic KLGA rollout',JSON.stringify(roll))
 assert.equal(roll.model,'e170')
 assert.equal(roll.gear,1)
 assert.equal(roll.visible,3)
 assert.ok(Math.abs(roll.gap)<.001,'tyres above or below the contact plane')
 assert.equal(roll.gl,0)
 // Exercise the other direction with a separate departure over the strip.
 // Start at about 200 ft AGL, then climb at 1,800 ft/min through 300 ft.
 points=Array.from({length:16},(_,t)=>{
  const d=152*.514444*t,b=row.track*Math.PI/180
  const p={...row,at:at+t*1000,gs:152,rate:1800,baro:220+30*t,
   lat:row.lat+d*Math.cos(b)/111195,lon:row.lon+d*Math.sin(b)/(111195*Math.cos(row.lat*Math.PI/180))}
  Object.assign(p,localHeights(p))
  p.geo=p.baro+p.undulation/.3048
  return p
 })
 await start('bearing=-57&elevation=-10&zoom=.9')
 const off=await read()
 assert.ok(off.ft>150&&off.ft<300)
 assert.equal(off.gear,1)
 await page.click('#pause')
 await page.waitForFunction(()=>airQA.world.aircraft.rig.state.gear<.6)
 const raising=await read()
 assert.ok(raising.gear>0&&raising.target===0&&raising.ft>300)
 await snap('retracting')
 await page.waitForFunction(()=>airQA.active.paused)
 const climb=await read()
 assert.equal(climb.gear,0)
 assert.equal(climb.gl,0)
 await snap('departure')
 console.log('Synthetic KLGA climb',JSON.stringify([off,raising,climb]))
 assert.deepEqual(issues,[])
 console.log('Verified approach, replay seek, rollout and departure')
}finally{await browser.close()}
