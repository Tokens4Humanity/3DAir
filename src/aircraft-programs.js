import {Box2,DoubleSide,Mesh,MeshDepthMaterial,PlaneGeometry,PMREMGenerator,Texture,WebGLRenderTarget} from 'three'

// A slow link can be followed by another stall when Metal prepares the
// pipeline on first use. Don't add a draw to every fast repeat visit.
const slowMs=100,slowPrograms=new WeakSet()
const nextFrame=()=>new Promise(resolve=>requestAnimationFrame(resolve))
export const yieldToBrowser=()=>globalThis.scheduler?.yield?.()??nextFrame()

// A single 4096 x 4096 ImageBitmap transfer can block for several frames.
// Only split decoded glTF bitmaps. Leave canvas paints, manual mip levels
// and any device-specific resizing to Three's normal upload path.
const pixelsPerBand=1024*1024
const uploaded=new WeakMap()
function pendingMaps(renderer,materials){
 const maps=new Set()
 if(!materials||typeof ImageBitmap==='undefined')return maps
 for(const m of materials)for(const map of [m.map,m.normalMap,m.emissiveMap,m.roughnessMap,m.metalnessMap]){
  if(!(map?.image instanceof ImageBitmap)||map.flipY||map.mipmaps.length||!map.source.dataReady)continue
  const {width,height}=map.image
  if(Math.max(width,height)>renderer.capabilities.maxTextureSize)continue
  // The properties object goes away on disposal and on context loss.
  if(uploaded.get(renderer.properties.get(map))!==map.version)maps.add(map)
 }
 return maps
}

async function transfer(renderer,map,current,yieldTask){
 const {width,height}=map.image,rows=Math.max(1,Math.floor(pixelsPerBand/width))
 // Even a small bitmap can wait for earlier shadow and reflection draws.
 if(height<=rows){renderer.initTexture(map);return true}
 const source=new Texture(map.image),box=new Box2()
 const mipmaps=map.mipmapsAutoUpdate
 // Allocate storage once. Never keep a temporary flag across a yield.
 map.source.dataReady=false
 try{renderer.initTexture(map)}finally{map.source.dataReady=true}
 for(let y=0;y<height;y+=rows){
  if(y)await yieldTask()
  if(!current())return false
  box.min.set(0,y);box.max.set(width,Math.min(height,y+rows))
  map.mipmapsAutoUpdate=mipmaps&&box.max.y===height
  try{renderer.copyTextureToTexture(source,map,box,box.min)}
  finally{map.mipmapsAutoUpdate=mipmaps}
 }
 return true
}

// Three r188's compileAsync waits for each material's current program. We
// also need the offscreen variants and the first uniform/attribute lookup.
// Doing that lookup between draws makes the driver wait for earlier draws.
// Keep the two WebGLProgram calls here and check them on Three upgrades.
export async function readyPrograms(renderer,current,{progress,materials,yieldFrame=nextFrame,yieldTask=yieldToBrowser}={}){
 const gl=renderer.getContext(),programs=renderer.info.programs
 const valid=()=>current()&&!gl.isContextLost()&&programs===renderer.info.programs
 const batch=programs.slice(),maps=pendingMaps(renderer,materials)
 const total=batch.length+maps.size
 const parallel=renderer.extensions.has('KHR_parallel_shader_compile')
 // Without the extension Three reports every program ready immediately.
 // Yield first, then count only completed lookups. Each can still block.
 if(!parallel)await yieldFrame()
 const started=performance.now()
 let next=0,completed=0
 while(next<batch.length){
  if(!valid())return false
  // A query on a ready program can still wait for earlier GPU work.
  // Wait for the whole batch, excluding programs disposed by a new choice.
  let count=0
  const slow=performance.now()-started>=slowMs
  for(const p of batch){
   if(!p.program||p.isReady())count++
   else if(slow)slowPrograms.add(p)
  }
  if(parallel&&count!==completed)progress?.(count,total)
  completed=count
  if(completed===batch.length){
   const start=performance.now()
   while(next<batch.length){
    const p=batch[next++]
    if(p.program)p.getUniforms()
    if(performance.now()-start>=4)break
   }
   if(!parallel)progress?.(next,total)
  }
  if(next<batch.length)await yieldFrame()
 }
 for(const map of maps){
  if(next>batch.length)await yieldTask()
  if(!valid()||!await transfer(renderer,map,valid,yieldTask))return false
  // Interrupted transfers must start again from row zero.
  uploaded.set(renderer.properties.get(map),map.version)
  next++
  progress?.(next,total)
 }
 return valid()
}

