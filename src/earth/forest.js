import {
 BufferGeometry,CylinderGeometry,DataTexture,Float32BufferAttribute,IcosahedronGeometry,
 LinearFilter,LinearMipmapLinearFilter,ShaderMaterial,Vector3
} from 'three'
import {instances} from './instances.js'

// A repeatable cluster of sprigs. The same tiny colour and coverage
// texture is shared across all species, distances and views.
const n=192
let pixels
function sprigs(){
 const data=new Uint8Array(n*n*4)
 let state=612041
 const random=()=>((state=Math.imul(state,1664525)+1013904223)>>>0)/4294967296
 const patch=(x,y,r,tone)=>{
  for(let j=Math.floor(y-r);j<=y+r;j++)for(let i=Math.floor(x-r);i<=x+r;i++){
   const radius=((i-x)**2+(j-y)**2)/(r*r)
   if(radius>1||i<=0||j<=0||i>=n-1||j>=n-1)continue
   const k=4*(i+j*n)
   const light=tone*(.52+.48*(1-radius))*(.76+.35*random())
   data[k]=Math.max(data[k],Math.min(255,light))
   data[k+1]=random()*255
   data[k+2]=random()*255
   data[k+3]=255
  }
 }
 for(let i=0;i<44;i++){
  const a=6.283*random(),d=64*Math.sqrt(random())
  const x=n/2+d*Math.cos(a),y=n/2+d*Math.sin(a)
  const tint=118+100*random()
  const size=14+11*random()
  for(let j=0;j<12;j++){
   const b=6.283*random(),s=size*Math.sqrt(random())
   const cx=x+s*Math.cos(b),cy=y+s*Math.sin(b)
   const light=tint*(.7+.45*random())
   for(let k=0;k<21;k++){
    const turn=random()*6.283,r=9*Math.sqrt(random())
    patch(cx+r*Math.cos(turn),cy+r*Math.sin(turn),1+2.3*random(),light)
   }
  }
 }
 return data
}
function foliage(){
 const texture=new DataTexture(pixels??=sprigs(),n,n)
 texture.generateMipmaps=true
 texture.magFilter=LinearFilter
 texture.minFilter=LinearMipmapLinearFilter
 texture.needsUpdate=true
 return texture
}

// Each cluster has a permanent orientation relative to the tree, including
// inclined boughs seen by the overhead camera. Nothing faces the viewer.
function tree(near,shadow=false){
 const positions=[],normals=[],texcoords=[]
 const part=(geometry,offset,r,h)=>{
  const g=geometry.index?geometry.toNonIndexed():geometry
  const p=g.getAttribute('position'),n=g.getAttribute('normal')
  for(let i=0;i<p.count;i++){
   positions.push(p.getX(i)*r,p.getY(i)*h+offset,p.getZ(i)*r)
   normals.push(n.getX(i),n.getY(i),n.getZ(i))
   texcoords.push(-1,-1)
  }
  if(g!==geometry)g.dispose()
  geometry.dispose()
 }
 part(new CylinderGeometry(.43,1,1,near?5:3,1,true),.274,.051,.655)
 const cluster=(angle,offset,y,w,h,lean)=>{
  const x=Math.cos(angle),z=Math.sin(angle)
  for(const k of [0,2,1,2,3,1]){
   const a=(k%2)*2-1,b=(k>>1)*2-1
   const d=offset-lean*b
   positions.push(d*x-z*a*w,y+b*h,d*z+x*a*w)
   normals.push(x*.65-z*a,.5+b+lean,z*.65+x*a)
   texcoords.push(k%2,k>>1)
  }
 }
 if(shadow){
  // A depth-only pass does not have to draw every translucent edge.
  part(new IcosahedronGeometry(1,0),.602,1.06,.43)
 }else if(near){
  for(let i=0;i<7;i++)cluster(i*2*Math.PI/7,.53,.51+Math.sin(2.8*i)*.066,.68,.256,.16)
  for(let i=0;i<5;i++)cluster(i*2*Math.PI/5+.31,.48,.692+Math.cos(2.1*i)*.057,.66,.237,.32)
  for(let i=0;i<3;i++)cluster(i*2*Math.PI/3+.83,.23,.832,.603,.168,.44)
 }else{
  for(let i=0;i<5;i++)cluster(i*2*Math.PI/5,.34,.563,1.02,.395,.23)
  for(let i=0;i<3;i++)cluster(i*2*Math.PI/3+.7,.24,.77,.78,.23,.52)
 }
 const geometry=new BufferGeometry()
 geometry.setAttribute('position',new Float32BufferAttribute(positions,3))
 geometry.setAttribute('normal',new Float32BufferAttribute(normals,3))
 geometry.setAttribute('uv',new Float32BufferAttribute(texcoords,2))
 return geometry
}

