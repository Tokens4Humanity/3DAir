// Cesium's globe supports several draws during a frame, but its decisions
// about keeping visible detail between frames assume one previous camera.
// Preserve those decisions per camera. Let Cesium own the shared meshes,
// imagery, load queues and eviction policy throughout both passes.
function capture(tile,frame,out){
 if(!tile||tile._lastSelectionResultFrame!==frame)return
 out.push(tile,tile._lastSelectionResult)
 // Read only existing children. The public getters allocate new tiles.
 capture(tile._northwestChild,frame,out)
 capture(tile._northeastChild,frame,out)
 capture(tile._southwestChild,frame,out)
 capture(tile._southeastChild,frame,out)
}
function restore(entries,frame){
 for(let i=0;i<entries.length;i+=2){
  entries[i]._lastSelectionResultFrame=frame
  entries[i]._lastSelectionResult=entries[i+1]
 }
}
export class GroundPass{
 constructor(){
  this.primary=[]
  this.overhead=[]
 }
 clear(){this.primary.length=this.overhead.length=0}
 // While the framebuffer is visible, the tiles it depicts are still
 // in use. Include them in the previous view only where the main camera
 // had no detail of its own. This allows refinement across a large turn.
 retain(globe){
  const tree=globe._surface,queue=tree?._tileReplacementQueue
  if(!queue?.markTileRendered)return
  // See Cesium's TileSelectionResult. The low two bits hold the original
  // status even if a culled tile is still needed for a height calculation.
  const previous=tree._lastSelectionFrameNumber,culled=1,rendered=2,refined=3
  for(let i=0;i<this.overhead.length;i+=2){
   const tile=this.overhead[i],status=this.overhead[i+1]
   if(status!==rendered&&status!==refined||!tile.data)continue
   // A parent can be retired between passes. Never put a detached child
   // back on the replacement queue just because we still know its name.
   if(tile!==queue.head&&!tile.replacementPrevious&&!tile.replacementNext)continue
   queue.markTileRendered(tile)
   if(previous==null||status===rendered&&!tile.renderable)continue
   if(tile._lastSelectionResultFrame!==previous||(tile._lastSelectionResult&3)===culled){
    tile._lastSelectionResultFrame=previous
    tile._lastSelectionResult=status
   }
  }
 }
 render(globe,state){
  const tree=globe._surface
  if(!tree||!('_lastSelectionFrameNumber' in tree))throw Error('Unsupported Cesium terrain traversal')
  const prior=tree._lastSelectionFrameNumber
  if(prior!=null)for(const root of tree._levelZeroTiles??[])capture(root,prior,this.primary)
  // Use a distinct previous-selection marker for this pass only. The
  // scene frame number and the request scheduler are never changed.
  const marker=-state.frameNumber-1
  tree._lastSelectionFrameNumber=marker
  restore(this.overhead,marker)
  try{
   globe.render(state)
  }finally{
   this.overhead.length=0
   for(const root of tree._levelZeroTiles??[])capture(root,state.frameNumber,this.overhead)
   restore(this.overhead,marker)
   restore(this.primary,prior)
   this.primary.length=0
   tree._lastSelectionFrameNumber=prior
  }
 }
}
