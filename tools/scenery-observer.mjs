// Installed by Playwright before navigation. Do not load this in the viewer.
export function observe({profile,globe}){
 const now=()=>performance.now()
 if(!globe)localStorage.setItem('3dair.overview','off')
 const spans=[],messages=[],stores=[],gpu=[],queues=new Map()
 const q=window.bench={spans,messages,stores,gpu}
 function timed(object,key,lane){
  const original=object[key]
  object[key]=function(...args){
   const from=now()
   try{return original.apply(this,args)}finally{spans.push([lane,from,now()])}
  }
 }
 if(profile){
  // Measure the JS/driver boundary. Driver execution can finish much later.
  const gl=WebGL2RenderingContext.prototype
  for(const name of ['bufferData','bufferSubData','texImage2D','texSubImage2D','texImage3D','texSubImage3D','texStorage2D','texStorage3D','generateMipmap'])timed(gl,name,'upload')
  for(const name of ['compileShader','linkProgram','getProgramParameter','getUniformLocation','getAttribLocation','getActiveUniform','getActiveAttrib'])timed(gl,name,'shader')
  const post=Worker.prototype.postMessage
  Worker.prototype.postMessage=function(message,...args){
   if(message?.kind&&message?.id){
    if(!this.scenery){
     this.scenery=true
     this.addEventListener('message',({data})=>{
      if(data.sent)spans.push(['delivery',data.sent-performance.timeOrigin,now()])
     })
    }
    messages.push([message.id,now()])
   }
   return post.call(this,message,...args)
  }
 }
 // A queue can stay nonempty while all slots are busy. Track its union
 // separately from the wait of an individual tile behind earlier jobs.
 function watchStore(store,kind){
  const pump=store.pump,started=new Map()
  const start=store.start
  store.start=function(tile,job){
   const at=now(),queued=started.get(tile)??at
   const load=q.loads[kind]??={starts:0,peak:0}
   load.starts++
   load.peak=Math.max(load.peak,this.active.size)
   stores.push([kind,queued,at])
   started.delete(tile)
   return start.call(this,tile,job)
  }
  store.pump=function(){
   pump.call(this)
   const at=now()
   if(this.queue.length){
    if(!queues.has(kind))queues.set(kind,at)
    const wanted=new Set(this.queue)
    for(const tile of wanted)if(!started.has(tile))started.set(tile,at)
    for(const tile of started.keys())if(!wanted.has(tile))started.delete(tile)
   }else{
    if(queues.has(kind))spans.push(['queue',queues.get(kind),at,kind])
    queues.delete(kind)
    started.clear()
   }
  }
 }
 function watchGPU(scene,gl){
  const ext=gl.getExtension('EXT_disjoint_timer_query_webgl2')
  q.timer=!!ext
  if(!ext)return
  const pending=[],draw=scene.draw
  scene.draw=function(...args){
   const query=gl.createQuery()
   gl.beginQuery(ext.TIME_ELAPSED_EXT,query)
   try{return draw.apply(this,args)}finally{
    gl.endQuery(ext.TIME_ELAPSED_EXT)
    pending.push([now(),query])
   }
  }
  q.collect=()=>{
   if(!pending.length)return
   const disjoint=gl.getParameter(ext.GPU_DISJOINT_EXT)
   while(pending.length&&(disjoint||gl.getQueryParameter(pending[0][1],gl.QUERY_RESULT_AVAILABLE))){
    const [at,query]=pending.shift()
    if(disjoint)q.disjoint=true
    else gpu.push([at,gl.getQueryParameter(query,gl.QUERY_RESULT)/1e6])
    gl.deleteQuery(query)
   }
  }
 }
 const pct=(values,f)=>values.length?values.toSorted((a,b)=>a-b)[Math.ceil(values.length*f)-1]:null
 let seen,frames,start,last,baseDraws,peak,heap
 q.reset=()=>{
  start=q.started=now()
  last=q.quiet=q.ready=null
  peak=heap=0
  q.loads={}
  seen=new WeakMap()
  frames=[]
  baseDraws=window.airQA?.world?.scene?.draws??0
 }
 q.reset()
 start=0
 function tick(){
  requestAnimationFrame(tick)
  const {world:w,active:a}=window.airQA??{}
  const s=w?.surface
  if(!s||!w.scene)return
  const at=now()
  if(!q.observing){
   q.observing=true
   if(profile){
    for(const key of ['city','trees','land'])watchStore(s[key],key)
    timed(s,'update','selection')
    watchGPU(w.scene,w.aircraft.renderer.getContext())
    timed(w.scene,'draw','draw')
   }
   const render=s.render
   s.render=function(renderer,view,inset,sun){
    const value=render.call(this,renderer,view,inset,sun)
    if(!inset){
     const at=now()
     for(const tile of this.selection)if(!seen.has(tile))seen.set(tile,at-start)
    }
    return value
   }
   const aircraft=w.aircraft.render
   w.aircraft.render=function(...args){
    const value=aircraft.apply(this,args)
    if(window.airQA.active?.flying)q.aircraft??=now()
    return value
   }
  }
  q.collect?.()
  peak=Math.max(peak,s.memoryBytes)
  heap=Math.max(heap,performance.memory?.usedJSHeapSize??0)
  if(!a?.flying||!w.last)return
  if(!q.ground&&s.selection.length&&Number(getComputedStyle(document.getElementById('world')).opacity)>0)q.ground=at
  if(a.progress<1){q.descent=true;return}
  q.arrival??=at
  if(last)frames.push(at-last)
  last=at
  const o=w.overview
  const aligned=Math.abs(((w.target.a-w.cam.a+540)%360)-180)<.05
  const quiet=aligned&&s.settled&&!s.pending&&(globe?o?.active&&o.settled:!o?.active)
  if(!quiet)q.quiet=q.ready=null
  else q.quiet??=at
  if(q.quiet&&at-q.quiet>=550)q.ready=q.quiet
 }
 requestAnimationFrame(tick)
 q.read=()=>{
  const w=airQA.world,s=w.surface,gl=w.aircraft.renderer.getContext()
  const debug=gl.getExtension('WEBGL_debug_renderer_info')
  const detail=tiles=>{
   const times=tiles.map(t=>seen.get(t)).filter(Number.isFinite)
   return times.length===tiles.length?pct(times,.95):null
  }
  const near=s.selection.filter(t=>t.boundingSphere.center.distanceTo(s.frame.center)<=5.125*w.last.agl)
  return {start,end:now(),loads:profile?q.loads:undefined,aircraft:q.aircraft,ground:q.ground,arrival:q.arrival,descent:!!q.descent,
   settled:q.ready===null?null:q.ready-start,
   detail95:detail(s.selection),near95:detail(near),near:near.length,
   renderer:debug?gl.getParameter(debug.UNMASKED_RENDERER_WEBGL):null,
   buffer:[gl.drawingBufferWidth,gl.drawingBufferHeight],glError:gl.getError(),lost:w.lost,
   failed:s.failed,pending:s.pending,selected:s.selection.length,globe:w.overview?.selected??0,
   radius:w.overview?.radiusScale,buildings:s.buildings,quality:s.qualityStats,
   credits:document.querySelector('#credits')?.innerText,painted:w.aircraft.painted,
   camera:w.cam,agl:w.last.agl,altitude:w.last.alt,clearanceLimited:w.last.limited,
   peakScene:peak,peakHeap:heap||null,draws:w.scene.draws-baseDraws,
   frame50:pct(frames,.5),frame95:pct(frames,.95),longest:pct(frames,1),frames:frames.length,
   reuse:w.activity?.read(),workerBytes:s.received,paused:airQA.active.paused}
 }
}
