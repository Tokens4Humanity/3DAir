// Replay-only. Generate a sparse feed with controlled arrival times.
// The reference is the interpolated recording, so this measures continuity
// and error against that curve, not absolute real-world accuracy.
import {readFileSync} from 'node:fs'
import {Track,project,replayAt,interpolate,ease,clamp,greatCircle,diff} from '../src/motion.js'
import {acceptFollow,followInterval} from '../src/traffic.js'
import {localHeights} from '../server/runways.mjs'
import assert from 'node:assert/strict'

const recordings=['ual441','baw6rb','rpa5753','dal2702','dal1226','ual1558','dal988','dal1420']
// The previous renderer blended a frozen position into a moving target.
// Preserve it here as a comparison only. The app always uses Track.
class Previous {
 constructor(first){this.current=first}
 update(f,now){this.previous=this.sample(now);this.current=f;this.changed=now}
 sample(now){
  const next=project(this.current,now)
  return this.previous?interpolate(this.previous,next,ease(clamp((now-this.changed)/2500,0,1))):next
 }
}
const percentile=(set,q)=>set.sort((a,b)=>a-b)[Math.floor(q*set.length)]
function run(file,points,version){
 const dailyLimit=version==='Clearance'?6000:version==='anonymous'?500:undefined
 const adaptive=version==='adaptive'||!!dailyLimit
 // Both plan simulations get the same sparse sensor fields seen live.
 const reading=f=>dailyLimit?{...f,heading:f.track,roll:0,turn:0,noHeading:true,noTurn:true,noRoll:true}:f
 const track=version==='original'?new Previous(points[0]):new Track(reading(points[0]))
 const active={track,dailyLimit},first=points[0].at
 const errors=[]
 let calls=0,stops=0,reversals=0,previous=track.current,peakYaw=0,peakRoll=0
 const interval=t=>adaptive?followInterval(active,dailyLimit===6000?8000:20000,t):20000
 let next=first+interval(first)
 for(let t=first+100;t<points.at(-1).at;t+=100){
  const reference=replayAt(points,t-first)
  if(t>=next){
   const f=reading({...replayAt(points,t-first-600),runway:undefined})
   Object.assign(f,localHeights(f))
   if(adaptive)assert.ok(acceptFollow(active,{flights:[f]},t),file+' at '+(t-first))
   else track.update(f,t)
   next=t+interval(t)
   calls++
  }
  const pos=track.sample(t)
  const step=greatCircle(previous,pos),speed=step.km*10000
  if(reference.gs>80&&speed<.1*reference.gs*.514444)stops++
  if(speed>.5&&Math.abs(diff(step.bearing,reference.track))>90)reversals++
  peakYaw=Math.max(peakYaw,Math.abs(diff(previous.heading,pos.heading))*10)
  peakRoll=Math.max(peakRoll,Math.abs(previous.roll-pos.roll)*10)
  errors.push(greatCircle(pos,reference).km*1000)
  previous=pos
 }
 return {file,version,calls,slowSeconds:stops/10,reverseSeconds:reversals/10,
  peakYaw:+peakYaw.toFixed(2),peakRoll:+peakRoll.toFixed(2),
  medianMetres:Math.round(percentile(errors,.5)),p95Metres:Math.round(percentile(errors,.95))}
}
const summary=recordings.flatMap(file=>{
 const {points}=JSON.parse(readFileSync('public/data/'+file+'.json'))
 return ['original','fixed 20s','adaptive','anonymous','Clearance'].map(version=>run(file,points,version))
})
console.table(summary)
for(const row of summary.filter(r=>r.version==='anonymous'||r.version==='Clearance')){
 assert.equal(row.reverseSeconds,0,row.file)
 assert.ok(row.peakYaw<6,row.file+' excessive yaw')
 assert.ok(row.peakRoll<8,row.file+' excessive bank change')
 if(row.version==='Clearance'){
  assert.ok(row.slowSeconds<.6,row.file)
  assert.ok(row.p95Metres<50,row.file)
 }
}
for(const row of summary.filter(r=>r.version==='adaptive')){
 assert.equal(row.reverseSeconds,0,row.file)
 assert.ok(row.slowSeconds<.6,row.file)
 assert.ok(row.p95Metres<50,row.file)
}
