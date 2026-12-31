import test from 'node:test'
import assert from 'node:assert/strict'
import {Vector3} from 'three'
import {ecef} from '../src/earth/geodesy.js'
import {Approach,approachAngles,updateDetail,GroundView,terrainSamples} from '../src/streaming.js'
import {cameraBearing,overviewWidth,overviewHeight,overviewDetail,overviewAperture} from '../src/overhead.js'
import {viewFootprint,TurnReuse} from '../src/overhead-metrics.js'
import {diff,direction} from '../src/motion.js'
const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-8,a+' vs '+b)
test('north-up inset orbits to a selected direction with any aircraft heading',()=>{
 for(const heading of [0,18,89,180,254,358.5]){
  for(let azimuth=0;azimuth<360;azimuth+=15){
   const r=azimuth*Math.PI/180
   const a=cameraBearing(Math.sin(r),-Math.cos(r),heading)
   const {bearing}=approachAngles(1,heading+a-180,10)
   const ray=direction(bearing+180)
   near(Math.min(Math.abs(azimuth-ray),360-Math.abs(azimuth-ray)),0)
  }
 }
 assert.equal(overviewWidth(-15),overviewWidth(0))
 assert.ok(overviewWidth(1400)>overviewWidth(220))
 assert.equal(overviewWidth(25000),86000)
 assert.ok(overviewHeight(overviewWidth(1400))>1400)
 assert.ok(overviewDetail(90,false)>overviewDetail(2200,false))
 assert.ok(overviewDetail(1600,true)>overviewDetail(1600,false))
})
test('default 1× globe and optional 2× globe keep nearby detail at every altitude',()=>{
 const lens=scale=>({fov:overviewAperture(scale),sseDenominator:2*Math.tan(overviewAperture(scale)/2)})
 const standard=lens(),wide=lens(2)
 near(standard.fov,120*Math.PI/180)
 near(wide.sseDenominator,2*standard.sseDenominator)
 near(overviewWidth(0)/2,375)
 near(overviewWidth(128)/2,579.6)
 near(overviewWidth(1214)/2,5404.6)
 near(overviewWidth(25000)/2,43000)
 for(const agl of [-5,0,90,128,350,510,880,1214,1400,3200,9400,10300,25000]){
  const width=overviewWidth(agl),expanded=overviewWidth(agl,2)
  near(expanded,2*width)
  near(overviewHeight(width),overviewHeight(expanded,2))
  near(overviewHeight(width)*standard.sseDenominator,width)
  for(const large of [true,false]){
   near(overviewDetail(agl,large)/standard.sseDenominator,overviewDetail(agl,large,2)/wide.sseDenominator)
  }
 }
})
test('the blue footprint follows pitch, lens and camera translation above the ground',()=>{
 const ct=(x,y,z)=>new Vector3(x,y,z)
 const camera={fovy:Math.PI*.5,aspect:1,eye:ct(0,0,10),direction:ct(0,0,-1),right:ct(1,0,0),up:ct(0,1,0)}
 const path=()=>viewFootprint(camera,{center:ct(0,0,0),east:ct(1,0,0),north:ct(0,1,0),up:ct(0,0,1)},90,1000)
 const points=()=>path().match(/-?[\d.]+/g).map(Number)
 assert.ok(points().every(t=>Math.abs(t)===10))
 camera.eye=ct(50,0,10)
 assert.deepEqual([...new Set(points().filter((_,i)=>!(i%2)))].sort((a,b)=>a-b),[-5,15])
 camera.fovy=2*Math.atan(.1)
 assert.ok(points().every((t,i)=>i%2===0?Math.abs(t-5)===1:Math.abs(t)===1))
 camera.direction=ct(0,0,1)
 assert.equal(path(),'')
 camera.direction=ct(0,1,0);camera.up=ct(0,0,1)
 camera.fovy=Math.PI/2
 assert.ok(points().filter((_,i)=>i%2).every(t=>t<=-10))
})
test('turn reuse counts new selections once and excludes old views, same-turn loads and evictions',()=>{
 const reuse=new TurnReuse()
 const [a,b,c,d,e]=[{}, {}, {}, {}, {}]
 reuse.frame(100,178)
 for(const part of [a,b,c,d])reuse.seen(part,true)
 reuse.seen(b,false)
 reuse.evict(c)
 reuse.frame(120,-179)
 assert.equal(reuse.last,null)
 reuse.seen(a,false)
 reuse.frame(150,-168)
 reuse.seen(e,true)
 for(const part of [a,b,c,d,e])reuse.seen(part,false)
 assert.equal(reuse.last.total,4)
 assert.equal(reuse.last.reused,2)
 reuse.frame(701,-168)
 reuse.seen({},false)
 assert.equal(reuse.last.total,4)
 reuse.stop()
 reuse.frame(709,60)
 reuse.frame(721,90)
 reuse.seen(a,false)
 assert.equal(reuse.last.total,0)
 reuse.reset()
 assert.equal(reuse.last,null)
})
test('oversampled terrain uses motion filtering only in auto, preserving native and paused MSAA',()=>{
 assert.equal(terrainSamples(1,true),4)
 assert.equal(terrainSamples(2.5,false),4)
 assert.equal(terrainSamples(2.5,true),1)
 assert.equal(terrainSamples(2.5,true,true),4)
})
test('an orbit prioritizes nearby city tiles briefly and releases the whole skyline when settled',()=>{
 const details=(age,height=100)=>{
  const t={error:7.5}
  updateDetail(t,height,875,1,true,16,8,age)
  return t
 }
 const steady=details(Infinity),turn=details(.4)
 assert.ok(turn.error<steady.error)
 assert.ok(turn.coverage<steady.coverage)
 assert.ok(turn.density>steady.density)
 assert.deepEqual(details(2),steady)
 assert.deepEqual(details(.3,9000),details(Infinity,9000))
})
test('camera reveals the horizon early and finishes on the exact selected bearing',()=>{
 for(const yaw of [-180,-122,-1,0,45,165]){
  for(const pitch of [-32,8,47,88]){
   const start=approachAngles(0,yaw,pitch)
   assert.deepEqual(start,{bearing:180,elevation:89.8})
   const last=approachAngles(1,yaw,pitch)
   near(last.bearing,180+yaw);near(last.elevation,pitch)
   let prev=start
   for(let i=1;i<=100;i++){
    const pose=approachAngles(i/100,yaw,pitch)
    assert.ok(pose.elevation<=prev.elevation)
    assert.ok(Math.sign(yaw)*(pose.bearing-prev.bearing)>=0)
    prev=pose
   }
   if(pitch===8)assert.ok(approachAngles(.55,yaw,pitch).elevation<15)
  }
 }
})
test('a changing heading cannot reverse the camera arc halfway through the dive',()=>{
 for(const sign of [-1,1]){
  const path=new Approach()
  let prev=path.angles(0,sign*-1,8)
  for(let i=1;i<=180;i++){
   // The default front view is -52°, so headings 51°–55° cross north.
   const next=path.angles(i/180,direction(sign*(-1+4*i/180)),8)
   assert.ok(Math.abs(diff(prev.bearing,next.bearing))<3)
   assert.ok(next.elevation<=prev.elevation+1e-8)
   prev=next
  }
  near(diff(prev.bearing,sign*3),0)
  near(prev.elevation,8)
  assert.deepEqual(path.angles(0,178,11),{bearing:180,elevation:89.8})
  assert.ok(path.angles(.2,178,11).bearing<180)
 }
})
test('the approach releases the full detail budget before arrival and respects memory pressure',()=>{
 for(const height of [400,906,1080,1800,2160,3240]){
  for(const agl of [25,550,2462,7800]){
   let writes=0,current=99
   const t={set error(v){writes++;current=v},get error(){return current}}
   updateDetail(t,agl,height,0)
   const start=current
   updateDetail(t,agl,height,.99)
   const exact=current
   const updated=writes
   for(let i=0;i<60;i++)updateDetail(t,agl,height,1)
   assert.equal(writes,updated)
   assert.ok(exact<=start)
   if(agl<800)near(exact,5.75)
   if(agl>4000)near(exact,7.5)
   assert.ok(t.falloff>=17&&t.falloff<=74)
  }
 }
})
test('wide moving approaches promote fresh street coverage while retaining the final detail target',()=>{
 const t={error:7.5}
 updateDetail(t,290,2160,1,true)
 near(t.error,5.75)
 near(t.coverage,.31)
 for(const [alt,h,progress,moving] of [[290,2160,1,false],[290,906,1,true],[3850,2160,1,true],[290,2160,.51,true]]){
  updateDetail(t,alt,h,progress,moving)
  near(t.coverage,.48)
 }
})
test('very low approaches promote foreground tiles then restore full skyline detail while still moving',()=>{
 for(const height of [862,2160])for(const agl of [0,7,128,280]){
  const normal={error:7.5}
  updateDetail(normal,agl,height,1,true)
  const low={...normal}
  updateDetail(low,agl,height,1,true,2.9,8)
  assert.ok(low.error<normal.error)
  assert.ok(low.density>normal.density)
  let prev=low.error
  for(let i=32;i<=51;i++){
   updateDetail(low,agl,height,1,true,i/10,8)
   assert.ok(low.error>=prev)
   prev=low.error
  }
  assert.deepEqual(low,normal)
  updateDetail(low,agl,height,1,true,1.3,70)
  assert.deepEqual(low,normal)
 }
 for(const agl of [550,2200,8800]){
  const standard={error:7.5},newView={...standard}
  updateDetail(standard,agl,906,1,true)
  updateDetail(newView,agl,906,1,true,1.9)
  assert.deepEqual(newView,standard)
 }
})
test('handoff samples the actual view even over a high city, ignores sky and rejects one sharp corner',()=>{
 const view=new GroundView()
 const eye=ecef(0,0,3400)
 const camera={eye,fovy:Math.PI/3,aspect:1,direction:new Vector3(-1,0,0),right:new Vector3(0,1,0),up:new Vector3(0,0,1)}
 view.begin(camera)
 assert.equal(view.ready(false,0),false)
 assert.equal(view.rays.length,6)
 const sample=r=>view.observe({boundingSphere:{center:eye.clone().addScaledVector(r.dir,800),radius:80},geometricError:12})
 sample(view.rays[0])
 assert.equal(view.ready(false,800),false)
 for(const r of view.rays)sample(r)
 assert.ok(view.ready(false,800))
 view.begin(camera)
 assert.equal(view.ready(false,800),false)
 camera.direction.negate()
 view.begin(camera)
 assert.equal(view.ready(false,80),true)
})
