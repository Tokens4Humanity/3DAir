import {aircraftAltitude,clamp,diff,displayedAltitude,greatCircle} from './motion.js'
import {terrainCeiling} from './earth/geodesy.js'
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
// A surveyed runway is in mean sea level feet. Use it only when the
// existing speed, alignment and proximity checks placed us on the strip.
export function groundLevel(f,surface){
 const r=f.runway
 if(r?.along>=0&&r.remaining>=0&&Number.isFinite(r.elevation)&&Number.isFinite(f.undulation))
  return r.elevation*.3048+f.undulation
 return surface
}
export class TerrainProbe{
 constructor(service){this.service=service;this.clear()}
 clear(){
  this.suspend()
  this.contact=null
  this.surface=null
 }
 // A tab or graphics pause invalidates work in flight. Completed samples
 // remain valid at the same position. Losing them would move the first
 // restored camera and its shadow projection by the local geoid offset.
 suspend(){
  this.controller?.abort()
  this.controller=null
  this.generation=(this.generation||0)+1
  this.next=0
  this.busy=false
 }
 // Query only the already visible open terrain during rollout. Never
 // extract elevations from photographic tiles or request finer tiles.
 // Limit CPU picks to rollout. Retry during initial refinement, then
 // wait for motion instead of sampling on every frame.
 contactHeight(f,terrain,tiles,now){
  if(!tiles?.sample||!Number.isFinite(terrain)||!(f.onGround||slowRoll(f))||
    !f.onGround&&Math.abs(aircraftAltitude(f)-terrain)>14){
   this.contact=null
   return terrain
  }
  let sample=this.contact
  const distance=sample?greatCircle(sample,f).km*1000:Infinity
  if(distance>140)sample=null
  if(!sample||now>=sample.next&&(distance>42||sample.retry)){
   const h=tiles.sample(f)
   // Ignore buildings, parked aircraft and very coarse parent geometry.
   const valid=Number.isFinite(h)&&Math.abs(h-terrain)<=3
   const attempts=distance>42?1:sample.attempts+1
   this.contact=sample={lat:f.lat,lon:f.lon,height:valid?h:sample?.height,attempts,
    retry:attempts===1||!valid&&attempts<4,next:now+2100}
  }
  return Number.isFinite(sample.height)&&Math.abs(sample.height-terrain)<=3?sample.height:terrain
 }
 request(f,regionalHeight=0){
  // A high ellipsoid fix can still be close to a mountain or runway.
  // Weather stations in a distant valley cannot bound the local relief.
  if(aircraftAltitude(f)>Math.max(terrainCeiling,regionalHeight+2700))return
  const now=performance.now()
  if(now<this.next||this.busy)return
  if(Number.isFinite(interpolateElevation(this.surface,f))){
   const {origin,length}=this.surface
   const dist=greatCircle(origin,f).km*1000
   if(dist<50||dist<Math.min(length*.48,1100)&&Math.abs(diff(origin.track,f.track))<16)return
  }
  this.fetchStrip({...f})
 }
 async fetchStrip(f){
  const seq=this.generation
  this.controller=new AbortController()
  this.busy=true;this.next=performance.now()+2400
  try{
   const dx=Math.sin(f.track*rad),dy=Math.cos(f.track*rad)
   const length=clamp(f.gs*.514444*14,680,3600)
   const pos=Array.from({length:9},(_,i)=>({
    lon:diff(0,f.lon+i/8*length*dx/(111195*Math.max(.01,Math.cos(f.lat*rad)))),
    lat:clamp(f.lat+i/8*length*dy/111195,-89.999,89.999)
   }))
   const points=await this.service.sample(pos,this.controller.signal)
   if(seq===this.generation&&points.some(Number.isFinite))this.surface={origin:f,points,length,dx,dy}
  }catch{if(seq===this.generation)this.next=performance.now()+25000}
  finally{if(seq===this.generation){this.busy=false;this.controller=null}}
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
