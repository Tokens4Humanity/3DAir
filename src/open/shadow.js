import * as T from 'three'
import {clamp} from '../motion.js'
import {compileTarget,shadowPasses} from '../aircraft-programs.js'

// Reuse a sun-facing silhouette while the aircraft translates. Keep it
// on the GPU and sample the same mip chain in the atmospheric pass.
const size=512
export class AirframeShadow{
 constructor(){
  this.camera=new T.OrthographicCamera(-1,1,1,-1,.1,224)
  this.camera.up.set(0,0,-1)
  this.target=new T.WebGLRenderTarget(size,size,{depthBuffer:true,stencilBuffer:false,
   generateMipmaps:true,minFilter:T.LinearMipmapLinearFilter})
  this.coat=new T.MeshBasicMaterial({color:0xffffff,side:T.DoubleSide,toneMapped:false})
  const {silhouette,depth}=shadowPasses(this.coat)
  this.prepare=({renderer,scene})=>{
   compileTarget(renderer,this.target,silhouette,this.camera,scene,true)
   compileTarget(renderer,this.target,depth,this.camera,scene)
  }
  this.color=new T.Color()
  this.origin=new T.Vector3()
  this.x=new T.Vector3()
  this.y=new T.Vector3()
  this.info=new T.Vector2(0,0)
  this.last=0;this.captures=0
  this.sun=new T.Vector3();this.orientation=new T.Quaternion()
  this.uniforms={shadowMask:()=>this.target.texture,eyeLocal:()=>this.origin,maskX:()=>this.x,maskY:()=>this.y,shadowInfo:()=>this.info}
 }
 update(plane,offset,sun,agl){
  this.info.x=0
  if(!Number.isFinite(agl)||sun.z<.04||agl>2300||this.failed)return
  const dist=Math.max(0,agl)/sun.z
  const strength=.55*clamp((sun.z-.04)*6,0,1)*clamp(2-dist/Math.max(800,plane.span*32),0,1)*(1-.9*sun.shade)
  if(strength<.015)return
  this.origin.x=offset.x;this.origin.y=-offset.z;this.origin.z=offset.y
  const now=performance.now(),gear=plane.rig?.state?.gear??0
  const current=this.serial===plane.serial
  if(current)this.info.x=strength
  if(current&&now-this.last<155)return
  const direction=plane.sun.position
  if(current&&this.orientation.angleTo(plane.pivot.quaternion)<.0045&&this.sun.distanceToSquared(direction)<.11&&Math.abs(gear-this.gear)<.06)return
  this.last=now
  try{this.render(plane,gear);this.info.x=strength}catch{
   this.failed=true;this.info.x=0
   console.warn('Ground shadows unavailable on this device.')
  }
 }
 render(plane,gear){
  const {scene,renderer,serial}=plane
  const cam=this.camera,span=plane.span*1.52
  Object.assign(cam,{top:span/2,left:-span/2,right:span/2,bottom:-span/2})
  cam.position.copy(plane.sun.position)
  cam.lookAt(0,0,0);cam.updateProjectionMatrix();cam.updateMatrixWorld(true)
  const axes=cam.matrixWorld.elements
  const orientation=plane.pivot.quaternion.clone()
  const previous=renderer.getRenderTarget(),material=scene.overrideMaterial
  const update=renderer.shadowMap.autoUpdate,alpha=renderer.getClearAlpha()
  renderer.getClearColor(this.color)
  const hidden=[]
  for(const light of plane.rig?.lights||[])if(light.n.visible){hidden.push(light.n);light.n.visible=false}
  try{
   scene.overrideMaterial=this.coat
   renderer.shadowMap.autoUpdate=false
   renderer.setClearColor(0,0)
   renderer.setRenderTarget(this.target)
   renderer.render(scene,cam)
  }finally{
   scene.overrideMaterial=material
   renderer.setRenderTarget(previous)
   renderer.setClearColor(this.color,alpha)
   renderer.shadowMap.autoUpdate=update
   for(const node of hidden)node.visible=true
  }
  this.x.set(axes[0],-axes[2],axes[1])
  this.y.set(axes[4],-axes[6],axes[5])
  this.info.y=1/span
  this.orientation.copy(orientation);this.sun.copy(cam.position)
  this.serial=serial;this.gear=gear;this.captures++
 }
}
