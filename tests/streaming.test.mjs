import test from 'node:test'
import assert from 'node:assert/strict'
import * as C from 'cesium'
import {Approach,approachAngles,updateDetail,GroundView,terrainSamples} from '../src/streaming.js'
import {cameraBearing,overviewWidth,overviewHeight,overviewDetail,overviewAperture,updateGlobeTiles} from '../src/overhead.js'
import {viewFootprint,TurnReuse} from '../src/overhead-metrics.js'
import {GroundPass} from '../src/ground-pass.js'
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
 const lens=scale=>new C.PerspectiveFrustum({aspectRatio:1,near:1,far:150000,fov:overviewAperture(scale)})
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
test('only the wider globe applies distance falloff, with full sampling on approach',()=>{
 const pass={},state={pixelRatio:.36}
 const layer={dynamicScreenSpaceError:true,dynamicScreenSpaceErrorFactor:74,
  _dynamicScreenSpaceErrorComputedDensity:.00029,maximumScreenSpaceError:5.75,
  updateForPass(s,p){
   assert.equal(s,state);assert.equal(p,pass)
   const gain=beforeRatio/s.pixelRatio
   if(!this.dynamicScreenSpaceError)return [gain,gain]
   // Relative refinement at the center and at the edge, evaluated with
   // the same Cesium distance function the renderer uses.
   const k=this.dynamicScreenSpaceErrorFactor/(this.maximumScreenSpaceError*s.pixelRatio)
   return [1,3.47].map(d=>gain/(1+k*C.Math.fog(d*1000,this._dynamicScreenSpaceErrorComputedDensity)))
  }}
 const original={...layer},beforeRatio=state.pixelRatio
 const at=(agl,scale=2)=>{
  const result=updateGlobeTiles(layer,state,pass,scale,agl,1000)
  assert.deepEqual(layer,original)
  assert.equal(state.pixelRatio,beforeRatio)
  return result
 }
 for(const h of [0,128,300])assert.deepEqual(at(h),[1,1])
 assert.deepEqual(at(5000,1),[1,1])
 const [center,edge]=at(1214),[high,far]=at(9000)
 assert.ok(center>1&&edge<.65&&edge>.5)
 assert.ok(high>.99&&high<1.01&&far<edge)
 assert.ok(at(500)[1]>edge&&at(500)[1]<1)
 layer.maximumScreenSpaceError=original.maximumScreenSpaceError=7.5
 near(at(1214)[1],edge)
})
test('globe restore survives interrupted traversal and falls back without the internal density slot',()=>{
 for(const supported of [true,false]){
  const layer={dynamicScreenSpaceError:false,dynamicScreenSpaceErrorFactor:22,maximumScreenSpaceError:6,
   updateForPass(){assert.equal(this.dynamicScreenSpaceError,supported);throw Error('interrupted')}}
  if(supported)layer._dynamicScreenSpaceErrorComputedDensity=.0002
  const before={...layer},state={pixelRatio:.43}
  assert.throws(()=>updateGlobeTiles(layer,state,{},2,1200,3100),/interrupted/)
  assert.deepEqual(layer,before);assert.equal(state.pixelRatio,.43)
 }
})
test('the blue footprint follows pitch, lens and camera translation above the ground',()=>{
 const ct=(x,y,z)=>new C.Cartesian3(x,y,z)
 const camera={frustum:{fovy:Math.PI*.5,aspectRatio:1},positionWC:ct(0,0,10),directionWC:ct(0,0,-1),rightWC:ct(1,0,0),upWC:ct(0,1,0)}
 const path=()=>viewFootprint(camera,C.Matrix4.IDENTITY,90,1000)
 const points=()=>path().match(/-?[\d.]+/g).map(Number)
 assert.ok(points().every(t=>Math.abs(t)===10))
 camera.positionWC=ct(50,0,10)
 assert.deepEqual([...new Set(points().filter((_,i)=>!(i%2)))].sort((a,b)=>a-b),[-5,15])
 camera.frustum.fovy=2*Math.atan(.1)
 assert.ok(points().every((t,i)=>i%2===0?Math.abs(t-5)===1:Math.abs(t)===1))
 camera.directionWC=ct(0,0,1)
 assert.equal(path(),'')
 camera.directionWC=ct(0,1,0);camera.upWC=ct(0,0,1)
 camera.frustum.fovy=Math.PI/2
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
test('the two camera histories survive shared terrain refinements and interrupted draws',()=>{
 const root={_lastSelectionResultFrame:8,_lastSelectionResult:2}
 const child=root._northwestChild={_lastSelectionResultFrame:8,_lastSelectionResult:1}
 const surface={_levelZeroTiles:[root],_lastSelectionFrameNumber:8}
 const pass=new GroundPass()
 let runs=0
 const globe={_surface:surface,render({frameNumber}){
  if(runs){
   assert.equal(root._lastSelectionResultFrame,surface._lastSelectionFrameNumber)
   assert.equal(root._lastSelectionResult,4)
  }
  root._lastSelectionResultFrame=frameNumber
  root._lastSelectionResult=4
  child._lastSelectionResultFrame=frameNumber
  child._lastSelectionResult=3
  if(++runs===2)throw Error('interrupted')
 }}
 pass.render(globe,{frameNumber:9})
 const restored=()=>{
  assert.equal(surface._lastSelectionFrameNumber,8)
  assert.deepEqual([root._lastSelectionResultFrame,root._lastSelectionResult],[8,2])
  assert.deepEqual([child._lastSelectionResultFrame,child._lastSelectionResult],[8,1])
 }
 restored()
 assert.throws(()=>pass.render(globe,{frameNumber:10}),/interrupted/)
 restored()
 pass.clear()
 assert.equal(pass.overhead.length,0)
 assert.throws(()=>pass.render({_surface:{}},{}),/Unsupported/)
})
test('a visible ground pass keeps the sides available without replacing sharper main-camera detail',()=>{
 const pass=new GroundPass()
 const used=[]
 const surface={_lastSelectionFrameNumber:93,_tileReplacementQueue:{markTileRendered:t=>used.push(t)}}
 const tile=(status,frame=93)=>({_lastSelectionResult:status,_lastSelectionResultFrame:frame,data:{},renderable:true,replacementPrevious:{}})
 const sharp=tile(3),side=tile(1),older=tile(2,89),unloaded=tile(1),invisible=tile(1),missing=tile(1)
 unloaded.data=undefined
 missing.renderable=false
 const detached=tile(1)
 detached.replacementPrevious=undefined
 pass.overhead=[sharp,2,side,2,older,2,unloaded,2,invisible,1,missing,2,detached,2]
 pass.retain({_surface:surface})
 assert.deepEqual(used,[sharp,side,older,missing])
 assert.equal(sharp._lastSelectionResult,3)
 assert.equal(side._lastSelectionResult,2)
 assert.equal(older._lastSelectionResultFrame,93)
 assert.equal(missing._lastSelectionResult,1)
 assert.equal(detached._lastSelectionResult,1)
 pass.clear()
 pass.retain({_surface:surface})
 assert.equal(used.length,4)
})
test('oversampled terrain uses motion filtering only in auto, preserving native and paused MSAA',()=>{
 assert.equal(terrainSamples(1,true),4)
 assert.equal(terrainSamples(2.5,false),4)
 assert.equal(terrainSamples(2.5,true),1)
 assert.equal(terrainSamples(2.5,true,true),4)
})
test('an orbit prioritizes nearby city tiles briefly and releases the whole skyline when settled',()=>{
 const details=(age,height=100)=>{
  const t={maximumScreenSpaceError:7.5}
  updateDetail(t,height,875,1,true,16,8,age)
  return t
 }
 const steady=details(Infinity),turn=details(.4)
 assert.ok(turn.maximumScreenSpaceError<steady.maximumScreenSpaceError)
 assert.ok(turn.foveatedConeSize>steady.foveatedConeSize)
 assert.ok(turn.dynamicScreenSpaceErrorDensity>steady.dynamicScreenSpaceErrorDensity)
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
   const t={set maximumScreenSpaceError(v){writes++;current=v},get maximumScreenSpaceError(){return current}}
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
   assert.ok(t.dynamicScreenSpaceErrorFactor>=17&&t.dynamicScreenSpaceErrorFactor<=74)
  }
 }
})
test('flight and overhead cameras keep complete tile groups throughout entry and tracking',()=>{
 const tiles={skipLevelOfDetail:false,maximumScreenSpaceError:7.5}
 for(const agl of [12350,1100,85])for(const progress of [0,.5,.94,.99,1]){
  for(const moving of [false,true])for(const height of [810,2160]){
   updateDetail(tiles,agl,height,progress,moving,8,34,.2)
   assert.equal(tiles.skipLevelOfDetail,false)
  }
 }
 const inset={...tiles,dynamicScreenSpaceError:true,updateForPass(){
  assert.equal(this.skipLevelOfDetail,false)
 }}
 for(const scale of [1,2])updateGlobeTiles(inset,{pixelRatio:1},{},scale,12350,16000)
 assert.equal(inset.skipLevelOfDetail,false)
})
test('wide moving approaches promote fresh street coverage while retaining the final detail target',()=>{
 const t={maximumScreenSpaceError:7.5}
 updateDetail(t,290,2160,1,true)
 near(t.maximumScreenSpaceError,5.75)
 near(t.progressiveResolutionHeightFraction,.31)
 near(t.foveatedConeSize,.89)
 for(const [alt,h,progress,moving] of [[290,2160,1,false],[290,906,1,true],[3850,2160,1,true],[290,2160,.51,true]]){
  updateDetail(t,alt,h,progress,moving)
  near(t.progressiveResolutionHeightFraction,.48)
  near(t.foveatedConeSize,.58)
 }
})
test('very low approaches promote foreground tiles then restore full skyline detail while still moving',()=>{
 for(const height of [862,2160])for(const agl of [0,7,128,280]){
  const normal={maximumScreenSpaceError:7.5}
  updateDetail(normal,agl,height,1,true)
  const low={...normal}
  updateDetail(low,agl,height,1,true,2.9,8)
  assert.ok(low.maximumScreenSpaceError<normal.maximumScreenSpaceError)
  assert.ok(low.dynamicScreenSpaceErrorDensity>normal.dynamicScreenSpaceErrorDensity)
  assert.ok(low.foveatedConeSize>normal.foveatedConeSize)
  let prev=low.maximumScreenSpaceError
  for(let i=32;i<=51;i++){
   updateDetail(low,agl,height,1,true,i/10,8)
   assert.ok(low.maximumScreenSpaceError>=prev)
   prev=low.maximumScreenSpaceError
  }
  assert.deepEqual(low,normal)
  updateDetail(low,agl,height,1,true,1.3,70)
  assert.deepEqual(low,normal)
 }
 for(const agl of [550,2200,8800]){
  const standard={maximumScreenSpaceError:7.5},newView={...standard}
  updateDetail(standard,agl,906,1,true)
  updateDetail(newView,agl,906,1,true,1.9)
  assert.deepEqual(newView,standard)
 }
})
test('handoff samples the actual view even over a high city, ignores sky and rejects one sharp corner',()=>{
 const view=new GroundView(C)
 const eye=C.Cartesian3.fromDegrees(0,0,3400)
 const camera={positionWC:eye,frustum:{fovy:Math.PI/3},
  getPickRay:({x,y})=>new C.Ray(eye,new C.Cartesian3(-1,(x-500)/500,(y-500)/500))}
 view.begin(camera,1000,1000)
 assert.equal(view.ready(false,0),false)
 assert.equal(view.rays.length,6)
 const sample=r=>view.observe({boundingSphere:{center:C.Ray.getPoint(new C.Ray(eye,r.dir),800),radius:80},geometricError:12})
 sample(view.rays[0])
 assert.equal(view.ready(false,800),false)
 for(const r of view.rays)sample(r)
 assert.ok(view.ready(false,800))
 view.begin(camera,1000,1000)
 assert.equal(view.ready(false,800),false)
 camera.getPickRay=()=>new C.Ray(eye,new C.Cartesian3(1,0,0))
 view.begin(camera,1000,1000)
 assert.equal(view.ready(false,80),true)
})
