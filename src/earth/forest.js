import {
 BufferGeometry,CylinderGeometry,DataTexture,Float32BufferAttribute,IcosahedronGeometry,
 LinearFilter,LinearMipmapLinearFilter,RepeatWrapping,
 InstancedBufferAttribute,InstancedMesh,ShaderMaterial,Vector3
} from 'three'

function tree(near){
 const positions=[],normals=[],leaves=[]
 const add=(part,x,y,z,wide,tall,leaf)=>{
  const points=part.getAttribute('position')
  for(let i=0;i<points.count;i++){
   const a=points.getX(i),b=points.getY(i),c=points.getZ(i)
   positions.push(x+wide*a,y+tall*b,z+wide*c)
   normals.push(a,b,c)
   leaves.push(leaf)
  }
  part.dispose()
 }
 const crown=(x,y,z,w,h)=>add(new IcosahedronGeometry(1,0),x,y,z,w,h,1)
 if(near){
  add(new CylinderGeometry(.5,1,1,5,1,true).toNonIndexed(),0,.19,0,.067,.52,0)
  crown(-.07,.77,.12,.81,.26)
  crown(.4,.624,.29,.69,.29)
  crown(-.42,.55,.28,.72,.30)
  crown(.06,.61,-.42,.73,.33)
  crown(-.53,.72,-.23,.5,.23)
 }else crown(0,.63,0,1.12,.42)
 const geometry=new BufferGeometry()
 geometry.setAttribute('position',new Float32BufferAttribute(positions,3))
 geometry.setAttribute('normal',new Float32BufferAttribute(normals,3))
 geometry.setAttribute('leaf',new Float32BufferAttribute(leaves,1))
 return geometry
}

// Mottling is fixed on each branch, independent of camera angle. The
// detail fades before the cell pattern becomes smaller than a pixel.
function leaves(){
 const texels=new Uint8Array(64*64*4)
 let seed=612041
 for(let i=0;i<texels.length;i++){
  seed=(Math.imul(seed,1664525)+1013904223)>>>0
  texels[i]=seed>>>24
 }
 const clusters=new DataTexture(texels,64,64)
 clusters.wrapS=clusters.wrapT=RepeatWrapping
 clusters.generateMipmaps=true
 clusters.magFilter=LinearFilter
 clusters.minFilter=LinearMipmapLinearFilter
 clusters.needsUpdate=true
 return new ShaderMaterial({
  uniforms:{clusters:{value:clusters},logFar:{value:1},sunEye:{value:new Vector3()}},toneMapped:false,
  vertexShader:`
   attribute float leaf;
   varying vec3 eye,paint,local,face;
   varying float foliage;
   void main(){
    paint=instanceColor;
    foliage=leaf;
    local=position;
    float twist=sin(46.*paint.r+19.*position.y);
    float shape=sin(dot(position,vec3(12.,14.,-9.))+paint.g*84.);
    local.xz*=1.+leaf*(.08*twist+.1*shape);
    local.y+=leaf*(.047*shape+.048*position.x*twist);
    eye=(modelViewMatrix*instanceMatrix*vec4(local,1.)).xyz;
    mat3 axes=mat3(instanceMatrix);
    face=normalMatrix*normalize(axes*(normal/vec3(dot(axes[0],axes[0]),dot(axes[1],axes[1]),dot(axes[2],axes[2]))));
    gl_Position=projectionMatrix*vec4(eye,1.);
   }`,
  fragmentShader:`
   varying vec3 eye,paint,local,face;
   varying float foliage;
   uniform vec3 sunEye;
   uniform float logFar;
   uniform sampler2D clusters;
   void main(){
    vec3 n=normalize(face);
    float diffuse=max(0.,dot(n,sunEye));
    vec3 st=local*vec3(1.,2.3,1.)+paint*71.;
    vec4 grain=texture2D(clusters,st.xy*.24)*.36+texture2D(clusters,st.zy*.32)*.29+
     texture2D(clusters,st.xz*.6)*.35;
    float edge=abs(dot(n,normalize(eye)));
    float detail=1.-smoothstep(.03,.17,length(fwidth(local)));
    // Cut a ragged edge only on resolved leaves. Never dither in screen
    // coordinates, which would make the crown shimmer during a turn.
    if(foliage>.5&&detail*(.64-grain.g)>edge*.57)discard;
    float scatter=.66+.66*grain.b+.91*(grain.r-.5);
    vec3 leaf=paint*(.76+.63*diffuse)*(.74+.43*smoothstep(.27,.88,local.y));
    leaf*=mix(1.,scatter,detail);
    vec3 rgb=mix(vec3(.19,.15,.105),leaf,foliage);
    gl_FragDepth=log2(1.-eye.z)/logFar;
    gl_FragColor=vec4(rgb,0.);
   }`
 })
}

export class Forest{
 constructor(){
  this.low=tree(false)
  this.high=tree(true)
  this.material=leaves()
 }
 make({count,matrices,colors,transform}){
  if(!count)return {count:0,bytes:0,dispose(){}}
  const mesh=new InstancedMesh(this.low,this.material,count)
  mesh.instanceMatrix.array=matrices
  mesh.instanceColor=new InstancedBufferAttribute(colors,3,true)
  mesh.matrix.fromArray(transform)
  mesh.matrixAutoUpdate=false
  mesh.frustumCulled=false
  const bytes=2*(matrices.byteLength+colors.byteLength)
  return {mesh,bytes,count,dispose(){mesh.removeFromParent();mesh.dispose()}}
 }
 detail(item,pixels){
  const mesh=item.mesh
  // Hysteresis prevents switching back and forth on a shallow turn.
  if(pixels>14)mesh.geometry=this.high
  if(pixels<10)mesh.geometry=this.low
 }
 dispose(){
  this.low.dispose()
  this.high.dispose()
  this.material.uniforms.clusters.value.dispose()
  this.material.dispose()
 }
}
