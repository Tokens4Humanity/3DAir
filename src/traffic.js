import {Track,aircraftAltitude,greatCircle,predictionWindow} from './motion.js'
import {displayCall,identity} from './catalog.js'

// One regional request follows the selected aircraft and its neighbours.
// If it has left the region during an interruption, reacquire it by Mode S.
export function followURL(active,nearby,now=Date.now()){
 const {track}=active
 if(!nearby||active.missing||now-track.current.at>35000)return '/api/find?by=hex&q='+encodeURIComponent(track.current.id)
 const f=track.sample(now)
 return '/api/traffic?'+new URLSearchParams({lat:f.lat.toFixed(2),lon:f.lon.toFixed(2),r:24})
}
// One request at a time. Spend most of the regional allowance on short
// final or changing headings, and leave capacity for searches and the map.
export function followInterval(active,refresh=20000,now=Date.now()){
 const {track,remaining,agl,misses=0,failures=0}=active
 const f=track.current
 const height=Number.isFinite(agl)?agl:aircraftAltitude(f)
 const window=predictionWindow(f,track.ground)
 const rate=Math.abs(track.course?.rate??f.turn)
 const turning=rate>.35||Math.abs(f.roll)>8
 const terminal=height<1500||f.runway||height<3300&&f.gs<275
 const fast=active.dailyLimit>=6000
 let interval=fast?4000:Math.min(refresh,12000)
 if(terminal||turning)interval=fast?2000:5000
 if(height<310||window<=8||rate>1.4)interval=fast?2000:3000
 if(f.onGround)interval=f.gs>3?(fast?2000:3000):15000
 if(active.missing||now-f.at>35000)interval=misses<2?3000:misses<4?7000:Math.min(30000,refresh)
 if(failures)interval=Math.min(30000,4000*2**Math.min(3,failures-1))
 // A regional test hit a short-window 429 even with 443 daily requests
 // left. Space anonymous requests and still honor any actual Retry-After.
 if(active.dailyLimit<=500)interval=Math.max(interval,5000)
 if(remaining<=60)interval=Math.max(interval,10000)
 if(remaining<=25)interval=Math.max(interval,20000)
 if(remaining<=8)interval=Math.max(interval,45000)
 return interval
}

export function acceptFollow(active,{flights,ground,remaining,dailyLimit},now=Date.now()){
 const {track}=active,prev=track.current
 if(Number.isFinite(remaining))active.remaining=remaining
 if(Number.isFinite(dailyLimit))active.dailyLimit=dailyLimit
 active.failures=0
 active.feedError=''
 const f=flights.find(p=>p.id===prev.id)||(ground?.onGround&&ground.id===prev.id?ground:null)
 const miss=reason=>{
  active.missing=true
  active.misses=(active.misses||0)+1
  active.feedError=reason
  return false
 }
 if(!f)return miss('Awaiting signal')
 if(f.reg&&prev.reg&&f.reg!==prev.reg)return miss('Registration mismatch')
 if(!Number.isFinite(f.at+f.lat+f.lon)||f.at>now+10000)return miss('Invalid report')
 // A newer timestamp can still be well outside the live window. Do not
 // restart a short-final interpolation toward an expired surface fix.
 if(now-f.at>35000)return miss('Awaiting update')
 if(!track.isNewPosition(f)){
  if(active.missing||now-prev.at>12000)return miss('Awaiting update')
  return false
 }
 // Reject an isolated impossible change of position. Allow room for
 // timing jitter and fast aircraft. The envelope grows with a real gap.
 const seconds=(f.at-prev.at)*.001
 const limit=650+seconds*Math.max(205,Math.min(650,Math.max(f.gs,prev.gs)*.75))
 if(greatCircle(prev,f).km*1000>limit)return miss('Position outlier')
 if(f.onGround&&active.agl>500+seconds*45)return miss('Unconfirmed surface fix')
 if(!f.reg||!f.type||!f.call){
  track.update({...f,reg:f.reg||prev.reg,type:f.type||prev.type,call:f.call||prev.call},now)
 }else track.update(f,now)
 active.missing=false
 active.misses=0
 return true
}
export class NearbyTracks{
 constructor(library){this.library=library;this.tracks=new Map()}
 reports(flights,own,now=Date.now()){
  const fresh=new Map()
  for(const f of flights){
   if(f.id===own.id||now-f.at>35000||greatCircle(f,own).km>46)continue
   const old=this.tracks.get(f.id)
   const keep=old&&old.type===f.type&&old.call===f.call&&old.reg===f.reg
   const entry=keep?old:{type:f.type,call:f.call,reg:f.reg,track:new Track(f),id:identity(f,this.library)}
   if(keep)entry.track.update(f,now)
   fresh.set(f.id,entry)
  }
  this.tracks=fresh
 }
 sample(own,now=Date.now()){
  if(now-own.at>35000)return []
  const result=[]
  for(const [key,entry] of this.tracks){
   if(now-entry.track.current.at>35000)continue
   const f=entry.track.sample(now)
   const distance=greatCircle(f,own).km
   if(distance>24)continue
   const height=aircraftAltitude(f)
   const range=Math.hypot(distance,(height-aircraftAltitude(own))*.001)
   if(range<.065||range>24)continue
   result.push({key:'plane-'+key,kind:'traffic',name:displayCall(f),height,lat:f.lat,lon:f.lon,range,
    half:Math.max(33,displayCall(f).length*4.8+6),score:5.5-range*.08,id:entry.id,f,entry})
  }
  return result
 }
}
