// Exterior adaptations of the LiveSFO/FlightGear meshes, GPL-2.0-or-later.
// tools/gear-bays.py clips original triangles in Blender. Interpolate the
// actual aircraft's attributes here so every repaint follows the same hinge.
import * as T from 'three'
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js'

const bayModels=new Set(['a221','a223','b762f','b763','b763f'])
const recipes=new Map()
function readRecipe(key){
 if(!recipes.has(key)){
  const request=fetch('/mechanisms/'+key+'.json').then(async response=>{
   if(!response.ok)throw Error('Missing landing gear for '+key)
   const result=await response.json()
   if(result.geometry!==key)throw Error('Landing gear geometry mismatch')
   return result
  }).catch(e=>{recipes.delete(key);throw e})
  recipes.set(key,request)
 }
 return recipes.get(key)
}
function triMesh(positions,material){
 const g=new T.BufferGeometry()
 g.setAttribute('position',new T.Float32BufferAttribute(positions,3))
 g.computeVertexNormals()
 return new T.Mesh(g,material)
}
export function lining(scene,sections,m){
 const triangles=[]
 for(const [rim,roof] of sections){
  const center=roof.reduce((v,p)=>v.add(new T.Vector3(...p)),new T.Vector3()).divideScalar(roof.length).toArray()
  for(let i=0;i<rim.length;i++){
   const j=(i+1)%rim.length
   triangles.push(...rim[i],...rim[j],...roof[i],...roof[i],...rim[j],...roof[j],...roof[j],...roof[i],...center)
  }
 }
 const n=triMesh(triangles,m)
 n.name='Recessed gear well surrounds'
 scene.add(n)
}

function backing(part,parent,material){
 // Inner face and a metal edge along the silhouette, in aircraft metres.
 const p=part.geometry.attributes.position,ix=part.geometry.index
 const rim=new Map(),vertices=[]
 part.updateMatrix()
 const v=new T.Vector3()
 const skin=i=>v.fromBufferAttribute(p,ix.getX(i)).applyMatrix4(part.matrix).toArray()
 const inner=([x,y,z])=>[x,y+.023,z]
 const key=p=>p.map(x=>Math.round(x*1e4)).join(',')
 for(let i=0;i<ix.count;i+=3){
  const tri=[skin(i),skin(i+1),skin(i+2)]
  vertices.push(...inner(tri[2]),...inner(tri[1]),...inner(tri[0]))
  for(let j=0;j<3;j++){
   const a=tri[j],b=tri[(j+1)%3]
   const k=[key(a),key(b)].sort().join('/')
   if(rim.has(k))rim.delete(k)
   else rim.set(k,[a,b])
  }
 }
 for(const [a,b] of rim.values())vertices.push(...a,...inner(a),...b,...b,...inner(a),...inner(b))
 const rear=triMesh(vertices,material)
 rear.userData={...part.userData}
 rear.name=part.name+' lining'
 parent.add(rear)
}

export function trim(n,patch,panels,base,inner){
 const geo=n.geometry,src=geo.index
 if(!src||src.count!==3*patch.count)throw Error('Unexpected airframe topology')
 const attrs=Object.entries(geo.attributes)
 const skin=geo.attributes.position.count
 const bins=new Map()
 const offsets=new Set()
 const store=key=>{
  if(!bins.has(key))bins.set(key,{indices:[],data:attrs.map(()=>[]),count:key?0:skin})
  return bins.get(key)
 }
 const fixed=store(0)
 for(const [face,fragments] of patch.edits){
  offsets.add(face)
  const [a,b,c]=[0,1,2].map(j=>src.getX(3*face+j))
  for(const [panel,...weights] of fragments){
   const dst=store(panel)
   const start=dst.count
   for(let j=0;j<weights.length;j+=2){
    const u=weights[j]*1e-6,v=weights[j+1]*1e-6,w=1-u-v
    for(const [id,[,attribute]] of attrs.entries()){
     for(let k=0;k<attribute.itemSize;k++)dst.data[id].push(
      u*attribute.getComponent(a,k)+v*attribute.getComponent(b,k)+w*attribute.getComponent(c,k))
    }
    if(j>=4)dst.indices.push(start,dst.count-1,dst.count)
    dst.count++
   }
  }
 }
 for(let i=0;i<src.count;i+=3)if(!offsets.has(i/3))fixed.indices.push(src.getX(i),src.getX(i+1),src.getX(i+2))
 for(const [panel,dst] of bins){
  if(panel&&!dst.indices.length)continue
  const g=new T.BufferGeometry()
  for(const [i,[name,attribute]] of attrs.entries()){
   const size=attribute.itemSize,data=new Float32Array(dst.count*size)
   let k=0
   if(!panel)for(let j=0;j<skin;j++)for(let d=0;d<size;d++)data[k++]=attribute.getComponent(j,d)
   data.set(dst.data[i],k)
   g.setAttribute(name,new T.BufferAttribute(data,size))
  }
  g.setIndex(dst.indices)
  g.computeBoundingBox();g.computeBoundingSphere()
  if(!panel){n.geometry=g;continue}
  const part=new T.Mesh(g,n.material)
  part.name=panels[panel-1].name+' door'
  part.position.copy(n.position);part.scale.copy(n.scale);part.quaternion.copy(n.quaternion)
  part.userData={m:[base+panel-1],reconstructed:true}
  n.parent.add(part)
  backing(part,n.parent,inner)
  const opposite=panels[panel-1].mirror
  if(opposite){
   const other=part.clone()
   other.position.x*=-1;other.scale.x*=-1
   other.name=panels[opposite-1].name+' door'
   other.userData.m=[base+opposite-1]
   n.parent.add(other)
   backing(other,n.parent,inner)
  }
 }
 geo.dispose()
}

