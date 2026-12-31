// Local replay measurements. Tile identities, requests and camera objects
// live only for this browser session. Reports contain aggregate counts.
import {mkdir,writeFile} from 'node:fs/promises'
import {loadavg} from 'node:os'
import assert from 'node:assert/strict'
import {flightBrowser,local,qaFolder,sceneryRequest} from './flight-browser.mjs'

export const places={
 ny:'RPA5753&t=132&bearing=-52',ewr:'UAL441&t=348&bearing=0',
 phl:'BAW6RB&t=373',sfo:'UAL1558&t=73',jfk:'DAL2702&t=170&bearing=0',
 hill:'DAL988&t=180',sac:'UAL1558&t=605',atl:'DAL1226&t=0',rockies:'DAL1420&t=86'
}

function instrument({globe,budget,limit,baseline}){
 localStorage.setItem('3dair.overview',globe?'on':'off')
 const trace=window.flightTrace={contexts:new Set(),start:0,rows:[],events:{loads:0,reloaded:0,evicted:0}}
 const prototype=HTMLCanvasElement.prototype,context=prototype.getContext
 prototype.getContext=function(kind,...args){
  const gl=context.call(this,kind,...args)
  if(kind==='webgl2'&&gl)trace.contexts.add(gl)
  return gl
 }
 for(const name of ['drawElements','drawArrays','drawArraysInstanced','drawElementsInstanced']){
  const gl=WebGL2RenderingContext.prototype,draw=gl[name]
  gl[name]=function(...args){trace.calls++;return draw.apply(this,args)}
 }
 const round=n=>Math.round(n*100)/100
 const percentile=(array,p)=>array.length?round(array.sort((a,b)=>a-b)[Math.floor((array.length-1)*p)]):null
 const generations=new WeakMap(),seen=new WeakSet()
 const generation=tile=>{
  if(!generations.has(tile))generations.set(tile,{})
  return generations.get(tile)
 }
 const original=new Map(),extra=new Set()
 const observed=new WeakSet(),prepared=new WeakSet()
 let main=[],inset=[],phaseStart=0
 trace.mark=()=>{
  for(const tile of main)original.set(tile,generation(tile))
  for(const tile of inset)if(!original.has(tile))extra.add(generation(tile))
  const o=airQA.world.overview
  if(o.active)trace.disk={eye:o.view.eye.clone(),up:o.view.direction.clone(),radius:o.radius,scale:o.radiusScale}
 }
 trace.reset=(phase,now=performance.now())=>{
  phaseStart=now
  Object.assign(trace,{phase,calls:0,air:0,ground:0,globe:0,drawMs:0,visible:new WeakMap(),
   frames:[],last:0,ready:null,quiet:null,previous:-Infinity})
 }
 trace.reset('entry',0)
 trace.elapsed=()=>performance.now()-phaseStart
 function measure(w){
  const layer=w.surface
  let kept=0,reused=0,again=0,fromGlobe=0,drawn=0,ready=0,near=0,nearReady=0,nearDrawn=0,inner=0,innerReady=0
  const sphere=trace.disk,errors=[]
  const factor=w.height/(2*Math.tan(w.view.fovy*.5))
  for(const [tile,version] of original)if(generation(tile)===version)kept++
  for(const tile of main){
   const t=generation(tile)
   if(original.get(tile)===t)reused++
   else if(original.has(tile))again++
   if(extra.has(t))fromGlobe++
   if(observed.has(t))drawn++
   if(prepared.has(t))ready++
   const center=tile.boundingSphere?.center
   if(!center)continue
   if(Number.isFinite(tile.geometricError))errors.push(factor*tile.geometricError/Math.max(1,w.view.eye.distanceTo(center)))
   if(sphere){
    const delta=center.clone().sub(sphere.eye)
    const distance2=delta.lengthSq()-delta.dot(sphere.up)**2
    if(distance2<=sphere.radius**2){
     near++
     if(prepared.has(t))nearReady++
     if(observed.has(t))nearDrawn++
     if(distance2<=(sphere.radius/sphere.scale)**2){
      inner++
      if(prepared.has(t))innerReady++
     }
    }
   }
  }
  const active=w.overview.active
  const now=performance.now()
  return {ms:Math.round(now-phaseStart),progress:w.last.progress,phase:trace.phase,angle:round(w.cam.a),height:Math.round(w.last?.agl??0),
   main:main.length,globe:active?inset.length:0,original:original.size,only:extra.size,
   kept,reused,again,fromGlobe,drawn,ready,near,nearReady,nearDrawn,inner,innerReady,
   error50:percentile(errors,.5),error90:percentile(errors,.9),
   pending:layer.pending,processing:layer.processing,failed:layer.failed,settled:layer.settled,covered:layer.covered,
   memoryMiB:round(layer.memoryBytes/1048576),budgetMiB:round(layer.budget/1048576),
   payload:layer.received,partial:layer.partial?.main.size,buildings:layer.buildings,quality:layer.qualityStats,
   ...trace.events}
 }
 trace.read=()=>{
  const w=airQA.world,r=w.aircraft.renderer,g=r.getContext(),debug=g.getExtension('WEBGL_debug_renderer_info')
  const times=main.map(t=>trace.visible.get(generation(t))).filter(Number.isFinite)
  return {...measure(w),radius:w.overview.radiusScale,contexts:trace.contexts.size,
   graphics:debug?g.getParameter(debug.UNMASKED_RENDERER_WEBGL):'WebGL2',gl:g.getError(),
   mode:w.mode,ground:[g.drawingBufferWidth,g.drawingBufferHeight],aircraft:[w.aircraft.canvas.width,w.aircraft.canvas.height],
   shared:r.domElement===w.scene.canvas,msaa:w.scene.msaaSamples,
   start3D:Math.round(trace.first),atAircraft:Math.round(trace.end),visible95:percentile(times,.95),
   atRest:trace.ready==null?null:Math.max(0,Math.round(trace.ready-phaseStart)),
   passes:trace.ground,overhead:trace.globe,air:trace.air,calls:trace.calls,drawMs:round(trace.drawMs),
   samples:trace.frames.length,median:percentile(trace.frames,.5),p95:percentile(trace.frames,.95),
   p99:percentile(trace.frames,.99),worst:percentile(trace.frames,1),inspector:w.activity?.read()}
 }
 function bind(w){
  const layer=trace.surface=w.surface,render=layer.render,plane=w.aircraft.render,draw=w.draw
  if(budget>0)w.tileBudget={steady:budget,turn:budget}
  if(limit&&layer.land)layer.land.limit=limit
  if(baseline){
   const update=layer.update
   layer.update=function(options){
    return update.call(this,{...options,quality:{...options.quality,coverage:.48}})
   }
  }
  layer.render=function(renderer,view,overhead,...rest){
   const value=render.call(this,renderer,view,overhead,...rest)
   if(overhead){
    trace.globe++
    inset=this.globe.slice()
    if(w.globeOnly)for(const tile of inset){
     observed.add(generation(tile))
     prepared.add(generation(tile))
    }
   }else{
    trace.ground++
    main=this.selection.slice()
    for(const tile of main){
     const t=generation(tile)
     if(!trace.visible.has(t))trace.visible.set(t,performance.now()-phaseStart)
    }
   }
   return value
  }
  if(w.activity){
   const {loaded,unload}=w.activity
   w.activity.loaded=function(tile){
    trace.events.loads++
    if(seen.has(tile))trace.events.reloaded++
    seen.add(tile)
    if(w.globeOnly)prepared.add(generation(tile))
    return loaded.call(this,tile)
   }
   w.activity.unload=function(tile){
    trace.events.evicted++
    generations.delete(tile)
    return unload.call(this,tile)
   }
  }
  w.aircraft.render=function(...args){trace.air++;return plane.apply(this,args)}
  w.draw=function(...args){
   const start=performance.now()
   try{return draw.apply(this,args)}
   finally{trace.drawMs+=performance.now()-start}
  }
 }
 function frame(t){
  requestAnimationFrame(frame)
  const {world:w,active:a}=window.airQA??{}
  if(!w?.surface)return
  if(!trace.surface)bind(w)
  if(!w.last||!a?.flying)return
  trace.first??=t
  if(a.progress===1){
   trace.end??=t
   if(trace.last)trace.frames.push(t-trace.last)
   trace.last=t
   const close=Math.abs(((w.target.a-w.cam.a+5400+180)%360)-180)<.05&&Math.abs(w.target.e-w.cam.e)<.05
   if(!close||!w.surface.settled||w.overview.active&&w.overview.needed)trace.quiet=trace.ready=null
   else trace.quiet??=t
   if(!trace.ready&&trace.quiet!=null&&t-trace.quiet>=550)trace.ready=trace.quiet
  }
  if(t-trace.previous>125){
   trace.previous=t
   trace.rows.push(measure(w))
  }
 }
 requestAnimationFrame(frame)
}

