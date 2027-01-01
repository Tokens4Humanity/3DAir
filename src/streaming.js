import {clamp,diff,ease} from './motion.js'

// At 2.5× scale each CSS pixel already has 6.25 colour samples, plus
// post-process edge filtering. Avoid a further 4x MSAA pass on moving
// oversampled terrain. Keep full MSAA at native scale and on paused shots.
export function terrainSamples(scale,moving,always=false){
 return moving&&!always&&scale>=1.6?1:4
}

// Hold the map projection for the crossfade, then bring the horizon into
// the real camera frustum early. The final portion is a dolly to the plane.
// Give large yaw changes more time so a northbound approach doesn't whip.
export function approachAngles(progress,turn,elevation,initialTurn=turn){
 const sweep=ease(clamp((Math.abs(initialTurn)-55)/120,0,1))
 const yaw=ease(clamp(progress/(.48+.14*sweep),0,1))
 const tilt=ease(clamp((progress-.075)/(.426+.115*sweep),0,1))
 return {bearing:180+turn*yaw,elevation:89.8+(elevation-89.8)*tilt}
}

// Keep one continuous arc from the north-up map to the moving target.
// Picking the shortest turn on each frame flips +179 to -179 when the
// aircraft changes heading. At half progress that jumps across the sky.
export class Approach{
 angles(progress,target,elevation){
  if(progress>=1)return {bearing:target,elevation}
  if(!progress||this.turn==null)this.initial=this.turn=diff(180,target)
  else this.turn+=diff(180+this.turn,target)
  return approachAngles(progress,this.turn,elevation,this.initial)
 }
}

// Cesium divides tile error by pixelRatio. A 2160 CSS-pixel viewport can
// therefore request far more detail than a laptop with the same UHD buffer.
// While descending, ask for a continuous first layer, then refine at full
// screen height. The canvas, sky and aircraft resolution are unchanged.
export function detailTargets(previous,clearance,cssHeight,progress,moving=false,age=Infinity,pitch=8,turnAge=Infinity,familiar=0){
 const cruise=ease(clamp((clearance-820)/3000,0,1))
 const extra=clamp(cssHeight/930-1,0,2)
 const scale=1+extra*(1-ease(clamp((progress-.65)/.33,0,1)))
 const overview=1+2.6*(1-ease(clamp(progress*2,0,1)))
 // At runway height the nearest visible street is only a few hundred
 // metres away. Tighten its error budget during the tilt. The
 // distance-dependent relaxation can then postpone the far tiles without
 // also making that street coarser. Ease out once, even on a moving flight.
 // A large camera change exposes an entire new skyline. Rebalance the
 // foreground only briefly. Continue normal refinement between turns.
 const turning=progress>=.94?(1-familiar)*(1-ease(clamp((turnAge-.72)/.76,0,1))):0
 const foreground=(1-ease(clamp((clearance-210)/290,0,1)))*
  (1-ease(clamp((Math.abs(pitch)-16)/22,0,1)))*
  ease(clamp((progress-.23)/.25,0,1))*Math.max(1-ease(clamp((age-3.2)/1.7,0,1)),turning)
 const blend=(a,b)=>a+(b-a)*foreground
 const target=(5.75+1.75*cruise)*scale*overview-1.15*foreground
 // At low altitude a large window can expose a whole city at once. The
 // centre of the frame is already covered by the aircraft. During forward
 // travel, prioritize a continuous level farther out to the sides without
 // changing the tileset's replacement policy or its final detail target.
 const lateral=Math.max(moving&&progress>=.94?ease(clamp((cssHeight-1200)/840,0,1)):0,turning*.95)*
  (1-ease(clamp((clearance-820)/900,0,1)))
 // A sub-pixel height probe change should not reset the memory-adaptive error.
 const update=!Number.isFinite(previous)||Math.abs(previous-target)>.0125||
  (target===5.75||target===7.5)&&previous!==target
 return {
  error:update?target:previous,
  coverage:blend(.48-.17*lateral,.44-.12*turning),
  cone:blend(.58+.31*lateral,.94),
  density:blend(.00034-.00014*cruise,Math.min(.0027,.6/(2.15*clearance+40))),
  falloff:blend(74-57*cruise,100)
 }
}
export function updateDetail(tiles,...args){
 const target=detailTargets(tiles.maximumScreenSpaceError,...args)
 tiles.progressiveResolutionHeightFraction=target.coverage
 tiles.foveatedConeSize=target.cone
 // Even a redundant assignment resets Cesium's memory-adaptive error.
 if(tiles.maximumScreenSpaceError!==target.error)tiles.maximumScreenSpaceError=target.error
 tiles.dynamicScreenSpaceErrorDensity=target.density
 tiles.dynamicScreenSpaceErrorFactor=target.falloff
}

// A point at altitude zero is a poor proxy for a visible street in a city
// above sea level, or for the ground ahead of a low, oblique camera. Use a
// few angular samples of Cesium's *visible* tile bounds during the handoff.
// These are approximate coverage checks, not height or collision samples.
const samples=[[.5,.51],[.23,.32],[.77,.32],[.22,.81],[.5,.88],[.78,.81]]
export class GroundView{
 constructor(C){
  this.C=C
  this.rays=[]
  this.pixel=new C.Cartesian2()
  this.offset=new C.Cartesian3()
  this.up=new C.Cartesian3()
  this.best=Infinity
 }
 begin(camera,width,height){
  const {C}=this,V=C.Cartesian3
  this.eye=camera.positionWC
  this.best=Infinity
  this.visible=0
  this.rays.length=0
  this.fovScale=2*Math.tan(camera.frustum.fovy*.5)
  C.Ellipsoid.WGS84.geodeticSurfaceNormal(this.eye,this.up)
  for(const [x,y] of samples){
   this.pixel.x=x*width;this.pixel.y=y*height
   const ray=camera.getPickRay(this.pixel)
   if(ray&&V.dot(this.up,ray.direction)<0)this.rays.push({dir:ray.direction,error:Infinity})
  }
 }
 observe(tile){
  const sphere=tile.boundingSphere,error=tile.geometricError
  if(!this.eye||!sphere||!Number.isFinite(error))return
  this.visible++
  const V=this.C.Cartesian3
  const delta=V.subtract(sphere.center,this.eye,this.offset)
  const distance2=V.magnitudeSquared(delta)
  for(const ray of this.rays){
   const d=V.dot(delta,ray.dir)
   if(d<=0||distance2-d*d>sphere.radius*sphere.radius)continue
   this.best=Math.min(this.best,error)
   ray.error=Math.min(ray.error,error/(this.fovScale*d))
  }
 }
 ready(loaded,elapsed){
  if(!this.rays.length)return true
  if(loaded&&this.visible>0)return true
  const limit=elapsed>1800?.055:.035
  const good=this.rays.filter(r=>r.error<=limit).length
  return good>=Math.ceil(this.rays.length*.75)
 }
}
