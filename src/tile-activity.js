import {photoHost} from './visible-requests.js'

// The gate allows Cesium to process completed requests and release unused
// tiles. Only the visible overhead camera can traverse the tileset. On reveal
// replace the gate with that very same tileset in the scene.
export class GlobePass{
 constructor(layer){this.layer=layer}
 prePassesUpdate(frame){this.layer.prePassesUpdate(frame)}
 update(){}
 isDestroyed(){return !this.layer}
 postPassesUpdate(frame){this.layer.postPassesUpdate(frame)}
 destroy(){this.layer=undefined}
}

// Scope the opt-in hold to this single synchronous render. Let Cesium
// select resident tiles at its normal detail. No Google tile requests get
// slots during the hold. Flights and other services keep their own clocks.
export function drawFromMemory(scheduler,widget){
 const servers=scheduler.requestsByServer,key=photoHost
 const cap=servers[key]
 servers[key]=0
 try{widget.render()}
 finally{
  if(cap===undefined)delete servers[key]
  else servers[key]=cap
 }
}

// One anonymous token per loaded generation, with a stable numeric identity
// across reloads. No tile contents, coordinates, URLs or references to
// renderer objects are kept alive by the counters.
export class TileActivity{
 constructor(globeOnly=false){
  this.tokens=new WeakMap()
  this.serial=0
  this.globe=new Set()
  this.main=new Set()
  this.phase=globeOnly?'globe':'watch'
  this.globeDraw=0
  this.mainBefore=0
  this.loadedCount=0
 }
 token(tile){
  let t=this.tokens.get(tile)
  if(!t){t={id:++this.serial,live:true};this.tokens.set(tile,t)}
  return t
 }
 loaded(tile){
  if(this.phase==='globe'){
   this.token(tile).prepared=true
   this.loadedCount++
  }
 }
 unload(tile){
  const t=this.tokens.get(tile)
  if(!t)return
  t.live=false
  this.globe.delete(t)
  this.tokens.set(tile,{id:t.id,live:true})
 }
 begin(open){
  this.main.clear()
  if(!open)this.globe.clear()
 }
 visible(tile,overhead,draw){
  const t=this.token(tile)
  if(overhead){
   if(draw!==this.globeDraw){this.globe.clear();this.globeDraw=draw}
   this.globe.add(t)
   if(this.phase==='globe')t.drawn=t.prepared=true
  }else{
   if(this.phase==='globe')this.mainBefore++
   if(this.phase==='reveal'&&this.preview&&!t.prepared&&t.coarse==null){
    // Identify coarser stand-ins actually used in the preview. Comparing
    // tile centers alone would incorrectly count unrelated city blocks.
    t.coarse=false
    for(let parent=tile.parent;parent;parent=parent.parent){
     if(this.preview.has(this.tokens.get(parent)?.id)){t.coarse=true;break}
    }
   }
   if(this.phase==='reveal'&&this.footprint&&t.near==null&&tile.boundingSphere){
    // Test the center of the tile against the ground disk shown at reveal.
    // Work in the camera tangent plane so tall buildings stay in the disk.
    const f=this.footprint,c=tile.boundingSphere.center
    const x=c.x-f.x,y=c.y-f.y,z=c.z-f.z
    const height=x*f.u+y*f.v+z*f.w
    t.near=x*x+y*y+z*z-height*height<=f.radius2
   }
   this.main.add(t)
  }
 }
 reveal(camera,radius,hold=false){
  if(camera){
   const {x,y,z}=camera.eye??camera.positionWC,d=camera.directionWC??camera.direction
   this.footprint={x,y,z,u:d.x,v:d.y,w:d.z,radius2:radius*radius}
  }
  this.phase='reveal'
  this.hold=hold
  this.first=null
 }
 resume(){
  this.hold=false
  this.preview=new Set()
  for(const t of this.main)if(t.prepared)this.preview.add(t.id)
 }
 turn(){
  this.phase='away'
  this.original=new Map()
  for(const t of this.main)this.original.set(t.id,t)
  this.extra=new Set()
  for(const t of this.globe)if(t.live&&!this.main.has(t))this.extra.add(t)
 }
 back(){
  this.phase='back'
 }
 end(draw){
  if(draw!==this.globeDraw)this.globe.clear()
  if(this.phase==='reveal'&&!this.first){
   this.first=new Set(this.main)
   if(!this.hold)this.resume()
  }
 }
 read(){
  let only=0,fromGlobe=0,kept=0,reused=0,again=0,prepared=0,drawn=0,immediate=0,near=0,nearDrawn=0,nearReady=0,coarse=0
  for(const t of this.globe)if(t.live&&!this.main.has(t))only++
  if(this.phase==='away'||this.phase==='back'){
   for(const t of this.original.values())if(t.live)kept++
   for(const t of this.main){
    if(this.extra.has(t))fromGlobe++
    const first=this.original.get(t.id)
    if(first===t)reused++
    else if(first)again++
   }
  }else if(this.phase==='reveal'){
   for(const t of this.main){
    if(t.drawn)drawn++
    if(t.near){near++;if(t.drawn)nearDrawn++;if(t.prepared)nearReady++}
    if(t.coarse)coarse++
    if(t.prepared)prepared++
    if(this.first?.has(t))immediate++
   }
  }
  return {phase:this.phase,main:this.main.size,globe:this.globe.size,only,fromGlobe,
   kept,reused,again,original:this.original?.size||0,prepared,drawn,immediate,
   near,nearDrawn,nearReady,coarse,first:this.first?.size||0,mainBefore:this.mainBefore}
 }
}

// Resource Timing is read only when the inspector is open. Zero is also
// what some browsers report when cross-origin sizes are hidden. Never
// present a withheld size as proof that no network traffic occurred.
export class TileTraffic{
 constructor(workerBytes){
  this.workerBytes=workerBytes
  this.reset()
  if(workerBytes)return
  try{
   this.observer=new PerformanceObserver(list=>this.count(list.getEntries()))
   this.observer.observe({type:'resource'})
  }catch{this.observer=null}
 }
 count(entries){
  for(const e of entries){
   if(e.startTime<this.since||!e.name.startsWith('https://tile.googleapis.com/'))continue
   if(!Number.isFinite(e.transferSize)||!e.transferSize&&!e.encodedBodySize&&!e.decodedBodySize){
    this.hidden=true
    continue
   }
   this.supported=true
   this.bytes+=e.transferSize
  }
 }
 reset(){
  this.since=performance.now()
  this.baseline=this.workerBytes?.()??0
  this.bytes=0;this.hidden=false
 }
 get label(){
  if(this.workerBytes)this.bytes=Math.max(0,this.workerBytes()-this.baseline)
  else if(!this.observer||!this.supported||this.hidden&&!this.bytes)return '—'
  // Aborted requests sometimes omit timing fields. Keep the sum of
  // disclosed transfers visible but mark a partial reading explicitly.
  if(this.hidden)return this.bytes<1e6?Math.floor(this.bytes/1000)+' kB+':(Math.floor(this.bytes/1e5)/10).toFixed(1)+' MB+'
  if(!this.bytes)return '0 B'
  if(this.bytes<1e6)return Math.ceil(this.bytes/1000)+' kB'
  return (this.bytes/1e6).toFixed(1)+' MB'
 }
 dispose(){this.observer?.disconnect()}
}