// The A220 conversions weld tyre, brake and strut into one painted mesh.
// Preserve the wheel shape. Pick out the rubber and add hub hardware at
// the measured axle instead of painting the whole landing leg dark.
function refitAxle(n,fit,material){
 const g=n.geometry
 const p=g.attributes.position
 const native=fit.rake!==undefined
 const xyz=new Float32Array(p.count*3),rgb=new Float32Array(p.count*3)
 const colors=[0xc4cbd1,0x1b1d21,0x899097].map(hex=>new T.Color(hex))
 const v=new T.Vector3()
 for(let i=0;i<p.count;i++){
  v.fromBufferAttribute(p,i)
  if(fit.rake&&i<fit.wheels[0].start){
   // Preserve the pin at the wing. Align the lower strut to the new axle.
   const y=v.y*n.scale.y+n.position.y
   v.x+=fit.rake*T.MathUtils.clamp((2.5352-y)/2.00395,0,1)/n.scale.x
  }
  let tone=0
  for(const {start,count,c,radius,dx} of fit.wheels){
   if(i<start||i>=start+count)continue
   v.x+=dx/n.scale.x
   tone=Math.hypot(v.y*n.scale.y+n.position.y-c[1],v.z*n.scale.z+n.position.z-c[2])>radius*.623?1:2
  }
  v.toArray(xyz,i*3);colors[tone].toArray(rgb,i*3)
 }
 g.setAttribute('position',new T.BufferAttribute(xyz,3))
 g.setAttribute('color',new T.BufferAttribute(rgb,3))
 g.computeBoundingBox();g.computeBoundingSphere()
 n.material=material
 const parts=[]
 const append=(shape,hex)=>{
  const values=new Float32Array(shape.attributes.position.count*3)
  const col=new T.Color(hex)
  for(let i=0;i<values.length;i+=3)col.toArray(values,i)
  shape.setAttribute('color',new T.BufferAttribute(values,3))
  parts.push(shape)
 }
 const cylinder=(r,h,x,y,z,hex,segments=12)=>append(
  new T.CylinderGeometry(r,r,h,segments).rotateZ(Math.PI/2).translate(x,y,z),hex)
 const [l,r]=fit.wheels
 const axle=(l.c[0]+r.c[0])/2
 if(fit.side&&!native){
  // The original leg stopped short of the underside. Connect the top
  // of the oleo to the actual retraction axis with a fork and cross pin.
  const [px,py]=fit.p,z=l.c[2]-.033
  const p=new T.Vector3(px,py-.05,z)
  const q=new T.Vector3(axle,2.185,z)
  const arm=new T.CylinderGeometry(.076,.097,p.distanceTo(q),20)
  arm.applyQuaternion(new T.Quaternion().setFromUnitVectors(new T.Vector3(0,1,0),p.clone().sub(q).normalize()))
  append(arm.translate(...p.clone().lerp(q,.5).toArray()),0x969da4)
  append(new T.CylinderGeometry(.069,.069,.151,24).rotateX(Math.PI/2).translate(px,py-.05,z),0x6a737c)
  append(new T.CylinderGeometry(.106,.106,.157,24).translate(axle,2.21,z),0xaeb5be)
 }
 cylinder(l.radius*.146,Math.abs(l.c[0]-r.c[0]),axle,l.c[1],l.c[2],0x414951,24)
 if(native){
  const [,y,z]=l.c,side=fit.side
  const hose=(points,r,c)=>{
   const path=new T.CatmullRomCurve3(points.map(([u,v,w])=>new T.Vector3(axle+u,v,z+w)))
   append(new T.TubeGeometry(path,24,r,7,false),c)
  }
  // Visible service lines run up the inboard edge of the oleo. They
  // belong to the same retracting assembly, independent of the doors.
  if(side){
   for(const a of [-1,0,1]){
    const b=a*.026
    hose([[-side*.235,y,.05+b],[-side*.19,.73,.11+b],[-side*.166,.93,.12+b],
     [-side*.204,1.26,.072+b],[-side*.264,1.62,.02+b],[-side*.319,1.98,.02+b],
     [-side*.356,2.25,.04+b],[-side*.338,2.46,.078+b]],.013,0x39464d)
   }
  }else{
   for(const a of [-1,1])hose([[a*.08,.62,.03],[a*.09,.95,.12],
    [a*.064,1.25,.067],[a*.084,1.56,-.027],[a*.078,1.87,-.065]],.01,0x374852)
  }
 }
 for(const {c:[x,y,z],width,radius:R} of fit.wheels){
  const sign=Math.sign(x-axle)
  const face=x+sign*width*.36
  cylinder(R*.571,.017,face,y,z,0xaab1b7,40)
  cylinder(R*.424,.018,face+.009*sign,y,z,0x71777d,40)
  cylinder(R*.188,.049,face+.016*sign,y,z,0xc0c6cb,28)
  cylinder(R*.095,.05,face+.02*sign,y,z,0x69717a,24)
  if(native){
   for(const [scale,width,c] of [[.557,.012,0x9ca5ae],[.439,.009,0xc0c7ca],[.208,.006,0x38414a]]){
    const bead=new T.TorusGeometry(R*scale,width,7,48)
    append(bead.rotateY(Math.PI/2).translate(face+.012*sign,y,z),c)
   }
   const brake=x-sign*width*.395
   cylinder(R*.54,.044,brake,y,z,0x424e57,32)
   cylinder(R*.415,.062,brake,y,z,0x6a7579,28)
   cylinder(R*.31,.076,brake,y,z,0x434d54,28)
  }
  const bolts=fit.side?10:8
  for(let i=0;i<bolts;i++){
   const a=i/bolts*Math.PI*2
   cylinder(R*.061,.012,face+.018*sign,y+R*.318*Math.sin(a),z+R*.318*Math.cos(a),0x2d353b)
   cylinder(R*.033,.022,face+.017*sign,y+R*.48*Math.sin(a),z+R*.48*Math.cos(a),0xd6d9d8,6)
  }
 }
 const hub=new T.Mesh(mergeGeometries(parts),material)
 for(const part of parts)part.dispose()
 hub.name='Axle and wheel hubs'
 hub.userData={...n.userData}
 n.parent.add(hub)
}

