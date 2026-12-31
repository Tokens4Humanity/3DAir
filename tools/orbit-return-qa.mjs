// Two full circles around a paused approach with real held-mouse drags.
// Track new tile generations separately from HTTP transfers in Chrome.
import {chromium} from 'playwright'
import {mkdir,writeFile} from 'node:fs/promises'
import assert from 'node:assert/strict'
const [name='orbit',city='ewr',ceiling='auto']=process.argv.slice(2)
const places={ny:'RPA5753&t=132&bearing=-52',ewr:'UAL441&t=348&bearing=0'}
assert.ok(places[city]&&/^[a-z0-9_-]+$/i.test(name))
const out='.local/qa/spin/'
await mkdir(out,{recursive:true})
const browser=await chromium.launch({channel:'chrome',headless:true})
try{
 const page=await browser.newPage({viewport:{width:1512,height:875}})
 const issues=[]
 page.on('pageerror',e=>issues.push(e.message.split('?')[0].slice(0,100)))
 const net=await page.context().newCDPSession(page)
 await net.send('Network.enable')
 const open=new Set()
 let bytes=0,failed=0
 net.on('Network.requestWillBeSent',({request,requestId})=>{
  if(request.url.startsWith('https://tile.googleapis.com/'))open.add(requestId)
 })
 net.on('Network.responseReceived',({response,requestId})=>{if(open.has(requestId)&&response.status>=400)failed++})
 net.on('Network.loadingFinished',({requestId,encodedDataLength})=>{if(open.delete(requestId))bytes+=encodedDataLength})
 net.on('Network.loadingFailed',({requestId,canceled})=>{if(open.delete(requestId)&&!canceled)failed++})
 await page.goto('http://127.0.0.1:5183/?replay='+places[city]+'&sun=day&elevation=8&pause=1&tiles=1',{waitUntil:'domcontentloaded'})
 const expect=fn=>page.waitForFunction(fn,null,{timeout:42000})
 await expect(()=>window.airQA?.active?.flying&&airQA.world.activity?.phase==='watch')
 await page.evaluate(limit=>{
  const w=airQA.world,p=w.photo
  if(+limit>0)w.tileBudget={steady:w.tileBudget.steady,turn:+limit}
  const seen=new WeakSet()
  let loads=0,duplicates=0,evicted=0
  p.tileUnload.addEventListener(tile=>{evicted++;seen.add(tile)})
  p.tileLoad.addEventListener(tile=>{loads++;if(seen.has(tile))duplicates++})
  window.readOrbit=()=>{
   const r=w.activity.read()
   return {angle:+w.cam.a.toFixed(2),tiles:r.main,original:r.original,resident:r.kept,reused:r.reused,again:r.again,
    mb:Math.round(p.totalMemoryUsageInBytes/1048576),budget:p.cacheBytes/1048576,inset:+w.globePressure.scale.toFixed(2),
    pending:p.statistics.numberOfPendingRequests+p.statistics.numberOfTilesProcessing,loads,duplicates,evicted}
  }
 },ceiling)
 const began=await page.evaluate(()=>airQA.active.flying)
 try{
  await page.waitForFunction(()=>airQA.active.progress===1&&airQA.world.overview.complete&&airQA.world.photo.tilesLoaded,null,{timeout:65000})
 }catch(e){
  console.log('Unsettled',await page.evaluate(()=>({state:readOrbit(),globe:airQA.world.overview.selected,issues:airQA.world.failedTiles||0})))
  throw e
 }
 const startMs=await page.evaluate(t=>Math.round(performance.now()-t),began)
 console.log('Both cameras settled in',startMs,'ms')
 await page.waitForTimeout(900)
 await page.evaluate(()=>airQA.world.activity.turn())
 const samples=[]
 let previous=0
 const sample=async n=>{
  const row=await page.evaluate(()=>readOrbit())
  row.mbNew=+((bytes-previous)/1e6).toFixed(2)
  previous=bytes
  samples.push(row)
  console.log(n,Object.values(row).join(' '))
  await page.screenshot({path:out+name+'-'+n+'.png'})
 }
 console.log('step angle visible original resident reused again MiB budget inset pending loaded duplicates evicted MB')
 await sample(0)
 for(let n=1;n<=8;n++){
  await page.mouse.move(594,419)
  await page.mouse.down()
  await page.mouse.move(875.25,419,{steps:10})
  await page.mouse.up()
  await page.waitForTimeout(520)
  if(n%4===0)await page.screenshot({path:out+name+'-'+n+'-early.png'})
  await page.waitForTimeout(n<=4?4250:1800)
  await sample(n)
 }
 const status=await page.evaluate(()=>{const w=airQA.world;return {errors:w.failedTiles||0,gl:[w.scene.canvas.getContext('webgl2').getError(),w.aircraft.renderer.getContext().getError()]}})
 await writeFile(out+name+'.json',JSON.stringify({name,city,startMs,samples,status,failed,issues},null,1))
 assert.deepEqual(issues,[])
 assert.equal(failed+status.errors,0)
 assert.deepEqual(status.gl,[0,0])
 for(const n of [4,8]){
  assert.ok(Math.abs((samples[n].angle-samples[0].angle)-90*n)<1.5)
  assert.ok(samples[n].tiles>0)
 }
}finally{await browser.close()}
