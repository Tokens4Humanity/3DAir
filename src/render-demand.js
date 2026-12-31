// Paused replays have a fixed simulation clock. Keep observing the live
// inputs each frame, but let each renderer reuse its own last presentation.
// No scenery pixels, meshes or extra textures are stored here.
function unchanged(previous,next){
 return previous?.length===next.length&&next.every((v,i)=>Object.is(v,previous[i]))
}

export class ReplayFrames{
 reset(){
  this.exterior=this.ground=null
 }
 drawExterior(plane,clock,agl,offset,aim,fov,light){
  const next=[plane.serial,plane.painted,plane.canvas.width,plane.canvas.height,
   clock,agl,offset.x,offset.y,offset.z,aim.x,aim.y,aim.z,fov,
   light.x,light.y,light.z,light.day,light.warm,light.strength,light.shade,light.above,light.below,light.height,
   plane.rig?.started,plane.rig?.state?.gear,plane.rig?.state?.flaps]
  const changed=!unchanged(this.exterior,next)
  this.exterior=next
  return changed
 }
 // Cesium still checks its own camera, resource completions and requests.
 // Our shader inputs and the visible inset live outside that change tracker.
 drawGround(w,clock,exterior){
  const {atmo:a,overview:o,photo,scene}=w
  const p=photo?.statistics
  if(w.mode!=='photo'||w.globeOnly||w.activity?.hold||!photo?.tilesLoaded||
   p.numberOfPendingRequests||p.numberOfTilesProcessing||o?.active&&!o.settled){
   this.ground=null
   return true
  }
  const next=[clock,w.ticket,w.width,w.height,w.scale,scene.msaaSamples,
   w.activity,w.activity?.phase,o?.active,o?.renderState,o?.detail,o?.radiusScale,
   a.enabled,a.lighting,a.regional,a.volume.mode,a.stage.enabled,a.stage.ready,a.shadow.captures,a.shadow.info.x,
   a.water.enabled,a.water.surface,a.water.center.z,a.night.lights.texture,a.night.lights.center.z,
   a.night.roads.texture,a.night.roads.center.z,photo.cacheBytes,photo.maximumScreenSpaceError,
   photo.dynamicScreenSpaceErrorDensity,photo.dynamicScreenSpaceErrorFactor,photo.foveatedConeSize]
  const changed=exterior||!unchanged(this.ground,next)
  this.ground=next
  return changed
 }
}
