import {Frustum,MeshBasicMaterial,Scene,Sphere,Vector3} from 'three'
import {releaseMeshes} from './graphics.js'
import {DownloadPriorityQueue,LRUCache} from '3d-tiles-renderer/core'

const offset=new Vector3()
function visibleIn(view,circle=false){
 if(!view)return ()=>false
 const frustum=new Frustum().setFromProjectionMatrix(view.clip)
 const sine=Math.sin(view.fovy*.5),cosine=Math.cos(view.fovy*.5)
 return sphere=>{
  if(!sphere)return true
  if(!frustum.intersectsSphere(sphere))return false
  if(!circle)return true
  offset.subVectors(sphere.center,view.eye)
  const d=offset.dot(view.direction)
  const side=Math.sqrt(Math.max(0,offset.lengthSq()-d*d))
  return side*cosine-d*sine<=sphere.radius
 }
}

// Display the supplied unlit glTF colors and encode the same logarithmic
// distance as the open surface. No picking, elevation or feature extraction.
function unlit(material,logFar){
 const result=new MeshBasicMaterial({map:material.map,color:material.color,
  vertexColors:material.vertexColors,side:material.side,toneMapped:false})
 result.onBeforeCompile=shader=>{
  shader.uniforms.logFar=logFar
  shader.vertexShader='varying float distanceToEye;\n'+shader.vertexShader.replace(
   '#include <project_vertex>','#include <project_vertex>\n distanceToEye=-mvPosition.z;')
  shader.fragmentShader='varying float distanceToEye; uniform float logFar;\n'+shader.fragmentShader.replace(
   '#include <opaque_fragment>',`
   gl_FragDepth=log2(1.+distanceToEye)/logFar;
   gl_FragColor=vec4(sRGBTransferOETF(vec4(outgoingLight,1.)).rgb,0.);
  `)
 }
 return result
}

export class PhotoSurface{
 constructor(tiles,{loaded,unloaded,unavailable,dispose,overflow=384*2**20}={}){
  this.kind='photo'
  this.tiles=tiles
  this.release=dispose
  this.overflow=overflow
  this.selection=[];this.globe=[]
  this.records=new WeakMap()
  this.version=0
  this.scene=new Scene()
  this.scene.add(tiles.group)
  tiles.group.matrixAutoUpdate=false
  this.logFar={value:1}
  // The library defaults to global queues. A hidden tab or a globe
  // preview must never pause another renderer or change its cache.
  const queue=new DownloadPriorityQueue(),cache=new LRUCache()
  queue.priorityCallback=tiles.downloadQueue.priorityCallback
  cache.unloadPriorityCallback=tiles.lruCache.unloadPriorityCallback
  tiles.downloadQueue=queue
  tiles.lruCache=cache
  tiles.fetchOptions={cache:'no-store',credentials:'omit'}
  tiles.loadAncestors=tiles.loadSiblings=false
  tiles.autoDisableRendererCulling=false
  tiles.registerPlugin({
   name:'Flight view',
   calculateTileViewError:(tile,target)=>{
    if(!this.mainVisible)return false
    const sphere=this.record(tile).boundingSphere
    if(this.mainVisible(sphere)||this.insetVisible(sphere))return false
    target.inView=false
    return true
   },
   processTileModel:scene=>{
    scene.traverse(object=>{
     if(!object.isMesh)return
     const convert=m=>unlit(m,this.logFar)
     object.material=Array.isArray(object.material)?object.material.map(convert):convert(object.material)
    })
   }
  })
  tiles.addEventListener('load-model',({tile})=>{
   this.version++
   loaded?.(this.record(tile))
  })
  tiles.addEventListener('dispose-model',({tile})=>{
   const record=this.records.get(tile)
   if(record){
    record.firstVisible=undefined
    unloaded?.(record)
   }
   this.version++
  })
  tiles.addEventListener('needs-update',()=>this.version++)
  tiles.addEventListener('load-error',({tile})=>{
   if(!this.stopped&&!this.reported&&(!tile||!this.covered&&this.failed>=5)){
    this.reported=true
    unavailable?.()
   }
  })
 }
 record(tile){
  let record=this.records.get(tile)
  if(!record){
   const volume=tile.engineData?.boundingVolume
   const boundingSphere=volume?new Sphere():undefined
   if(volume)volume.getSphere(boundingSphere)
   record={boundingSphere,geometricError:tile.geometricError,parent:tile.parent?this.record(tile.parent):null}
   this.records.set(tile,record)
  }
  return record
 }
 get failed(){return this.tiles.stats.failed}
 get processing(){return this.tiles.stats.parsing}
 get queued(){return this.tiles.stats.queued}
 get pending(){
  const s=this.tiles.stats
  return s.downloading+s.parsing+(this.held?0:s.queued+s.refused)+Number(!this.tiles.root)
 }
 get settled(){return !this.pending&&(this.covered||this.held)}
 get memoryBytes(){return this.tiles.lruCache.cachedBytes}
 get attribution(){
  return this.tiles.getAttributions().filter(a=>a.type==='string'&&a.value).map(a=>a.value).join(' · ')
 }
 slots(n){
  const q=this.tiles.downloadQueue
  const resume=q.maxJobsPerOrigin===0&&n>0
  q.maxJobsPerOrigin=n
  if(resume)for(const queue of q.originQueues.values())queue.scheduleJobRun()
 }
 update({frame,view,inset,height,budget,now,hold=false,detail=650,burst=false,quality}){
  const {tiles}=this
  this.budget=budget
  this.held=hold
  this.slots(hold?0:burst?60:44)
  tiles.lruCache.minBytesSize=budget
  tiles.lruCache.maxBytesSize=budget+this.overflow
  tiles.errorTarget=quality?.error??7.5
  // This renderer subtracts the full allowance in CSS pixels before
  // testing the target. Cap distant savings at about 10 px on approach
  // so a 20 px skyline or bridge still refines across the river.
  tiles.errorFalloff=(quality?.falloff??17)*.13
  tiles.errorFalloffDensity=quality?.density??.0002
  tiles.group.matrix.copy(frame.toLocal)
  tiles.group.matrixWorldNeedsUpdate=true
  tiles.group.updateMatrixWorld()
  for(const camera of [...tiles.cameras]){
   if(camera!==view?.camera&&camera!==inset?.camera)tiles.deleteCamera(camera)
  }
  const set=(v,h)=>{
   if(!v)return
   if(!tiles.hasCamera(v.camera))tiles.setCamera(v.camera)
   tiles.setResolution(v.camera,Math.round(h*v.aspect),Math.round(h))
  }
  set(view,height)
  set(inset,detail)
  this.mainVisible=visibleIn(view)
  this.insetVisible=visibleIn(inset,true)
  if(tiles.cameras.length)tiles.update()
  this.selection.length=this.globe.length=0
  for(const tile of tiles.visibleTiles){
   const record=this.record(tile)
   record.firstVisible??=now
   if(this.mainVisible(record.boundingSphere))this.selection.push(record)
   if(this.insetVisible(record.boundingSphere))this.globe.push(record)
  }
  this.covered=(!view||this.selection.length>0)&&(!inset||this.globe.length>0)
 }
 render(renderer,view){
  this.logFar.value=Math.log2(1+view.camera.far)
  renderer.render(this.scene,view.camera)
 }
 releaseGraphics(){this.tiles.forEachLoadedModel(scene=>releaseMeshes(scene))}
 suspend(){this.slots(0)}
 dispose(){
  this.stopped=true
  this.tiles.dispose()
  this.release?.()
 }
}
