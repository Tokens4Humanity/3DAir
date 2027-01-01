import {
 BoxGeometry,Color,Frustum,InstancedMesh,Matrix4,ShaderMaterial,Sphere,Vector3
} from 'three'
import {ecef,localFrame} from './geodesy.js'
import {crossings} from './crossings.js'

export function bridgeFrame({west,east,geoid}){
 const a=ecef(...west,geoid),b=ecef(...east,geoid)
 const span=a.distanceTo(b)
 const along=b.clone().sub(a).normalize()
 const {up}=localFrame({lat:(west[0]+east[0])*.5,lon:(west[1]+east[1])*.5},geoid)
 const across=new Vector3().crossVectors(along,up).normalize()
 const center=a.lerp(b,.5)
 const transform=new Matrix4().makeBasis(along,up,across).setPosition(center)
 return {span,transform,center}
}

function finish(){
 return new ShaderMaterial({
  uniforms:{logFar:{value:1},sunEye:{value:new Vector3()}},toneMapped:false,
  vertexShader:`
   varying vec3 eyePoint,paint,local;
   void main(){
    paint=instanceColor;
    local=(instanceMatrix*vec4(position,1.)).xyz;
    eyePoint=(modelViewMatrix*vec4(local,1.)).xyz;
    gl_Position=projectionMatrix*vec4(eyePoint,1.);
   }`,
  fragmentShader:`
   uniform vec3 sunEye;
   uniform float logFar;
   varying vec3 eyePoint,paint,local;
   void main(){
    vec3 normal=normalize(cross(dFdx(eyePoint),dFdy(eyePoint)));
    float diffuse=max(.0,dot(normal,sunEye));
    gl_FragDepth=log2(1.-eyePoint.z)/logFar;
    vec3 rgb=paint*(.65+.55*diffuse);
    if(paint.r>paint.b+.09&&paint.r<.9){
     vec2 masonry=vec2(local.x+local.z,local.y)*vec2(.58,1.15);
     masonry.x+=.5*mod(floor(masonry.y),2.);
     vec2 seam=abs(fract(masonry)-.5);
     float joint=max(seam.x,seam.y);
     rgb*=1.-.23*smoothstep(.42,.5,joint)*(1.-smoothstep(.25,1.,fwidth(local.y)));
    }
    gl_FragColor=vec4(rgb,step(.95,paint.r));
   }`
 })
}

