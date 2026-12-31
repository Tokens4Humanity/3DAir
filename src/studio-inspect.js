import {Box3,Vector3} from 'three'
import {clamp} from './motion.js'
import {cameraFit} from './fit.js'
import {maxDetail} from './view.js'

const rad=Math.PI/180
// A framing volume for each mechanism, measured in the aircraft frame.
// Accumulate the swept volume, so framing a stowed wheel also leaves room
// for the wheel and strut to emerge without chasing the part with the camera.
export class InspectionTargets{
 constructor(air,model){
  this.air=air
  this.boxes={nose:new Box3(),main:new Box3(),wing:new Box3()}
  const i=model.sites.findIndex(p=>p.x<=0)
  const site=model.sites[i<0?0:i]
  if(site){
   const radius=air.inlets?.[i]?.[3]||air.span*(model.kind==='jet'?.025:model.kind==='rotor'?.36:.082)
   this.engine={point:site.clone(),radius,rotor:model.kind==='rotor'}
  }
 }
 sample(){
  const {air}=this
  const p=new Vector3()
  for(const s of air.rig?.surfaces||[]){
   const gear=s.motions.some(m=>m.c==='gear')
   if(!gear&&!s.motions.some(m=>m.c==='flaps'))continue
   s.node.traverseVisible(n=>{
    if(!n.isMesh||!n.visible)return
    const a=n.geometry.attributes.position
    for(let i=0,stride=Math.max(1,Math.floor(a.count/1000));i<a.count;i+=stride){
     p.fromBufferAttribute(a,i).applyMatrix4(n.matrixWorld)
     if(!gear){
      if(p.x<-air.span*.04)this.boxes.wing.expandByPoint(p)
     }else if(p.z<-.145*air.span&&Math.abs(p.x)<.09*air.span)this.boxes.nose.expandByPoint(p)
     else if(p.x<-.008*air.span)this.boxes.main.expandByPoint(p)
    }
   })
  }
 }
 available(part){
  return part==='engine'?!!this.engine:!this.boxes[part].isEmpty()
 }
 view(part,vertices,w,h){
  const area=this.boxes[part]
  const d=this.air.span*1.6
  const aspect=w/h
  let a,e,point,width,height
  if(part==='engine'){
   const {rotor,radius}=this.engine
   point=this.engine.point
   e=rotor?33:Math.asin(point.y/d)/rad+1
   a=rotor?-45:Math.asin(point.x/(d*Math.cos(e*rad)))/rad-.9
   height=width=2*radius
  }else{
   point=area.getCenter(new Vector3())
   const view=part==='nose'?[-54,-27]:part==='main'?[-145,-33]:[-140,14]
   a=view[0];e=view[1]
   const size=area.getSize(new Vector3())
   height=Math.max(size.y,Math.abs(Math.sin(e*rad))*size.z*.76,size.x*.31,this.air.span*.042)
   width=Math.max(size.x*.83,size.z,size.y*.7)
   if(part==='wing'){height=Math.max(height,size.x*.37);width=Math.max(width,size.x)}
  }
  const pos=new Vector3(Math.sin(a*rad)*Math.cos(e*rad),Math.sin(e*rad),-Math.cos(a*rad)*Math.cos(e*rad)).multiplyScalar(d)
  const fit=cameraFit(vertices,a*rad,e*rad,1.6,aspect,w<=680?.88:.76,h<510?.545:.632)
  const coverage=Math.min((part==='main'?.39:.455)/height,aspect*.64/width)
  const z=clamp(2*pos.distanceTo(point)*fit.half*coverage,1,maxDetail)
  return {a,e,z,point:point.clone()}
 }
}
