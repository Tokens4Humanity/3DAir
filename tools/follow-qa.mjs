// Follow a recorded approach through the real UI. No external traffic calls.
// Intercept only flight data. Cesium, the aircraft and renderer are genuine.
import {chromium} from 'playwright'
import {mkdir} from 'node:fs/promises'
import assert from 'node:assert/strict'
import {replayAt} from '../src/motion.js'
import {localHeights} from '../server/runways.mjs'
import ual from '../public/data/ual441.json' with {type:'json'}
const dir='.local/qa/follow-ui'
await mkdir(dir,{recursive:true})
const browser=await chromium.launch({channel:'chrome',headless:true})
const issues=[]
try{
 const page=await browser.newPage({viewport:{width:1440,height:860},reducedMotion:'reduce'})
 const url='http://127.0.0.1:5183/?flight=UAL441&sun=day'
 const base=ual.points.at(-1),start=Date.now(),requests=[]
 const shot=name=>page.screenshot({path:dir+'/'+name+'.png'})
 const pause=ms=>page.waitForTimeout(ms)
 const ready=()=>page.waitForFunction(()=>window.airQA?.active?.flying&&airQA.world?.last?.progress===1,null,{timeout:30000})
 const text=async()=>[await page.locator('#call').innerText(),await page.locator('#flightNote').innerText()]
 let stale=false
 page.on('pageerror',err=>issues.push(err.message.split('?')[0].slice(0,120)))
 page.on('console',e=>{if(/rendering interrupted|Flight scene failed|Overhead view unavailable|Shader Error/i.test(e.text()))issues.push(e.text().split('?')[0].slice(0,120))})
 for(const path of ['details','trace','model-requests'])await page.route('**/api/'+path+'*',r=>r.fulfill({json:{points:[],entries:[]}}))
 async function traffic(r){
  const u=new URL(r.request().url()),q=u.searchParams,now=Date.now()
  if(stale)return r.fulfill({json:{now,flights:q.has('follow')?[]:[{...base,at:now-59000}]}})
  if(!q.has('follow')){
   const f={...replayAt(ual.points,362000),at:now-5400}
   return r.fulfill({json:{now,flights:[f],remaining:360}})
  }
  requests.push({at:now-start,by:q.get('by')||q.get('r'),id:q.get('follow')})
  const n=requests.length
  if(n===3)return r.fulfill({json:{now,flights:[],remaining:357}})
  if(n===5)return r.fulfill({status:429,json:{error:'Feed rate limit reached',retry:5}})
  if(n>=6){
   const ground={...base,at:now-300,lat:base.lat-.0002,lon:base.lon-.00008,gs:53,geo:null,baro:null,rate:0,onGround:true}
   return r.fulfill({json:{now,flights:[],ground,remaining:355}})
  }
  const f={...replayAt(ual.points,367400+now-start-290),at:now-290,runway:undefined}
  Object.assign(f,localHeights(f))
  return r.fulfill({json:{now,flights:[f],remaining:360-n}})
 }
 await page.route('**/api/traffic*',traffic)
 await page.route('**/api/find*',traffic)
 await page.goto(url,{waitUntil:'domcontentloaded'})
 await ready()
 await pause(900)
 console.log('Approach',await text())
 await shot('approach')
 await page.waitForFunction(()=>airQA.active.misses===1,null,{timeout:11000})
 await pause(520)
 console.log('Gap',await text())
 assert.match((await text())[1],/Awaiting signal/)
 await shot('missing')
 await page.waitForFunction(()=>!airQA.active.missing)
 await pause(460)
 console.log('Recovered',await text())
 await shot('recovered')
 await page.locator('#call small').filter({hasText:'Rate limited'}).waitFor({timeout:8000})
 console.log('Quota',await text())
 await shot('quota')
 await page.locator('#alt').filter({hasText:'Ground'}).waitFor({timeout:10000})
 await pause(2150)
 await shot('ground')
 console.log('Landed',await text())
 console.table(requests)
 assert.deepEqual(requests.slice(0,6).map(r=>r.by),['24','24','24','hex','24','24'])
 assert.ok(requests.every(r=>r.id===base.id))
 assert.ok(requests[5].at-requests[4].at>=4930)
 assert.ok(requests[0].at<4000)
 assert.ok(requests.slice(1,5).every((r,i)=>r.at-requests[i].at>2800&&r.at-requests[i].at<4500))
 assert.equal(await page.evaluate(()=>airQA.world.last.agl),0)
 assert.equal(await page.evaluate(()=>airQA.active.track.current.id),base.id)
 await page.locator('#layers').click()
 await page.locator('#sceneSettings .about').click()
 await page.locator('#flightStats summary').click()
 await page.locator('#flightStats dd').filter({hasText:'requests left'}).waitFor()
 const facts=await page.locator('#flightStats dl').innerText()
 assert.match(facts,/ms response · 3 s interval/)
 assert.match(facts,/on arrival/)
 assert.match(facts,/355 requests left/)
 assert.doesNotMatch(facts,/undefined|NaN|Recorded flight/)
 await shot('signal')
 await page.locator('#close').click()
 stale=true
 await page.goto(url,{waitUntil:'domcontentloaded'})
 await ready()
 await page.locator('#call small').filter({hasText:'Signal stale'}).waitFor()
 await pause(940)
 await shot('stale')
 console.log('Stale',await text())
 assert.match((await text())[1],/Position held/)
 assert.equal(await page.evaluate(()=>!!airQA.active.track.current.onGround),false)
 assert.deepEqual(issues,[])
 console.log('Follow checks passed')
}finally{
 if(issues.length)console.warn(issues)
 await browser.close()
}
