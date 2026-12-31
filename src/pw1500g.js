// The front module is made in Blender, at the rim of the open A220 mesh.
// Local Z goes aft along the shaft. Never scale the fan with a paint kit.
import * as T from 'three'

let pending
function model(){
 return pending??=fetch('/materials/pw1500g.json').then(r=>{
  if(!r.ok)throw Error('Missing A220 fan assembly')
  return r.json()
 }).catch(e=>{pending=null;throw e})
}
function buffer(xyz,indices){
 const geometry=new T.BufferGeometry()
 geometry.setAttribute('position',new T.Float32BufferAttribute(xyz,3))
 geometry.setIndex(indices);geometry.computeVertexNormals()
 geometry.computeBoundingBox();geometry.computeBoundingSphere()
 return geometry
}
const tau=2*Math.PI
export function fanRotor({count,blade}){
 const xyz=[],index=[],chord=[]
 for(let j=0;j<count;j++){
  const t=tau*j/count,c=Math.cos(t),s=Math.sin(t),n=xyz.length/3
  for(let i=0;i<blade.xyz.length;i+=3){
   const x=blade.xyz[i],y=blade.xyz[i+1]
   xyz.push(c*x-s*y,c*y+s*x,blade.xyz[i+2])
  }
  for(const p of blade.triangles)index.push(p+n)
  chord.push(...blade.chord)
 }
 const g=buffer(xyz,index)
 g.setAttribute('bladeChord',new T.Float32BufferAttribute(chord,1))
 return g
}
export function shell(path,N,inward,rim){
 const xyz=[],tri=[]
 // Match the exact straight edge between every pair of original vertices,
 // then blend the 32-sided source out into a smooth rolled leading edge.
 const point=(r,t,z)=>new T.Vector3(r*Math.cos(t),r*Math.sin(t),z)
 for(let i=0;i<path.length;i++){
  const [radius,z]=path[i]
  for(let j=0;j<N;j++){
   const a=tau*j/N
   const v=point(radius,a,z)
   if(rim&&i<6){
    const t=j*rim.length/N,k=Math.floor(t)
    const p=rim[k].clone().lerp(rim[(k+1)%rim.length],t-k)
    v.addScaledVector(p.sub(point(path[0][0],a,path[0][1])),(1-i/6)**2)
   }
   xyz.push(v.x,v.y,v.z)
   if(i){
    const q=(i-1)*N+j,p=(i-1)*N+(j+1)%N
    if(inward)tri.push(p,q,q+N,p,q+N,p+N)
    else tri.push(q,p,p+N,q,p+N,q+N)
   }
  }
 }
 return buffer(xyz,tri)
}
function finish(key,color,metalness,roughness){
 const m=new T.MeshStandardMaterial({name:'PW1500G '+key,color,metalness,roughness,side:T.DoubleSide})
 m.userData={fanPart:true,pwProfile:key}
 return m
}
export async function a220Engines(scene,meta,key){
 const data=await model()
 const rims=data.mounts[key]
 if(!rims)throw Error('A220 inlet geometry mismatch')
 const axes=meta.motions.map((m,i)=>({...m,i})).filter(m=>m.t==='s').sort((a,b)=>a.p[0]-b.p[0])
 if(axes.length!==2)throw Error('Expected two A220 fan axes')
 const front=rims.map(ps=>ps.reduce((a,p)=>a+p[2],0)/ps.length-.2)
 // Retain the source cowling, its paint and the aft-facing exhaust.
 // The original fan plane sat almost level with the leading edge. Remove
 // its hidden backing faces before setting the new swept blades deeper.
 const removed=[]
 scene.traverse(n=>{
  if(!n.isMesh||!n.material.name.includes('PW1500G'))return
  const name=n.material.name
  if(/rolled inlet|titanium fan blades|spinner/.test(name)){removed.push(n);return}
  const g=n.geometry,{position:p}=g.attributes,ix=g.index
  const keep=[]
  for(let i=0;i<ix.count;i+=3){
   const a=ix.getX(i),b=ix.getX(i+1),c=ix.getX(i+2)
   const z=Math.max(p.getZ(a),p.getZ(b),p.getZ(c))*n.scale.z+n.position.z
   if(z>front[0]+1.03)keep.push(a,b,c)
  }
  g.setIndex(keep)
  // Both the inner shell and the long outer triangles leading to the
  // nozzle must start aft of the rotating assembly.
  const copy=new T.Float32BufferAttribute(new Float32Array(p.count*3),3)
  const z=(Math.max(...front)+1.068-n.position.z)/n.scale.z
  for(let j=0;j<p.count;j++){
   copy.setXYZ(j,p.getX(j),p.getY(j),Math.max(z,p.getZ(j)))
  }
  g.setAttribute('position',copy);g.computeBoundingBox();g.computeBoundingSphere()
  n.material=finish('nozzle',0x373d42,.45,.54)
 })
 for(const n of removed){n.removeFromParent();n.geometry.dispose();n.material.dispose()}
 const rotor=fanRotor(data),cap=shell(data.cap,data.segments,false)
 const liner=shell(data.liner,data.segments,true)
 const disk=new T.CircleGeometry(.282,96)
 const silver=finish('lip',0xced1d4,.75,.286),tile=finish('liner',0x61666b,.32,.54)
 const blade=finish('blades',0x565e65,.39,.39),paint=finish('spinner',0x33373f,.29,.315)
 const black=finish('back',0x101419,.13,.63)
 return axes.map(({a,p,i},side)=>{
  const center=new T.Vector3(...p).addScaledVector(new T.Vector3(...a),(front[side]-p[2])/a[2])
  const dir=new T.Vector3(...a).normalize().negate()
  const turn=new T.Quaternion().setFromUnitVectors(new T.Vector3(0,0,1),dir)
  const inverse=turn.clone().invert()
  const edge=rims[side].map(v=>new T.Vector3(...v).sub(center).applyQuaternion(inverse))
  const place=(geometry,material,spin=false,dz=0)=>{
   const n=new T.Mesh(geometry,material)
   n.name=material.name
   n.position.copy(center).addScaledVector(dir,dz)
   n.quaternion.copy(turn)
   if(spin)n.userData.m=[i]
   scene.add(n)
  }
  place(shell(data.lip,data.segments,true,edge),silver)
  place(liner,tile);place(disk,black,false,1.055)
  place(rotor,blade,true);place(cap,paint,true)
  const r=data.diameter/2
  return [...center.addScaledVector(dir,.59).toArray(),r,.33,-.59/r,0,dir.y]
 })
}

