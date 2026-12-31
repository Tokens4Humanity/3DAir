import {nightWindow,atlasWidth} from './night-grid.js'
import {streetGrid,streetWidth,inGrid} from './streets.js'
import {diff} from './motion.js'

// Prepare both regional textures off the main thread. A change of region
// invalidates pending work. A network failure leaves the base layer intact.
class Field{
 constructor(C,scene,streets=false){
  this.C=C;this.scene=scene;this.streets=streets
  this.credit=new C.Credit(streets?
   '<a href="https://docs.overturemaps.org/attribution/" target="_blank">Overture Maps Foundation</a>':
   '<a href="https://science.nasa.gov/earth/earth-observatory/earth-at-night/maps/" target="_blank">NASA 2016</a> · <a href="https://www.openstreetmap.org/copyright" target="_blank">© OpenStreetMap contributors</a>',true)
  this.center=new C.Cartesian3()
  this.texture=scene.context.defaultTexture
  this.retry=0
 }
 upload(grid,data){
  const C=this.C,context=this.scene.context
  if(!data||context.isDestroyed())return
  const n=this.streets?streetWidth:atlasWidth
  const texture=new C.Texture({context,pixelFormat:C.PixelFormat.RG,width:n,height:n,flipY:false,
   sampler:new C.Sampler({minificationFilter:C.TextureMinificationFilter.LINEAR_MIPMAP_LINEAR}),
   source:{arrayBufferView:data,width:n,height:n}})
  texture.generateMipmap()
  if(this.grid)this.texture.destroy()
  this.texture=texture
  this.grid=grid
  this.center.x=this.streets?grid.col+.5:grid.lon
  this.center.y=this.streets?grid.row+.5:grid.lat
 }
 start(grid){
  this.pending=grid
  const worker=this.worker=this.streets?
   new Worker(new URL('./street-worker.js',import.meta.url),{type:'module'}):
   new Worker(new URL('./night-worker.js',import.meta.url),{type:'module'})
  const done=()=>{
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
   if(data.id!==this.pending?.id)return
   if(data.error)return fail()
   try{this.release=data.release;this.upload(grid,data.data);done()}catch{fail()}
  }
  worker.postMessage(grid)
 }
 update(here,active,request){
  const now=performance.now()
  if(this.pending&&(!active||!here(this.pending))){
   this.worker.terminate()
   this.pending=null;this.worker=null
  }
  if(active&&now>this.retry&&!this.pending&&!here(this.grid)&&this.scene.context.webgl2)this.start(request())
  const show=active&&!!this.grid
  if(show!==this.shown){
   const display=this.scene.frameState.creditDisplay
   if(show)display.addStaticCredit(this.credit)
   else if(this.shown)display.removeStaticCredit(this.credit)
   this.shown=show
  }
  this.center.z=show?Math.min(1,this.center.z+Math.min(60,now-(this.last??now))/600):0
  this.last=now
 }
}
export class NightLights{
 constructor(C,scene){
  this.lights=new Field(C,scene)
  this.roads=new Field(C,scene,true)
  this.uniforms={nightField:()=>this.lights.texture,nightCenter:()=>this.lights.center,streetField:()=>this.roads.texture,streetCenter:()=>this.roads.center}
 }
 update(f,sun){
  const dark=sun.day<.993
  const here=grid=>grid&&Math.abs(diff(grid.lon,f.lon))<3.12&&Math.abs(grid.lat-f.lat)<3.12
  this.lights.update(here,dark,()=>nightWindow(f.lon,f.lat))
  const tile=dark&&streetGrid(f.lon,f.lat)
  this.roads.update(grid=>inGrid(grid,tile),!!tile&&this.lights.shown,()=>tile)
 }
}
