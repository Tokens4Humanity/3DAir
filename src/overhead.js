import {clamp,diff,ease} from './motion.js'
import {defaultGlobeScale} from './view.js'
import {PerspectiveCamera,Vector2,Vector3,Vector4} from 'three'
import {viewInSpace} from './earth/geodesy.js'
import {globeSampling} from './scenery-memory.js'
import {TurnReuse,viewFootprint} from './overhead-metrics.js'
import {OverheadAircraft} from './overhead-aircraft.js'

const $=id=>document.getElementById(id)
const deg=Math.PI/180
const unavailable='Overhead view unavailable. You can still orbit the aircraft.'
// Widen the lens at the same camera height. Doubling tan(fov/2)
// doubles the ground radius, including the minimum and cruise caps.
export function overviewAperture(scale=defaultGlobeScale){
 return 2*Math.atan(Math.tan(60*deg)*scale)
}
// Crop the border by two percent. This leaves a few pixels for the
// aircraft to travel between overhead passes without an exposed edge.
const fill=.96
// North-up secondary camera. Its footprint follows the nearby ground seen
// below the horizon as the orbit turns. Avoid pumping the scale with GPS noise.
export function overviewWidth(agl,scale=defaultGlobeScale){
 const h=Math.max(0,agl)
 return scale*clamp(8.4*h+84+ease(clamp((h-350)/560,0,1))*(.4*h+42),750,86000)
}
export function overviewHeight(width,scale=defaultGlobeScale){
 return width/(2*Math.tan(overviewAperture(scale)*.5))
}
// Preserve ground sampling when widening the lens. Compact displays can
// still lower this target under measured memory pressure.
export function overviewDetail(agl,large,scale=defaultGlobeScale){
 const approach=1-ease(clamp((agl-430)/550,0,1))
 return scale*((large?665:570)+approach*95)
}
export function cameraBearing(dx,dy,heading){
 // The flight camera orbits from the other side of the aircraft.
 return diff(heading,Math.atan2(dx,-dy)/deg+180)
}
// A north-up camera shares the same resident scene as the flight view.
// Its 896 pixel render target stays on the GPU between captures.
export class OverheadView{
 constructor(world){
  this.w=world
  this.root=$('overview')
  this.dial=$('lookAround')
  this.plane=this.dial.querySelector('.ship')
  this.marker=new OverheadAircraft(this.plane)
  this.sector=this.dial.querySelector('.sector')
  this.wedge=this.sector.querySelector('path')
  this.toggle=$('showOverview')
  this.restore=$('restoreOverview')
  this.sizeButton=$('sizeOverview')
  this.stats={draws:0,passes:0}
  this.reuse=new TurnReuse()
  this.visible=[]
  this.extent=1
  this.selected=0
  this.camera=new PerspectiveCamera(120,1,2,150000)
  this.camera.up.set(0,0,-1)
  this.center=new Vector3()
  this.shift=new Vector2()
  this.setRadiusScale()
  this.span=2000
  this.observer=new ResizeObserver(()=>this.resize())
  this.observer.observe(this.root)
  this.observer.observe($('credits'))
  this.observer.observe($('sceneSettings'))
  this.observer.observe($('cameras'))
  try{this.toggle.checked=localStorage.getItem('3dair.overview')!=='off'}catch{}
  this.toggle.onchange=()=>{
   try{localStorage.setItem('3dair.overview',this.toggle.checked?'on':'off')}catch{}
   this.restore.hidden=this.toggle.checked
   if(!this.toggle.checked){this.hide();this.reuse.last=null}
   else if(!this.w.lost&&$('viewer').classList.contains('follow')){
    // The flight may have started or changed paint with the globe closed.
    this.w.prepareAircraft().catch(e=>this.fail(e))
   }
  }
  this.restore.hidden=this.toggle.checked
  this.restore.onclick=()=>this.setOpen(true)
  $('dismissOverview').onclick=()=>this.setOpen(false)
  this.sizeButton.onclick=()=>this.setLarge(!this.large)
  const look=(x,y)=>{
   if(!this.active)return
   world.target.a=cameraBearing(x,y,this.heading)
   if(world.target.e>73)world.target.e=12
  }
  this.dial.onclick=e=>{
   const r=this.dial.getBoundingClientRect()
   const x=e.clientX-r.left-r.width/2,y=e.clientY-r.top-r.height/2
   if(!e.detail||Math.hypot(x,y)<=Math.min(r.width*.155,this.large?26:18)){
    // Let the user match the terrain in the circle to the full 3D view.
    world.pose('above')
    world.target.a=cameraBearing(0,-1,this.heading)
    world.target.e=88
   }else look(x,y)
  }
  this.dial.onkeydown=e=>{
   const v={ArrowUp:[0,-1],ArrowRight:[1,0],ArrowDown:[0,1],ArrowLeft:[-1,0]}[e.key]
   if(v){e.preventDefault();look(...v)}
  }
 }
 get radius(){return this.extent*fill/2}
 get settled(){
  return !!this.captured&&this.complete&&Math.abs(this.drawDetail-this.detail)<1&&
   Math.max(Math.abs(this.shift.x),Math.abs(this.shift.y))<.0002&&Math.abs(this.span/this.extent-1)<.001
 }
 setRadiusScale(scale=defaultGlobeScale){
  this.radiusScale=scale
  this.camera.fov=overviewAperture(scale)/deg
 }
 setOpen(open){
  if(open&&this.failed){
   this.failed=false
   this.toggle.disabled=false
   if($('message').textContent===unavailable)this.w.notice('')
  }
  this.toggle.checked=open
  this.toggle.onchange()
  $('orbit').focus({preventScroll:true})
 }
 setLarge(large){
  this.large=large
  this.root.classList.toggle('large',large)
  const label=large?'Shrink overhead view':'Enlarge overhead view'
  this.sizeButton.title=label
  this.sizeButton.setAttribute('aria-label',label)
  this.sizeButton.setAttribute('aria-pressed',String(large))
  this.resize()
 }
 resize(){
  this.menu=null
  if(!this.active)return
  const r=this.dial.getBoundingClientRect()
  if(!r.width||!r.height)return
  this.bounds={l:r.left,r:r.right,t:r.top,b:r.bottom}
  // WebGL's origin is at the bottom, and the renderer applies pixel ratio.
  const rect=new Vector4(r.x,this.w.height-r.bottom,r.width,r.height)
  if(!this.viewport?.equals(rect))this.viewport=rect
 }
 hide(){
  this.reuse.stop()
  this.needed=this.complete=this.redraw=this.active=false
  this.root.hidden=true
  this.selected=this.previous=this.captured=0
  this.visible.length=0
  this.viewport=this.view=null
 }
 fail(){
  this.failed=true
  this.hide()
  this.toggle.checked=false
  this.toggle.disabled=true
  this.restore.hidden=false
  this.w.notice(unavailable)
  console.warn(unavailable)
 }
 follow(f,frame,agl,surface,progress){
  if(this.failed)return
  try{this.position(f,frame,agl,surface,progress)}catch(e){this.fail(e)}
 }
 position(f,frame,agl,surface,progress){
  const terrain=this.w.mode==='terrain'
  // Prepare only the local marker beneath the map. Scenery requests
  // start when the north-up circle actually becomes visible.
  if(this.toggle.checked&&(this.w.entrance||progress===0)){
   const air=this.w.aircraft
   if(air.body&&air.serial!==this.marker.serial)this.marker.update(air,performance.now())
  }
  // Hide only when a panel actually extends over the dial. Recheck on
  // layout or menu changes, without forcing a layout read on every frame.
  const menu=!$('sceneSettings').hidden?$('sceneSettings'):!$('cameras').hidden?$('cameras'):null
  if(menu!==this.menu){
   this.menu=menu
   this.blocked=!!menu&&(this.w.width<=650||!this.bounds||menu.getBoundingClientRect().bottom+8>this.bounds.t)
  }
  const covered=$('info').open||menu&&this.blocked
  const ready=this.w.ready&&this.w.surface
  if(this.w.entrance||!this.toggle.checked||progress<.18||!ready||covered||!$('viewer').classList.contains('follow')||$('viewer').classList.contains('hiddenUI')){
   if(this.active)this.hide()
   return
  }
  if(this.active&&this.terrain!==terrain)this.hide()
  if(!this.active){
   if(this.terrain!=null&&this.terrain!==terrain)this.reuse.reset()
   this.terrain=terrain
   this.root.hidden=false
   this.active=true
   this.resize()
  }
  this.heading=f.heading
  this.plane.style.transform='rotate('+f.heading+'deg)'
  const c=this.camera
  const width=overviewWidth(agl,this.radiusScale)/fill,now=performance.now()
  this.marker.update(this.w.aircraft,now)
  this.reuse.frame(now,this.w.cam.a)
  const dt=now-this.previous
  if(!this.previous)this.startedAt=now
  this.previous=now
  // Smooth the scale, including changes between buildings and a valley.
  this.span=!this.captured||Math.abs(this.span/width-1)>.55?width:
   this.span+(width-this.span)*(1-Math.exp(-dt/1500))
  const {tileBudget,width:screenWidth,height:screenHeight,globePressure}=this.w
  const sampling=globeSampling(tileBudget,this.radiusScale,screenWidth,screenHeight,globePressure.scale)
  this.detail=overviewDetail(agl,this.large,this.radiusScale)*sampling
  const depth=overviewHeight(this.span,this.radiusScale)
  this.clearance=agl
  this.depth=depth
  this.height=surface+depth
  this.frame=frame
  this.footprint(frame,agl,this.span*fill)
  c.near=Math.max(2,depth*.002)
  c.position.set(0,depth-agl,0)
  c.lookAt(0,depth-agl-1,0)
  c.updateProjectionMatrix()
  this.view=viewInSpace(c,frame)
  const delta=this.view.eye.clone().sub(this.center)
  this.shift.set(delta.dot(this.view.right),delta.dot(this.view.up)).divideScalar(this.extent)
 }
 footprint(frame,agl,width){
  const path=viewFootprint(this.w.view,frame,agl,width)
  if(path!==this.area){
   this.area=path
   this.wedge.setAttribute('d',path)
  }
 }
 // Share the terrain tree, but never let main-camera changes force an
 // unnecessary pass. Reproject short movements inside the cropped rim.
 prepare(surface){
  if(!this.active)return
  const list=surface.globe
  const travel=Math.max(Math.abs(this.shift.x),Math.abs(this.shift.y))
  const zoom=Math.abs(this.span/this.extent-1)
  const changed=list.length!==this.selected||list.some((tile,i)=>this.visible[i]!==tile)
  const moved=travel>.0002||zoom>.001
  const delay=this.previous-this.captured
  const spinning=!this.w.globeOnly&&this.previous-this.w.turnTime<620&&this.selected>100
  const interval=spinning?485:surface.pending>24?165:changed?64:420
  this.complete=surface.settled&&!changed&&!!list.length
  this.needed=!this.complete
  this.redraw=!this.captured||travel>.017||zoom>.04||Math.abs(this.drawDetail-this.detail)>=1||
   (changed||moved||this.version!==surface.version&&surface.settled)&&delay>interval
 }
 commit(){
  this.center.copy(this.view.eye)
  this.extent=this.span
  this.captured=this.previous
  this.drawDetail=this.detail
  this.shift.set(0,0)
  const {surface}=this.w
  this.visible=surface.globe.slice()
  this.selected=this.visible.length
  this.version=surface.version
  this.complete=surface.settled&&this.selected>0
  this.needed=!this.complete
  this.stats.draws++
  this.stats.passes++
 }
}
