import {defaultGlobeScale} from '../view.js'
import {PerspectiveCamera,Vector2,Vector3,Vector4} from 'three'
import {viewInSpace} from '../earth/geodesy.js'
import {globeSampling} from '../scenery-memory.js'
import {viewFootprint} from '../overhead-metrics.js'
import {OverheadControls,fill,overviewAperture,overviewWidth,overviewHeight,overviewDetail} from '../overhead-controls.js'

export {overviewAperture,overviewWidth,overviewHeight,overviewDetail,cameraBearing} from '../overhead-controls.js'

const $=id=>document.getElementById(id)
const deg=Math.PI/180
// A north-up camera shares the same resident scene as the flight view.
// Its 896 pixel render target stays on the GPU between captures.
export class OverheadView extends OverheadControls{
 constructor(world){
  super(world)
  this.camera=new PerspectiveCamera(120,1,2,150000)
  this.camera.up.set(0,0,-1)
  this.center=new Vector3()
  this.shift=new Vector2()
  this.setRadiusScale()
  this.connect()
 }
 get settled(){
  return !!this.captured&&this.complete&&Math.abs(this.drawDetail-this.detail)<1&&
   Math.max(Math.abs(this.shift.x),Math.abs(this.shift.y))<.0002&&Math.abs(this.span/this.extent-1)<.001
 }
 setRadiusScale(scale=defaultGlobeScale){
  this.radiusScale=scale
  this.camera.fov=overviewAperture(scale)/deg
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
 position(f,frame,agl,surface,progress){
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
  if(!this.active){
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
