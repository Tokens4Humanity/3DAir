import test from 'node:test'
import assert from 'node:assert/strict'
import {GlobePressure,MiB,sceneryBudget,tileTarget,RecentViews,globeSampling} from '../src/scenery-memory.js'
import {updateDetail} from '../src/streaming.js'

test('tiles use bounded desktop headroom then fall back in small steps after a turn',()=>{
 const big=sceneryBudget(32,14,true)
 assert.equal(tileTarget(big,Infinity),2304*MiB)
 assert.equal(tileTarget(big,0),3072*MiB)
 assert.equal(tileTarget(big,45),3072*MiB)
 assert.equal(tileTarget(big,45.55),3040*MiB)
 assert.equal(tileTarget(big,62),2304*MiB)
 assert.equal(tileTarget(sceneryBudget(16,8,true),1),2304*MiB)
 assert.equal(tileTarget(sceneryBudget(8,8,true),1),1792*MiB)
 for(const device of [[4,8,true],[32,14,false],[16,4,true],[undefined,8,true],[32,undefined,true]]){
  const budget=sceneryBudget(...device)
  assert.equal(tileTarget(budget,.03)+budget.overflow*MiB,1728*MiB)
 }
})

test('compact views with small budgets avoid overfilling the cache when the radius doubles',()=>{
 const phone=sceneryBudget(8,8,false),desktop=sceneryBudget(32,14,true)
 assert.equal(globeSampling(phone,2,390,844,1),.65)
 assert.equal(globeSampling(phone,2,844,390,1),.65)
 assert.equal(globeSampling(phone,2,390,844,.5),.5)
 assert.equal(globeSampling(phone,1,390,844,1),1)
 assert.equal(globeSampling(desktop,2,390,844,1),1)
 assert.equal(globeSampling(phone,2,1280,720,.86),.86)
})
test('a wider visible globe shares the desktop reserve without increasing the orbit ceiling',()=>{
 const large=sceneryBudget(32,14,true)
 const active=(age,orbit=Infinity)=>tileTarget(large,age,orbit,true)/MiB
 assert.equal(active(Infinity),3072)
 assert.equal(active(0),3840)
 assert.equal(active(0,0),4608)
 assert.equal(active(45.55),3808)
 assert.equal(active(90,90),3072)
 assert.equal(tileTarget(large,Infinity,Infinity,false)/MiB,2304)
 for(const spec of [[16,12,true],[8,8,true],[32,4,true],[32,14,false],[undefined,6,true]]){
  const tier=sceneryBudget(...spec)
  for(const age of [0,50,Infinity])assert.equal(tileTarget(tier,age,age,true),tileTarget(tier,age,age))
 }
})

const repeat=(monitor,now,lost=550,spread=10)=>{
 for(let i=0;i<42;i++){
  const tile={},at=now-(41-i)*spread
  monitor.unload(tile,at-lost)
  monitor.load(tile,at)
 }
}
test('a busy dial uses existing desktop headroom before adapting, and resets on the next flight',()=>{
 const monitor=new GlobePressure(),budget=sceneryBudget(32,14,true)
 const layer={cacheBytes:budget.steady*MiB,totalMemoryUsageInBytes:budget.steady*MiB}
 repeat(monitor,1800)
 monitor.update(1800,layer,budget,true)
 assert.equal(monitor.boost,1800)
 assert.equal(monitor.scale,1)
 layer.totalMemoryUsageInBytes=layer.cacheBytes=budget.turn*MiB
 repeat(monitor,2500)
 monitor.update(2500,layer,budget,true)
 assert.equal(monitor.scale,1)
 repeat(monitor,4250)
 monitor.update(4250,layer,budget,true)
 assert.equal(monitor.scale,.86)
 for(let i=1;i<=12;i++){
  const time=4250+i*2100
  repeat(monitor,time)
  monitor.update(time,layer,budget,true)
 }
 assert.equal(monitor.scale,.5)
 monitor.reset()
 assert.equal(monitor.scale,1)
 assert.equal(monitor.boost,-Infinity)
})
test('the globe can recover finer levels after leaving the crowded area without cycling while paused',()=>{
 const monitor=new GlobePressure(),budget=sceneryBudget(4,4,false)
 const layer={cacheBytes:1536*MiB,totalMemoryUsageInBytes:1536*MiB}
 const step=(ms,x,active=true)=>monitor.update(ms,layer,budget,active,{x,y:0,z:0},4000)
 repeat(monitor,2000)
 step(2000,0)
 assert.equal(monitor.scale,.86)
 step(28000,4000)
 step(34000,0)
 step(37000,2800)
 step(40000,4000,false)
 assert.equal(monitor.scale,.86)
 step(41000,4000)
 assert.equal(monitor.scale,1)
})
test('a full cache, normal turnover, a single burst or an inactive dial never reduce detail',()=>{
 const budget=sceneryBudget(4,4,false)
 const layer={cacheBytes:budget.turn*MiB}
 for(const [lost,spread,ratio,active] of [[3500,10,1,true],[350,2,1,true],[500,10,.88,true],[500,10,1,false]]){
  const monitor=new GlobePressure()
  layer.totalMemoryUsageInBytes=layer.cacheBytes*ratio
  for(let i=0;i<90;i++)monitor.load({},4600)
  monitor.update(4750,layer,budget,active)
  repeat(monitor,5000,lost,spread)
  monitor.update(5250,layer,budget,active)
  assert.equal(monitor.scale,1)
 }
})