function leaves(){
 return new ShaderMaterial({
  uniforms:{clusters:{value:foliage()},logFar:{value:1},sunEye:{value:new Vector3()}},
  toneMapped:false,
  vertexShader:`
   varying vec3 eye,paint,face;
   varying vec2 st;
   varying float height;
   void main(){
    vec3 p=position;
    st=uv;
    paint=instanceColor;
    if(uv.x>=0.){
     float branch=dot(position,vec3(6.,21.,-7.))+paint.g*122.;
     p.xz*=1.+.10*sin(branch);
     p.y+=.034*cos(branch)+.045*position.z*(paint.r*7.-2.);
     if(fract(paint.b*28.)>.5)st.x=1.-st.x;
    }
    height=p.y;
    eye=(modelViewMatrix*instanceMatrix*vec4(p,1.)).xyz;
    // Light a continuous volume. Independent normals on intersecting
    // cards would put a hard white cross on top of every crown.
    vec3 radial=uv.x<0.?normal:vec3(p.x,p.y-.54,p.z);
    face=normalMatrix*mat3(instanceMatrix)*radial;
    gl_Position=projectionMatrix*vec4(eye,1.);
   }`,
  fragmentShader:`
   varying vec3 eye,paint,face;
   varying vec2 st;
   varying float height;
   uniform vec3 sunEye;
   uniform float logFar;
   uniform sampler2D clusters;
   void main(){
    vec3 n=normalize(face);
    float diffuse=max(0.,dot(n,sunEye));
    vec3 rgb;
    if(st.x<0.)rgb=vec3(.135,.116,.084)*(.72+.54*diffuse);
    else{
     vec4 leaf=texture2D(clusters,st,-.45);
     if(leaf.a<.48)discard;
     vec3 grain=leaf.rgb/leaf.a;
     float light=.57+.83*grain.r+.34*(grain.g-.5);
     float fill=.59+.53*smoothstep(.22,.92,height);
     rgb=paint*light*fill*(.63+.74*diffuse);
    }
    gl_FragDepth=log2(1.-eye.z)/logFar;
    gl_FragColor=vec4(rgb,0.);
   }`
 })
}

export class Forest{
 constructor(){
  this.low=tree(false)
  this.high=tree(true)
  this.shadow=tree(false,true)
  this.material=leaves()
 }
 make(data){return instances(data,this.low,this.material)}
 caster(item){
  item.mesh.geometry=this.shadow
  return item.mesh
 }
 detail(item,pixels,overhead){
  // Remember the transition independently for the two camera lenses.
  const key=overhead?'nearGlobe':'nearFlight'
  if(pixels>14)item[key]=true
  if(pixels<10)item[key]=false
  item.mesh.geometry=item[key]?this.high:this.low
 }
 dispose(){
  this.low.dispose()
  this.high.dispose()
  this.shadow.dispose()
  this.material.uniforms.clusters.value.dispose()
  this.material.dispose()
 }
}
