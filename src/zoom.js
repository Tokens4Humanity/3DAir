import {Vector3} from 'three'

// Keep the selected surface fixed in the aircraft's own coordinates. Reuse
// one hit during a wheel gesture so a passing wing can't steal the target.
export class WheelAim {
 constructor(){this.reset()}
 reset(){
  this.point=null;this.hit=null;this.time=-Infinity
 }
 restore(v,span){
  this.reset()
  if(v?.length===3&&v.every(Number.isFinite)&&Math.hypot(...v)<span*.76)this.point=new Vector3(...v)
 }
 adjust(air,from,to,mouse){
  if(to<=1){this.reset();return}
  if(to===from)return
  if(to<from){
   this.time=-Infinity
   this.point?.multiplyScalar((1-to**-1.6)/(1-from**-1.6))
   return
  }
  if(!mouse||!air.body){this.time=-Infinity;return}
  const {clientX:x,clientY:y}=mouse
  const now=performance.now()
  if(now-this.time>440||Math.hypot(this.x-x,this.y-y)>20){
   const b=air.renderer.domElement.getBoundingClientRect()
   this.hit=air.pick(2*(x-b.left)/b.width-1,1-2*(y-b.top)/b.height)
   this.x=x;this.y=y
  }
  this.time=now
  if(!this.hit)return
  if(!this.point)this.point=new Vector3()
  this.point.lerp(this.hit,1-(Math.max(from,1)/to)**1.6)
 }
}

// Express screen-parallel motion in the aircraft frame so the selected view
// travels with the aircraft when its heading or bank changes. The orbit radius
// is unaffected. Scale in CSS pixels, for identical motion on HiDPI screens.
export function panAnchor(air,anchor,dx,dy,height){
 const cam=air.camera
 const q=air.pivot.quaternion
 const localEye=cam.position.clone().applyQuaternion(q.clone().invert())
 const aim=anchor?.clone()||new Vector3()
 const metres=2*localEye.distanceTo(aim)*Math.tan(cam.fov*Math.PI/360)/(height*cam.zoom)
 const shift=new Vector3(-dx,dy,0).multiplyScalar(metres)
 shift.applyQuaternion(cam.quaternion).applyQuaternion(q.clone().invert())
 return aim.add(shift).clampLength(0,air.span*.752)
}
