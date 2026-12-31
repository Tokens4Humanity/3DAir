// Isolated renderer measurement. No WebGPU fallback is accepted as WebGPU.
// One real glTF, native materials, shadows, the same orbit and UHD buffers.
// Deliberately excludes the app's custom shaders, stream and atmosphere.
import {chromium} from 'playwright'
import {mkdir,readFile,writeFile} from 'node:fs/promises'
import assert from 'node:assert/strict'
const dir='.local/qa/webgpu'
await mkdir(dir,{recursive:true})
const key=process.argv.slice(2).find(a=>!a.startsWith('--'))||'crj900-dal-rb'
const throughput=process.argv.includes('--throughput')
const models=JSON.parse(await readFile('public/data/detail.json'))
const file=models.aircraft[key]?.path
if(!file||!/^[-a-z0-9]+$/i.test(key))throw Error('Choose a detailed exterior from detail.json')
const browser=await chromium.launch({channel:'chrome',headless:true})
const issues=[],results=[]
try{
 for(const [i,mode] of ['webgl','webgpu','webgpu','webgl'].entries()){
  const page=await browser.newPage({viewport:{width:1920,height:1080}})
  page.on('pageerror',err=>issues.push(err.message.split('?')[0].slice(0,160)))
  page.on('console',e=>{if(/validation error|Shader Error|is not valid|uncaptured error/i.test(e.text()))issues.push(e.text().slice(0,150))})
  // Serve Three's installed ESM files unmodified. Import maps keep the
  // loader and both renderers on a single shared version of three.core.
  await page.route('**/__three/**',async r=>{
   const pathname=new URL(r.request().url()).pathname
   const source=pathname.slice('/__three/'.length)
   if(!/^(build|examples\/jsm)\/[a-zA-Z0-9_./-]+\.js$/.test(source)||source.includes('..'))return r.abort()
   await r.fulfill({path:'node_modules/three/'+source,contentType:'text/javascript'})
  })
  await page.route('**/renderer-check.html',r=>r.fulfill({contentType:'text/html',body:`<!doctype html>
   <meta charset="utf-8"><link rel="icon" href="data:,">
   <script type="importmap">{"imports":{"three":"/__three/build/three.module.js","three/webgpu":"/__three/build/three.webgpu.js","three/tsl":"/__three/build/three.tsl.js","three/addons/":"/__three/examples/jsm/"}}</script>
   <style>body{margin:0;background:#f4f6fb}canvas{display:block;width:100vw;height:100vh}</style><canvas></canvas>`}))
  await page.goto('http://127.0.0.1:5183/renderer-check.html')
  const result=await page.evaluate(async({mode,file,throughput})=>{
   const gpu=mode==='webgpu'
   const [T,{GLTFLoader},{MeshoptDecoder}]=await Promise.all([
    import(gpu?'three/webgpu':'three'),import('three/addons/loaders/GLTFLoader.js'),import('three/addons/libs/meshopt_decoder.module.js')
   ])
   const renderer=new (gpu?T.WebGPURenderer:T.WebGLRenderer)({
    canvas:document.querySelector('canvas'),antialias:true,alpha:true,powerPreference:'high-performance'
   })
   if(gpu){
    await renderer.init()
    if(!renderer.backend.isWebGPUBackend)throw Error('Chrome did not initialize a WebGPU backend')
   }else if(!renderer.capabilities.isWebGL2)throw Error('WebGL 2 unavailable')
   const gl=gpu?null:renderer.getContext()
   const device=gpu?renderer.backend.device:null
   if(device)device.addEventListener('uncapturederror',e=>console.error('Uncaptured error',e.error.message))
   renderer.setSize(3840,2160,false)
   renderer.setClearColor(0,0)
   renderer.toneMapping=T.ACESFilmicToneMapping
   renderer.toneMappingExposure=1.03
   renderer.shadowMap.enabled=true
   renderer.shadowMap.type=T.PCFShadowMap
   const scene=new T.Scene(),camera=new T.PerspectiveCamera(33,16/9,.25,1000)
   const {scene:body,parser}=await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync('/fleet/'+file)
   const {L,span,H}=parser.json.extras.livesfo.dims
   const size=Math.max(span,L)
   body.position.set(0,-H*.394,-L/2)
   let triangles=0,meshes=0
   body.traverse(n=>{
    if(!n.isMesh)return
    n.castShadow=n.receiveShadow=true
    n.frustumCulled=false
    meshes++
    triangles+=(n.geometry.index?.count||n.geometry.getAttribute('position').count)/3
   })
   const sun=new T.DirectionalLight(0xfff0d7,2.1)
   sun.position.set(-46,68,-31)
   sun.castShadow=true
   sun.shadow.mapSize.set(2048,2048)
   Object.assign(sun.shadow.camera,{near:1,far:240,left:-size*.7,right:size*.7,top:size*.7,bottom:-size*.7})
   sun.shadow.camera.updateProjectionMatrix()
   sun.shadow.normalBias=.023
   const fill=new T.DirectionalLight(0xe4efff,.74)
   fill.position.set(18,34,-66)
   scene.add(sun,fill,body,new T.HemisphereLight(0xe1ecff,0xd4d7df,1.58))
   const draw=a=>{
    camera.position.set(Math.sin(a),.18+.16*Math.cos(a*2),-Math.cos(a)).multiplyScalar(size*1.35)
    camera.lookAt(0,0,0)
    renderer.render(scene,camera)
   }
   const frame=()=>new Promise(r=>requestAnimationFrame(r))
   const phase=async ms=>{
    const start=await frame(),times=[]
    let t=start
    while(t-start<ms){
     draw(2*Math.PI*(t-start)/ms-1)
     const now=await frame()
     times.push(now-t)
     t=now
    }
    const fps=1000*times.length/(t-start)
    times.sort((a,b)=>a-b)
    return {fps:+fps.toFixed(2),p95:+times[Math.floor(times.length*.95)].toFixed(2),worst:+times.at(-1).toFixed(2)}
   }
   await phase(1550)
   const metric=await phase(4600)
   if(throughput){
    // Work completed, including CPU submission and GPU execution. This
    // measures neither time to present nor isolated GPU draw time. Bound
    // outstanding work to 16 renders, then drain the queue on both APIs.
    const drain=async()=>{
     if(gpu)return device.queue.onSubmittedWorkDone()
     const sync=gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE,0)
     gl.flush()
     try{
      const end=performance.now()+8000
      for(;;){
       const state=gl.clientWaitSync(sync,0,0)
       if(state===gl.CONDITION_SATISFIED||state===gl.ALREADY_SIGNALED)return
       if(state===gl.WAIT_FAILED||performance.now()>end)throw new Error('WebGL fence did not signal')
       // A nested setTimeout is usually clamped to 4 ms. Post one task
       // per poll to let Chrome advance WebGL fences without that bias.
       if(globalThis.scheduler?.postTask)await scheduler.postTask(()=>{},{delay:1})
       else await new Promise(resolve=>setTimeout(resolve,1))
      }
     }finally{gl.deleteSync(sync)}
    }
    const count=16,batches=8,times=[],submission=[]
    await drain()
    for(let i=0;i<batches;i++){
     const begin=performance.now()
     for(let j=0;j<count;j++)draw(2*Math.PI*(i*count+j)/(count*batches)-1)
     submission.push(+(performance.now()-begin).toFixed(2))
     await drain()
     times.push(+(performance.now()-begin).toFixed(2))
    }
    const total=times.reduce((a,b)=>a+b,0)
    metric.work={renders:count*batches,count,times,submission,msPerRender:+(total/(count*batches)).toFixed(2)}
   }
   draw(-1)
   if(gpu)await device.queue.onSubmittedWorkDone()
   const debug=gl?.getExtension('WEBGL_debug_renderer_info')
   return {mode,api:gpu?'WebGPU':'WebGL 2',gpu:gpu?device.adapterInfo?.architecture:debug?gl.getParameter(debug.UNMASKED_RENDERER_WEBGL):'undisclosed',
    width:renderer.domElement.width,height:renderer.domElement.height,meshes,triangles,msaa:gpu?renderer.samples:gl.getParameter(gl.SAMPLES),...metric,error:gl?.getError()||0}
  },{mode,file,throughput})
  console.log(result)
  await page.screenshot({path:dir+'/'+key+'-'+i+'-'+mode+'.png'})
  assert.equal(result.error,0)
  results.push(result)
  await page.close()
 }
 await writeFile(dir+'/'+key+(throughput?'-work':'')+'.json',JSON.stringify({results,issues},null,2))
 assert.deepEqual(issues,[])
 assert.equal(new Set(results.map(r=>r.triangles)).size,1)
}finally{
 if(issues.length)console.warn(issues.slice(0,4))
 await browser.close()
}
