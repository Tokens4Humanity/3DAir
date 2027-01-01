import test from 'node:test'
import assert from 'node:assert/strict'
import {PerspectiveCamera,Texture} from 'three'
import {readyPrograms,compileTarget,primeStudio} from '../src/aircraft-programs.js'
import {OverheadAircraft} from '../src/overhead-aircraft.js'

// Simulate driver completion independently of frame timing and the GPU cache.
// The browser check in tools/aircraft-ready-qa.mjs exercises the real renderer.
function fixture(){
 const used=[]
 const program=name=>({
  program:{},done:false,isReady(){return this.done},
  getUniforms(){assert.ok(this.done&&this.program);used.push(name)}
 })
 const slow=program('slow'),fast=program('fast')
 fast.done=true
 const gl={isContextLost:()=>false}
 return {used,slow,fast,renderer:{extensions:{has:()=>true},info:{programs:[slow,fast]},getContext:()=>gl},gl}
}

test('completion advances actual progress without querying uniforms too early',async()=>{
 const {renderer,slow,used}=fixture()
 const counts=[]
 let frames=0
 const ready=await readyPrograms(renderer,()=>true,{progress:(n,total)=>counts.push([n,total]),yieldFrame(){
  assert.deepEqual(used,[])
  if(++frames===2)slow.done=true
 }})
 assert.equal(ready,true)
 assert.equal(frames,2)
 assert.deepEqual(counts,[[1,2],[2,2]])
 assert.deepEqual(used,['slow','fast'])
})

test('disposed programs and cancelled selections cannot finish a stale frame',async()=>{
 const {renderer,slow,used}=fixture()
 let current=true
 const ready=await readyPrograms(renderer,()=>current,{yieldFrame(){
  current=false
  slow.done=true
 }})
 assert.equal(ready,false)
 assert.deepEqual(used,[])
 slow.program=undefined
 assert.equal(await readyPrograms(renderer,()=>true),true)
 assert.ok(!used.includes('slow'))
})

test('without parallel compilation the page can paint before the first lookup',async()=>{
 const {renderer,slow,used}=fixture()
 renderer.extensions.has=()=>false
 slow.done=true
 let yielded=false
 const ok=await readyPrograms(renderer,()=>true,{
  yieldFrame(){yielded=true},
  progress(completed){assert.equal(completed,used.length)}
 })
 assert.equal(ok,true)
 assert.ok(yielded)
 assert.deepEqual(used,['slow','fast'])
})

test('context loss and replacement both stop a pending batch',async()=>{
 for(const restored of [false,true]){
  const {renderer,gl,slow,used}=fixture()
  const ready=await readyPrograms(renderer,()=>true,{yieldFrame(){
   slow.done=true
   if(restored)renderer.info.programs=[]
   else gl.isContextLost=()=>true
  }})
  assert.equal(ready,false)
  assert.deepEqual(used,[])
 }
})

function painted(t){
 const {renderer,slow}=fixture()
 slow.done=true
 // Model the decoded glTF source without allocating large buffers in Node.
 const previous=globalThis.ImageBitmap
 globalThis.ImageBitmap=class {width=4096;height=1101}
 t.after(()=>{if(previous)globalThis.ImageBitmap=previous;else delete globalThis.ImageBitmap})
 const map=new Texture(new ImageBitmap())
 map.flipY=false;map.needsUpdate=true
 const materials=[{map},{normalMap:map}]
 const copies=[]
 const allocate=()=>{
  const properties={}
  renderer.properties={get:()=>properties}
 }
 allocate()
 renderer.capabilities={maxTextureSize:8192}
 renderer.initTexture=tex=>{
  assert.equal(tex,map)
  assert.equal(tex.source.dataReady,false)
 }
 renderer.copyTextureToTexture=(source,tex,box,offset)=>{
  assert.equal(source.image,map.image)
  assert.equal(tex,map)
  assert.equal(tex.source.dataReady,true)
  assert.equal(box.min.x,0)
  assert.equal(box.max.x,map.image.width)
  assert.equal(offset.x,0)
  assert.equal(offset.y,box.min.y)
  copies.push([box.min.y,box.max.y,tex.mipmapsAutoUpdate])
 }
 return {renderer,map,materials,copies,allocate}
}

