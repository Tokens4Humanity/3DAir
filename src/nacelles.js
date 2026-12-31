import * as T from 'three'
import {inlets} from './aircraft-files.js'
import {clamp} from './motion.js'
import {a220Engines} from './pw1500g.js'

// Fan discs, spinners and inner liners can share a livery texture with the
// nacelle. Split by animation membership and signed radial normals, so
// removing the paint never removes the mechanical parts.
export function separateEngines(body,doc){
 const meta=doc.extras.livesfo
 const key=doc.buffers[0].uri.split('/').pop().split('.')[0]
 if(/^a22[13]$/.test(meta.airframe))return a220Engines(body,meta,key)
 const data=inlets[key]
 if(!data)return
 const locked=new Map()
 body.traverse(n=>{
  if(!n.isMesh||n.material.userData.decal)return
  const m=n.material
  const spin=n.userData.m?.some(i=>meta.motions[i]?.t==='s')
  if(spin||/intake liner|fan blade|fan spinner|fan alloy|intakeinterior/i.test(m.name)){
   if(!locked.has(m)){
    const c=m.clone()
    c.userData={...m.userData,fanPart:true,paint:false,coating:false}
    c.roughness=clamp(c.roughness,.24,.52)
    c.metalness=clamp(c.metalness,.12,.59)
    if(spin&&/^(crj200|a388|b748f)$/.test(meta.airframe))c.color.multiplyScalar(.45)
    locked.set(m,c)
   }
   n.material=locked.get(m)
   return
  }
  if(n.userData.m?.length||m.userData.glaze||m.userData.cabin)return
  const geo=n.geometry
  const {position:p,normal:a}=geo.attributes
  if(!p||!a)return
  let values
  const x=n.position.x,y=n.position.y,z=n.position.z,s=n.scale
  const b=geo.boundingBox
  for(const [cx,cy,cz,r,depth,lip,ax,ay] of data){
   if(b&&(b.min.x*s.x+x>cx+1.5*r||b.max.x*s.x+x<cx-1.5*r||b.min.y*s.y+y>cy+1.5*r||b.max.y*s.y+y<cy-1.5*r||b.min.z*s.z+z>cz+r||b.max.z*s.z+z<cz-2*r))continue
   for(let i=0;i<p.count;i++){
    const u=(p.getX(i)*s.x+x-cx)/r
    if(Math.abs(u)>1.48)continue
    const v=(p.getY(i)*s.y+y-cy)/r,rr=u*u+v*v
    if(rr<.29||rr>2.12)continue
    const d=(p.getZ(i)*s.z+z-cz)/r,h=d-lip-ax*u-ay*v
    if(d>depth/r+.38||h<-.245)continue
    const dot=(u*a.getX(i)+v*a.getY(i))/Math.sqrt(rr)
    if(dot>-.2&&h>.25)continue
    if(!values)values=new Float32Array(p.count*3)
    const w=i*3
    values[w]=clamp((.205-h)/.055,0,1)
    values[w+1]=clamp((-dot-.06)*2.1,0,1)
    values[w+2]=clamp(h/Math.max(.22,-lip),0,1)
   }
  }
  if(values){
   geo.setAttribute('inletInfo',new T.BufferAttribute(values,3))
   n.material=m.clone()
   n.material.userData.inlet=true
  }
 })
 // Close open, see-through engine outlets behind modeled moving fan blades.
 const backing=new T.MeshStandardMaterial({name:'Compressor shadow',color:0x101824,roughness:.7,metalness:.18})
 const disc=new T.CircleGeometry(1,72)
 for(const [cx,cy,cz,r,depth] of data){
  const n=new T.Mesh(disc,backing)
  n.name='Compressor backing'
  n.position.set(cx,cy,cz+depth+.065*r)
  n.rotation.y=Math.PI
  n.scale.setScalar(r*.972)
  body.add(n)
 }
 return data
}
