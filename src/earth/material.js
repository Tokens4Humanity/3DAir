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
 attribute vec4 paint;
 varying vec2 wallPosition;
 varying vec4 buildingColor;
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
 varying vec4 buildingColor;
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
   rgb=mix(rgb,buildingColor.rgb,.08)*(.93+.14*sun);
  }else{
   float style=buildingColor.a*(255./64.);
   float seed=fract(style);
   bool industrial=style>=1.&&style<2.;
   bool tower=style>=3.;
   vec2 period=industrial?vec2(6.2+1.6*seed,7.5):vec2(2.5+seed,3.25);
   vec2 cell=wallPosition/period;
   vec2 grid=abs(fract(cell)-.5);
   vec2 stepSize=max(fwidth(cell),vec2(.01));
   vec2 size=industrial?vec2(.28,.27):tower?vec2(.415,.36):vec2(.235,.26);
   vec2 pane=1.-smoothstep(size-.5*stepSize,size+.5*stepSize,grid);
   float glass=mix(pane.x*pane.y,4.*size.x*size.y,smoothstep(.4,1.2,max(stepSize.x,stepSize.y)));
   float noise=fract(sin(dot(floor(cell),vec2(25.29,38.35))+seed)*8513.7);
   vec3 plaster=mix(buildingColor.rgb,rgb,.14)*(.78+.36*seed);
   vec3 glassColor=mix(vec3(.19,.25,.32),vec3(.44,.54,.65),seed)*(.84+noise*.23);
   if(industrial){
    // Most low, broad footprints have sheet-metal walls. Give them
    // occasional ground-level loading bays instead of office glazing.
    float seam=1.-smoothstep(.005,.025+stepSize.x,grid.x);
    plaster*=1.-.08*seam;
    glass*=step(.55,noise)*(1.-smoothstep(6.,8.,wallPosition.y));
    glassColor=plaster*(.48+.43*seed);
   }else if(tower){
    float band=fract(cell.y);
    plaster*=.86+.14*smoothstep(.07,.2,band);
   }
   rgb=mix(plaster,glassColor,glass)*(.64+.48*sun);
   rgb*=.68+.32*smoothstep(1.,10.,wallPosition.y);
   light=glass*step(.78,noise)*(1.-smoothstep(1200.,5700.,-eyePoint.z));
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
  geometry.setAttribute('paint',new BufferAttribute(color,4,true))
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
 const bytes=2*arrays+(data.heights?.byteLength??0)+(map?Math.ceil(image.width*image.height*4*(1+4/3)):0)
 return {bytes,map,mesh,uniforms,crop,source,count,estimated,
  low:data.low,high:data.high,heights:data.heights,
  dispose(){
   mesh.removeFromParent()
   geometry.dispose()
   material.dispose()
   map?.dispose()
   image?.close()
  }}
}
