// Run with the local dev server. Two Queensland fixes adapted from the
// adsb.lol trace (ODbL, docs/SOURCES.md). The replay override is page-local.
import {flightBrowser,local,qaFolder} from './flight-browser.mjs'
import fs from 'node:fs/promises'
import assert from 'node:assert/strict'
const dir=qaFolder+'/terrain-seams'
await fs.mkdir(dir,{recursive:true})
const flight={id:'86E75E',call:'JAL52',reg:'JA870J',type:'B789',category:'A5',baro:38000,
 geo:40625,undulation:34.22,gs:510.6,track:350.8,heading:345.38,rate:0,turn:0,roll:0}
const points=[
 {...flight,at:1798501201663,lat:-27.629964,lon:148.338934},
 {...flight,at:1798501221393,lat:-27.583466,lon:148.330406}
]
const browser=await flightBrowser()
try{
 const page=await browser.newPage({viewport:{width:1376,height:810},deviceScaleFactor:2,reducedMotion:'reduce'})
 const issues=[]
 page.on('pageerror',err=>issues.push(err.message.split('?')[0]))
 const snap=name=>page.screenshot({path:dir+'/'+name+'.png'})
 await page.route('**/data/rpa5753.json',r=>r.fulfill({json:{points}}))
 await page.goto(local+'?replay=RPA5753&t=2.362&pause=1&sun=day&weather=off&bearing=-136&elevation=32&zoom=.15&anchor=10,-1,-8')
 await page.waitForFunction(()=>window.airQA?.active?.flying&&airQA.world.last?.progress===1)
 await page.locator('#call').filter({hasText:'JAL52'}).waitFor()
 await page.waitForFunction(()=>{
  const p=airQA.world.surface
  return p?.settled&&p.covered&&p.selection.length>0
 },null,{timeout:45000})
 // Freeze only the streaming queue. Camera changes still traverse and draw
 // the real resident hierarchy, including replacements by coarser parents.
 await page.evaluate(()=>{
  const w=airQA.world,layer=w.surface,update=layer.update
  layer.update=function(options){return update.call(this,{...options,hold:true})}
  window.resumeRequests=()=>{layer.update=update;w.replayFrames.reset()}
  window.observed={start:w.scene.draws}
 })
 // Test actual coverage before the sky and aircraft are composited. Render
 // a binary mask of clear depth. No source imagery enters the readback.
 const measure=()=>page.evaluate(()=>{
  const w=airQA.world,s=w.scene,r=s.renderer
  const {width,height,depthTexture}=s.ground,previous=r.getRenderTarget()
  const mask=s.main.clone()
  mask.material=new s.main.material.constructor({vertexShader:s.main.material.vertexShader,glslVersion:s.main.material.glslVersion,depthTest:false,depthWrite:false})
  mask.material.uniforms={field:{value:depthTexture}}
  mask.material.fragmentShader=`precision highp float;
   uniform highp sampler2D field;
   out vec4 color;
   void main(){
    float z=texelFetch(field,ivec2(gl_FragCoord.xy),0).x;
    color=vec4(step(1.,z),0.,1.,1.);
   }`
  const output=s.inset.clone()
  output.setSize(width,height)
  output.texture.generateMipmaps=false
  try{
   r.setRenderTarget(output)
   r.render(mask,s.camera)
   const pixels=new Uint8Array(width*height*4)
   r.readRenderTargetPixels(output,0,0,width,height,pixels)
   let sky=0,longest=0,run=0,read=0
   for(let i=0;i<pixels.length;i+=4){
    if(pixels[i+2]===255)read++
    if(pixels[i]){sky++;longest=Math.max(longest,++run)}
    else run=0
   }
   if(read!==width*height)throw Error('Depth mask did not cover the viewport')
   const detail=w.surface.selection.filter(t=>t.z>=12).length
   const partial=w.surface.partial.main.size
   return {sky,longest,selected:w.surface.selection.length,detail,partial,gl:r.getContext().getError()}
  }finally{
   r.setRenderTarget(previous)
   output.dispose()
   mask.material.dispose()
  }
 })
 let mixed=0
 const cases=[[-136,31,.138],[-124,34.365884,.138],[-118,34.98998,.088],[-112,34.63719,.138]]
 for(const [i,[a,e,z]] of cases.entries()){
  await page.evaluate(target=>Object.assign(airQA.world.target,target),{a,e,z})
  await page.waitForFunction(()=>{
   const {cam,target,magnification}=airQA.world
   return Math.abs(cam.a-target.a)<.01&&Math.abs(cam.e-target.e)<.01&&Math.abs(magnification-.41/target.z)<.001
  })
  const r=await measure()
  console.log('Wing',i,JSON.stringify(r))
  if(r.detail&&r.partial)mixed++
  await snap('wing-'+i)
  assert.ok(r.selected>0&&r.sky<100&&r.longest<8&&r.gl===0)
 }
 assert.ok(mixed>0,'Expected detailed ground beside a coarser patch')
 await page.evaluate(()=>window.resumeRequests())
 await page.click('#pause')
 const pose=()=>page.evaluate(()=>{const {a,e,z}=airQA.world.cam;return {a,e,z}})
 for(const [name,x,y] of [['right',50,0],['up',0,-44],['left',-50,0],['down',0,44]]){
  const before=await pose()
  await page.mouse.move(650,356)
  await page.mouse.down()
  await page.mouse.move(650+x,356+y,{steps:10})
  await page.mouse.up()
  await page.waitForTimeout(540)
  const after=await pose()
  assert.ok(x?Math.sign(x)*(after.a-before.a)>12:Math.sign(y)*(after.e-before.e)>7)
  const r=await measure()
  console.log('Drag',name,JSON.stringify(r))
  await snap(name)
  assert.ok(r.selected>0&&r.sky<100&&r.longest<8&&r.gl===0)
 }
 await page.mouse.move(420,285,{steps:10})
 const before=await pose()
 await page.mouse.move(755,240,{steps:10})
 await page.waitForTimeout(380)
 const after=await pose()
 assert.ok(Math.abs(after.a-before.a)<.5&&Math.abs(after.e-before.e)<.5)
 await page.mouse.wheel(0,-510)
 await page.waitForFunction(z=>airQA.world.cam.z<z*.85,before.z,{timeout:3500})
 await page.waitForTimeout(520)
 console.log('Wheel zoom',before.z,'to',(await pose()).z)
 await snap('zoom')
 await page.mouse.wheel(0,510)
 await page.waitForFunction(z=>Math.abs(airQA.world.cam.z-z)<.001,before.z,{timeout:3500})
 const stats=await page.evaluate(()=>({frames:airQA.world.scene.draws-observed.start,radius:airQA.world.overview.radiusScale,
  seconds:airQA.active.ms/1000,mode:airQA.world.mode}))
 assert.equal(stats.mode,'terrain')
 assert.equal(stats.radius,1)
 assert.ok(stats.frames>15&&stats.seconds>5)
 assert.deepEqual(issues,[])
 console.log('Verified terrain during partial loading, flight, orbit and wheel zoom',stats)
}finally{await browser.close()}