// The same material can link different programs on screen and offscreen.
// Do not leave a target or a shadow override installed across a yield.
export function compileTarget(renderer,target,object,camera,scene=object,shadows=renderer.shadowMap.enabled){
 const previous=renderer.getRenderTarget(),enabled=renderer.shadowMap.enabled
 try{
  renderer.setRenderTarget(target)
  renderer.shadowMap.enabled=shadows
  renderer.compile(object,camera,scene)
 }finally{
  renderer.setRenderTarget(previous)
  renderer.shadowMap.enabled=enabled
 }
}

// A scene compile skips override materials and the sun's depth pass.
// These meshes select their programs without drawing any geometry.
export function shadowPasses(mask){
 // Three includes position and normal attributes in the program key.
 const silhouette=new Mesh(new PlaneGeometry(),mask)
 // WebGLShadowMap copies the caster's map even with no alpha test.
 const depth=new Mesh(silhouette.geometry,[
  new MeshDepthMaterial({side:DoubleSide}),
  new MeshDepthMaterial({side:DoubleSide,map:new Texture()})
 ])
 return {silhouette,depth}
}

// PMREMGenerator owns its convolution materials. Let it select the real
// targets, cameras and shader variants once without drawing the six faces.
// Only this generator sees the compile pass. The shared renderer stays live.
export function planEnvironment(renderer,source,blur=0){
 const pass=Object.create(renderer),seen=new Set()
 pass.render=(object,camera)=>{
  const key=object.material||object
  if(seen.has(key))return
  seen.add(key)
  renderer.compile(object,camera)
 }
 const filter=new PMREMGenerator(pass)
 const target=filter.fromScene(source,blur)
 delete pass.render
 return {filter,target}
}

// Even when JavaScript can process input, one large first draw can hold
// up the compositor. Keep the last complete frame on screen while the
// driver prepares slow programs, one at a time, on a separate target.
export async function primeStudio({renderer,scene,camera,span},current,{room,progress,frame=nextFrame}){
 const gl=renderer.getContext(),programs=renderer.info.programs
 async function finished(){
  const fence=gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE,0)
  if(!fence)return false
  try{
   gl.flush()
   while(current()&&!gl.isContextLost()&&programs===renderer.info.programs){
    const state=gl.clientWaitSync(fence,0,0)
    if(state!==gl.TIMEOUT_EXPIRED)return state!==gl.WAIT_FAILED
    await frame()
   }
   return false
  }finally{
   if(programs===renderer.info.programs)gl.deleteSync(fence)
  }
 }
 let all=false
 if(room){
  const start=performance.now()
  if(!await finished()||!current())return
  all=performance.now()-start>=slowMs
 }
 if(!all&&!programs.some(p=>slowPrograms.has(p)))return
 const materials=new Map()
 scene.traverseVisible(o=>{
  for(const m of Array.isArray(o.material)?o.material:[o.material]){
   if(m?.visible)materials.set(m,renderer.properties.get(m).currentProgram)
  }
 })
 const order=[...new Set(materials.values())].filter(p=>p&&(all||slowPrograms.has(p)))
 if(!order.length)return
 const view=camera.clone()
 view.position.set(0,0,span*2.5);view.lookAt(0,0,0)
 view.clearViewOffset();view.aspect=1;view.fov=36;view.updateProjectionMatrix()
 // In r188 the XR flag selects screen tone mapping and output color space
 // on an offscreen target. Match the canvas sample count and both RGBA8
 // attachments or the driver will build a different pipeline.
 const target=new WebGLRenderTarget(4,4,{samples:renderer.capabilities.samples,
  colorSpace:renderer.outputColorSpace,internalFormat:'RGBA8'})
 target.isXRRenderTarget=true
 try{
  for(const [i,program] of order.entries()){
   const previous=renderer.getRenderTarget(),update=renderer.shadowMap.autoUpdate
   try{
    renderer.setRenderTarget(target)
    // Only the complete exterior should write the sun's depth map.
    renderer.shadowMap.autoUpdate=false
    for(const [m,p] of materials)m.visible=p===program
    renderer.render(scene,view)
   }finally{
    for(const m of materials.keys())m.visible=true
    renderer.shadowMap.autoUpdate=update
    renderer.setRenderTarget(previous)
   }
   if(!await finished()||!current())return
   slowPrograms.delete(program)
   progress?.(i+1,order.length)
  }
 }finally{
  if(programs===renderer.info.programs)target.dispose()
 }
}
