// Degrees clockwise from true north. Keep directions circular at 0/360.
export const clamp=(n,min,max)=>Math.min(max,Math.max(min,n))
export const diff=(a,b)=>((b-a+540)%360+360)%360-180
export const direction=n=>((n%360)+360)%360
export const ease=t=>t*t*(3-2*t)
const rad=Math.PI/180
const speed=f=>f.gs*.514444
const rateLimit=f=>f.onGround?15:clamp(355/Math.max(1,speed(f)),1.6,12)

export function initialDrift(f){
 const d=diff(f.track,f.heading)
 return f.noHeading||!Number.isFinite(d)||!f.noCourse&&f.gs>=40&&Math.abs(d)>30?0:d
}

// The velocity vector and nose can have different update times. Treat a
// credible true heading as a wind correction to the ground track. A held
// heading must not lock the camera while the ground track keeps changing.
function drift(f,prior,track,seconds,held){
 if(f.onGround)return 0
 const offset=diff(track,f.heading)
 if(f.noHeading||held||!Number.isFinite(offset)||Math.abs(offset)>30){
  return prior*Math.exp(-seconds/12)
 }
 return prior+clamp(diff(prior,offset),-seconds,seconds)*(1-Math.exp(-seconds/5))
}

// Use the chord between reports to check the reported course. It represents
// the middle of a smooth turn, not the heading at the end of the turn.
export function estimateCourse(f,last,previous,step){
 const dt=(f.at-last.at)/1000
 const start=previous?.track??last.track
 const limit=rateLimit(f)
 const metres=step.km*1000
 const measured=metres>15&&dt>=.65&&dt<=30&&metres/dt<450
 const stopped=f.gs<4&&metres<10
 let track=stopped?start:f.track
 let delta=diff(start,track)
 if(!stopped&&dt<=30){
  const chordError=Math.abs(diff(start+delta*.5,step.bearing))
  const travel=Math.abs(diff(start,step.bearing))
  const allowed=limit*dt*1.5+3
  const suspect=Math.abs(delta)>allowed||
    measured&&travel<Math.abs(delta)&&chordError>Math.max(8,Math.abs(delta)*.4+3,900/metres)
  if(suspect||f.noCourse||f.noTrack){
   // A bad coordinate can give a much less plausible direction than
   // the receiver's velocity. Never amplify it into a second huge turn.
   track=measured&&(travel<=allowed||last.motionUnknown)?step.bearing:start
   delta=diff(start,track)
  }
 }
 const prior=previous?.drift??initialDrift(last)
 // A frozen sensor is still frozen when the manoeuvre ends. Require a
 // fresh heading before steering the nose back toward that source.
 const held=!f.noHeading&&!last.noHeading&&Math.abs(diff(last.heading,f.heading))<.01&&
  (previous?.held||Math.abs(diff(last.track,f.track))>.12)
 const crab=drift(f,prior,track,dt,held)
 // Most local reports omit roll and track rate. Infer a coordinated bank
 // from the change in course. Suppress sub-degree jitter on straight legs.
 const reliable=dt>=.6&&dt<=16&&measured&&!f.motionUnknown&&!f.onGround
 const trend=reliable?clamp(delta/dt,-limit,limit)*ease(clamp((Math.abs(delta)-.3)/1.1,0,1)):0
 const sensed=!f.noTurn&&Number.isFinite(f.turn)
 const reported=clamp(f.turn||0,-limit,limit)
 let rate=sensed?reported:trend
 if(sensed&&reliable&&Math.abs(reported-trend)>1.5)rate=.45*reported+.55*trend
 if(!sensed&&previous&&rate*previous.trend<0)rate*=.42
 if(!sensed&&f.id?.startsWith('~'))rate*=.35
 if(f.onGround||f.motionUnknown||f.gs<15)rate=0
 const hasBank=!f.noRoll&&Number.isFinite(f.roll)
 const bank=f.onGround?0:clamp(hasBank?f.roll:Math.atan(speed(f)*rate*rad/9.80665)/rad,-35,35)
 return {track,drift:crab,rate,bank,limit,trend,held}
}

// Turn through a short arc, then smoothly roll out as the measurement ages.
// The integrated time is used for both the course and position forecasts.
export function turnTime(t){
 if(t<=3)return t
 if(t>=7)return 5
 return t-(t-3)**2/8
}
const tick=.1
// A bounded angular velocity and acceleration preserve continuity across
// packets. Integrate on a fixed clock, independent of the display frame
// rate. Never advance on a new sample just because a panel also read it.
export class FlightAttitude{
 constructor(course,from,velocity,age,window){
  this.course=course
  this.initial={track:from.track,drift:diff(from.track,from.heading),bank:from.roll||0,velocity}
  this.age=age
  this.window=window
  this.reset()
 }
 reset(){
  this.index=0
  this.start=this.initial
  this.end=this.step(this.start,tick)
 }
 step(p,t){
  const {rate,bank,drift,track,limit}=this.course
  const age=Math.min(this.window,this.age+t)
  const target=track+rate*turnTime(age)
  const fade=age>=this.window?0:clamp((7-age)/4,0,1)
  const error=diff(p.track,target)
  let desired=clamp(rate*fade+error*.54,-limit,limit)
  if(rate*desired<0&&Math.abs(error)<4&&fade>.1)desired=0
  const change=clamp((desired-p.velocity)*.23,-limit*.052,limit*.052)
  const velocity=p.velocity+change
  return {
   track:direction(p.track+(p.velocity+velocity)*tick*.5),
   velocity,
   drift:p.drift+clamp((drift-p.drift)*.045,-.06,.06),
   bank:p.bank+clamp((bank*fade-p.bank)*.115,-.72,.72)
  }
 }
 at(seconds){
  const time=clamp(seconds,0,35)
  const i=Math.floor(time/tick)
  if(i<this.index)this.reset()
  while(this.index<i){
   this.index++
   this.start=this.end
   this.end=this.step(this.start,(this.index+1)*tick)
  }
  const a=this.start,b=this.end,t=time/tick-i
  const track=direction(a.track+diff(a.track,b.track)*t)
  return {track,heading:direction(track+a.drift+(b.drift-a.drift)*t),roll:a.bank+(b.bank-a.bank)*t,
   velocity:a.velocity+(b.velocity-a.velocity)*t}
 }
}
