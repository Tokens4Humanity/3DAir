import {clamp,ease} from './motion.js'

export const MiB=1024*1024
// These are live tile memory targets, never allocations. Keep the
// existing total limit on touch, low-memory and unknown devices. deviceMemory is
// an approximate system RAM hint. It doesn't tell us the amount of VRAM.
export function sceneryBudget(memory,cores,fine){
 if(fine&&cores>=6){
  if(memory>=32)return {steady:2304,turn:3072,orbit:4608}
  if(memory>=16)return {steady:1792,turn:2304}
  if(memory>=8)return {steady:1536,turn:1792}
 }
 // Move half of the 384 MiB overflow into active residency so complete
 // groups fit between draws. The overall 1,728 MiB limit is unchanged.
 return {steady:1536,turn:1536,overflow:192}
}

// A narrow touch viewport sees fewer tiles in the flight view and has
// less room to retain them. Start the expanded dial close to the level
// that fits instead of fetching three rounds of detail and evicting them.
export function globeSampling(budget,radiusScale,width,height,pressure){
 const compact=radiusScale>1&&budget.turn<=1792&&Math.min(width,height)<=540
 return compact?Math.max(.5,.65*pressure):pressure
}

const retention=45
// Keep recent turns through a short stop, then let the LRU
// release the extra room gradually. A new turn cancels the cooldown.
function cooled(target,age){
 return target-Math.floor(Math.max(0,age-retention)*2)*32
}
export function tileTarget({steady,turn,orbit=0},turnAge,orbitAge=Infinity,wide=false){
 // The larger disk and a low flight can exceed the old steady target
 // together. Use part of the existing orbit reserve before displacing
 // the original view. Devices without a reserve keep their old limits.
 if(wide&&orbit){
  steady=turn
  turn=(turn+orbit)/2
 }
 return Math.max(steady,cooled(turn,turnAge),cooled(orbit,orbitAge))*MiB
}

// A dense overhead view can need more than the cache's steady target.
// In that case the LRU can discard whole refinement groups between two
// draws and promptly load them again. Detect this from actual churn, not
// a full cache (normal) or a single large change of direction.
export class GlobePressure{
 constructor(){this.reset()}
 reset(){
  this.evicted=new WeakMap()
  this.boost=-Infinity
  this.scale=1
  this.anchor=null
  this.latest=-Infinity
  this.restart(0)
 }
 restart(after){
  this.after=after
  this.start=undefined
  this.count=0
 }
 unload(tile,now){this.evicted.set(tile,now)}
 load(tile,now){
  const lost=this.evicted.get(tile)
  if(lost==null)return
  this.evicted.delete(tile)
  if(now<this.after||now-lost>2400)return
  if(this.start==null||now-this.start>1600){
   this.start=now
   this.count=0
  }
  this.count++
  this.latest=now
 }
 remember(now,position,diameter){
  if(!position)return
  const {x,y,z}=position
  this.anchor={x,y,z,time:now,range:Math.max(1800,diameter*.75)}
 }
 update(now,layer,budget,active,position,diameter){
  // When the aircraft leaves a dense district, try a finer step again.
  // Waiting for both travel and a quiet period avoids a retry loop while
  // parked, paused or circling over the same crowded city.
  const p=this.anchor
  if(active&&p&&position&&this.scale<1&&now-p.time>30000&&now-this.latest>15000&&
     Math.hypot(position.x-p.x,position.y-p.y,position.z-p.z)>p.range){
   this.scale=Math.min(1,this.scale/.86)
   this.remember(now,position,diameter)
  }
  if(!active||(layer.memoryBytes??layer.totalMemoryUsageInBytes)<(layer.budget??layer.cacheBytes)*.96){
   if(this.count)this.restart(now)
   return
  }
  if(this.count<36||now-this.start<360||this.latest-this.start<240||now-this.latest>400)return
  // Use the device's existing reserve first. Only the small dial's error
  // target may then relax. Keep its radius, pixel size and the main camera.
  this.boost=now
  if((layer.budget??layer.cacheBytes)>=budget.turn*MiB){
   this.scale=Math.max(.5,this.scale*.86)
   this.remember(now,position,diameter)
  }
  this.restart(now+1250)
 }
}

// Remember only a few *camera poses*. No tile locations, payloads, extra
// traversal, or offscreen requests. A low approach usually gets a temporary
// foreground bias during a turn. Fade that bias out as we look back into an
// already visited frustum, so the renderer can select the detailed skyline at once.
export class RecentViews{
 constructor(){this.reset()}
 reset(){this.views=[];this.stamp=this.orbit=-Infinity}
 overlap(camera,agl,now,turnAge){
  const pos=camera.positionWC??camera.eye,dir=camera.directionWC??camera.direction,fov=camera.fovy??camera.frustum.fovy
  if(turnAge>=1.55&&now-this.stamp<250)return 0
  let best=0,match=-1,other
  const range=Math.max(360,agl*1.35)
  for(let i=this.views.length-1;i>=0;i--){
   const v=this.views[i]
   if(now-v.time>retention*1000){this.views.splice(i,1);continue}
   const alignment=v.dx*dir.x+v.dy*dir.y+v.dz*dir.z
   const d2=(pos.x-v.x)**2+(pos.y-v.y)**2+(pos.z-v.z)**2
   if(d2>=range*range)continue
   // Entering a third distinct view of the same neighborhood can evict
   // the first one before a circle is complete. Require two previously
   // settled views, with all three directions over 60 degrees apart.
   if(turnAge<1.55&&alignment<.5){
    if(other&&other.dx*v.dx+other.dy*v.dy+other.dz*v.dz<.5)this.orbit=now
    other??=v
   }
   if(alignment<.82)continue
   const aim=clamp((alignment-.82)/.145,0,1)
   const distance=clamp((1-d2/(range*range))/.72,0,1)
   const lens=clamp((Math.min(fov/v.fov,v.fov/fov)-.62)/.26,0,1)
   best=Math.max(best,Math.min(aim,distance,lens))
   if(alignment>.99&&distance>.75&&lens>.9)match=i
  }
  if(turnAge<1.55)return ease(best)
  this.stamp=now
  if(match>=0)this.views.splice(match,1)
  this.views.push({x:pos.x,y:pos.y,z:pos.z,dx:dir.x,dy:dir.y,dz:dir.z,fov,time:now})
  if(this.views.length>12)this.views.shift()
  return 0
 }
}
