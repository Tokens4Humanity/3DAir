import {DataTexture,LinearFilter,LinearMipmapLinearFilter,RGFormat,Vector3} from 'three'
import {nightWindow,atlasWidth} from '../night-grid.js'
import {streetGrid,streetWidth,inGrid} from '../streets.js'
import {diff} from '../motion.js'

// Prepare both regional textures off the main thread. A change of region
// invalidates pending work. A network failure leaves the base layer intact.
class Field{
 constructor(streets=false){
  this.streets=streets
  this.center=new Vector3()
  this.texture=null
  this.retry=0
 }
 stop(){
  this.worker?.terminate()
  this.worker=null
  this.pending=null
 }
 upload(grid,data){
  if(!data)return
  const n=this.streets?streetWidth:atlasWidth
  const texture=new DataTexture(data,n,n,RGFormat)
  texture.minFilter=LinearMipmapLinearFilter
  texture.magFilter=LinearFilter
  texture.generateMipmaps=true
  texture.needsUpdate=true
  this.texture?.dispose()
  this.texture=texture
  this.grid=grid
  this.center.x=this.streets?grid.col+.5:grid.lon
  this.center.y=this.streets?grid.row+.5:grid.lat
 }
 start(grid){
  this.pending=grid
  const worker=this.worker=this.streets?
   new Worker(new URL('../street-worker.js',import.meta.url),{type:'module'}):
   new Worker(new URL('../night-worker.js',import.meta.url),{type:'module'})
  const done=()=>{
   if(this.worker!==worker)return
   worker.terminate()
   this.pending=null;this.worker=null
  }
  const fail=()=>{
   done()
   this.retry=performance.now()+60000
   console.warn('Regional night lighting unavailable.')
  }
  worker.onerror=fail
  worker.onmessage=({data})=>{
   if(this.worker!==worker||data.id!==this.pending?.id)return
   if(data.error)return fail()
   try{this.release=data.release;this.upload(grid,data.data);done()}catch{fail()}
  }
  worker.postMessage(grid)
 }
 update(here,active,request){
  const now=performance.now()
  if(this.pending&&(!active||!here(this.pending))){
   this.stop()
  }
  if(active&&now>this.retry&&!this.pending&&!here(this.grid))this.start(request())
  const show=active&&!!this.grid
  this.shown=show
  this.center.z=show?Math.min(1,this.center.z+Math.min(60,now-(this.last??now))/600):0
  this.last=now
 }
}
export class NightLights{
 constructor(){
  this.lights=new Field()
  this.roads=new Field(true)
  this.uniforms={nightField:()=>this.lights.texture,nightCenter:()=>this.lights.center,streetField:()=>this.roads.texture,streetCenter:()=>this.roads.center}
 }
 stop(){this.lights.stop();this.roads.stop()}
 update(f,sun){
  const dark=sun.day<.993
  const here=grid=>grid&&Math.abs(diff(grid.lon,f.lon))<3.12&&Math.abs(grid.lat-f.lat)<3.12
  this.lights.update(here,dark,()=>nightWindow(f.lon,f.lat))
  const tile=dark&&streetGrid(f.lon,f.lat)
  this.roads.update(grid=>inGrid(grid,tile),!!tile&&this.lights.shown,()=>tile)
 }
}
