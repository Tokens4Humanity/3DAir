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
  window.gate={hold:true,polls:0,shown:[],earlyQueries:0,bands:0,whole:0}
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
 sendFinish()
 await ready('b77w-united')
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
 await writeFile(dir+'/observed.json',JSON.stringify({browser:browser.version(),observed,errors},null,2))
 console.log('PASS delayed programs, selection, focus, paint, light and context restoration')
}finally{sendFinish();await browser.close()}
