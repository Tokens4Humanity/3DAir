import * as T from 'three'
import {Aircraft} from './aircraft.js'
import {compileTarget} from './aircraft-programs.js'
import {TerrainProbe,interpolateElevation} from './clearance.js'
import {projectLabel} from './landmarks.js'
import {NearbyTracks} from './traffic.js'

// The main aircraft is drawn in a separate WebGL context. A neighbour can
// be behind a ridge or cloud, so we render its own view-frustum crop and
// give Cesium the premultiplied image and depth *before* atmospheric shading.
// Only our own aircraft pixels cross contexts. Terrain stays in Cesium.
const labels=['A','B','C']
export class NearbyTraffic{
 constructor(w,library){
  this.w=w;this.source=new NearbyTracks(library)
  this.enabled=true
  this.uniforms={trafficAspect:()=>w.width/w.height}
  this.slots=labels.map((letter,i)=>{
   const s=new TrafficSlot(w,i)
   this.uniforms['contact'+letter]=()=>s.bounds
   this.uniforms['aircraftMap'+letter]=()=>s.image
   return s
  })
 }
 clear(){
  this.source.tracks.clear()
  this.slots.forEach(s=>s.reset())
 }
 reports(flights,own){
  if(!this.w.replay&&this.enabled)this.source.reports(flights,own)
 }
 update(f,frame,clock,progress){
  for(const s of this.slots)s.bounds.w=0
  if(!this.enabled||this.w.replay||progress<1||!this.source.tracks.size)return []
  const {C,width,height,scene}=this.w
  const camera=scene.camera
  const vp=C.Matrix4.multiply(camera.frustum.projectionMatrix,camera.viewMatrix,new C.Matrix4())
  const inverse=C.Matrix4.inverseTransformation(frame,new C.Matrix4())
  const marked=[],visible=[]
  for(const p of this.source.sample(f)){
   p.position=C.Cartesian3.fromDegrees(p.lon,p.lat,p.height)
   const q=p.screen=projectLabel(vp,p.position,width,height)
   if(!q)continue
   p.depth=C.Cartesian3.distance(camera.positionWC,p.position)
   if(p.depth<80)continue
   marked.push(p)
   if(!p.id.key||p.range>16)continue
   p.focus=p.range*(this.slots.some(s=>s.track===p.entry.track)?.77:1)
   visible.push(p)
  }
  const picked=visible.sort((a,b)=>a.focus-b.focus).slice(0,this.slots.length)
  const free=this.slots.filter(s=>!picked.some(p=>s.track===p.entry.track))
  for(const p of picked){
   const s=this.slots.find(s=>s.track===p.entry.track)||free.shift()
   s.present(p,inverse,clock)
  }
  // Retain a recently offscreen aircraft through a short orbit.
  for(const s of free)if(s.track&&clock-s.lastSeen>4000)s.reset()
  return marked
 }
}
class TrafficSlot{
 constructor(w,index){
  this.w=w;this.index=index
  this.plane=new Aircraft(null,w.aircraft)
  this.bounds=new w.C.Cartesian4()
  this.camera=new T.PerspectiveCamera()
  this.probe=new TerrainProbe(w.C,()=>w.groundProvider())
  this.resize(1)
 }
 resize(n){
  const {C,scene}=this.w
  this.image?.destroy()
  this.target?.dispose()
  this.n=n;this.pixels=new Uint8Array(n*n*4)
  this.image=new C.Texture({context:scene.context,width:n,height:n,flipY:false,
   sampler:new C.Sampler({minificationFilter:C.TextureMinificationFilter.LINEAR_MIPMAP_LINEAR}),
   source:{arrayBufferView:this.pixels,width:n,height:n}})
  this.image.generateMipmap()
  if(n>1)this.target=new T.WebGLRenderTarget(n,n,{samples:4,depthBuffer:true,stencilBuffer:false})
 }
 reset(){
  this.track=null;this.shown=false;this.failed=false
  this.last=0;this.bounds.w=0;this.probe.clear();this.plane.clear()
 }
 present(p,inverse,now){
  const {plane,w}=this,{C,aircraft:host,width,height}=w
  const {f,entry,screen:q}=p
  this.lastSeen=now
  if(this.track!==entry.track){
   this.reset()
   this.track=entry.track
   plane.load(f,p.id).catch(()=>{if(this.track===entry.track)this.failed=true})
  }
  if(!plane.body||this.failed)return
  const size=plane.span*1.56/(2*q.distance*Math.tan(host.camera.fov*Math.PI/360))
  if(size*host.canvas.height<1)return
  // The screen position updates at frame rate, including during camera turns.
  // A fresh capture updates pose, perspective, lights and animated surfaces.
  if(this.shown){
   this.bounds.x=q.x/width;this.bounds.y=1-q.y/height
   this.bounds.z=size;this.bounds.w=p.depth*.001
  }
  p.gap=Math.min(110,size*height*.32)
  if(this.reading||this.shown&&now-this.last<(size*height>65?34:88))return
  const resolution=Math.min(1024,Math.max(128,2**Math.ceil(Math.log2(size*host.canvas.height*1.4))))
  if(this.n<resolution)this.resize(resolution)
  // Only a visible contact needs a program. Wait before sampling its pose
  // so a slow link cannot publish an old position or stall the main view.
  if(this.prepared!==plane.serial){
   if(plane.preparing)return
   const serial=plane.serial
   plane.prepare({compile:()=>compileTarget(host.renderer,this.target,plane.pivot,this.camera,host.scene,false)})
    .then(ready=>{if(ready)this.prepared=serial})
    .catch(()=>{if(plane.serial===serial)this.failed=true})
   return
  }
  this.probe.request(f,w.atmo.base*1000)
  const ground=interpolateElevation(this.probe.surface,f)
  const agl=Number.isFinite(ground)?p.height-ground:undefined
  if(agl<0){this.bounds.w=0;this.shown=false;return}
  plane.animate(f,agl,now+this.index*141,host.day)
  plane.flash(host.day,now+this.index*141)
  // Rotate each local east/up/south basis into the followed plane's tangent frame.
  const transform=C.Matrix4.multiply(inverse,C.Transforms.eastNorthUpToFixedFrame(p.position),new C.Matrix4())
  plane.pivot.position.set(transform[12],transform[14],-transform[13])
  const m=transform,rotation=new T.Matrix4().set(
    m[0],m[8],-m[4],0, m[2],m[10],-m[6],0, -m[1],-m[9],m[5],0, 0,0,0,1)
  plane.pivot.quaternion.premultiply(new T.Quaternion().setFromRotationMatrix(rotation))
  this.camera.copy(host.camera)
  const side=size*height
  this.camera.near=Math.max(.25,q.distance-plane.span*1.5)
  this.camera.far=q.distance+plane.span*1.5
  this.camera.setViewOffset(width,height,q.x-side/2,q.y-side/2,side,side)
  this.last=now
  this.capture(entry.track)
 }
 async capture(track){
  const {plane,w,camera,target,pixels,image,n}=this
  const host=w.aircraft,{renderer,scene}=host
  const old=renderer.getRenderTarget(),shadows=renderer.shadowMap.enabled
  const was=host.pivot.visible
  this.reading=true
  try{
   let read
   try{
    host.pivot.visible=false;plane.pivot.visible=true
    renderer.shadowMap.enabled=false
    renderer.setRenderTarget(target);renderer.render(scene,camera)
    read=renderer.readRenderTargetPixelsAsync(target,0,0,n,n,pixels)
   }finally{
    renderer.setRenderTarget(old);renderer.shadowMap.enabled=shadows
    host.pivot.visible=was;plane.pivot.visible=false
   }
   await read
   if(this.track!==track)return
   image.copyFrom({source:{arrayBufferView:pixels,width:n,height:n}})
   image.generateMipmap()
   this.shown=true
   this.captures=(this.captures||0)+1
  }catch{
   this.failed=true;this.shown=false
   console.warn('Nearby aircraft graphics unavailable on this device.')
  }finally{this.reading=false}
 }
}
