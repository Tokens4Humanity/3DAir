// Verify the globe-only experiment without relying on the on-screen counters.
// Track Cesium's actual render passes and content requests before revealing
// the main camera. All identities are transient. Only aggregate values leave
// the page, plus normal local QA screenshots with provider credits.
import {chromium} from 'playwright'
import {mkdir,writeFile} from 'node:fs/promises'
import assert from 'node:assert/strict'

const [label='hudson',city='ny',size='1512x875',bearing='',elev='8',wait='settle']=process.argv.slice(2)
const scenes={ny:'RPA5753&t=132',ewr:'UAL441&t=348',sfo:'UAL1558&t=73',jfk:'DAL2702&t=170',hill:'DAL988&t=180'}
assert.ok(scenes[city]&&/^[a-z0-9_-]+$/i.test(label))
const [width,height]=size.split('x').map(Number)
const scale=Number(process.env.RADIUS||1)
assert.ok(scale===1||scale===2)
const dir='.local/qa/globe-only/'
await mkdir(dir,{recursive:true})
const browser=await chromium.launch({channel:'chrome',headless:true})
const issues=[]
try{
 const page=await browser.newPage({viewport:{width,height},hasTouch:width<550,isMobile:width<550})
 page.on('pageerror',err=>issues.push(err.message.split('?')[0].slice(0,100)))
 page.on('console',e=>{if(/rendering interrupted|Flight scene failed|Shader Error|GL_INVALID|overhead view unavailable/i.test(e.text()))issues.push(e.text().split('?')[0].slice(0,110))})
 const net=await page.context().newCDPSession(page)
 await net.send('Network.enable')
 const inflight=new Map()
 const totals=()=>({bytes:0,requests:0,failed:0,aborted:0})
 const globeNet=totals(),heldNet=totals(),flightNet=totals(),records=[]
 net.on('Network.requestWillBeSent',({requestId,request,wallTime})=>{
  if(request.method!=='GET'||!request.url.startsWith('https://tile.googleapis.com/'))return
  const entry={...totals(),start:wallTime*1000}
  records.push(entry)
  inflight.set(requestId,entry)
 })
 net.on('Network.responseReceived',({requestId,response})=>{
  if(response.status>=400&&inflight.has(requestId))inflight.get(requestId).failed++
 })
 net.on('Network.loadingFinished',({requestId,encodedDataLength})=>{
  const n=inflight.get(requestId)
  if(!n)return
  inflight.delete(requestId)
  n.requests++
  n.bytes+=encodedDataLength
 })
 net.on('Network.loadingFailed',({requestId,canceled})=>{
  const n=inflight.get(requestId)
  if(!n)return
  n[canceled?'aborted':'failed']++
  inflight.delete(requestId)
 })
 await page.addInitScript(keepLevels=>{
  localStorage.setItem('3dair.overview','off')
  const qa=window.trial={mapPasses:0,mainPasses:0,mapRequests:0,mainRequests:0,earlyMain:0,prepared:0,results:[],changed:0,recording:true,stages:[],stopped:0}
  const cache=new WeakSet(),drawn=new WeakSet(),first=new WeakSet(),refined=new WeakSet()
  let mounted=false,n=0,before=true,last=-Infinity,visits=[],labels=new WeakMap(),frame,current=[],eye,up,span
  document.addEventListener('click',e=>{
   if(e.target.closest('#revealFlight')){before=false;qa.revealed=performance.now();qa.changed=qa.revealed}
   if(e.target.closest('#tileTest')&&!qa.released){qa.released=performance.now();qa.changed=qa.released}
  },true)
  document.addEventListener('load',event=>{
   if(event.target.tagName!=='SCRIPT'||!event.target.src.endsWith('/cesium/Cesium.js'))return
   const C=window.Cesium,T=C.Cesium3DTileset.prototype,S=C.Cesium3DTile.prototype
   const update=T.updateForPass,request=S.requestContent
   S.requestContent=function(...args){
    if(before){
     if(window.airQA?.world.overview?.rendering)qa.mapRequests++
     else qa.mainRequests++
    }
    return request.apply(this,args)
   }
   T.updateForPass=function(state,pass){
    const w=airQA.world,o=w.overview
    if(before){
     if(o.rendering&&pass.camera===o.camera)qa.mapPasses++
     else qa.mainPasses++
    }
    if(!mounted){
     mounted=true
     const p=this,s=w.scene
     qa.earlyAttached=s.primitives.contains(p)
     p.tileLoad.addEventListener(t=>{
      if(before){cache.add(t);qa.prepared++}
      qa.changed=performance.now()
     })
     p.tileUnload.addEventListener(t=>{cache.delete(t);drawn.delete(t);first.delete(t);labels.delete(t)})
     p.tileVisible.addEventListener(t=>{
      if(before){
       if(o.rendering){
        drawn.add(t)
        for(let pt=t.parent;pt&&!refined.has(pt);pt=pt.parent)refined.add(pt)
       }
       else qa.earlyMain++
      }else if(!o.rendering&&qa.recording){
       if(!labels.has(t))labels.set(t,++n)
       if(!qa.results.length)first.add(t)
       current.push(t)
      }
     })
     s.postRender.addEventListener(()=>{
      const now=performance.now()
      if(now-(qa.stages.at(-1)?.time||0)>800)qa.stages.push({time:Math.round(now),stage:before?'globe':qa.released?'full':'hold',count:o.selected,detail:o.detail,memory:Math.round(p.totalMemoryUsageInBytes/1048576),budget:Math.round(p.cacheBytes/1048576),pending:p.statistics.numberOfPendingRequests,loads:qa.prepared,draws:o.stats.draws,needed:o.needed,complete:o.complete})
      if(!qa.recording||before||now-last<88)return
      last=now
      const selected=new Set(current)
      const row={ms:Math.round(now-(qa.released||qa.revealed)),held:!qa.released,main:selected.size,drawn:0,ready:0,immediate:0,near:0,nearDrawn:0,nearReady:0,inner:0,innerReady:0,outer:0,outerReady:0,
       pending:p.statistics.numberOfPendingRequests,processing:p.statistics.numberOfTilesProcessing,
       memory:Math.round(p.totalMemoryUsageInBytes/1048576),
       rings:Array.from({length:6},()=>({total:0,drawn:0,ready:0,overDetailed:0,parent:0}))}
      const ids=new Set()
      for(const t of selected){
       ids.add(labels.get(t))
       if(cache.has(t))row.ready++
       if(drawn.has(t))row.drawn++
       if(first.has(t))row.immediate++
       const v=C.Cartesian3.subtract(t.boundingSphere.center,eye,new C.Cartesian3())
       const z=C.Cartesian3.dot(v,up)
       const dist2=C.Cartesian3.magnitudeSquared(v)-z*z
       const ring=row.rings[Math.min(5,Math.floor(Math.sqrt(Math.max(0,dist2))/span*5))]
       ring.total++
       if(cache.has(t))ring.ready++
       if(drawn.has(t))ring.drawn++
       else if(refined.has(t))ring.overDetailed++
       else for(let pt=t.parent;pt;pt=pt.parent)if(drawn.has(pt)){ring.parent++;break}
       if(dist2<=span*span){
        row.near++
        if(cache.has(t))row.nearReady++
        if(drawn.has(t))row.nearDrawn++
       }
       // Fixed physical bands for a fair comparison even when changing
       // the size of the overhead camera between runs.
       const original=span/o.radiusScale
       if(dist2<=original*original){
        row.inner++
        if(cache.has(t))row.innerReady++
       }else if(dist2<=4*original*original){
        row.outer++
        if(cache.has(t))row.outerReady++
       }
      }
      qa.results.push(row);visits.push(ids)
     })
     qa.summarize=()=>{
      const final=visits.at(-1)
      for(const [i,set] of visits.entries()){
       let retained=0
       for(const key of set)if(final.has(key))retained++
       qa.results[i].settled=retained
      }
      qa.recording=false
      return {wasSameLayer:w.photo===p,attached:s.primitives.contains(p),width:s.drawingBufferWidth,height:s.drawingBufferHeight,
       gl:[s.canvas.getContext('webgl2').getError(),w.aircraft.renderer.getContext().getError()],errors:w.failedTiles||0}
     }
    }
    if(before&&o.rendering){
     eye=C.Cartesian3.clone(o.camera.positionWC)
     up=C.Cartesian3.clone(o.camera.directionWC)
     span=o.span*.48
    }
    if(state.frameNumber!==frame){frame=state.frameNumber;current=[]}
    if(!keepLevels||!o.rendering)return update.call(this,state,pass)
    const skip=this.skipLevelOfDetail,base=this.baseScreenSpaceError
    this.skipLevelOfDetail=true
    if(keepLevels!=='skip')this.baseScreenSpaceError=+keepLevels*this.maximumScreenSpaceError
    try{return update.call(this,state,pass)}
    finally{this.skipLevelOfDetail=skip;this.baseScreenSpaceError=base}
   }
 },true)
 },process.env.SKIP_LEVELS==='1'?'skip':process.env.PARENT_FACTOR||'')
 // Optional lens trials affect only this fresh QA page. They still draw
 // the entire ground selected by the real inset, with the regular credits.
 if(process.env.LENS){
  const [degrees,span,detail]=process.env.LENS.split(',').map(Number)
  assert.ok(degrees>=120&&degrees<=155&&span>=1&&span<=2&&detail>=1&&detail<=2.5)
  await page.route('http://127.0.0.1:5183/src/overhead.js*',async req=>{
   const response=await req.fetch()
   const source=await response.text()
   const body=source
    .replace('return 2*Math.atan(Math.tan(60*deg)*scale)','return '+degrees+'*deg')
    .replace('return scale*clamp(8.4','return '+span+'*clamp(8.4')
    .replace('return scale*((large?','return '+detail+'*((large?')
   assert.ok(body.includes('return '+degrees+'*deg')&&body.includes('return '+span+'*clamp(8.4')&&body.includes('return '+detail+'*((large?'))
   await req.fulfill({response,body})
  })
 }
 const url='http://127.0.0.1:5183/?resolution='+(height>=1700?'4k':'1080p')+'&replay='+scenes[city]+'&sun=day&pause=1&tiles=globe&bearing='+(bearing||(['ewr','jfk'].includes(city)?0:-52))+'&elevation='+elev
 await page.goto(url+(scale===2?'&globeRadius=2':''),{waitUntil:'domcontentloaded'})
 const shot=async n=>{if(!process.env.NO_SHOTS)await page.screenshot({path:dir+label+'-'+n+'.png'})}
 const expect=(fn,arg)=>page.waitForFunction(fn,arg,{timeout:65000})
 await expect(()=>window.airQA?.world.globeOnly&&window.airQA.world.overview?.selected>0)
 const settle=async mode=>expect(mode=>{
  const w=airQA.world,s=w.photo.statistics,qa=trial
  const ms=performance.now()-(mode==='globe'?airQA.active.flying:qa.released)
  const ready=mode!=='globe'||w.overview.complete&&document.getElementById('globeStatus').innerText.includes('Ready')
  return ready&&ms>2100&&performance.now()-qa.changed>1450&&!s.numberOfPendingRequests&&!s.numberOfTilesProcessing
 },mode)
 if(wait==='settle')await settle('globe')
 else await page.waitForTimeout(+wait*1000)
 await shot('globe')
 const before=await page.evaluate(()=>{
  const w=airQA.world,c=w.activity.read(),p=w.photo
  return {count:c.globe,main:c.main,duration:Math.round(performance.now()-airQA.active.flying),
   agl:Math.round(w.last.agl),diameter:Math.round(w.overview.extent*.96),scale:w.overview.radiusScale,
   projectedRadius:(w.overview.height-w.last.alt+Math.max(0,w.last.agl??w.last.alt))*Math.tan(w.overview.camera.frustum.fovy/2)*.96,
   shownRadius:w.overview.radius,globeFov:w.overview.camera.frustum.fovy*180/Math.PI,
   pending:p.statistics.numberOfPendingRequests,processing:p.statistics.numberOfTilesProcessing,
   memory:Math.round(p.totalMemoryUsageInBytes/1048576),attached:w.scene.primitives.contains(p),
   visible:document.getElementById('globeTrial').innerText}
 })
 assert.equal(before.attached,false)
 assert.equal(before.main,0)
 assert.equal(before.scale,scale)
 if(wait==='settle')assert.ok(Math.abs(before.projectedRadius-before.shownRadius)<before.shownRadius*.003)
 assert.ok(before.count>0)
 await page.locator('#revealFlight').click()
 await expect(()=>trial.results.length>0)
 await page.waitForTimeout(1200)
 await shot('first')
 const held=await page.evaluate(()=>({body:document.getElementById('tileActivity').innerText,readout:airQA.world.activity.read(),hold:airQA.world.activity.hold}))
 assert.ok(held.hold)
 if(process.env.ORBIT){
  // A paused Hudson orbit, including oblique angles over the river,
  // both sides of Midtown, the bridges and the industrial shoreline.
  const views=[[121,9],[66,8],[42,22],[34,33],[-21,27],[-52,22],[-71,24],[-90,23],[-135,36],[-169,33],[166,25],[141,20],[94,24],[72,27]]
  const restore=await page.evaluate(()=>({...airQA.world.target}))
  const visit=async (a,e)=>{
   await page.evaluate(([a,e])=>Object.assign(airQA.world.target,{a,e}),[a,e])
   await expect(()=>{
    const w=airQA.world
    return Math.abs(((w.cam.a-w.target.a+5400+180)%360)-180)<.15&&Math.abs(w.cam.e-w.target.e)<.1
   })
   await page.waitForTimeout(170)
  }
  held.orbit=[]
  for(const [a,e] of views){
   await visit(a,e)
   await shot('orbit'+held.orbit.length)
   const state=await page.evaluate(()=>airQA.world.activity.read())
   held.orbit.push({a,e,count:state.main,ready:state.prepared})
   assert.ok(state.main>0)
   if(wait==='settle')assert.equal(state.main,state.prepared)
  }
  await visit(restore.a,restore.e)
 }
 await page.locator('#tileTest').click()
 await expect(()=>performance.now()-trial.released>625)
 await shot('early')
 await settle('main')
 await shot('settled')
 const data=await page.evaluate(()=>{
  const w=airQA.world
  const a=trial.summarize()
  return {...a,...trial,origin:performance.timeOrigin,readout:w.activity.read(),body:document.getElementById('tileActivity').innerText}
 })
 // The click may wait on busy frames. Use the actual browser event times,
 // so requests begun during that wait belong to the globe, not the hold.
 for(const r of records){
  const start=r.start-data.origin
  const bucket=start<data.revealed?globeNet:start<data.released?heldNet:flightNet
  for(const key of Object.keys(bucket))bucket[key]+=r[key]
 }
 const first=data.results[0],last=data.results.at(-1)
 const summary={label,city,bearing,elev,size,wait,before,held,globeNet,heldNet,flightNet,early:data.results.find(r=>!r.held&&r.ms>=600),
  ms90:data.results.find(r=>!r.held&&r.settled>=last.main*.90)?.ms,first,last,issues,...data}
 console.log(label,'before',before.count,'in',before.duration,'ms',data.mapPasses,'globe passes',data.mainPasses,'other passes',
  data.mapRequests,'globe request attempts',data.mainRequests,'other attempts','main selected',data.earlyMain)
 console.log('first',first.main,'ready',first.ready,'settled',last.main,'ready',last.ready,'drawn',last.drawn,'near',last.nearReady+'/'+last.near,
  'transfer MB',+(globeNet.bytes/1e6).toFixed(2),'+',+(flightNet.bytes/1e6).toFixed(2),'90% at',summary.ms90)
 console.log(data.body.replaceAll('\n',' '))
 console.log('radius',Math.round(before.shownRadius),'m, original disk',last.innerReady+'/'+last.inner,', outer ring',last.outerReady+'/'+last.outer)
 await writeFile(dir+label+'.json',JSON.stringify(summary,null,1))
 assert.ok(data.mapRequests>0&&data.mapPasses>0)
 assert.deepEqual(heldNet,totals())
 assert.equal(data.earlyAttached,false)
 assert.equal(data.mainRequests+data.mainPasses+data.earlyMain,0)
 assert.equal(data.wasSameLayer,true)
 assert.equal(data.attached,true)
 assert.equal(data.readout.drawn,last.drawn)
 assert.equal(data.readout.near,last.near)
 assert.equal(data.readout.nearDrawn,last.nearDrawn)
 assert.equal(data.readout.nearReady,last.nearReady)
 assert.equal(data.readout.prepared,last.ready)
 assert.equal(data.readout.immediate,last.immediate)
 assert.equal(data.readout.main,last.main)
 assert.deepEqual(issues,[])
 assert.deepEqual(data.gl,[0,0])
 assert.equal(data.errors+flightNet.failed+globeNet.failed,0)
 // For the screenshot comparison, show the held Midtown angle once more
 // with streaming enabled. Keep this leg out of the first-view totals.
 if(process.env.ORBIT&&!process.env.NO_SHOTS){
  const {a,e}=held.orbit[5]
  await page.evaluate(({a,e})=>Object.assign(airQA.world.target,{a,e}),{a,e})
  await page.waitForTimeout(1400)
  await expect(()=>{
   const w=airQA.world,p=w.photo
   return Math.abs(w.cam.e-w.target.e)<.1&&!p.statistics.numberOfPendingRequests&&!p.statistics.numberOfTilesProcessing
  })
  await page.waitForTimeout(450)
  await shot('orbit5-full')
  assert.deepEqual(issues,[])
 }
}finally{await browser.close()}
