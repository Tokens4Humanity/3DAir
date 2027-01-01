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
 drawGround(w,clock,exterior,now=performance.now()){
  const {atmo:a,overview:o,surface:s,scene}=w
  const open=s.kind==='terrain'
  const busy=!s.settled||s.pending||s.processing||o?.active&&!o.settled
  if(!open&&busy||open&&s.roofs?.pending){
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
  // The open worker pumps requests without a draw. Wake for arrivals,
  // switches, delayed shadow work and retries. An idle network request
  // must not resubmit a full city at the display refresh rate.
  if(open)next.push(s.pending,s.failed,s.processing,s.held,s.settled,o?.active&&o.settled)
  const interval=s.processing?90:s.failed&&!s.pending?1000:190
  // A parent can cover a failed tile. Sleep until the next retry even if coverage is complete.
  const retry=open&&s.failed>0&&!s.held&&!w.activity?.hold&&now>=s.retryAt
  const changed=exterior||retry||!unchanged(this.ground,next)||!!busy&&now-this.lastDraw>=interval
  if(changed)this.lastDraw=now
  this.ground=next
  return changed
 }
}
