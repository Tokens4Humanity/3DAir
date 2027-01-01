// Observe A → B → A on an actual Chrome WebGL replay. Aggregate network
// requests separately from Cesium selection, loading and eviction events.
// Usage: node tools/roundtrip-qa.mjs demo ny on paused auto 1512x875
import {chromium} from 'playwright'
import {mkdir,writeFile} from 'node:fs/promises'
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'

const [label='demo',city='ny',globe='on',motion='paused',budget='auto',size='1512x875',start='12',hold='6',end='5']=process.argv.slice(2)
const locations={
 ny:'RPA5753&t=132&sun=day&bearing=-52&elevation=8',
 ewr:'UAL441&t=348&bearing=0&elevation=8&sun=day',
 sfo:'UAL1558&t=73&sun=day&bearing=-52&elevation=8',
 jfk:'DAL2702&t=170&sun=day&bearing=0&elevation=8',
 hill:'DAL988&t=180&sun=day&bearing=-52&elevation=8'
}
assert.ok(locations[city]&&/^[a-z0-9_-]+$/i.test(label))
assert.ok(['on','off'].includes(globe)&&['moving','paused'].includes(motion))
const dir='.local/qa/roundtrip/'
await mkdir(dir,{recursive:true})
const [width,height]=size.split('x').map(Number)
const browser=await chromium.launch({channel:'chrome',headless:true})
const issues=[]
try{
 const page=await browser.newPage({viewport:{width,height},hasTouch:width<550,isMobile:width<550})
 page.on('pageerror',err=>issues.push(err.message.split('?')[0].slice(0,100)))
 page.on('console',e=>{if(/rendering interrupted|Flight scene failed|Shader Error|GL_INVALID|overhead view unavailable/i.test(e.text()))issues.push(e.text().split('?')[0].slice(0,110))})
 const net=await page.context().newCDPSession(page)
 await net.send('Network.enable')
 const inflight=new Map(),prior=new Map(),cached=new Set()
 let leg=0
 const network=Array.from({length:3},()=>({completed:0,bytes:0,repeat:0,repeatBytes:0,fromA:0,fromABytes:0,cache:0,failed:0,aborted:0}))
 net.on('Network.requestWillBeSent',({requestId,request})=>{
  if(request.method!=='GET'||!request.url.startsWith('https://tile.googleapis.com/'))return
  // Only transient identities. Never log or save URLs, access tokens or data.
  const key=createHash('sha256').update(request.url).digest('hex')
  inflight.set(requestId,{key,leg})
 })
 net.on('Network.requestServedFromCache',({requestId})=>{if(inflight.has(requestId))cached.add(requestId)})
 net.on('Network.responseReceived',({requestId,response})=>{
  const rec=inflight.get(requestId)
  if(!rec)return
  if(response.fromDiskCache||response.fromPrefetchCache)cached.add(requestId)
  rec.status=response.status
 })
 net.on('Network.loadingFinished',({requestId,encodedDataLength:bytes})=>{
  const rec=inflight.get(requestId)
  if(!rec)return
  inflight.delete(requestId)
  const n=network[rec.leg],seen=prior.get(rec.key)
  if(rec.status>=400){n.failed++;return}
  if(cached.delete(requestId))n.cache++
  n.completed++;n.bytes+=bytes
  if(seen!=null){n.repeat++;n.repeatBytes+=bytes}
  if(rec.leg>0&&seen===0){n.fromA++;n.fromABytes+=bytes}
  if(seen==null)prior.set(rec.key,rec.leg)
 })
 net.on('Network.loadingFailed',({requestId,canceled})=>{
  const rec=inflight.get(requestId)
  if(!rec)return
  network[rec.leg][canceled?'aborted':'failed']++
  inflight.delete(requestId)
  cached.delete(requestId)
 })
 await page.addInitScript(s=>localStorage.setItem('3dair.overview',s),globe)
 await page.goto('http://127.0.0.1:5183/?resolution='+(height>=1700?'4k':'1080p')+'&replay='+locations[city]+(motion==='paused'?'&pause=1':'')+(process.env.PANEL?'&tiles=1':''),{waitUntil:'domcontentloaded'})
 await page.waitForFunction(()=>window.airQA?.world?.photo&&window.airQA.world.overview,null,{timeout:25000})
 await page.evaluate(budget=>{
  const w=airQA.world,p=w.photo,o=w.overview,s=w.scene
  if(+budget>0){
   p.cacheBytes=+budget*1048576
   w.tileBudget={steady:+budget,turn:+budget}
  }
  const history=new WeakMap(),a=new Map(),mapOnly=new Map()
  const counts=()=>({loaded:0,evicted:0,reloaded:0})
  const events=[counts(),counts(),counts()]
  let phase=0,stamp=0,serial=0,aEvicted=0,aLoaded=0,home,away,prev=0,last=-Infinity
  const samples=[],gaps=[[],[],[]],main=new Map(),over=new Map(),first=new Set()
  let now,draws=0,pastDraws=0
  function state(t){
   let r=history.get(t)
   if(!r){r={id:++serial,rev:0};history.set(t,r)}
   return r
  }
  p.tileLoad.addEventListener(t=>{
   const r=state(t);events[phase].loaded++
   if(r.rev)events[phase].reloaded++
   if(a.has(r.id))aLoaded++
  })
  p.tileUnload.addEventListener(t=>{
   const r=state(t);events[phase].evicted++
   over.delete(r.id)
   if(a.get(r.id)===r.rev)aEvicted++
   r.rev++
  })
  s.preRender.addEventListener(()=>{
   main.clear();now=performance.now()
   if(prev&&airQA.active?.progress===1)gaps[phase].push(now-prev)
   prev=now
  })
  p.tileVisible.addEventListener(t=>{
   const {id,rev}=state(t)
   if(o.rendering){
    if(draws!==o.stats.draws+1){draws=o.stats.draws+1;over.clear()}
    over.set(id,rev)
   }else{
    main.set(id,rev)
    if(phase===1&&mapOnly.get(id)===rev)first.add(id)
   }
  })
  s.postRender.addEventListener(()=>{
   if(!airQA.active?.flying||now-last<90)return
   last=now
   const elapsed=Math.round(now-(stamp||airQA.active.flying))
   let same=0,reloaded=0,fromMap=0,only=0
   for(const [id,rev] of main){
    if(a.get(id)===rev)same++
    else if(a.has(id))reloaded++
    else if(mapOnly.get(id)===rev)fromMap++
   }
   for(const id of over.keys())if(!main.has(id))only++
   samples.push({phase,elapsed,angle:+w.cam.a.toFixed(1),height:Math.round(w.last?.agl||0),main:main.size,only,over:over.size,same,reappeared:reloaded,fromMap,seenFromMap:first.size,aEvicted,aLoaded,
    memory:Math.round(p.totalMemoryUsageInBytes/1048576),budget:Math.round(p.cacheBytes/1048576),
    globeScale:w.globePressure?.scale,globeDraws:o.stats.draws,
    pending:p.statistics.numberOfPendingRequests,processing:p.statistics.numberOfTilesProcessing,
    ready:p.tilesLoaded,error:+p.memoryAdjustedScreenSpaceError.toFixed(2),...events[phase]})
   pastDraws=o.stats.draws
  })
  window.spin=()=>{
   if(phase===0){
    home=w.target.a;away=home+179.99
    for(const [id,rev] of main)a.set(id,rev)
    for(const [id,rev] of over)if(!a.has(id))mapOnly.set(id,rev)
   }
   phase++;stamp=performance.now();last=-Infinity
   if(document.getElementById('tileTest')?.offsetWidth)document.getElementById('tileTest').click()
   else w.target.a=phase===1?away:home
  }
  window.age=()=>performance.now()-(stamp||airQA.active.flying)
  window.collect=()=>({
   samples,events,a:a.size,mapOnly:mapOnly.size,draws:pastDraws,
   perf:gaps.map(a=>{
    const sorted=a.slice().sort((x,y)=>x-y)
    return {fps:+(1000*a.length/a.reduce((i,x)=>i+x,0)).toFixed(1),p95:Math.round(sorted[Math.floor(.95*a.length)]),max:Math.round(sorted.at(-1))}
   }),
   hardware:[navigator.deviceMemory,navigator.hardwareConcurrency,s.drawingBufferWidth,s.drawingBufferHeight],
   timing:performance.getEntriesByType('resource').filter(e=>e.name.startsWith('https://tile.googleapis.com/')).slice(-3).map(e=>[e.transferSize,e.encodedBodySize,e.responseStatus]),
   inspector:w.activity?.read(),message:document.getElementById('tileActivity')?.innerText,
   errors:w.failedTiles||0,gl:[s.canvas.getContext('webgl2').getError(),w.aircraft.renderer.getContext().getError()]
  })
 },budget)
 const until=ms=>page.waitForFunction(t=>airQA.active?.flying&&window.age()>=t,ms,{timeout:60000})
 const shot=async n=>{if(!process.env.NO_SHOTS)await page.screenshot({path:dir+label+'-'+n+'.png'})}
 await until(+start*1000)
 await shot('A')
 for(const [name,time] of [['B',hold],['return',end]]){
  leg++
  await page.evaluate(()=>window.spin())
  await until(580);await shot(name+'-early')
  await until(+time*1000);await shot(name)
 }
 const data=await page.evaluate(()=>window.collect())
 const result={label,city,globe,motion,budget,size,start,hold,end,network,...data,issues}
 await writeFile(dir+label+'.json',JSON.stringify(result,null,1))
 console.log(label,'main',data.a,'only overhead',data.mapOnly,'hardware',data.hardware,'timing',data.timing)
 for(const i of [0,1,2]){
  const rows=data.samples.filter(r=>r.phase===i),r=rows.at(-1),first=rows.find(r=>r.elapsed>=580)||r,n=network[i]
  console.log(['A','B','A2'][i],r.angle,'tiles',r.main,'same',first.same,'→',r.same,'globe',first.fromMap,'→',r.fromMap,'evicted A',r.aEvicted,'reloaded A',r.aLoaded,'MiB',r.memory,'pending',r.pending,r.processing,'xfer MB',+(n.bytes/1e6).toFixed(2),'repeat A',n.fromA,+(n.fromABytes/1e6).toFixed(2),'cached',n.cache,'fps',data.perf[i].fps)
 }
 assert.deepEqual(issues,[])
 assert.ok(network.every(leg=>!leg.failed))
 assert.deepEqual(data.gl,[0,0])
 assert.equal(data.errors,0)
 assert.equal(data.mapOnly>0,globe==='on')
 assert.ok(data.a>0)
 assert.ok(Math.abs(data.samples.at(-1).angle-data.samples[0].angle)%360<.5||Math.abs(data.samples.at(-1).angle-data.samples[0].angle)%360>359.5)
 if(process.env.PANEL){
  assert.equal(data.inspector.phase,'back')
  assert.equal(data.inspector.original,data.a)
  if(motion==='paused'&&data.samples.at(-1).ready){
   assert.equal(data.inspector.reused,data.samples.at(-1).same)
   assert.equal(data.inspector.again,data.samples.at(-1).reappeared)
  }
 }
}finally{await browser.close()}
