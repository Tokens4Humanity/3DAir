import {OrthographicCamera,SRGBColorSpace,WebGLRenderTarget} from 'three'

// Draw a readable marker from the current exterior. Only aircraft pixels
// enter this canvas. The ground never leaves the shared WebGL framebuffer.
const side=160
export class OverheadAircraft{
 constructor(root){
  this.root=root
  const image=root.querySelector('canvas')
  image.width=image.height=side
  this.ctx=image.getContext('2d')
  this.pixels=new Uint8Array(side*side*4)
  this.camera=new OrthographicCamera()
  this.target=new WebGLRenderTarget(side,side,{samples:4,colorSpace:SRGBColorSpace})
  this.captures=0
 }
 update(air,now){
  if(this.failed||!air.body||air.preparing||!this.ctx)return
  const changed=air.serial!==this.serial
  if(changed)this.root.classList.remove('rendered')
  if(this.pending)return
  // Follow heading every frame in the HUD. Only revisit the geometry
  // for a different aircraft, paint, light or visible change in bank.
  const bank=air.pivot.rotation.z,pitch=air.pivot.rotation.x,warm=air.sun.color.b
  if(!changed&&this.paint===air.painted&&Math.abs(this.day-air.day)<.08&&Math.abs(this.warm-warm)<.09&&
     (now-this.last<400||Math.abs(this.bank-bank)<.07&&Math.abs(this.pitch-pitch)<.07))return
  Object.assign(this,{serial:air.serial,paint:air.painted,day:air.day,warm,bank,pitch,last:now})
  this.root.style.setProperty('--markerGain',String(1+1.25*(1-air.day)))
  const job=this.pending={}
  this.capture(air,job).catch(()=>{
   if(this.pending!==job)return
   this.failed=true
   this.root.classList.remove('rendered')
   console.warn('Using the heading symbol for the overhead aircraft.')
  }).finally(()=>{if(this.pending===job)this.pending=null})
 }
 async capture(air,job=this.pending){
  const {scene,renderer,serial,span,painted}=air
  const {camera,target,pixels}=this,r=span*.55
  Object.assign(camera,{left:-r,right:r,top:r,bottom:-r,near:.01,far:span*4})
  camera.position.set(0,span*2,0)
  const yaw=air.pivot.rotation.y
  camera.up.set(-Math.sin(yaw),0,-Math.cos(yaw))
  camera.lookAt(0,0,0)
  camera.updateProjectionMatrix()
  const previous=renderer.getRenderTarget(),update=renderer.shadowMap.autoUpdate
  let read
  try{
   renderer.shadowMap.autoUpdate=false
   renderer.setRenderTarget(target)
   renderer.render(scene,camera)
   read=renderer.readRenderTargetPixelsAsync(target,0,0,side,side,pixels)
  }finally{
   renderer.setRenderTarget(previous)
   renderer.shadowMap.autoUpdate=update
  }
  await read
  if(this.pending!==job||this.disposed||air.serial!==serial||air.painted!==painted)return
  const image=this.ctx.createImageData(side,side)
  // WebGL's origin is at the lower left. Canvas uses the upper left.
  for(let y=0;y<side;y++){
   const offset=(side-y-1)*side*4
   image.data.set(pixels.subarray(offset,offset+side*4),y*side*4)
  }
  this.ctx.putImageData(image,0,0)
  this.root.classList.add('rendered')
  this.captures++
 }
 release(){
  this.pending=null
  this.serial=undefined
  this.target.dispose()
 }
 destroy(){this.disposed=true;this.release()}
}
