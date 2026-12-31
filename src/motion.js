import {clamp,diff,direction,ease,initialDrift,estimateCourse,FlightAttitude,turnTime} from './course.js'
export {clamp,diff,direction,ease}
const radians=Math.PI/180
const earth=6371008.8
export const wrap=a=>diff(0,a)
export const aircraftAltitude=f=>f.onGround&&Number.isFinite(f.surfaceHeight)?f.surfaceHeight:
 f.geo!=null?f.geo*.3048:f.baro*.3048+(f.undulation??0)
export const displayedAltitude=f=>f.geo!=null?f.geo-(f.undulation??0)/.3048:f.baro
export function greatCircle(a,b){
 const p=a.lat*radians,q=b.lat*radians,d=diff(a.lon,b.lon)*radians
 const h=Math.sin((q-p)/2)**2+Math.cos(p)*Math.cos(q)*Math.sin(d/2)**2
 return {km:2*earth*Math.asin(Math.sqrt(clamp(h,0,1)))/1000,
  bearing:direction(Math.atan2(Math.sin(d)*Math.cos(q),Math.cos(p)*Math.sin(q)-Math.sin(p)*Math.cos(q)*Math.cos(d))/radians)}
}
export function plausibleRoute(f,r){
 if(!r?.from||!r?.to||r.call!==f.call)return false
 const out=greatCircle(r.from,f),remaining=greatCircle(f,r.to),route=greatCircle(r.from,r.to)
 // Reject a previous flight's departure if the current track is on final
 // to that airport. Require actual descent evidence before inferring this.
 if(f.runway&&f.rate< -150&&out.km<8&&remaining.km>40)return false
 if(f.runway&&f.runway.along>=0&&out.km<5&&f.rate<=0&&f.gs<130)return false
 if(!Number.isFinite(out.km+remaining.km+route.km)||route.km<35)return false
 // A historic assignment can have the right callsign and the wrong airports.
 if(out.km+remaining.km-route.km>Math.min(200,24+.08*route.km))return false
 if(Math.min(out.km,remaining.km)>75&&Math.abs(diff(f.track,remaining.bearing))>53)return false
 return true
}
export function predictionWindow(f,ground){
 if(f.onGround||f.motionUnknown)return 0
 const strip=f.runway
 const agl=strip?(displayedAltitude(f)-strip.elevation)*.3048:
  Number.isFinite(ground)?aircraftAltitude(f)-ground:undefined
 if(!Number.isFinite(agl))return 35
 // Close to touchdown the most recent report carries little information
 // about braking. Do not invent a rollout or fly past the end of a runway.
 if(agl<=14&&f.rate<=120&&f.gs<195&&(strip==null||strip.along>=0))return 0
 let seconds=clamp((agl-10)/6,3,35)
 if(f.rate< -100)seconds=Math.min(seconds,Math.max(0,agl-6)/(-f.rate*.00508))
 if(strip&&f.gs>0&&f.rate<=120)seconds=Math.min(seconds,strip.remaining/(f.gs*.514444))
 return seconds
}
export function project(f,time,ground,course){
 const dt=clamp((time-f.at)/1000,0,predictionWindow(f,ground))
 if(dt===0)return {...f}
 // With multiple fixes the observed turn fades out. A first fix only
 // has its instantaneous measurement and the original six-second limit.
 const arcTime=course?turnTime(dt):Math.min(dt,6)
 const turn=(course?course.rate:clamp(f.turn||0,-3,3))*arcTime,theta=turn*radians*.5
 const arc=Math.abs(theta)<1e-8?arcTime:arcTime*Math.sin(theta)/theta
 const x=arc*Math.cos(theta)+(dt-arcTime)*Math.cos(2*theta)
 const y=arc*Math.sin(theta)+(dt-arcTime)*Math.sin(2*theta)
 const bearing=(course?.track??f.track)*radians+Math.atan2(y,x)
 const d=f.gs*.5144444444*Math.hypot(x,y)/earth
 const p=f.lat*radians
 const lat=Math.asin(clamp(Math.sin(p)*Math.cos(d)+Math.cos(p)*Math.sin(d)*Math.cos(bearing),-1,1))
 const lon=wrap(f.lon+Math.atan2(Math.sin(bearing)*Math.sin(d)*Math.cos(p),Math.cos(d)-Math.sin(p)*Math.sin(lat))/radians)
 const alt=dt*f.rate/60
 return {...f,lat:lat/radians,lon,track:direction(f.track+turn),heading:direction(f.heading+turn),geo:f.geo==null?null:f.geo+alt,baro:f.baro==null?null:f.baro+alt}
}
export function interpolate(a,b,t){
 const x={...b}
 for (const k of ['lat','gs','rate','geo','baro','roll','undulation'])if(a[k]!=null&&b[k]!=null)x[k]=a[k]+(b[k]-a[k])*t
 for(const k of ['lon','heading','track'])x[k]=a[k]+diff(a[k],b[k])*t
 x.lon=wrap(x.lon);x.heading=direction(x.heading);x.track=direction(x.track)
 return x
}
// A receiver can omit an individual velocity field. A missing track is not
// a turn due north, and a missing speed is not an instantaneous stop.
function completeMotion(f,previous){
 if(!f.noTrack&&!f.noSpeed&&!f.noRate&&!f.onGround)return f
 const dt=(f.at-previous.at)/1000
 const step=greatCircle(previous,f)
 const measured=dt>=.75&&dt<=35&&step.km>.015&&step.km/dt<.45
 const track=f.noTrack?(measured?step.bearing:previous.track):f.track
 const gs=f.noSpeed?(measured?step.km*1000/(dt*.514444):previous.gs):f.gs
 const rate=f.onGround?0:f.noRate&&dt<=15&&!previous.onGround?previous.rate:f.rate
 const heading=f.noHeading&&f.noTrack?(measured?track:previous.heading):f.heading
 const motionUnknown=(f.noTrack||f.noSpeed)&&!measured&&(previous.motionUnknown||dt>35)
 const result={...f,gs,track,heading,rate,motionUnknown:!!motionUnknown}
 if(f.onGround){
  const runway=previous.runway
  result.surfaceHeight=Number.isFinite(previous.surfaceHeight)?previous.surfaceHeight:
   runway?runway.elevation*.3048+(f.undulation??0):aircraftAltitude(previous)
 }
 return result
}
// Blend into one-report interpolation over the threshold. This avoids
// predicting braking past the last fix or abruptly freezing when the
// prediction window reaches zero. Only apply it on short follow intervals.
function arrivalBlend(f,elapsed){
 if(f.onGround)return 1
 if(!f.runway||elapsed>6500||f.gs>=195||f.rate>120)return 0
 const agl=(displayedAltitude(f)-f.runway.elevation)*.3048
 return 1-ease(clamp((agl-14)/26,0,1))
}
export class Track {
 constructor(f){this.current=f;this.history=[f]}
 isNewPosition(f){
  const prev=this.current
  if(!Number.isFinite(f.at)||f.at<=prev.at||f.id!==prev.id)return false
  // Subtracting a rounded seen_pos age can shift the timestamp of a
  // repeated fix slightly. Keep its prediction and age intact. An actual
  // change of coordinates or surface state is accepted immediately.
  if(f.lat!==prev.lat||f.lon!==prev.lon||!!f.onGround!==!!prev.onGround)return true
  // A repeated coordinate can also arrive under a new server timestamp.
  // Don't pull a moving aircraft back to a fix it has just flown past.
  // A held runway position, stationary aircraft or new circuit may be real.
  if(prev.gs>=40&&f.gs>=40&&f.at-prev.at<35000&&predictionWindow(prev,this.ground)>0)return false
  return f.at-prev.at>=200
 }
 update(f,now=Date.now()){
  if(!this.isNewPosition(f))return false
  const p=this.sample(now)
  const elapsed=f.at-this.current.at
  const velocity=this.held(now)?0:this.attitude?.at((now-this.changed)/1000).velocity??(now-this.current.at<6000?clamp(this.current.turn||0,-3,3):0)
  f=completeMotion(f,this.current)
  const course=this.course=estimateCourse(f,this.current,this.course,greatCircle(this.current,f))
  if(elapsed>150000)this.history=[]
  this.history.push(f);if(this.history.length>180)this.history.shift()
  this.from=p;this.changed=now;this.current=f;this.ground=undefined
  // Blend the residual at receipt, not a frozen point into a moving point.
  // With two consistent fixes the derivative now stays at flight speed.
  this.buffer=arrivalBlend(f,elapsed)
  this.attitude=new FlightAttitude(course,p,velocity,Math.max(0,(now-f.at)/1000),predictionWindow(f))
  const anchor=this.anchor=this.baseline(now)
  const error=greatCircle(anchor,p)
  const ahead=error.km*1000*Math.cos(diff(anchor.track,error.bearing)*radians)
  const side=Math.abs(error.km*1000*Math.sin(diff(anchor.track,error.bearing)*radians))
  const recover=clamp(Math.max(1700*ahead,5300*side)/Math.max(1,f.gs*.514444),2500,8500)
  this.duration=recover+(clamp(elapsed,500,5000)-recover)*this.buffer
  // Once projection stops, a remaining forward offset would pull the
  // aircraft backwards over the threshold. Finish it while still moving.
  const available=predictionWindow(f)*1000-(now-f.at)
  if(ahead>0&&this.buffer&&available>0)this.duration=Math.min(this.duration,available)
  return true
 }
 baseline(now){
  const f=this.current
  const time=this.buffer?f.at+clamp(now-f.at,0,predictionWindow(f,this.ground)*1000)*(1-this.buffer):now
  return project(f,time,this.ground,this.course)
 }
 holdAt(){
  const f=this.current
  const stop=f.at+Math.max(3000,predictionWindow(f,this.ground)*1000)
  // Allow the in-progress arrival interpolation to finish, then hold
  // position and attitude together, including on short final and taxi.
  return Math.min(f.at+35000,this.from?Math.max(stop,this.changed+this.duration):stop)
 }
 held(now=Date.now()){
  return now>=this.holdAt()
 }
 sample(now=Date.now()){
  const x=this.baseline(now)
  if(!this.from){
   const drift=initialDrift(this.current)
   if(!drift)x.heading=x.track
   return x
  }
  const elapsed=Math.max(0,Math.min(now,this.holdAt())-this.changed)
  const t=clamp(elapsed/this.duration,0,1)
  if(t<1){
   const a=this.anchor,p=this.from,weight=1-ease(t)*(1-this.buffer)-this.buffer*t
   for(const k of ['lat','gs','rate','geo','baro','undulation']){
    if(p[k]!=null&&a[k]!=null)x[k]+=(p[k]-a[k])*weight
   }
   x.lon=wrap(x.lon+diff(a.lon,p.lon)*weight)
  }
  // At walking height, a coherent final report is already buffered.
  // Interpolate its attitude with its position and keep the exact endpoint.
  if(this.buffer===1&&!x.onGround&&Math.abs(diff(this.from.track,x.track))<2&&
     Math.abs(diff(this.from.heading,x.heading))<2&&Math.abs(this.from.roll-x.roll)<4){
   if(t<1){
    for(const k of ['track','heading'])x[k]=direction(this.from[k]+diff(this.from[k],x[k])*t)
    x.roll=this.from.roll+(x.roll-this.from.roll)*t
   }
   return x
  }
  const pose=this.attitude.at(elapsed/1000)
  x.track=pose.track;x.heading=pose.heading;x.roll=this.current.onGround?0:pose.roll
  return x
 }
}
export function replayAt(points,ms){
 const time=points[0].at+ms
 const b=points.findIndex(p=>p.at>=time)
 if(b<0)return points.at(-1)
 if(!b)return points[0]
 const p=points[b-1],q=points[b]
 return {...interpolate(p,q,(time-p.at)/(q.at-p.at)),at:time}
}