// Beams share a box. One draw per crossing. The instance buffer starts
// with the silhouette, then carries the cables, then the smallest parts.
export function makeBridge(c){
 const {span,transform}=bridgeFrame(c)
 const half=span*.5,r=c.deck*.5,t=c.height
 const steel=c.steel??0x968572,stone=0xab9b84,road=0x767677
 const sections=[[],[],[]]
 const beam=(level,a,b,depth,width,color)=>{
  const from=new Vector3(...a),to=new Vector3(...b),x=to.clone().sub(from)
  const length=x.length()
  if(length<.01)return
  x.normalize()
  const z=new Vector3().crossVectors(x,Math.abs(x.y)>.99?new Vector3(0,0,1):new Vector3(0,1,0)).normalize()
  const y=new Vector3().crossVectors(z,x)
  const matrix=new Matrix4().makeBasis(x.multiplyScalar(length),y.multiplyScalar(depth),
   z.multiplyScalar(width)).setPosition(from.lerp(to,.5))
  sections[level].push({matrix,color})
 }
 const deck=x=>{
  const run=c.runs[x<0?0:1]
  const v=Math.min(1,Math.abs(x)/half)
  const u=Math.max(0,(Math.abs(x)-half)/(run-half))
  return c.clearance-2*v*v-32*Math.pow(u,1.55)
 }
 for(const sign of [-1,1]){
  const x=sign*half
  // Masonry portals and a steel lattice have different silhouettes.
  if(c.stone){
   beam(0,[x,-6,0],[x,deck(x),0],r*2+10,14,stone)
   beam(1,[x,-1,0],[x,5,0],r*2+14,18,0x867c70)
   beam(1,[x,deck(x)-2,0],[x,deck(x)+1,0],r*2+12,16,0xc1b19e)
   for(const z of [-r-2,0,r+2]){
    beam(0,[x,deck(x),z],[x,t,z],4.4,10,stone)
    beam(1,[x,t-3,z],[x,t,z],5.2,12,0xc1b19e)
   }
   for(const z of [-r-2,0])for(const d of [0,1]){
    beam(1,[x,deck(x)+19,z+d*(r+2)],[x,t-8,z+(r+2)*.5],3.7,10,stone)
   }
   beam(0,[x,t-5,-r-4],[x,t-5,r+4],8,10,stone)
  }else{
   beam(0,[x,-6,0],[x,9,0],2*r+11,17,stone)
   beam(1,[x,8,0],[x,10,0],2*r+13,19,0xc1b19e)
   for(const z of [-r,r])beam(0,[x,8,z],[x,t,z],4.7,6,steel)
   for(const h of [12,deck(x),t-19,t-3]){
    beam(0,[x,h,-r],[x,h,r],3.3,5,steel)
   }
   for(const [h,k] of [[12,deck(x)],[t-19,t-3]])for(const z of [-r,r]){
    beam(1,[x,h,z],[x,k,-z],1.9,2.4,steel)
   }
  }
  for(const z of [-r,r])beam(2,[x,t,z],[x,t+1,z],1.6,1.6,0xffb596)
  const run=c.runs[sign<0?0:1]
  for(let i=0;i<30;i++){
   const a=sign*i*run/30,b=sign*(i+1)*run/30
   const girder=(level,z,height,depth,width,color)=>
    beam(level,[a,deck(a)+height,z],[b,deck(b)+height,z],depth,width,color)
   girder(0,0,1.6,3.2,2*r,road)
   girder(1,0,3.5,.8,.9,0xc6bd9b)
   for(const z of [-r,r]){
    girder(1,z,3.7,1.4,1.1,steel)
    if(!c.stone){
     girder(1,z,8,1.2,1.1,steel)
     beam(2,[a,deck(a)+3,z],[b,deck(b)+8,z],.75,.82,steel)
    }
    if(i%2===0)beam(2,[a,deck(a)+4,z],[a,deck(a)+5,z],.81,.81,0xffdfae)
   }
   if(Math.abs(a)>half+100&&i%3===0){
    beam(0,[a,-4,0],[a,deck(a),0],r*1.5,5,stone)
   }
  }
  const anchorage=Math.min(run-30,half+275)
  const cable=x=>x<=half?c.clearance+10+(t-c.clearance-12)*(x/half)**2:
   t-2-(t-deck(sign*anchorage)-9)*Math.pow((x-half)/(anchorage-half),.83)
  for(const [start,end] of [[0,half],[half,anchorage]])for(let i=0;i<22;i++){
   const a=start+i*(end-start)/22,b=start+(i+1)*(end-start)/22
   for(const z of [-r,r]){
    beam(1,[sign*a,cable(a),z],[sign*b,cable(b),z],1.45,1.45,steel)
    beam(2,[sign*a,deck(sign*a)+3,z],[sign*a,cable(a),z],.34,.34,steel)
    if(c.stone&&i<17&&i%3===0){
     beam(2,[x,t-6,z],[sign*a,deck(sign*a)+4,z],.42,.42,steel)
    }
   }
  }
 }
 const components=sections.flat()
 const mesh=new InstancedMesh(new BoxGeometry(),finish(),components.length)
 mesh.name=c.name+' Bridge'
 mesh.matrix.copy(transform)
 mesh.matrixAutoUpdate=false
 mesh.frustumCulled=false
 const paint=new Color()
 for(const [index,{matrix,color}] of components.entries()){
  mesh.setMatrixAt(index,matrix)
  mesh.setColorAt(index,paint.setRGB((color>>16)/255,(color>>8&255)/255,(color&255)/255))
 }
 const counts=[sections[0].length,sections[0].length+sections[1].length,components.length]
 return {mesh,counts}
}

export class Bridges{
 constructor(){
  this.entries=crossings.map(spec=>{
   const {center,span}=bridgeFrame(spec)
   return {spec,span,bounds:new Sphere(center,Math.max(...spec.runs)+5)}
  })
  this.bytes=0
 }
 add(scene,view,height,sunEye){
  let count=0
  const frustum=new Frustum().setFromProjectionMatrix(view.clip)
  for(const entry of this.entries){
   const {spec,bounds,span}=entry
   const range=Math.max(1,view.eye.distanceTo(bounds.center)-bounds.radius)
   const pixels=span*height/(2*Math.tan(.5*view.fovy)*range)
   if(pixels<28||!frustum.intersectsSphere(bounds))continue
   if(!entry.model){
    entry.model=makeBridge(spec)
    this.bytes+=entry.model.counts[2]*19*4*2
   }
   const {mesh,counts}=entry.model
   mesh.count=counts[pixels<82?0:pixels<220?1:2]
   mesh.material.uniforms.sunEye.value.copy(sunEye)
   mesh.material.uniforms.logFar.value=Math.log2(1+view.camera.far)
   scene.add(mesh)
   count++
  }
  return count
 }
 dispose(){
  for(const entry of this.entries){
   if(!entry.model)continue
   const {mesh}=entry.model
   mesh.removeFromParent()
   mesh.dispose()
   mesh.geometry.dispose()
   mesh.material.dispose()
   entry.model=null
  }
  this.bytes=0
 }
}
