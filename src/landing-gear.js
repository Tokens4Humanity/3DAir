// The original GLBs retain their own airline paint and optional fan/flap
// fittings. Only a GLB with the matching topology receives these cuts.
import {Group,Mesh,MeshStandardMaterial,DoubleSide} from 'three'
import {lining,trim} from './gear-panels.js'

export function fitUndercarriage(scene,parser,meta,kit){
 const spec=kit.parser.json.extras?.landingGear
 if(!spec||spec.key!==meta.airframe||spec.nodes!==parser.json.nodes.length)return
 const nodes=new Map()
 scene.updateMatrixWorld(true)
 scene.traverse(n=>{
  if(!n.isMesh)return
  let node=n,id
  while(node&&id==null){
   id=parser.associations.get(node)?.nodes
   node=node.parent
  }
  if(id!=null)nodes.set(id+'/'+(parser.associations.get(n)?.primitives??0),n)
 })
 const patches=spec.meshes.map(p=>[p,nodes.get(p.node+'/'+p.primitive)])
 // Validate the entire attachment before touching the exterior. If either
 // asset is out of date the aircraft can still open with its doors closed.
 if(patches.some(([p,n])=>!n||(n.geometry.index??n.geometry.attributes.position).count!==p.count*3))return
 const offset=meta.motions.length
 const extra=[]
 const first=offset+spec.panels.length
 const legs=spec.legs.map(({name,exposed,fold,parent},i)=>{
  const g=new Group()
  g.name=name+' landing gear'
  const m=parent==null?[first+i]:[first+parent,first+i]
  g.userData={internal:true,m,station:name,exposed}
  if(fold){
   m.push(first+spec.legs.length+extra.length)
   extra.push(fold)
  }
  return g
 })
 const parts=[]
 kit.scene.traverse(n=>{if(n.isMesh)parts.push(n)})
 if(parts.some(n=>!legs[n.userData.stroke])||new Set(parts.map(n=>n.userData.stroke)).size!==legs.length)return
 const plate=new MeshStandardMaterial({name:'Gear door lining',color:0x9ca5a9,roughness:.46,metalness:.37,side:DoubleSide})
 const recess=new MeshStandardMaterial({name:'Gear well',color:0x212933,roughness:.88,side:DoubleSide})
 const covers=new Group(),replacements=[]
 // Cut in the model's rest frame so the hinges work even on deeply nested
 // GLTF nodes. Preserve the node itself, its original space and material.
 for(const [patch,n] of patches){
  const copy=new Mesh(n.geometry,n.material)
  n.matrixWorld.decompose(copy.position,copy.quaternion,copy.scale)
  if(!copy.geometry.index){
   copy.geometry=n.geometry.clone()
   copy.geometry.setIndex(Array.from({length:patch.count*3},(_,i)=>i))
  }
  covers.add(copy)
  trim(copy,patch,spec.panels,offset,plate)
  covers.remove(copy)
  replacements.push([n,copy.geometry])
 }
 for(const [mesh,geometry] of replacements)mesh.geometry=geometry
 for(const part of parts)legs[part.userData.stroke].add(part)
 lining(covers,spec.liners,recess)
 scene.add(covers,...legs)
 for(const {a,p,ip} of [...spec.panels,...spec.legs,...extra])meta.motions.push({c:'gear',t:'r',a,p,ip})
 meta.reconstructedDoors=spec.panels.length
 meta.estimatedTravel=true
 meta.gearFloor=spec.floor
}