const camera=(degrees=0,x=0,fovy=.6)=>{
 const theta=degrees*Math.PI/180
 return {positionWC:{x,y:5,z:6},directionWC:{x:Math.cos(theta),y:Math.sin(theta),z:0},frustum:{fovy}}
}
test('only a wide local orbit can extend the desktop allowance past the turn target',()=>{
 const views=new RecentViews()
 const high=sceneryBudget(32,14,true)
 const budget=now=>tileTarget(high,1,(now-views.orbit)/1000)/MiB
 views.overlap(camera(0),100,1,6)
 views.overlap(camera(90),100,150,.1)
 assert.equal(budget(150),3072)
 views.overlap(camera(90),100,2400,2)
 views.overlap(camera(160,500),100,2550,.1)
 views.overlap(camera(107),100,2570,.1)
 assert.equal(budget(2570),3072)
 views.overlap(camera(180),100,2600,.1)
 assert.equal(budget(2600),4608)
 assert.equal(budget(47600),4608)
 assert.equal(budget(48100),4576)
 assert.equal(tileTarget(high,Infinity,85),2304*MiB)
 for(const [memory,cores,fine] of [[16,12,true],[8,8,true],[32,4,true],[32,14,false]]){
  const b=sceneryBudget(memory,cores,fine)
  assert.equal(tileTarget(b,1,0),b.turn*MiB)
 }
 views.reset()
 assert.equal(budget(3000),3072)
})
test('nearby angles and expired poses cannot trigger orbit memory',()=>{
 const views=new RecentViews()
 views.overlap(camera(10),120,2,2)
 views.overlap(camera(45),120,2050,2)
 views.overlap(camera(180),120,2500,.1)
 assert.equal(views.orbit,-Infinity)
 views.overlap(camera(110),120,48000,2)
 views.overlap(camera(240),120,48500,.2)
 assert.equal(views.orbit,-Infinity)
})
test('returning to a nearby pose preserves settled detail across north, including a quick about-face',()=>{
 const views=new RecentViews()
 assert.equal(views.overlap(camera(359),100,1,Infinity),0)
 assert.equal(views.overlap(camera(179),100,90,.01),0)
 assert.equal(views.overlap(camera(179),100,3000,2),0)
 assert.equal(views.overlap(camera(1,10),100,3100,.02),1)
 const blend=views.overlap(camera(26),100,3120,.03)
 assert.ok(blend>0&&blend<1)
 assert.equal(views.overlap(camera(359,800),100,3140,.04),0)
 assert.equal(views.overlap(camera(359,0,.2),100,3300,.05),0)
 assert.equal(views.overlap(camera(1),100,45002,.1),0)
 views.reset()
 assert.equal(views.overlap(camera(179),100,45100,.05),0)
})
test('unsettled camera paths are not remembered and history stays bounded',()=>{
 const views=new RecentViews()
 for(let n=0;n<40;n++)views.overlap(camera(n*7),200,n*300,.3)
 assert.equal(views.views.length,0)
 for(let n=0;n<40;n++)views.overlap(camera(n*7,n*1000),200,13000+n*300,2)
 assert.equal(views.views.length,12)
})
test('a known view immediately selects its steady detail with no change to unfamiliar turns',()=>{
 const run=(age,known)=>{
  const t={maximumScreenSpaceError:7.5}
  updateDetail(t,100,875,1,false,25,8,age,known)
  return t
 }
 assert.deepEqual(run(.2,1),run(Infinity,0))
 assert.deepEqual(run(.2,0),run(.2))
 const half=run(.2,.5).dynamicScreenSpaceErrorDensity
 assert.ok(half>run(.2,1).dynamicScreenSpaceErrorDensity&&half<run(.2,0).dynamicScreenSpaceErrorDensity)
})