test('large paint transfers cover every row once, including the last partial band',async t=>{
 const {renderer,map,materials,copies,allocate}=painted(t)
 let pauses=0
 const options={materials,yieldTask(){
  pauses++
  assert.equal(map.mipmapsAutoUpdate,true)
 }}
 const prepare=()=>readyPrograms(renderer,()=>true,options)
 assert.ok(await prepare())
 assert.ok(pauses>0)
 let row=0
 for(const [start,end,mips] of copies){
  assert.equal(start,row)
  assert.ok(end>start)
  assert.equal(mips,end===map.image.height)
  row=end
 }
 assert.equal(row,map.image.height)
 const count=copies.length
 await prepare()
 assert.equal(copies.length,count)
 // A restored context has a new set of texture properties.
 allocate()
 await prepare()
 assert.equal(copies.length,2*count)
 map.needsUpdate=true
 await prepare()
 assert.equal(copies.length,3*count)
})

test('an interrupted upload cannot expose half a paint or leave modified texture flags',async t=>{
 const {renderer,map,materials,copies}=painted(t)
 let current=true
 const prepare=()=>readyPrograms(renderer,()=>current,{materials,yieldTask(){current=false}})
 assert.equal(await prepare(),false)
 assert.equal(copies.length,1)
 current=true
 assert.equal(await prepare(),false)
 assert.equal(copies[1][0],0)
 current=true
 renderer.copyTextureToTexture=()=>{throw Error('upload failed')}
 await assert.rejects(prepare,/upload failed/)
 assert.equal(map.mipmapsAutoUpdate,true)
 renderer.initTexture=()=>{throw Error('allocate failed')}
 await assert.rejects(prepare,/allocate failed/)
 assert.equal(map.source.dataReady,true)
})

test('small bitmaps upload once before drawing, with their normal mipmaps',async t=>{
 const {renderer,map,materials,copies}=painted(t)
 map.image.width=map.image.height=1024
 let uploads=0
 renderer.initTexture=tex=>{
  assert.equal(tex.source.dataReady,true)
  assert.equal(tex.mipmapsAutoUpdate,true)
  uploads++
 }
 for(let i=0;i<2;i++)await readyPrograms(renderer,()=>true,{materials})
 assert.equal(uploads,1)
 assert.deepEqual(copies,[])
})

test('a failed offscreen compile restores the main target and shadows',()=>{
 const main={},mask={}
 let active=main
 const renderer={
  shadowMap:{enabled:true},
  getRenderTarget:()=>active,
  setRenderTarget:t=>{active=t},
  compile(){
   assert.equal(active,mask)
   assert.equal(this.shadowMap.enabled,false)
   throw Error('not available')
  }
 }
 assert.throws(()=>compileTarget(renderer,mask,{},null,null,false),/not available/)
 assert.equal(active,main)
 assert.equal(renderer.shadowMap.enabled,true)
})

test('a pending paint must not draw or publish an old overhead marker',async()=>{
 const marker=new OverheadAircraft({querySelector:()=>({getContext:()=>({})}),
  style:{setProperty(){}},classList:{remove(){}}})
 const air={body:{},serial:1,preparing:true}
 marker.update(air,0)
 assert.equal(marker.serial,undefined)
 let resolve
 const pixels=new Promise(done=>{resolve=done})
 Object.assign(air,{preparing:false,painted:true,span:40,pivot:{rotation:{y:0}},
  renderer:{getRenderTarget(){},setRenderTarget(){},shadowMap:{},render(){},readRenderTargetPixelsAsync:()=>pixels}})
 // No 2D canvas writes are possible in this fixture. A stale read must return first.
 const read=marker.capture(air)
 air.painted=false
 resolve()
 await read
 assert.equal(marker.captures,0)
 marker.destroy()
})

