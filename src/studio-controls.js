import {clamp,ease} from './motion.js'

// Each part keeps the hinge, axis and transforms from its own model. Only
// fill in timing on assemblies with simple linear swing instead of a table.
export function stageGear(rig){
 if(!rig)return
 for(const {internal,motions} of rig.surfaces){
  for(const m of motions){
   if(m.c!=='gear'||m.door||m.ip?.length>4)continue
   if(m.ip&&(Math.min(m.ip[0],m.ip[2])!==0||Math.max(m.ip[0],m.ip[2])!==1))continue
   if(internal&&rig.motions.some(other=>other.c==='gear'&&other.ip?.length>4))m.travel=[.175,.832]
  }
 }
 if(rig.meta.airframe==='a221'){
  // Paired aft and forward nose doors, then the nose leg. The long
  // main-door panel has a second hinge running along its lower edge.
  const g=rig.motions.filter(m=>m.c==='gear')
  if(g.length!==11)return
  for(const m of g.slice(0,2))m.travel=[0,.18]
  for(const m of g.slice(2,4)){
   m.ip=m.ip.slice()
   m.ip[2]=.16;m.ip[4]=.84
  }
  g[4].travel=[.175,.825]
  for(const i of [5,8]){
   g[i].travel=[.16,.94]
   g[i+1].travel=[.01,.92]
   g[i+2].travel=[.03,.82]
  }
 }
}

export function capabilities(air){
 const controls=new Set()
 for(const s of air.rig?.surfaces||[])for(const m of s.motions)controls.add(m.t==='s'?'spin':m.c)
 return {
  gear:controls.has('gear'),
  flaps:controls.has('flaps')||controls.has('slats'),
  spin:!!air.fans?.length||controls.has('spin')
 }
}

// The slider and its corresponding switch drive the very same actuator.
// A reversal starts at the current position. Scrubbing holds anywhere,
// even with the wheels halfway out or just the doors open.
const parts=['spin','gear','flaps']
export class StudioControls{
 constructor(air,requested,kind){
  stageGear(air.rig)
  this.enabled=capabilities(air)
  this.goal={}
  this.position={}
  this.moves={}
  this.phase=0
  this.rate=kind==='rotor'?4.15:kind==='jet'?2.9:7.8
  this.maxStep=kind==='jet'?.072:kind==='rotor'?.143:.218
  this.detents={takeoff:.3,approach:.55,landing:1,...air.rig?.meta.detents}
  for(const part of parts)this.goal[part]=this.position[part]=this.enabled[part]?clamp(requested[part]||0,0,1):0
 }
 get moving(){return !!(this.moves.gear||this.moves.flaps||this.moves.spin||this.position.spin)}
 set(part,value,scrub=false){
  if(!this.enabled[part])return
  const from=this.position[part],to=this.goal[part]=clamp(value,0,1)
  if(scrub||from===to){
   this.position[part]=to;delete this.moves[part];return
  }
  const time=part==='gear'?5.8:part==='flaps'?4.3:from>to?4:2.6
  this.moves[part]={from,to,elapsed:0,duration:Math.max(.18,time*Math.abs(to-from))}
 }
 step(dt){
  for(const part of parts){
   const move=this.moves[part]
   if(!move)continue
   const t=Math.min(1,(move.elapsed+=dt)/move.duration)
   const v=part==='gear'?t:ease(t)
   this.position[part]=move.from+(move.to-move.from)*v
   if(t===1){this.position[part]=move.to;delete this.moves[part]}
  }
  // Inspection speed is intentionally below operating RPM. Limit the
  // per-frame step as well, so short frame stalls cannot reverse the fan.
  this.phase=(this.phase+Math.min(this.maxStep,this.position.spin*this.rate*dt))%(Math.PI*2)
  return {...this.position,phase:this.phase}
 }
}
