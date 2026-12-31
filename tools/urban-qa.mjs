// Geometry, glass and runway checks at synthetic, repeatable camera poses.
// No invented position is passed to a traffic provider or shown as a flight.
import {execFileSync} from 'node:child_process'
import {mkdir,writeFile} from 'node:fs/promises'
import {loadavg} from 'node:os'
import assert from 'node:assert/strict'
import sharp from 'sharp'
import {meanSeaLevel} from 'egm96-universal'
import {flightBrowser,local,qaFolder,sceneryRequest} from './flight-browser.mjs'
import {measureGround} from './terrain-depth.mjs'
import {trafficFixture} from './flight-fixtures.mjs'

const poses={
 alps:[45.956,7.711,5290,304,18],
 west:[40.71051,-74.02542,400,76,9],
 north:[40.72552,-74.010796,500,189,10],
 east:[40.711,-74.0034,610,283,23],
 street:[40.710156,-74.016610,250,78,9],
 midtown:[40.74817,-73.9943,370,80,14],
 bridge:[40.70172,-74.002379,210,50,15],
 grove:[40.76741,-73.97561,100,24,17],
 park:[40.764252,-73.978713,230,24,16],
 sdu:[-22.925,-43.162,245,8,15],
 rio:[-22.919,-43.177,550,207,14],
 cgh:[-23.616,-46.661,985,164,14],
 paulista:[-23.5646,-46.6578,1110,122,18]
}
const names=process.argv.slice(2)
if(!names.length)names.push('west','north','east','street','bridge','park','cgh')
assert.ok(names.every(name=>Object.hasOwn(poses,name)))
const out=qaFolder+'/urban'
const report={synthetic:true,revision:execFileSync('git',['rev-parse','--short','HEAD'],{encoding:'utf8'}).trim(),
 start:loadavg(),errors:0,frames:[],size:[1440,810]}
