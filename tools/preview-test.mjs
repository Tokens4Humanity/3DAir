import {preview} from 'vite'
import {trafficFixture} from './flight-fixtures.mjs'
import {flightBrowser,qaFolder,sceneryRequest} from './flight-browser.mjs'
import assert from 'node:assert/strict'
import fs from 'node:fs/promises'
import sharp from 'sharp'

// The DAL988 replay is over land. Sample a band away from the aircraft,
// compass, rim and viewing cone. A visible dial can still be all sky.
async function showsCruiseGround(png){
 const {data,info:{width,height}}=await sharp(png).removeAlpha().greyscale().raw().toBuffer({resolveWithObject:true})
 const count=[0,0,0],edges=[0,0,0]
 for(let j=1;j<height-1;j++)for(let i=1;i<width-1;i++){
  const x=(i+.5)*2/width-1,y=(j+.5)*2/height-1
  const r2=x*x+y*y
  if(y<-.14||r2<.44**2||r2>.77**2)continue
  const sector=x<-.38?0:x>.38?1:2
  const p=j*width+i
  count[sector]++
  if(Math.max(Math.abs(data[p]-data[p-1]),Math.abs(data[p]-data[p-width]))>=4)edges[sector]++
 }
 return edges.every((n,i)=>n/count[i]>=.10)
}
async function waitForCruiseGround(page){
 const globe=page.locator('#lookAround')
 const end=Date.now()+35000
 do{
  if(await showsCruiseGround(await globe.screenshot({timeout:5000})))return
  await page.waitForTimeout(350)
 }while(Date.now()<end)
 assert.fail('The DAL988 inset never showed ground on both sides and below the marker')
}

