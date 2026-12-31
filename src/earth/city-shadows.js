import {
 DepthTexture,LessEqualCompare,LinearFilter,Matrix4,MeshDepthMaterial,
 OrthographicCamera,RedFormat,Vector3,WebGLRenderTarget
} from 'three'

const unit=new Matrix4().set(.5,0,0,.5,0,.5,0,.5,0,0,.5,.5,0,0,0,1)
const north=new Vector3(0,0,-1)

// The map is anchored in Earth coordinates, not to either camera.
// It includes only already selected, resident open-data structures.
export class CityShadows{
 constructor(){
  this.depth=new MeshDepthMaterial({colorWrite:false})
  this.camera=new OrthographicCamera()
  this.projection=new Matrix4()
  this.matrix=new Matrix4()
  this.settings=new Vector3()
  this.captures=0
 }
 get bytes(){return this.target?this.target.width**2*5:0}
 forEye(frame,camera){
  return this.matrix.copy(this.projection).multiply(frame.toEarth).multiply(camera.matrixWorld)
 }
 update(renderer,scene,{frame,sun,agl,height,now,streaming}){
  this.pending=false
  if(sun.z<=.09||agl>4200||!scene.children.length){
   this.clear()
   return
  }
  const size=height<660?1024:2048
  const radius=Math.max(1150,Math.min(5400,3.1*agl+680))
  const anchor=frame.center.clone().addScaledVector(frame.up,-agl)
  const light=new Vector3(sun.x,sun.z,-sun.y).normalize()
  const direction=light.clone().transformDirection(frame.toEarth)
  const casters=scene.children
  if(this.target&&this.target.width===size&&this.origin&&anchor.distanceTo(this.origin)<.19*radius&&
     Math.abs(this.radius-radius)<.2*radius&&this.direction.dot(direction)>.999975){
   if(this.members.size===casters.length&&casters.every(mesh=>this.members.has(mesh.id)))return
   // Coalesce city tiles arriving in a burst. The last change still gets
   // a pass in a paused scene even when no more network activity follows.
   if(now-this.time<(streaming?780:165)){this.pending=true;return}
  }
  if(!this.target||this.target.width!==size){
   this.clear()
   const depthTexture=new DepthTexture(size,size)
   depthTexture.compareFunction=LessEqualCompare
   depthTexture.minFilter=depthTexture.magFilter=LinearFilter
   this.target=new WebGLRenderTarget(size,size,{format:RedFormat,depthTexture})
  }
  const camera=this.camera,range=radius*2+1800
  Object.assign(camera,{left:-radius,right:radius,top:radius,bottom:-radius,near:1,far:range*2})
  camera.up.copy(north)
  camera.position.copy(light).multiplyScalar(range)
  camera.position.y-=agl
  camera.lookAt(0,-agl,0)
  camera.updateMatrixWorld()
  camera.updateProjectionMatrix()
  // Snap the projected Earth origin to a texel. Subpixel motion between
  // updates would otherwise crawl across the edges of parked buildings.
  const clip=camera.projectionMatrix.clone().multiply(camera.matrixWorldInverse).multiply(frame.toLocal)
  for(const i of [12,13]){
   const d=clip.elements[i]*size*.5
   camera.projectionMatrix.elements[i]+=(Math.round(d)-d)*2/size
  }
  camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert()
  const previous=renderer.getRenderTarget(),before=scene.overrideMaterial
  try{
   scene.overrideMaterial=this.depth
   renderer.setRenderTarget(this.target)
   renderer.clear()
   renderer.render(scene,camera)
  }finally{
   scene.overrideMaterial=before
   renderer.setRenderTarget(previous)
  }
  this.projection.copy(unit).multiply(camera.projectionMatrix).multiply(camera.matrixWorldInverse).multiply(frame.toLocal)
  this.settings.set(1/size,(radius*2/size+.54)/(2*range-1),Math.min(.36,(sun.z-.09)*2))
  this.members=new Set(casters.map(mesh=>mesh.id))
  this.origin=anchor;this.radius=radius;this.direction=direction
  this.time=now
  this.captures++
 }
 clear(){
  this.target?.dispose()
  this.target=null
  this.settings.set(0,0,0)
  this.origin=null
  this.pending=false
 }
 dispose(){
  this.clear()
  this.depth.dispose()
 }
}
