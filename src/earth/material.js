import {
 BufferAttribute,BufferGeometry,Mesh,ShaderMaterial,Texture,Vector3
} from 'three'

// Carry eye distance through rasterization, then encode logarithmic depth
// per fragment. The atmosphere decodes exactly the same distance in metres.
const vertex=`
varying vec2 tileUv;
varying vec3 eyePoint;
#ifdef STRUCTURES
 attribute vec2 wall;
 attribute vec3 paint;
 varying vec2 wallPosition;
 varying vec3 buildingColor;
#endif
void main(){
 tileUv=uv;
 eyePoint=(modelViewMatrix*vec4(position,1.)).xyz;
 gl_Position=projectionMatrix*vec4(eyePoint,1.);
 #ifdef STRUCTURES
  wallPosition=wall;
  buildingColor=paint;
 #endif
}
`

const fragment=`
uniform sampler2D ortho;
uniform vec3 crop;
uniform float logFar;
varying vec2 tileUv;
varying vec3 eyePoint;
#ifdef STRUCTURES
 uniform vec3 sunEye;
 varying vec2 wallPosition;
 varying vec3 buildingColor;
#endif
void main(){
 vec3 rgb=texture2D(ortho,crop.xy+tileUv*crop.z).rgb;
 float light=0.;
 #ifdef STRUCTURES
  // Adjacent vector tiles may carry a small buffer of the same polygon.
  if(any(lessThan(tileUv,vec2(0.)))||any(greaterThan(tileUv,vec2(1.))))discard;
  vec3 normal=normalize(cross(dFdx(eyePoint),dFdy(eyePoint)));
  float sun=max(0.,dot(normal,sunEye));
  if(wallPosition.y<0.){
   rgb=mix(rgb,buildingColor,.18)*(.90+.15*sun);
  }else{
   vec2 cell=wallPosition/vec2(2.7,3.25);
   vec2 grid=abs(fract(cell)-.5);
   vec2 stepSize=max(fwidth(cell),vec2(.01));
   vec2 pane=1.-smoothstep(vec2(.32,.28)-.5*stepSize,vec2(.32,.28)+.5*stepSize,grid);
   float glass=mix(pane.x*pane.y,.30,smoothstep(.4,1.2,max(stepSize.x,stepSize.y)));
   vec3 plaster=mix(buildingColor,rgb,.20);
   rgb=mix(plaster,vec3(.25,.35,.43)+sun*.11,glass)*(.65+.44*sun);
   rgb*=.70+.30*smoothstep(0.,7.,wallPosition.y);
   light=glass*step(.78,fract(sin(dot(floor(cell),vec2(25.29,38.35)))*8513.7))*
    (1.-smoothstep(1200.,5700.,-eyePoint.z));
  }
 #endif
 gl_FragDepth=log2(1.-eyePoint.z)/logFar;
 gl_FragColor=vec4(rgb,light);
}
`

export function makeTile(data,structures){
 const {image,positions,uv,indices,color,wall,source,count=0,estimated=0}=data
 if(!image&&!count)return {bytes:0,dispose(){}}
 const geometry=new BufferGeometry()
 geometry.setAttribute('position',new BufferAttribute(positions,3))
 geometry.setAttribute('uv',new BufferAttribute(uv,2))
 geometry.setIndex(new BufferAttribute(indices,1))
 if(structures){
  geometry.setAttribute('wall',new BufferAttribute(wall,2))
  geometry.setAttribute('paint',new BufferAttribute(color,3,true))
 }
 const map=image?new Texture(image):null
 if(map){
  map.flipY=false
  map.anisotropy=8
  map.needsUpdate=true
 }
 const crop=new Vector3().fromArray(data.crop??[0,0,1])
 const uniforms={ortho:{value:map},crop:{value:crop},logFar:{value:1},sunEye:{value:new Vector3()}}
 const material=new ShaderMaterial({vertexShader:vertex,fragmentShader:fragment,uniforms,
  defines:structures?{STRUCTURES:1}:{},toneMapped:false})
 const mesh=new Mesh(geometry,material)
 mesh.position.copy(data.center)
 mesh.updateMatrix()
 mesh.matrixAutoUpdate=false
 // Coverage has already culled these tiles in Earth coordinates.
 mesh.frustumCulled=false
 const arrays=Object.values(geometry.attributes).reduce((sum,a)=>sum+a.array.byteLength,indices.byteLength)
 const bytes=2*arrays+(map?Math.ceil(image.width*image.height*4*(1+4/3)):0)
 return {bytes,map,mesh,uniforms,crop,source,count,estimated,
  low:data.low,high:data.high,
  dispose(){
   mesh.removeFromParent()
   geometry.dispose()
   material.dispose()
   map?.dispose()
   image?.close()
  }}
}
