// Give fast orbits a chance to settle before starting downloads for the
// intermediate viewpoints. Keep selecting and drawing resident tiles, and
// never wait indefinitely for the end of a continuous drag.
export class TurnWindow{
 reset(){this.began=undefined}
 crossing(now,remaining,familiar=0){
  if(remaining<.4)this.reset()
  if(remaining>=48)this.began??=now
  if(this.began==null)return false
  const ms=now-this.began
  // On the last few degrees back to a recently drawn view, a tile
  // sticking out at the edge would disappear before it could arrive.
  if(remaining<24&&familiar>.6)return ms<490
  return remaining>18&&ms<180
 }
}

export const photoHost='tile.googleapis.com:443'
export const normalSlots=44
const burstSlots=60

// A larger in-flight window helps only with an existing visible backlog.
// Keep six slots free for other Cesium work. The queue retains its usual
// ordering and batch size. Never start a second camera or fetch directly.
export function burstCapable(memory,cores,fine,connection){
 return fine&&memory>=8&&cores>=8&&!connection?.saveData&&
  (!connection?.effectiveType||connection.effectiveType==='4g')
}

export function wantsBurst(layer,overview,steady,dt){
 if(!steady||!layer||dt>.052)return false
 const stats=layer.statistics
 if(!stats)return layer.processing<96&&(layer.queued>=24||!!(overview?.active&&overview.needed&&layer.pending>=12))
 if(stats.numberOfTilesProcessing>=96)return false
 return layer._requestedTiles?.length>=24||!!(overview?.active&&overview.needed&&stats.numberOfPendingRequests>=12)
}

export function drawWithBurst(scheduler,widget){
 const servers=scheduler.requestsByServer,host=servers[photoHost],max=scheduler.maximumRequests
 if(host!==normalSlots||max<50)return widget.render()
 try{
  servers[photoHost]=burstSlots
  scheduler.maximumRequests=Math.max(max,burstSlots+6)
  return widget.render()
 }finally{
  servers[photoHost]=host
  scheduler.maximumRequests=max
 }
}