const port=Number(process.env.PREVIEW_PORT||5185)
const app=await preview({preview:{host:'::1',port,strictPort:true}})
let browser
try {
 browser=await flightBrowser(true)
 const page=await browser.newPage({viewport:{width:1630,height:950},reducedMotion:'reduce'})
 await page.route('**/api/traffic*',route=>route.fulfill({json:trafficFixture()}))
 const issues=[]
 const responses=new Set()
 const clean=s=>s.replace(/https?:\/\/\S+/g,'[resource]').split('?')[0].slice(0,125)
 page.on('pageerror',err=>issues.push(clean(err.message)))
 page.on('console',m=>{
  if(m.type()!=='error')return
  if(m.text().startsWith('Failed to load resource:'))return // Account for these by response below.
  issues.push(clean(m.text()))
 })
 page.context().on('response',r=>{
  const u=new URL(r.url()),name=u.hostname==='localhost'?u.pathname:u.hostname
  if(r.status()===200||r.status()===206)responses.add(name)
  else if(r.status()>=400&&!(r.status()===404&&sceneryRequest(r.request())))issues.push([name,r.status()])
 })
 const base='http://localhost:'+port+'/'
 const out=qaFolder+'/release'
 await fs.mkdir(out,{recursive:true})
 const snap=label=>page.screenshot({path:out+'/'+label+'.png'})
 await page.goto(base+'fleet.html?model=a320%2FDAL&gear=1')
 assert.ok(await page.locator('script[src^="/assets/"]').count())
 await page.locator('#aircraft[data-ready="a320/DAL"]').waitFor()
 await page.waitForTimeout(1000)
 await snap('library')
 await page.goto(base+'fleet.html?model=b764%2FUAL&reg=N76065&a=-46&e=14&z=1.08')
 await page.locator('#aircraft[data-ready="b764/UAL"]').waitFor()
 assert.equal(await page.locator('#airline').innerText(),'United Airlines')
 assert.equal(await page.locator('#paint').getAttribute('aria-pressed'),'true')
 assert.ok(responses.has('/paint/b764/UAL.webp'))
 await snap('united')
 await page.goto(base+'fleet.html?model=a320-jbu-rb&reg=N708JB&a=90&e=4&z=1.19')
 await page.locator('#aircraft[data-ready="a320-jbu-rb"]').waitFor()
 assert.equal(await page.locator('#airline').innerText(),'JetBlue')
 assert.equal(await page.locator('#paint').getAttribute('aria-pressed'),'true')
 await snap('jetblue')
 await page.goto(base+'fleet.html?model=a221-delta&gear=.48&dark=1&spin=.62&flaps=.27')
 await page.locator('#aircraft[data-ready="a221-delta"]').waitFor()
 assert.ok(await page.evaluate(()=>!window.hangarQA))
 assert.ok(await page.locator('html.dark').count())
 await page.locator('#adjust').click()
 for(const [part,v] of [['spin','62'],['gear','48'],['flaps','27']]){
  assert.equal(await page.locator('#'+part+'Range').inputValue(),v)
 }
 await page.locator('[data-part=main]').click()
 await page.waitForTimeout(1200)
 await snap('main-gear')
 assert.ok(Array.from(responses).some(p=>p.startsWith('/mechanisms/')))
 assert.ok(responses.has('/materials/pw1500g.json'))
 await page.locator('[data-part=engine]').click()
 await page.waitForTimeout(1000)
 await snap('fan')
 for(const layer of ['intake','exhaust'])assert.ok(responses.has('/sound/'+layer+'.wav'))
 await page.goto(base+'?replay=DAL988&sun=day&t=180&pause=1')
 await page.locator('#viewer.follow').waitFor({timeout:30000})
 await page.waitForTimeout(4400)
 await snap('flight-start')
 await waitForCruiseGround(page)
 await snap('flight')
 const text=await page.locator('#call').innerText()
 assert.ok(text.includes('DAL988'))
 assert.ok(await page.evaluate(()=>!window.airQA))
 assert.ok(await page.locator('#lookAround').isVisible())
 assert.ok(responses.has('/data/shore/index.json'))
 await page.locator('#dismissOverview').click()
 assert.ok(await page.locator('#lookAround').isHidden())
 await page.locator('#restoreOverview').click()
 await page.locator('#lookAround').waitFor()
 assert.ok(await page.locator('#restoreOverview').isHidden())
 await page.locator('#sizeOverview').click()
 await page.locator('#overview.large').waitFor()
 await page.keyboard.press('Escape')
 assert.ok(await page.locator('#overview.large').isHidden())
 await page.keyboard.press('o')
 await page.locator('#restoreOverview').waitFor()
 await page.locator('#layers').click()
 await page.locator('#showOverview').check()
 await page.locator('#layers').click()
 await page.locator('#lookAround').waitFor()
 await page.mouse.move(767,586)
 for(let i=0;i<8;i++){await page.mouse.wheel(0,-510);await page.waitForTimeout(40)}
 await page.waitForTimeout(1100)
 await waitForCruiseGround(page)
 await snap('magnified')
 await page.mouse.dblclick(729,598)
 await page.waitForTimeout(1000)
 await page.locator('#back').click()
 await page.locator('#mapButtons').waitFor()
 assert.equal(await page.locator('#brand').innerText(),'3DAir')
 assert.equal((await page.locator('#creator').innerText()).replace(/\s+/g,' '),'Created by Tokens4Humanity')
 await page.waitForTimeout(2200)
 await snap('return')
 console.log('Map restored with simulated traffic')
 await page.goto(base+'?replay=RPA5753&t=132&pause=1&sun=day&tiles=globe',{waitUntil:'domcontentloaded'})
 assert.ok(await page.locator('script[src^="/assets/"]').count())
 const ready=page.locator('#globeStatus').filter({hasText:'0 flight tiles · Ready'})
 await ready.waitFor({timeout:45000})
 assert.match(await ready.innerText(),/5\.4 km radius/)
 await snap('globe')
 let requests=0
 page.context().on('request',req=>{if(sceneryRequest(req))requests++})
 await page.locator('#revealFlight').click()
 const panel=page.locator('#tileActivity'),change=page.locator('#tileTest')
 await panel.filter({hasText:'Load full detail'}).waitFor()
 await page.waitForTimeout(1250)
 await snap('globe-held')
 assert.equal(requests,0)
 await change.click()
 await panel.filter({hasText:'Coarser base'}).waitFor()
 await page.waitForTimeout(3500)
 await snap('globe-full')
 assert.ok(requests>0)
 await change.click()
 await panel.filter({hasText:'Still in memory'}).waitFor()
 await page.waitForTimeout(3900)
 await change.click()
 await panel.filter({hasText:'Loaded again'}).waitFor()
 await page.waitForTimeout(2500)
 await snap('globe-return')
 console.log((await panel.innerText()).replaceAll('\n',' '))
 assert.ok(await page.evaluate(()=>!window.airQA))
 await page.keyboard.press('t')
 assert.ok(await panel.isHidden())
 // Check the optional comparison in the production bundle as well. The
 // default entry above must not inherit any earlier comparison.
 await page.goto(base+'?replay=RPA5753&t=132&pause=1&sun=day&tiles=globe&globeRadius=2',{waitUntil:'domcontentloaded'})
 await page.locator('#globeStatus').filter({hasText:'10.8 km radius'}).waitFor()
 await page.locator('#revealFlight:enabled').waitFor()
 await page.locator('#revealFlight').click()
 await panel.filter({hasText:'Load full detail'}).waitFor()
 assert.equal(new URL(page.url()).searchParams.get('globeRadius'),'2')
 assert.equal(new URL(await page.locator('#globeTest').getAttribute('href'),base).searchParams.get('globeRadius'),'2')
 for (const resource of ['/models/a320.glb','/api/config','tiles.mapterhorn.com','basemap.nationalmap.gov']){
  assert.ok(responses.has(resource),resource)
 }
 assert.ok(!responses.has('tile.googleapis.com'))
 assert.deepEqual(issues,[])
 console.log('Production preview verified')
}finally{
 await browser?.close()
 await app.close()
}
