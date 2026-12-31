import {aircraftAltitude,clamp,diff,displayedAltitude,greatCircle} from './motion.js'
const rad=Math.PI/180
// Sample a short strip centred on the terrain track, in ellipsoid metres.
// Projection onto the strip is used only for clearance, never to move the track.
export function interpolateElevation(strip,f){
 if(!strip)return
 const {points,origin,dx,dy,length}=strip
 const x=diff(origin.lon,f.lon)*111195*Math.cos(origin.lat*rad)
 const y=(f.lat-origin.lat)*111195
 const along=(x*dx+y*dy)/length
 const lateral=Math.abs(x*dy-y*dx)
 if(along<-.25||along>1.3||lateral>440)return
 const segment=clamp(along,0,1)*(points.length-1)
 const i=Math.min(Math.floor(segment),points.length-2)
 const a=points[i],b=points[i+1]
 if(Number.isFinite(a)&&Number.isFinite(b))return a+(b-a)*(segment-i)
}
export class TerrainProbe{
 constructor(C,provider){this.C=C;this.provider=provider;this.clear()}
 clear(){this.contact=null;this.surface=null;this.attempt=null;this.next=0;this.generation=(this.generation||0)+1;this.busy=false}
 // Query only meshes Cesium has drawn, with no request for finer tiles.
 // Limit CPU picks to rollout. Retry during initial refinement, then
 // wait for motion instead of sampling on every frame.
 contactHeight(f,terrain,tiles,scene,now){
  if(!tiles?.getHeight||!Number.isFinite(terrain)||!(f.onGround||slowRoll(f))||
    !f.onGround&&Math.abs(aircraftAltitude(f)-terrain)>14){
   this.contact=null
   return terrain
  }
  let sample=this.contact
  const distance=sample?greatCircle(sample,f).km*1000:Infinity
  if(distance>140)sample=null
  if(!sample||now>=sample.next&&(distance>42||sample.retry)){
   let h
   try{h=tiles.getHeight(this.C.Cartographic.fromDegrees(f.lon,f.lat),scene)}catch{}
   // Ignore buildings, parked aircraft and very coarse parent geometry.
   const valid=Number.isFinite(h)&&Math.abs(h-terrain)<=3
   const attempts=distance>42?1:sample.attempts+1
   this.contact=sample={lat:f.lat,lon:f.lon,height:valid?h:sample?.height,attempts,
    retry:attempts===1||!valid&&attempts<4,next:now+2100}
  }
  return Number.isFinite(sample.height)&&Math.abs(sample.height-terrain)<=3?sample.height:terrain
 }
 request(f,regionalHeight=0){
  if(aircraftAltitude(f)>Math.max(4200,regionalHeight+2700))return
  const now=performance.now()
  if(now<this.next||this.busy)return
  const dist=this.attempt?greatCircle(this.attempt,f).km*1000:Infinity
  if(dist<50&&this.surface)return
  if(this.surface&&dist<Math.min(this.surface.length*.48,1100)&&Math.abs(diff(this.attempt.track,f.track))<16)return
  this.attempt={...f}
  this.fetchStrip({...f})
 }
 async fetchStrip(f){
  const C=this.C,seq=this.generation
  this.busy=true;this.next=performance.now()+2400
  try{
   const provider=await this.provider()
   if(seq!==this.generation)return
   const dx=Math.sin(f.track*rad),dy=Math.cos(f.track*rad)
   const length=clamp(f.gs*.514444*14,680,3600)
   const pos=Array.from({length:9},(_,i)=>C.Cartographic.fromDegrees(
    f.lon+i/8*length*dx/(111195*Math.max(.01,Math.cos(f.lat*rad))),
    clamp(f.lat+i/8*length*dy/111195,-89.999,89.999)))
   const locations=await C.sampleTerrainMostDetailed(provider,pos)
   const points=locations.map(p=>p.height)
   if(seq===this.generation&&points.some(Number.isFinite))this.surface={origin:f,points,length,dx,dy}
  }catch{if(seq===this.generation)this.next=performance.now()+25000}
  finally{if(seq===this.generation)this.busy=false}
 }
}
function slowRoll(f){
 return f.runway?.along>=0&&f.runway.remaining>=0&&!f.noSpeed&&f.gs<=60&&Math.abs(f.rate??0)<=120
}
// Prevent an extrapolated descent or an altitude datum error from putting
// the viewpoint inside a mountain. Keep the unadjusted altitude on the card.
export function sceneHeight(f,ground,airframeReference=6){
 const reported=aircraftAltitude(f)
 if(f.onGround)return {reported:undefined,alt:(Number.isFinite(ground)?ground:reported)+airframeReference,agl:0,limited:false}
 const agl=Number.isFinite(ground)?reported-ground:undefined
 // A slow, level report on the strip can be at wheel height relative to
 // its surveyed elevation while the displayed terrain is slightly lower.
 // Resolve only that small visual gap. Keep the report, track and AGL intact.
 const contact=slowRoll(f)&&(displayedAltitude(f)-f.runway.elevation)*.3048<=airframeReference&&
  agl>airframeReference&&agl-airframeReference<=3
 const alt=contact?ground+airframeReference:Number.isFinite(agl)?Math.max(reported,ground+airframeReference):reported
 return {reported,alt,agl,limited:Math.abs(alt-reported)>.1}
}