// Colour and metal masks use rotating, shaft-local positions. A small
// high-contrast drop on the cone makes a single rotation easy to follow.
const detail={
 spinner:`
  float px=clamp(fwidth(p.x)+fwidth(p.y),.0004,.022);
  float d=p.y-.003;
  float drop=length(vec2(p.x,min(d,0.)))-.038*clamp(1.-d/.184,0.,1.);
  float mark=(1.-smoothstep(-px,px,drop))*step(p.y,.187);
  float rim=1.-smoothstep(.0012,.003+px,abs(p.z-.554));
  diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.86,.87,.85),mark)*(1.-.56*rim);`,
 blades:`
  float edge=1.-smoothstep(.066,.099,bladeStation);
  float root=smoothstep(.216,.35,length(p.xy));
  float band=smoothstep(.14,.86,bladeStation);
  diffuseColor.rgb=mix(diffuseColor.rgb*(1.-.58*band),vec3(.506,.535,.56),edge)*(.56+.44*root);`,
 liner:`
  float t=atan(p.y,p.x)/6.283185307;
  float pixel=max(length(dFdx(p)),length(dFdy(p)));
  vec2 panel=vec2(t*1392.,p.z*233.);
  panel.x+=mod(floor(panel.y),2.)*.5;
  float hole=length(fract(panel)-.5);
  float holes=mix(1.-smoothstep(.17,.28,hole),.16,smoothstep(.0011,.0036,pixel));
  float edge=abs(fract(t*12.+.5)-.5)*.49;
  float gap=min(min(abs(p.z-.268),abs(p.z-.386)),edge);
  float strip=1.-smoothstep(.001,.0025+min(.0025,pixel),gap);
  float wear=smoothstep(.407,.42,p.z);
  diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.039,.071,.091),wear)*mix(1.,.34,holes)*(1.-.65*strip);
  diffuseColor.rgb*=1.-.82*smoothstep(.45,1.06,p.z);`,
 lip:`
  float t=atan(p.y,p.x)/6.283185307;
  float px=max(length(dFdx(p)),length(dFdy(p)));
  float seam=abs(fract(t*6.+.5)-.5)*1.13;
  float row=min(abs(p.z-.155),abs(p.z-.175));
  vec2 stop=vec2(abs(fract(t*216.+.5)-.5)*.0333,row);
  float joint=(1.-smoothstep(.0008,.002+min(.001,px),seam))*.49;
  float pin=1.-smoothstep(.0019,.0034+min(.0015,px),length(stop));
  float outer=smoothstep(1.05,1.11,length(p.xy));
  diffuseColor.rgb*=1.-(joint+pin*outer*.54)*(1.-smoothstep(.006,.026,px));`
}
export function pwShader(material){
 const part=material.userData.pwProfile
 if(!Object.hasOwn(detail,part))return
 const previous=material.onBeforeCompile,key=material.customProgramCacheKey()
 material.customProgramCacheKey=()=>key+'-pw-'+part
 material.onBeforeCompile=function(shader,renderer){
  previous.call(this,shader,renderer)
  const blades=part==='blades'
  const vary='varying vec3 pwPosition;\n'+(blades?'varying float bladeStation;\n':'')
  shader.vertexShader=vary+(blades?'attribute float bladeChord;\n':'')+shader.vertexShader
   .replace('#include <begin_vertex>','#include <begin_vertex>\n pwPosition=position;'+(blades?'bladeStation=bladeChord;':''))
  shader.fragmentShader=vary+shader.fragmentShader
   .replace('#include <alphamap_fragment>','#include <alphamap_fragment>\n{ vec3 p=pwPosition;'+detail[part]+'\n}')
  if(blades)shader.fragmentShader=shader.fragmentShader
   .replace('#include <metalnessmap_fragment>','#include <metalnessmap_fragment>\nmetalnessFactor+=.24*(1.-smoothstep(.066,.099,bladeStation));')
 }
}

