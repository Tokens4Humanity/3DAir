// One GPU-backed Lab visit. Pass a local dev or preview origin and first or repeat.
// Run each revision in a new Chrome process. A fresh browser profile alone
// does not invalidate Metal's program cache.
import {chromium} from 'playwright'
import assert from 'node:assert/strict'
import {loadavg} from 'node:os'

const [origin,visit]=process.argv.slice(2)
assert.ok(origin&&['first','repeat'].includes(visit),'Expected an origin and first or repeat')
const url=new URL('/fleet.html?model=a320%2FDAL&reg=N357NW',origin)
const browser=await chromium.launch({channel:'chrome',args:['--use-angle=metal','--enable-gpu','--ignore-gpu-blocklist','--mute-audio']})
try{
 const page=await browser.newPage({viewport:{width:1536,height:864},deviceScaleFactor:2})
 const errors=[]
 page.on('pageerror',e=>errors.push(e.message))
 await page.addInitScript(salt=>{
  if(!PerformanceObserver.supportedEntryTypes.includes('longtask'))throw Error('Long Tasks unavailable')
  const m=window.visit={shaders:0,changed:0,links:0,queries:0,blocks:[],frameGap:0}
  // A compositor stall need not be a JavaScript long task.
  let last=performance.now()
  requestAnimationFrame(function frame(){
   if(m.picture)return
   const now=performance.now()
   m.frameGap=Math.max(m.frameGap,now-last)
   last=now
   requestAnimationFrame(frame)
  })
  new PerformanceObserver(list=>{
   for(const e of list.getEntries())m.blocks.push([e.startTime,e.duration])
  }).observe({type:'longtask',buffered:true})
  const proto=WebGL2RenderingContext.prototype,types=new WeakMap()
  const {createShader,shaderSource,linkProgram}=proto
  // Record the type at creation. Asking the driver for it adds a sync query.
  proto.createShader=function(type){
   const shader=createShader.call(this,type)
   types.set(shader,type)
   return shader
  }
  proto.shaderSource=function(shader,source){
   m.shaders++
   if(salt){
    const vertex=types.get(shader)===this.VERTEX_SHADER
    const output=vertex?'gl_Position':/out\s+(?:highp|mediump|lowp)?\s*vec4\s+(\w+)/.exec(source)?.[1]
    const end=source.lastIndexOf('}')
    if(end>0&&output){
     source=source.slice(0,end)+'\n '+output+(vertex?'.x':'.r')+' += '+salt+'e-10;\n'+source.slice(end)
     m.changed++
    }
   }
   return shaderSource.call(this,shader,source)
  }
  proto.linkProgram=function(program){m.links++;return linkProgram.call(this,program)}
  for(const key of ['getProgramParameter','getProgramInfoLog']){
   const query=proto[key]
   proto[key]=function(...args){
    const start=performance.now(),result=query.apply(this,args)
    m.queries+=performance.now()-start
    return result
   }
  }
  const observed=new MutationObserver(()=>{
   const canvas=document.querySelector('#aircraft[data-ready]')
   if(!canvas)return
   observed.disconnect()
   m.submitted=performance.now()
   // The frame has been submitted, but the GPU may still be working.
   // Sample completion without blocking. This cannot measure panel scanout.
   const gl=canvas.getContext('webgl2')
   const fence=gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE,0)
   gl.flush()
   function check(){
    const result=gl.clientWaitSync(fence,0,0)
    if(result===gl.TIMEOUT_EXPIRED)return requestAnimationFrame(check)
    gl.deleteSync(fence)
    if(result===gl.WAIT_FAILED)throw Error('GPU completion unavailable')
    m.picture=performance.now()
   }
   requestAnimationFrame(check)
  })
  observed.observe(document,{subtree:true,attributes:true,attributeFilter:['data-ready']})
 },visit==='first'?(1+Math.random()).toFixed(9):null)
 const started=new Date().toISOString(),load=loadavg()
 await page.goto(url.href)
 await page.waitForFunction(()=>window.visit.picture)
 const end=loadavg()
 // Let the observer deliver the last task before collecting the result.
 await page.waitForTimeout(150)
 const stats=await page.evaluate(()=>{
  const canvas=document.querySelector('#aircraft'),gl=canvas.getContext('webgl2')
  const info=gl.getExtension('WEBGL_debug_renderer_info')
  const {picture,submitted,blocks,queries,...rest}=window.visit
  const long=blocks.filter(([start,ms])=>start<picture&&ms>50)
  return {...rest,frameGap:Math.round(rest.frameGap),picture:Math.round(picture),submitted:Math.round(submitted),queries:Math.round(queries),
   longest:long.length?Math.max(...long.map(b=>b[1])):null,count:long.length,blocks:long,
   khr:!!gl.getExtension('KHR_parallel_shader_compile'),gpu:info&&gl.getParameter(info.UNMASKED_RENDERER_WEBGL),
   size:[canvas.width,canvas.height],id:canvas.dataset.ready,glError:gl.getError()}
 })
 assert.deepEqual(errors,[])
 assert.equal(stats.id,'a320/DAL')
 assert.equal(stats.glError,0)
 assert.deepEqual(stats.size,[3072,1728])
 assert.ok(stats.links>0)
 assert.equal(stats.shaders,stats.links*2)
 assert.equal(stats.changed,visit==='first'?stats.shaders:0)
 console.log(JSON.stringify({visit,started,load,end,browser:browser.version(),...stats}))
}finally{await browser.close()}
