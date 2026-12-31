// Paused replays have a fixed simulation clock. Keep observing the live
// inputs each frame, but reuse the last presentation when both views are unchanged.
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
 // Track both cameras and all asynchronously updated inputs. In a
 // memory-only preview the absence of full coverage is intentional.
 drawGround(w,clock,exterior){
  const {atmo:a,overview:o,surface:s,scene}=w
  if(!s.settled||s.pending||s.processing||o?.active&&!o.settled){
   this.ground=null
   return true
  }
  const next=[clock,w.ticket,w.width,w.height,w.scale,scene.msaaSamples,
   w.mode,s,s.version,w.globeOnly,w.activity,w.activity?.phase,w.activity?.hold,
   o?.active,o?.viewport,o?.detail,o?.radiusScale,o?.redraw,
   a.enabled,a.lighting,a.regional,a.volume.mode,a.shadow.captures,a.shadow.info.x,
   a.water.pending,a.water.enabled,a.water.surface,a.water.center.z,
   a.night.lights.texture,a.night.lights.center.z,a.night.roads.texture,a.night.roads.center.z]
  if(w.mode==='photo')next.push(w.detail.error,w.detail.density,w.detail.falloff)
  const changed=exterior||!unchanged(this.ground,next)
  this.ground=next
  return changed
 }
}
