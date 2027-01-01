import {clamp,diff,ease} from './motion.js'
import {defaultGlobeScale} from './view.js'
import {TurnReuse} from './overhead-metrics.js'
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
export const fill=.96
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

// Both engines use the same inset controls, radius and camera direction.
// Only the render passes and their projection matrices are engine specific.
export class OverheadControls{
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
  this.large=this.root.classList.contains('large')
  this.span=2000
 }
 connect(){
  const world=this.w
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
    world.prepareAircraft().catch(e=>{if(!world.disposed)this.fail(e)})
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
 disconnect(){
  this.observer.disconnect()
  this.marker.destroy()
  this.toggle.onchange=this.restore.onclick=this.sizeButton.onclick=null
  $('dismissOverview').onclick=this.dial.onclick=this.dial.onkeydown=null
 }
}
