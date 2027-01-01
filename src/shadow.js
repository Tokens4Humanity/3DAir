import * as T from 'three'
import {clamp} from './motion.js'
import {compileTarget,shadowPasses} from './aircraft-programs.js'

// Reuse a sun-facing silhouette while the aircraft translates. The two
// WebGL contexts only exchange this small monochrome aircraft mask. Neither
// terrain pixels nor geometry are copied out of Cesium.
const size=512
export class AirframeShadow{
 constructor(C,scene){
  this.C=C
  this.texture=new C.Texture({context:scene.context,width:size,height:size,flipY:false,
   sampler:new C.Sampler({minificationFilter:C.TextureMinificationFilter.LINEAR_MIPMAP_LINEAR}),
   source:{arrayBufferView:new Uint8Array(size*size*4),width:size,height:size}})
  this.texture.generateMipmap()
  this.camera=new T.OrthographicCamera(-1,1,1,-1,.1,224)
  this.camera.up.set(0,0,-1)
  this.target=new T.WebGLRenderTarget(size,size,{depthBuffer:true,stencilBuffer:false})
  this.coat=new T.MeshBasicMaterial({color:0xffffff,side:T.DoubleSide,toneMapped:false})
  const {silhouette,depth}=shadowPasses(this.coat)
  this.prepare=({renderer,scene})=>{
   compileTarget(renderer,this.target,silhouette,this.camera,scene,true)
   compileTarget(renderer,this.target,depth,this.camera,scene)
  }
  this.color=new T.Color()
  this.origin=new C.Cartesian3()
  this.x=new C.Cartesian3()
  this.y=new C.Cartesian3()
  this.info=new C.Cartesian2(0,0)
  this.pixels=new Uint8Array(size*size*4)
  this.last=0;this.captures=0
  this.sun=new T.Vector3();this.orientation=new T.Quaternion()
  this.uniforms={shadowMask:()=>this.texture,eyeLocal:()=>this.origin,maskX:()=>this.x,maskY:()=>this.y,shadowInfo:()=>this.info}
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
  if(this.reading||current&&now-this.last<155)return
  const direction=plane.sun.position
  if(current&&this.orientation.angleTo(plane.pivot.quaternion)<.0045&&this.sun.distanceToSquared(direction)<.11&&Math.abs(gear-this.gear)<.06)return
  this.last=now
  this.render(plane,gear).catch(()=>{
   this.failed=true;this.info.x=0
   console.warn('Ground shadows unavailable on this device.')
  })
 }
 async render(plane,gear){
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
  this.reading=true
  let read
  try{
   try{
    scene.overrideMaterial=this.coat
    renderer.shadowMap.autoUpdate=false
    renderer.setClearColor(0,0)
    renderer.setRenderTarget(this.target)
    renderer.render(scene,cam)
    read=renderer.readRenderTargetPixelsAsync(this.target,0,0,size,size,this.pixels)
   }finally{
    scene.overrideMaterial=material
    renderer.setRenderTarget(previous)
    renderer.setClearColor(this.color,alpha)
    renderer.shadowMap.autoUpdate=update
    for(const node of hidden)node.visible=true
   }
   await read
   if(plane.serial!==serial)return
   this.texture.copyFrom({source:{arrayBufferView:this.pixels,width:size,height:size}})
   this.texture.generateMipmap()
   this.x.x=axes[0];this.x.y=-axes[2];this.x.z=axes[1]
   this.y.x=axes[4];this.y.y=-axes[6];this.y.z=axes[5]
   this.info.y=1/span
   this.orientation.copy(orientation);this.sun.copy(cam.position)
   this.serial=serial;this.gear=gear;this.captures++
  }finally{this.reading=false}
 }
}
