// Browser-level audio regression. Meter the actual output graph with local
// analysers. Chrome's speakers are muted and no microphone access is used.
import {flightBrowser,local,qaFolder} from './flight-browser.mjs'
import assert from 'node:assert/strict'
import fs from 'node:fs/promises'
const out=qaFolder+'/sound'
await fs.mkdir(out,{recursive:true})
const base=local
const browser=await flightBrowser(undefined,['--autoplay-policy=user-gesture-required'])
const issues=[]
try{
 const page=await browser.newPage({viewport:{width:1376,height:840},reducedMotion:'reduce'})
 const files=[]
 page.on('pageerror',e=>issues.push(e.message.split('?')[0]))
 page.on('response',r=>{if(r.url().includes('/sound/'))files.push([new URL(r.url()).pathname,r.status()])})
 page.setDefaultTimeout(9000)
 const wait=ms=>page.waitForTimeout(ms)
 const shot=id=>page.screenshot({path:out+'/'+id+'.png'})
 const click=selector=>page.locator(selector).click()
 const qa=fn=>page.evaluate(fn)
 const playing=()=>page.waitForFunction(()=>!!(window.airQA||window.hangarQA).sound.graph)
 const stopped=()=>page.waitForFunction(()=>{const s=(window.airQA||window.hangarQA).sound;return !s.graph&&!s.pending&&s.ctx.state==='suspended'})
 const meter=async()=>{
  await playing()
  await qa(()=>{
   const {ctx,graph}= (window.airQA||window.hangarQA).sound
   const split=ctx.createChannelSplitter(2)
   graph.master.connect(split)
   window.stereoMeters=[0,1].map(i=>{
    const a=ctx.createAnalyser()
    a.fftSize=8192;split.connect(a,i)
    return a
   })
  })
 }
 const levels=async label=>{
  await wait(780)
  const {db,sources,power}=await qa(()=>{
   const s=(window.airQA||window.hangarQA).sound
   const db=stereoMeters.map(a=>{
    const signal=new Float32Array(a.fftSize);a.getFloatTimeDomainData(signal)
    return 10*Math.log10(signal.reduce((acc,v)=>acc+v*v,0)/a.fftSize)
   })
   const sources=s.graph?.previous.map(v=>[v.layer,v.gain,v.cutoff,v.pan,v.pitch])
   return {db,sources,power:s.power}
  })
  console.log(label,db.map(d=>+d.toFixed(2)),sources?.length,'sources',+power.toFixed(2)+'x')
  if(sources)assert.ok(db.every(n=>n< -6&&n> -76),label+' output')
  return {db,sources,power}
 }
 const off=async label=>{
  await stopped()
  assert.equal(await qa(()=>!!(window.airQA||window.hangarQA).sound.graph),false)
  console.log('silent',label)
 }
 const hidden=async()=>{
  // Playwright forces every page to report focus even in a background
  // tab. Exercise our visibility handler deterministically in this test.
  await qa(()=>{
   window.changes=[]
   document.addEventListener('visibilitychange',()=>changes.push({hidden:document.hidden,playing:!!(window.airQA||window.hangarQA).sound.graph}))
   Object.defineProperty(document,'hidden',{value:true,configurable:true})
   document.dispatchEvent(new Event('visibilitychange'))
  })
  await off('hidden')
  if(await qa(()=>!!window.airQA)){
   const stopped=await qa(()=>[airQA.world.scene.draws,airQA.world.overview.stats.passes])
   await wait(950)
   assert.deepEqual(await qa(()=>[airQA.world.scene.draws,airQA.world.overview.stats.passes]),stopped)
   assert.equal(await qa(()=>airQA.world.surface.queued),0)
   console.log('Both camera draws stopped during the hidden interval')
  }
  await qa(()=>{
   delete document.hidden
   document.dispatchEvent(new Event('visibilitychange'))
  })
  await playing()
  const changes=await qa(()=>changes)
  console.log('visibility changes',changes)
  assert.ok(changes.some(x=>x.hidden&&!x.playing))
 }
 const deep=async()=>{
  await page.goto(base+'?replay=DAL988&sun=day&t=180')
  await page.waitForFunction(()=>window.airQA?.active?.flying&&window.airQA?.world.last?.progress>=1,null,{timeout:45000})
  await wait(1000)
  assert.equal(await qa(()=>!!airQA.sound.ctx),false)
  assert.equal(files.length,0)
  assert.equal(await page.locator('#sound').getAttribute('aria-label'),'Enable sound')
  await click('#sound')
  await meter()
  const front=await levels('front quarter')
  assert.equal(front.sources.length,6)
  assert.ok(front.sources[0][1]>front.sources[1][1])
  await shot('front')
  await page.mouse.move(684,446)
  for(let i=0;i<8;i++){await page.mouse.wheel(0,-270);await wait(70)}
  await wait(600)
  const close=await levels('zoom')
  assert.ok(close.power>2&&close.db[0]+close.db[1]>front.db[0]+front.db[1]+6)
  assert.equal(close.sources[0][4],front.sources[0][4])
  await shot('close')
  await click('#view');await click('[data-camera=tail]')
  await wait(500)
  const tail=await levels('chase')
  assert.ok(tail.sources[0][1]<tail.sources[1][1])
  // The intake positions are forward of the orbit centre. The left/right
  // order must swap, even when both nacelles appear in one half of frame.
  const separation=m=>m.sources[0][3]-m.sources[2][3]
  assert.ok(separation(tail)*separation(front)<0)
  assert.equal(tail.sources[0][4],front.sources[0][4])
  await click('#layers');await shot('settings')
  await page.locator('#engineVolume').focus();await page.keyboard.press('End')
  const loud=await levels('raised to 100')
  assert.ok(loud.db[0]>tail.db[0]+9)
  await click('#layers');await click('#sound');await off('button')
  await page.keyboard.press('m');await meter();await levels('M')
  await click('#pause');await off('replay pause')
  await click('#pause');await meter();await levels('resume')
  await hidden()
  await click('#back');await off('map')
  assert.equal(await qa(()=>airQA.sound.model),null)
  await click('#settings');await click('#replay')
  await page.locator('#matches button').filter({hasText:'Delta 988'}).click()
  await page.waitForFunction(()=>window.airQA.active?.flying,null,{timeout:35000})
  await meter();await levels('reopened')
  assert.equal(files.length,3)
  await click('#sound')
 }
 const library=async()=>{
  const before=files.length
  await page.goto(base+'fleet.html?model=a221-delta')
  await page.waitForFunction(()=>document.querySelector('#aircraft').dataset.ready)
  await wait(350)
  assert.equal(await qa(()=>!!hangarQA.sound.ctx),false)
  assert.equal(files.length,before)
  await click('#spin')
  if(before){
   assert.equal(await qa(()=>hangarQA.sound.muted),true)
   await wait(300)
   assert.equal(files.length,before)
   await click('#sound')
  }
  await meter()
  await wait(2800)
  const f=await levels('studio running')
  assert.equal(f.sources.length,4)
  assert.equal(files.length,before+2)
  await click('#adjust');await click('[data-part=engine]')
  const close=await levels('studio close')
  assert.ok(close.db[0]+close.db[1]>f.db[0]+f.db[1]+7)
  const v=page.locator('#spinRange')
  await v.focus();await page.keyboard.press('Home');await off('studio scrub to zero')
  await page.keyboard.press('End');await meter()
  await levels('studio full')
  await hidden()
  await click('#spin');await off('spin down')
  await click('#spin');await playing()
  await click('#next');await playing()
  assert.equal(await qa(()=>hangarQA.sound.graph.voices.length),4)
  await click('#sound');await off('after switching aircraft')
 }
 // Keep map refreshes independent of the regional API quota.
 await page.route('**/api/traffic?*',r=>r.fulfill({json:{flights:[],now:Date.now()}}))
 if(!process.argv.includes('--library'))await deep()
 await library()
 assert.ok(files.every(entry=>entry[1]===200))
 assert.deepEqual(issues,[])
 console.log('PASS',files.map(pair=>pair[0]))
}finally{await browser.close()}