// A 767 side stay cannot follow the leg as a single rigid triangle. The
// upper pin remains on the airframe. Solve the knee in the fore/aft plane.
export function kneePoint(out,fixed,foot,length,direction){
 out.copy(fixed).lerp(foot,.5)
 out.z+=direction*.5*Math.sqrt(Math.max(0,length*length-fixed.distanceToSquared(foot)))
 return out
}
function fitStays(n,fit,metal){
 const geo=n.geometry,index=geo.index,keep=[]
 for(let i=0;i<index.count;i+=3){
  if(index.getX(i)>=fit.firstRigid)keep.push(index.getX(i),index.getX(i+1),index.getX(i+2))
 }
 geo.setIndex(keep)
 const assembly=new T.Group()
 assembly.name='Folding side stays'
 const axis=new T.Vector3(0,1,0),temp=new T.Vector3()
 const place=(piece,a,b)=>{
  temp.subVectors(b,a)
  piece.position.copy(a).lerp(b,.5)
  piece.scale.y=temp.length()
  piece.quaternion.setFromUnitVectors(axis,temp.normalize())
 }
 const links=fit.stays.map(([root,tip],i)=>{
  const fixed=new T.Vector3(...root),leg=new T.Vector3(...tip),foot=new T.Vector3()
  const L=fixed.distanceTo(leg)
  const r=i===0?.066:.044
  const arm=new T.CylinderGeometry(r*.88,r,1,12)
  const a=new T.Mesh(arm,n.material),b=new T.Mesh(arm,n.material)
  const joint=new T.Mesh(new T.CylinderGeometry(r*1.41,r*1.41,r*2.7,20),metal)
  const pin=new T.Mesh(new T.CylinderGeometry(r*1.52,r*1.52,r*2.5,20),metal)
  pin.position.copy(fixed);pin.rotation.z=Math.PI/2
  assembly.add(a,b,joint,pin)
  return matrix=>{
   foot.copy(leg).applyMatrix4(matrix)
   const knee=kneePoint(joint.position,fixed,foot,L,i===0?1:-1)
   place(a,fixed,knee);place(b,knee,foot)
   temp.subVectors(fixed,foot)
   joint.rotation.z=Math.atan2(temp.y,temp.x)
  }
 })
 assembly.userData={...n.userData,updateLinkage:matrix=>links.forEach(place=>place(matrix))}
 n.parent.add(assembly)
}