// Some drivers prepare the graphics pipeline on the first draw, even
// when the program was already linked. Model GPU completion separately.
function studio(t){
 const original={},targets=new Set()
 let time=0,target=original
 t.mock.method(performance,'now',()=>time)
 const programs=[0,1,2].map(()=>({program:{},done:true,isReady(){return this.done},getUniforms(){}}))
 const materials=[0,0,1,2,2].map(i=>({visible:true,currentProgram:programs[i]}))
 const hidden={visible:false,currentProgram:{}}
 const scene={traverseVisible(fn){for(const material of [...materials,hidden])fn({material})}}
 const check=()=>{
  assert.ok(materials.every(m=>m.visible))
  assert.equal(hidden.visible,false)
  assert.equal(target,original)
  assert.ok(renderer.shadowMap.autoUpdate)
 }
 const draws=[],pending=new Set()
 const gl={
  TIMEOUT_EXPIRED:1,CONDITION_SATISFIED:2,isContextLost:()=>false,flush(){},
  fenceSync(){const s={done:false};pending.add(s);return s},
  clientWaitSync(s,flags,timeout){
   assert.equal(timeout,0)
   return s.done?this.CONDITION_SATISFIED:this.TIMEOUT_EXPIRED
  },
  deleteSync(s){assert.ok(pending.delete(s))}
 }
 const renderer={
  info:{programs},getContext:()=>gl,properties:{get:m=>m},
  capabilities:{samples:4},outputColorSpace:'srgb',extensions:{has:()=>true},shadowMap:{autoUpdate:true},
  getRenderTarget:()=>target,setRenderTarget:v=>{target=v},
  render(){
   assert.notEqual(target,original,'No partial aircraft can reach the displayed buffer')
   assert.equal(target.samples,4)
   assert.equal(target.texture.colorSpace,this.outputColorSpace)
   assert.equal(this.shadowMap.autoUpdate,false,'A partial pose must not replace the sun depth map')
   if(!targets.has(target)){
    targets.add(target)
    target.addEventListener('dispose',e=>targets.delete(e.target))
   }
   draws.push([...new Set(materials.filter(m=>m.visible).map(m=>m.currentProgram))])
  }
 }
 function advance(ms){
  check()
  time+=ms
  for(const s of pending)s.done=true
 }
 return {air:{renderer,scene,camera:new PerspectiveCamera(),span:40},check,pending,programs,draws,advance,targets}
}

test('a fast studio reflection goes straight to the complete draw',async t=>{
 const s=studio(t)
 await primeStudio(s.air,()=>true,{room:true,frame:()=>s.advance(16)})
 assert.deepEqual(s.draws,[])
 assert.equal(s.pending.size,0)
 assert.equal(s.targets.size,0)
})

test('slow first draws leave turns for input and restore visibility before every yield',async t=>{
 const s=studio(t)
 await primeStudio(s.air,()=>true,{room:true,frame:()=>s.advance(220)})
 assert.equal(s.draws.length,s.programs.length)
 assert.deepEqual(s.draws.flat(),s.programs)
 assert.equal(s.pending.size,0)
 assert.equal(s.targets.size,0)
 s.check()
})

test('a superseded or failed studio draw leaves the next choice a clean renderer',async t=>{
 const s=studio(t)
 let current=true
 await primeStudio(s.air,()=>current,{room:true,frame(){
  s.advance(220)
  if(s.draws.length)current=false
 }})
 assert.equal(s.draws.length,1)
 assert.equal(s.pending.size,0)
 assert.equal(s.targets.size,0)
 s.air.renderer.render=()=>{throw Error('No draw')}
 await assert.rejects(primeStudio(s.air,()=>true,{room:true,frame:()=>s.advance(220)}),/No draw/)
 s.check()
})

test('a new night program can stall even when the room has already drawn',async t=>{
 const s=studio(t)
 const night=s.programs[1]
 night.done=false
 let polls=0
 await readyPrograms(s.air.renderer,()=>true,{yieldFrame(){
  s.advance(80)
  if(++polls===4)night.done=true
 }})
 const prepare=()=>primeStudio(s.air,()=>true,{room:false,frame:()=>s.advance(16)})
 await prepare()
 await prepare()
 assert.deepEqual(s.draws,[[night]],'Draw only the delayed variant, once')
 assert.equal(s.pending.size,0)
 assert.equal(s.targets.size,0)
 s.check()
})
