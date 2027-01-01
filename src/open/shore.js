import {DataTexture,LinearFilter,LinearMipmapLinearFilter,RedFormat,Vector3,Vector4} from 'three'
import {cellSize,shoreGrid} from '../shore-grid.js'
import {diff} from '../motion.js'

// The main view and the overhead map share this local mask. No extra scene,
// visible tile requests, or extraction from the provider's 3D geometry.
export class ShoreWater{
 constructor(){
  this.enabled=true
  this.center=new Vector4(0,0,0,0)
  this.wind=new Vector3()
  this.retry=0
  this.uniforms={seaField:()=>this.surface??null,
   seaCenter:()=>this.center,seaWind:()=>this.wind}
 }
 stop(){
  this.worker?.terminate()
  this.worker=null;this.pending=null
 }
 load(grid){
  const job=this.worker=new Worker(new URL('../shore-worker.js',import.meta.url),{type:'module'})
  this.pending=grid
  const fail=()=>{
   if(this.worker!==job)return
   this.stop();this.retry=performance.now()+60000
  }
  job.onerror=fail
  job.onmessage=({data})=>{
   if(this.worker!==job)return
   if(data.kind==='error')return fail()
   let surface
   try{
    if(data.mask||data.kind==='sea'){
     const n=data.mask?cellSize*2:1
     surface=new DataTexture(data.mask??new Uint8Array([255]),n,n,RedFormat)
     surface.generateMipmaps=true
     surface.minFilter=LinearMipmapLinearFilter
     surface.magFilter=LinearFilter
     surface.needsUpdate=true
    }
    this.surface?.dispose()
    this.surface=surface
    this.grid=grid;this.kind=data.kind
    this.center.x=grid.lon;this.center.y=grid.lat
    this.stop()
   }catch{surface?.dispose();fail()}
  }
  job.postMessage(grid)
 }
 update(f,sun,wind,speed,dt){
  const now=performance.now()
  const near=area=>area&&Math.abs(diff(area.lon,f.lon))<.61&&Math.abs(area.lat-f.lat)<.61
  const active=this.enabled&&sun.day>.01&&Number.isFinite(f.undulation)
  if(this.pending&&(!active||!near(this.pending)))this.stop()
  if(active&&!this.pending&&!near(this.grid)&&now>=this.retry){
   try{this.load(shoreGrid(f.lon,f.lat))}catch{this.retry=now+60000}
  }
  const visible=!!(active&&this.grid&&this.kind!=='land'&&Math.abs(diff(this.grid.lon,f.lon))<1.6&&Math.abs(this.grid.lat-f.lat)<1.6)
  this.shown=visible
  this.center.z=visible?Math.min(1,this.center.z+Math.min(60,now-(this.last??now))/600):0
  this.center.w=f.undulation??0
  this.wind.x=Math.sin(wind||0);this.wind.y=Math.cos(wind||0)
  this.wind.z+=dt*(speed||0)*.83
  this.last=now
 }
}