// Preserve the two-leaf hinge of the short A220. Adjust the opening and
// the moving covers together. The well roof gets a shadowed material.
function fitShortBody(scene,meta,recipe,nodes,liner){
 for(const {index,count,offsets} of recipe.changes){
  const n=nodes.get(index),g=n.geometry
  const pos=g.attributes.position
  if(pos.count!==count)throw Error('Unexpected shape at gear housing')
  const updated=new T.Float32BufferAttribute(new Float32Array(count*3),3)
  for(let i=0;i<count;i++)updated.setXYZ(i,pos.getX(i),pos.getY(i),pos.getZ(i))
  for(const [i,dz] of offsets)updated.setZ(i,pos.getZ(i)+dz/n.scale.z)
  g.setAttribute('position',updated);g.computeBoundingBox();g.computeBoundingSphere()
 }
 for(const {index,count,faces} of recipe.lining){
  const n=nodes.get(index),g=n.geometry
  const p=g.attributes.position,ix=g.index
  if(ix.count!==count*3)throw Error('Unexpected wheel well')
  const v=new T.Vector3(),tri=[]
  n.updateMatrix()
  for(const face of faces){
   const start=face*3
   for(let j=start;j<start+3;j++)tri.push(...v.fromBufferAttribute(p,ix.getX(j)).applyMatrix4(n.matrix).toArray())
   // Keep the triangle numbering stable for the right wing trim.
   ix.setX(start+1,ix.getX(start));ix.setX(start+2,ix.getX(start))
  }
  const inside=triMesh(tri,liner)
  inside.name='A220 wheel well'
  scene.add(inside)
 }
 for(const edit of recipe.meshes)trim(nodes.get(edit.index),edit,[],0,liner)
 for(const m of meta.motions)if(m.c==='gear'&&Math.abs(m.p[0])>1){
  m.p=m.p.slice();m.p[2]+=recipe.dz
 }
 meta.refittedGear=true
}
export async function gearPanels(scene,parser,meta){
 if(!bayModels.has(meta.airframe))return
 const key=parser.json.buffers[0].uri.match(/([a-f0-9]{16})\.bin$/)?.[1]
 if(!key)throw Error('Unrecognized gear geometry')
 const recipe=await readRecipe(key)
 const nodes=new Map()
 scene.traverse(n=>{
  const id=parser.associations.get(n)?.nodes
  if(n.isMesh&&id!=null)nodes.set(id,n)
 })
 const recess=new T.MeshStandardMaterial({name:'Gear well',color:0x252a30,roughness:.88,side:T.DoubleSide})
 let plate
 if(recipe.native)fitShortBody(scene,meta,recipe,nodes,recess)
 else{
  plate=new T.MeshStandardMaterial({name:'Gear door lining',color:0x9ca5a9,roughness:.46,metalness:.37,side:T.DoubleSide})
  const base=meta.motions.length
  for(const {a,p,ip} of recipe.panels)meta.motions.push({c:'gear',t:'r',a,p,ip})
  for(const patch of recipe.meshes)trim(nodes.get(patch.index),patch,recipe.panels,base,plate)
  lining(scene,recipe.liners,recess)
 }
 let leg
 for(const fit of recipe.stroke){
  const n=nodes.get(fit.index)
  const m=meta.motions[n.userData.m[0]]
  if(m.c!=='gear')throw Error('Unexpected gear axis')
  n.position.add(new T.Vector3(...fit.shift))
  n.updateMatrix()
  m.p=fit.p
  if(!recipe.native){m.f=1;m.o=0;m.ip=[0,fit.up,.175,fit.up,.832,0,1,0]}
  if(fit.stays)fitStays(n,fit,plate)
  if(fit.wheels){
   n.userData.exposed=!!fit.side
   leg??=new T.MeshStandardMaterial({name:'Gear wheels and struts',roughness:.58,metalness:.21,vertexColors:true})
   refitAxle(n,fit,leg)
  }
 }
 Object.assign(meta.dims,{track:recipe.track,mainZ:recipe.mainZ})
 if(!recipe.native)meta.reconstructedDoors=recipe.panels.length
}