export async function traceFlight({folder,label,target,size='1512x875',globe=true,budget=0,radius=1,motion='on',limit,baseline=false}){
 const [width,height]=size.split('x').map(Number)
 assert.ok(/^[a-z0-9_-]+$/i.test(label)&&target&&width>0&&height>0)
 assert.ok(radius===1||radius===2)
 assert.ok(limit==null||Number.isInteger(limit)&&limit>0&&limit<=24)
 const dir=qaFolder+'/'+folder,file=dir+'/'+label
 await mkdir(dir,{recursive:true})
 const browser=await flightBrowser()
 try{
  const page=await browser.newPage({viewport:{width,height},hasTouch:width<550,isMobile:width<550,
   reducedMotion:motion==='off'?'reduce':'no-preference'})
  const errors=[],pending=new Set(),phases={}
  const report={label,size,globe,radius,load:loadavg(),phases,errors}
  page.on('pageerror',()=>errors.push('page error'))
  page.on('console',m=>{if(/GL_INVALID|Shader Error|rendering interrupted|overhead view unavailable/i.test(m.text()))errors.push('rendering error')})
  const cdp=await page.context().newCDPSession(page)
  await cdp.send('Performance.enable')
  function metrics(){
   return cdp.send('Performance.getMetrics').then(({metrics})=>Object.fromEntries(metrics.map(m=>[m.name,m.value])))
  }
  let start=await metrics()
  let net
  const begin=()=>net={bytes:0,requests:0,aborted:0,unreported:0,providers:{}}
  begin()
  const context=page.context()
  context.on('request',req=>{
   if(!sceneryRequest(req))return
   net.requests++
   const host=new URL(req.url()).hostname
   net.providers[host]=(net.providers[host]||0)+1
  })
  context.on('requestfailed',req=>{if(sceneryRequest(req))net.aborted++})
  context.on('requestfinished',req=>{
   if(!sceneryRequest(req))return
   const counter=net
   const job=req.sizes().then(({responseBodySize,responseHeadersSize})=>{
    counter.bytes+=Math.max(0,responseBodySize)+Math.max(0,responseHeadersSize)
   }).catch(()=>counter.unreported++).finally(()=>pending.delete(job))
   pending.add(job)
  })
  await page.addInitScript(instrument,{globe,budget:Number(budget),limit,baseline})
  const params=new URLSearchParams('replay='+target)
  if(radius===2)params.set('globeRadius','2')
  if(!params.has('sun'))params.set('sun','day')
  const result=await page.goto(local+'?'+params,{waitUntil:'domcontentloaded'})
  if(new URL(local).hostname==='localhost')assert.equal((await result.serverAddr()).ipAddress.replace(/[\[\]]/g,''),'::1')
  const expect=(fn,arg=null)=>page.waitForFunction(fn,arg,{timeout:65000})
  await expect(()=>window.airQA?.active?.flying&&flightTrace.surface)
  const settle=()=>expect(()=>flightTrace.ready!=null)
  const wait=ms=>page.waitForTimeout(ms)
  const shot=key=>process.env.NO_SHOTS?null:page.screenshot({path:file+'-'+key+'.png'})
  const reset=async key=>{
   start=await metrics()
   begin()
   await page.evaluate(k=>flightTrace.reset(k),key)
  }
  const record=async key=>{
   const [after,state]=await Promise.all([metrics(),page.evaluate(()=>flightTrace.read()),Promise.all([...pending])])
   const phase=phases[key]={...state,net:{...net},heap:after.JSHeapUsedSize,
    scriptMs:Math.round((after.ScriptDuration-start.ScriptDuration)*1000),load:loadavg()}
   console.log(key,phase.main,'flight',phase.globe,'overhead',phase.atRest,'ms to settle',
    phase.visible95,'ms to 95%',phase.p95,'ms p95',phase.memoryMiB,'MiB',phase.net.requests,'requests')
   assert.equal(state.gl,0)
   return phase
  }
  const save=async extras=>{
   Object.assign(report,extras)
   report.rows=await page.evaluate(()=>flightTrace.rows)
   await writeFile(file+'.json',JSON.stringify(report,null,1))
   assert.deepEqual(errors,[])
  }
  return {browser,page,expect,wait,shot,reset,record,save,settle,phases,network:()=>net}
 }catch(error){await browser.close();throw error}
}