const browser=await flightBrowser()
try{
 await mkdir(out,{recursive:true})
 const page=await browser.newPage({viewport:{width:1440,height:810},reducedMotion:'reduce'})
 const client=await page.context().newCDPSession(page)
 await client.send('Performance.enable')
 const time=async()=>(await client.send('Performance.getMetrics')).metrics.find(m=>m.name==='ScriptDuration').value
 let requests=0,municipal=0
 page.context().on('request',r=>{
  if(sceneryRequest(r))requests++
  if(['pgeo3.rio.rj.gov.br','raster.geosampa.prefeitura.sp.gov.br'].includes(new URL(r.url()).hostname))municipal++
 })
 page.on('pageerror',()=>report.errors++)
 page.on('console',m=>{if(/shader error|GL_INVALID|VALIDATE_STATUS false/i.test(m.text()))report.errors++})
 await page.route('**/api/traffic*',r=>r.fulfill({json:trafficFixture()}))
 await page.goto(local+'?replay=RPA5753&t=132&pause=1&weather=off&sun=day',{waitUntil:'domcontentloaded'})
 await page.waitForFunction(()=>window.airQA?.world.scene&&airQA.active?.progress===1)
 await page.addStyleTag({content:'#viewer > :not(#credits):not(#world){display:none!important} #landmarks{display:none!important} #world:after{content:"3DAir   /   Synthetic inspection camera";font:500 13px system-ui;position:fixed;top:14px;left:14px;color:#fff;padding:6px 10px;background:#101a2bb8;border-radius:5px;z-index:50}'})
 await page.evaluate(async()=>{
  const {world:w,active:a}=airQA
  if(w.mode!=='terrain')throw Error('Expected open terrain')
  const {ecef}=await import('/src/earth/geodesy.js')
  window.projectPoint=(lat,lon,z)=>ecef(lat,lon,z).applyMatrix4(w.surface.frame.toLocal).project(w.camera)
  w.overview.setOpen(false)
  w.aircraft.render=()=>{}
  w.atmo.shadow.update=()=>{}
  w.atmo.shadow.info.x=0
  window.sample=a.sample()
 })
 for(const name of names){
  const pose=poses[name],started=performance.now(),before=municipal
  await page.evaluate(([lat,lon,msl,heading,e,undulation,skipProbe])=>{
   const {world:w,active:a}=airQA
   const f={...sample,lat,lon,heading,track:heading,undulation,geo:(msl+undulation)/.3048,
    baro:msl/.3048,runway:null,gs:0,at:sample.at+Math.round(performance.now())}
   a.sample=()=>f
   w.target.a=w.cam.a=180
   w.target.e=w.cam.e=e
   w.probe.clear()
   if(skipProbe)w.probe.request=()=>{}
   else delete w.probe.request
   w.replayFrames.reset()
   window.idle=null
  },[...pose,meanSeaLevel(pose[0],pose[1]),name==='alps'&&process.env.NO_PROBE==='1'])
  await page.waitForTimeout(350)
  await page.waitForFunction(()=>{
   const {active:a,world:w}=airQA
   if(w.scene.requestRenderMode&&a.progress===1&&w.surface.settled)window.idle??=performance.now()
   else window.idle=null
   return idle&&performance.now()-idle>700
  },null,{timeout:65000})
  const ready=performance.now()-started
  const png=await page.screenshot({path:out+'/'+name+'.png'})
  const state=await page.evaluate(()=>{
   const w=airQA.world,s=w.surface
   return {quality:s.qualityStats,buildings:s.buildings,gl:w.aircraft.renderer.getContext().getError(),
    bytes:s.received,memory:s.memoryBytes,failed:s.failed,agl:w.last.agl,
    credit:document.querySelector('#credits').innerText,buffer:[w.scene.canvas.width,w.scene.canvas.height],
    tower:[150,175,200,225,250,275,300,325,350,375].map(h=>projectPoint(40.713,-74.01319,h-30).toArray())}
  })
  // Read only a small strip from the composited flight image. These are
  // relative exposure diagnostics for the fixed daylight inspection lens.
  let exposure
  if(name==='west'||name==='north'){
   const {data,info}=await sharp(png).removeAlpha().raw().toBuffer({resolveWithObject:true})
   const samples=[]
   for(const [u,v] of state.tower){
    const x=Math.round((u+1)*.5*info.width),y=Math.round((1-v)*.5*info.height)
    assert.ok(x>=10&&x+10<info.width&&y>5&&y+5<info.height)
    for(let i=-9;i<=9;i++)for(let j=-4;j<=4;j++){
     const k=((y+j)*info.width+x+i)*3
     samples.push(.213*data[k]+.715*data[k+1]+.072*data[k+2])
    }
   }
   samples.sort((a,b)=>a-b)
   exposure=[.1,.5,.9].map(q=>Math.round(samples[Math.floor(q*samples.length)]))
  }
  if(name==='alps'){
   state.skipProbe=process.env.NO_PROBE==='1'
   state.depth=await measureGround(page,.6)
   state.resolution=await page.evaluate(()=>{
    const s=airQA.world.surface
    const detail={}
    for(const t of s.selection){
     if(t.base)continue
     const p=s.land.get(t),z=t.z+Math.log2(p.crop.z)
     const name=p.source+'@'+z+(p.crop.z<1?' parent':'')
     detail[name]=(detail[name]??0)+1
    }
    return detail
   })
   console.log('Lower mountain view',state.depth,'clearance',state.agl)
  }
  if(name==='grove'||name==='park'){
   // Shadows and trunk draws can both succeed with missing foliage.
   // Count green pixels against fixed park views, including distant trees.
   const rgb=await sharp(png).removeAlpha().raw().toBuffer()
   let green=0
   for(let i=0;i<rgb.length;i+=3){
    if(rgb[i+1]>=rgb[i]*1.12+3&&rgb[i+1]>rgb[i+2]*1.1+3)green++
   }
   state.green=green*3/rgb.length
  }
  state.municipalRequests=municipal-before
  delete state.tower
  if(process.env.LONG_TURN){
   const away=await page.evaluate(async()=>{
    const {world:w}=airQA
    w.target.a=w.cam.a=0
    const start=w.scene.draws
    // Keep the opposite direction on screen long enough for metadata
    // cleanup even on a fast network with nothing else left to fetch.
    while(w.scene.draws-start<145){
     w.replayFrames.reset()
     await new Promise(requestAnimationFrame)
    }
    return w.scene.draws-start
   })
   await page.waitForFunction(()=>airQA.world.surface.settled&&airQA.world.scene.requestRenderMode)
   await page.screenshot({path:out+'/'+name+'-away.png'})
   await page.evaluate(()=>{
    const {world:w}=airQA
    window.reads={buildings:0,canopy:0}
    const request=w.service.request
    window.previousRequest=request
    w.service.request=(kind,...args)=>{
     if(kind in reads)reads[kind]++
     return request.call(w.service,kind,...args)
    }
    w.target.a=w.cam.a=180
    w.replayFrames.reset()
   })
   await page.waitForTimeout(500)
   await page.waitForFunction(()=>airQA.world.surface.settled&&airQA.world.scene.requestRenderMode)
   await page.screenshot({path:out+'/'+name+'-return.png'})
   state.revisit={away,...await page.evaluate(()=>({reads,buildings:airQA.world.surface.buildings}))}
   await page.evaluate(()=>{airQA.world.service.request=previousRequest})
   console.log(name,'after a long turn',state.revisit)
  }
  let recovery
  if(process.env.RECOVER){
   await page.evaluate(()=>{
    window.contextLoss=airQA.world.aircraft.renderer.getContext().getExtension('WEBGL_lose_context')
    contextLoss.loseContext()
   })
   await page.waitForFunction(()=>airQA.world.lost)
   await page.waitForTimeout(750)
   await page.evaluate(()=>contextLoss.restoreContext())
   await page.waitForFunction(()=>!airQA.world.lost&&airQA.world.scene.requestRenderMode&&airQA.world.surface.settled)
   await page.waitForTimeout(450)
   const restored=await page.screenshot({path:out+'/'+name+'-restored.png'})
   const rgb=bytes=>sharp(bytes).removeAlpha().raw().toBuffer()
   const one=await rgb(png),two=await rgb(restored)
   let changed=0
   for(let i=0;i<one.length;i++)if(Math.abs(one[i]-two[i])>5)changed++
   recovery=await page.evaluate(()=>({quality:airQA.world.surface.qualityStats,
    gl:airQA.world.aircraft.renderer.getContext().getError()}))
   recovery.changed=changed/one.length
   console.log(name,'after context recovery',recovery)
   assert.equal(recovery.gl,0)
   assert.ok(recovery.changed<.001)
   if(name==='west')assert.ok(state.quality.skylinePasses&&recovery.quality.skylinePasses>state.quality.skylinePasses)
  }
  let timing
  if(process.env.PROFILE){
   const count=requests,begin=await time()
   timing=await page.evaluate(async n=>{
    const {world:w}=airQA
    const times=[],r=w.aircraft.renderer,original=r.render
    let calls=0,submissions=0,triangles=0
    r.render=function(...args){
     original.apply(this,args)
     submissions++
     calls+=this.info.render.calls
     triangles+=this.info.render.triangles
    }
    const tick=()=>new Promise(resolve=>requestAnimationFrame(resolve))
    let t=await tick()
    try{
     for(let i=0;i<n;i++){
      w.replayFrames.reset()
      const next=await tick()
      times.push(next-t)
      t=next
     }
    }finally{r.render=original}
    times.sort((a,b)=>a-b)
    return {samples:n,median:times[Math.floor(n*.5)],p95:times[Math.floor(n*.95)],calls:calls/n,triangles:triangles/n,submissions:submissions/n}
   },Number(process.env.PROFILE))
   timing.scriptMs=(await time()-begin)*1000/timing.samples
   timing.requests=requests-count
  }
  report.frames.push({name,pose,ready,...state,exposure,timing,recovery})
  console.log(name,'visible parts',state.buildings,'GL',state.gl,'exposure',exposure,'timing',timing)
  assert.equal(state.gl,0)
  if(name==='alps'){
   assert.ok(state.credit.includes('Mapterhorn')&&!state.failed)
   if(!state.skipProbe)assert.ok(state.agl>0&&state.agl<4200,'Missing local mountain clearance')
   assert.ok(state.depth.sky<100&&state.depth.longest<8,'Missing terrain in the lower 60 percent of the frame')
  }
  else assert.ok(state.buildings>0&&state.credit.includes('Overture'))
  if(state.green!=null)assert.ok(state.green>(name==='grove'?.33:.13),'Tree crowns missing')
  if(state.revisit){
   assert.equal(state.revisit.buildings,state.buildings)
   assert.deepEqual(state.revisit.reads,{buildings:0,canopy:0})
  }
  if(name==='rio'||name==='sdu')assert.ok(state.credit.includes('PCRJ'))
  if(name==='cgh'||name==='paulista')assert.ok(state.credit.includes('GeoSampa'))
  if(timing){
   assert.equal(timing.requests,0)
   assert.ok(timing.calls>1)
  }
 }
 assert.equal(report.errors,0)
 for(const frame of report.frames)if(frame.exposure){
  // Mid-tone glass must read against the sky without crushing the dark
  // face or clipping highlights. The three samples are percentiles.
  const [lo,mid,hi]=frame.exposure
  assert.ok(mid>62&&mid<200&&lo>24&&hi<236&&hi-lo>=16,'Daylight glass exposure on '+frame.name)
 }
}finally{
 report.end=loadavg()
 await browser.close()
 await writeFile(out+'/review.json',JSON.stringify(report,null,1))
}
