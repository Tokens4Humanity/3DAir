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

// A larger in-flight window helps only with an existing visible backlog.
export function burstCapable(memory,cores,fine,connection){
 return fine&&memory>=8&&cores>=8&&!connection?.saveData&&
  (!connection?.effectiveType||connection.effectiveType==='4g')
}

export function wantsBurst(layer,overview,steady,dt){
 if(!steady||!layer||dt>.052)return false
 if(layer.processing>=96)return false
 return layer.queued>=24||!!(overview?.active&&overview.needed&&layer.pending>=12)
}
