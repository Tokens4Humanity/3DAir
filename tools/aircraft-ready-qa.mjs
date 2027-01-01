// Run against npm run dev in Chrome with KHR_parallel_shader_compile.
// Hold real programs at the completion check so a fast cache can't hide a race.
import {chromium} from 'playwright'
import assert from 'node:assert/strict'
import {mkdir,writeFile} from 'node:fs/promises'

const dir='.local/qa/aircraft-ready'
await mkdir(dir,{recursive:true})
const browser=await chromium.launch({channel:'chrome',args:['--enable-gpu','--use-angle=metal','--mute-audio']})
const errors=[]
let sendFinish
const finish=new Promise(resolve=>{sendFinish=resolve})
try{
 const page=await browser.newPage({viewport:{width:1360,height:840},reducedMotion:'reduce'})
 page.on('pageerror',e=>errors.push(e.message))
 await page.route('**/materials/enamel.png',async route=>{await finish;await route.continue()})
 await page.addInitScript(()=>{
  const gl=WebGL2RenderingContext.prototype
  const query=gl.getProgramParameter
  // The driver can finish normally. Only postpone the readiness signal.
  window.gate={hold:true,polls:0,shown:[],earlyQueries:0,bands:0,whole:0,gpuPolls:0}
  const wait=gl.clientWaitSync
  gl.clientWaitSync=function(sync,flags,timeout){
   if(gate.holdGPU&&this.canvas.id==='aircraft'){
    if(timeout!==0)throw Error('Blocking GPU wait')
    gate.waitStart??=performance.now()
    gate.gpuPolls++
    return this.TIMEOUT_EXPIRED
   }
   return wait.call(this,sync,flags,timeout)
  }
  const upload=gl.texSubImage2D
  gl.texSubImage2D=function(...args){
   const image=args.at(-1)
   if(image instanceof ImageBitmap&&image.width===4096&&image.height===4096){
    if(args.length===9&&args[5]<image.height)gate.bands++
    else gate.whole++
   }
   return upload.apply(this,args)
  }
  const complete=new WeakSet(),inspect=gl.getProgramInfoLog
  gl.getProgramInfoLog=function(program){
   if(!complete.has(program))gate.earlyQueries++
   return inspect.call(this,program)
  }
  let held
  gl.getProgramParameter=function(program,key){
   if(!gate.hold)held=null
   if(key===0x91b1&&gate.hold){
    held??=program
    if(program===held){gate.polls++;return false}
   }
   const result=query.call(this,program,key)
   if(key===0x91b1&&result)complete.add(program)
   return result
  }
  addEventListener('DOMContentLoaded',()=>{
   const canvas=document.querySelector('#aircraft')
   new MutationObserver(()=>{
    const id=canvas.dataset.ready
    if(id&&gate.shown.at(-1)!==id)gate.shown.push(id)
   }).observe(canvas,{attributes:true,attributeFilter:['data-ready']})
  })
 })
 const canvas=page.locator('#aircraft')
 const state=()=>page.evaluate(()=>({...gate,focus:document.activeElement.id,
  busy:document.querySelector('#aircraft').ariaBusy,ready:document.querySelector('#aircraft').dataset.ready}))
 const release=()=>page.evaluate(()=>{gate.hold=false})
 const pending=()=>page.waitForFunction(()=>gate.polls>0||document.querySelector('#aircraft').dataset.ready)
 const ready=id=>page.waitForFunction(id=>{
  const canvas=document.querySelector('#aircraft')
  if(canvas.ariaBusy==='false'&&!canvas.dataset.ready)throw Error(document.querySelector('#status').textContent)
  return canvas.dataset.ready===id&&canvas.ariaBusy==='false'
 },id)
 const press=key=>page.keyboard.press(key)
 const shot=name=>page.screenshot({path:dir+'/'+name+'.png'})
 await page.goto(new URL('/fleet.html?model=a320%2FDAL&reg=N357NW',process.argv[2]||'http://127.0.0.1:5183').href)
 await pending()
 assert.ok((await state()).polls,'The first frame must wait for unfinished programs')
 await page.locator('#status').waitFor({state:'visible'})
 assert.equal((await state()).busy,'true')
 await page.waitForFunction(()=>{
  const line=getComputedStyle(document.querySelector('#status'),'::after')
  const scale=new DOMMatrixReadOnly(line.transform).a
  return scale>0&&scale<1&&line.animationName==='none'
 })
 await press('f')
 await page.locator('#filter').fill('B77W United')
 await shot('pending')
 await press('Enter')
 await page.waitForFunction(()=>document.querySelector('#title').textContent.includes('777'))
 assert.equal((await state()).focus,'choose')
 await press('l')
 await page.locator('#filter').fill('Emirates')
 await release()
 await page.waitForFunction(()=>hangarQA.air.body&&hangarQA.air.renderer.info.programs.every(p=>p.isReady()))
 assert.equal((await state()).busy,'true')
 assert.ok(await page.locator('#info').isDisabled())
 await page.evaluate(()=>{
  gate.holdGPU=true
  gate.offscreen=0
  gate.partial=0
  const {scene,renderer}=hangarQA.air,draw=renderer.render
  renderer.render=function(model,camera){
   if(model===scene&&camera.isPerspectiveCamera&&hangarQA.air.preparing){
    const target=this.getRenderTarget()
    if(!target||target.samples!==this.capabilities.samples)gate.partial++
    else gate.offscreen++
   }
   return draw.call(this,model,camera)
  }
 })
 sendFinish()
 await page.waitForFunction(()=>gate.gpuPolls>0||document.querySelector('#aircraft').dataset.ready)
 assert.ok((await state()).gpuPolls,'A slow reflection pass must leave input and progress active')
 await page.locator('#filter').fill('B77W')
 assert.equal((await state()).busy,'true')
 assert.equal((await state()).ready,undefined)
 await page.waitForFunction(()=>gate.gpuPolls>=8&&performance.now()-gate.waitStart>150)
 await page.evaluate(()=>{gate.holdGPU=false})
 await ready('b77w-united')
 assert.ok((await state()).offscreen>0)
 assert.equal((await state()).partial,0)
 assert.ok(await page.evaluate(()=>!hangarQA.air.renderer.getRenderTarget()))
 assert.equal((await state()).earlyQueries,0,'All shadow and material programs must finish before lookup')
 assert.ok((await state()).bands>1,'Large paint maps must transfer in parts')
 assert.equal((await state()).whole,0)
 assert.ok(await page.locator('#info').isEnabled())
 assert.equal((await state()).focus,'filter')
 assert.deepEqual((await state()).shown,['b77w-united'])
 await press('Escape')
 assert.equal((await state()).focus,'coat')
 await page.evaluate(()=>{gate.hold=true;gate.polls=0})
 await press('d')
 await page.waitForFunction(()=>gate.polls>0)
 assert.equal(await page.evaluate(()=>document.documentElement.classList.contains('dark')),false)
 await press('p')
 await press('d')
 assert.equal(await page.locator('#theme').getAttribute('aria-pressed'),'false')
 assert.equal(await page.locator('#paint').getAttribute('aria-pressed'),'false')
 await press('d')
 assert.equal((await state()).busy,'true')
 await canvas.evaluate(c=>{
  window.loss=c.getContext('webgl2').getExtension('WEBGL_lose_context')
  return new Promise(resolve=>{
   c.addEventListener('webglcontextlost',()=>resolve(),{once:true})
   loss.loseContext()
  })
 })
 await release()
 await page.evaluate(()=>loss.restoreContext())
 await page.waitForFunction(()=>!document.querySelector('#aircraft').getContext('webgl2').isContextLost())
 await ready('b77w-united')
 const observed=await state()
 assert.equal(observed.partial,0)
 assert.equal(observed.earlyQueries,0,'Restore must include the studio mask and sun depth pass')
 assert.deepEqual(observed.shown,['b77w-united'])
 assert.equal(await page.evaluate(()=>hangarQA.air.pivot.children.length),1)
 assert.equal(await page.evaluate(()=>hangarQA.air.renderer.getContext().getError()),0)
 assert.equal(await page.locator('#theme').getAttribute('aria-pressed'),'true')
 assert.equal(await page.evaluate(()=>document.documentElement.classList.contains('dark')),true)
 assert.equal(await page.locator('#paint').getAttribute('aria-pressed'),'false')
 assert.deepEqual(errors,[])
 await shot('restored')
 await press('d')
 await ready('b77w-united')
 await shot('base')
 await press('f')
 await page.locator('#filter').fill('a320 dal')
 await press('Enter')
 await ready('a320/DAL')
 assert.equal(await page.evaluate(()=>hangarQA.air.renderer.getContext().getError()),0)
 assert.equal((await state()).earlyQueries,0)
 assert.deepEqual((await state()).shown,['b77w-united','a320/DAL'])
 // A failed transfer may already have written rows. Even an explicit
 // resize must leave that exterior hidden and the picker usable.
 await page.evaluate(()=>{
  const renderer=hangarQA.air.renderer,copy=renderer.copyTextureToTexture,draw=renderer.render
  gate.draws=0
  renderer.render=function(...args){if(gate.failed)gate.draws++;return draw.apply(this,args)}
  renderer.copyTextureToTexture=function(...args){
   if(args[2].min.y>0){
    renderer.copyTextureToTexture=copy
    gate.failed=true
    throw Error('Interrupted paint transfer')
   }
   return copy.apply(this,args)
  }
 })
 await press('f')
 await page.locator('#filter').fill('B77W United')
 await press('Enter')
 await page.waitForFunction(()=>gate.failed&&document.querySelector('#aircraft').ariaBusy==='false')
 await page.evaluate(async()=>{
  dispatchEvent(new Event('resize'))
  await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)))
 })
 assert.equal((await state()).ready,undefined)
 assert.equal((await state()).draws,0)
 await press('f')
 await page.locator('#filter').fill('a320 dal')
 await press('Enter')
 await ready('a320/DAL')
 assert.deepEqual(errors,[])
 // Looking up from underneath skips the floor mask. The first sun
 // shadow then sees the night lamps, unlike the view from above.
 await page.goto(new URL('/fleet.html?model=a320%2FDAL&dark=1&e=-35',page.url()).href)
 await release()
 await ready('a320/DAL')
 assert.equal((await state()).earlyQueries,0,'Sun depth must be ready with the night lamps')
 assert.deepEqual(errors,[])
 // The A339 has no separate neutral file. Choosing Base finish while the
 // exterior downloads should affect the first draw without another request.
 let resume,requests=0
 const pendingFile=new Promise(resolve=>{resume=resolve})
 const started=page.waitForRequest('**/fleet/**/*.gltf')
 await page.route('**/fleet/**/*.gltf',async route=>{
  requests++
  await pendingFile
  await route.continue()
 })
 await page.goto(new URL('/fleet.html?model=a339-dal-rb',page.url()).href,{waitUntil:'domcontentloaded'})
 await started
 await release()
 try{
  await press('l')
  await page.getByRole('option',{name:'Base finish',exact:true}).click()
  assert.equal((await state()).focus,'coat')
 }finally{resume()}
 await ready('a339-dal-rb')
 assert.equal(requests,1)
 assert.equal(await page.locator('#airline').textContent(),'Base finish')
 assert.equal(await page.locator('#paint').getAttribute('aria-pressed'),'false')
 assert.deepEqual(errors,[])
 await writeFile(dir+'/observed.json',JSON.stringify({browser:browser.version(),observed,errors},null,2))
 console.log('PASS delayed programs, selection, focus, paint, light and context restoration')
}finally{sendFinish();await browser.close()}
