// Fit Blender-made glazing to the three FlightGear 777-VMD exteriors.
// Use exact mesh coordinates. No photo or painted window is used as geometry.
import fs from 'node:fs'
import assert from 'node:assert/strict'
import {MeshoptPacker} from '../.local/livesfo/converter/tools/fleet/gltf.mjs'
const bytes=data=>new Uint8Array(data.buffer,data.byteOffset,data.byteLength)

export function triplePack(g,bin,mo){
 const af=g.extras.livesfo.airframe
 if(!['b772','b77w','b77f'].includes(af))return bin
 const surfaces=JSON.parse(fs.readFileSync('.local/inspect/'+af+'-windshield.json'))
 const packer=new MeshoptPacker(mo.MeshoptEncoder)
 const next=g.bufferViews.length
 const decode=index=>{
  const v=g.bufferViews[g.accessors[index].bufferView].extensions.EXT_meshopt_compression
  const b=new Uint8Array(v.byteStride*v.count)
  mo.MeshoptDecoder.decodeGltfBuffer(b,v.count,v.byteStride,bin.subarray(v.byteOffset,v.byteOffset+v.byteLength),v.mode,v.filter)
  return [b,v.byteStride]
 }
 const accessor=(arr,mode)=>{
  const geometry=mode!=='index'
  const source=geometry?new Float32Array(arr):new Uint16Array(arr)
  const count=arr.length/(geometry?3:1)
  const view=packer.view(bytes(source),count,geometry?12:2,geometry?'ATTRIBUTES':'TRIANGLES','NONE',geometry?34962:34963)
  const a={bufferView:next+view,count,componentType:geometry?5126:5123,type:geometry?'VEC3':'SCALAR'}
  if(mode==='position'){
   a.min=[0,1,2].map(j=>Math.min(...arr.filter((_,k)=>k%3===j)))
   a.max=[0,1,2].map(j=>Math.max(...arr.filter((_,k)=>k%3===j)))
  }
  g.accessors.push(a)
  return g.accessors.length-1
 }
 let applied=0,removed=0
 for(const n of g.nodes.filter(v=>v.mesh!=null)){
  const mesh=g.meshes[n.mesh]
  const p=mesh.primitives[0],mat=g.materials[p.material].name
  if(mat==='Door glazing_cabin'){
   // An upstream window-filling pass also tagged two small forward pieces
   // of the windscreen as passenger windows. Remove just these triangles.
   const [pv,stride]=decode(p.attributes.POSITION)
   const pos=new Int16Array(pv.buffer)
   const [iv]=decode(p.indices)
   assert.equal(g.accessors[p.indices].componentType,5123)
   const idx=new Uint16Array(iv.buffer),kept=[]
   for(let i=0;i<idx.length;i+=3){
    const tri=[idx[i],idx[i+1],idx[i+2]]
    if(tri.every(k=>{
     const z=n.translation[2]+n.scale[2]*pos[k*stride/2+2]
     return z>1.2&&z<2.32
    })){removed++;continue}
    kept.push(...tri)
   }
   if(kept.length!==idx.length)p.indices=accessor(kept,'index')
  }
  if(mat!=='Fitted windshield_cockpit')continue
  assert.equal(g.accessors[p.indices].count,150)
  applied++
  delete n.translation;delete n.scale
  mesh.primitives=Object.entries(surfaces).map(([name,s])=>{
   const [color,metallicFactor,roughnessFactor]=s.properties
   const extras=name==='Windshield'?{glaze:1}:{}
   g.materials.push({name:'3DA.777 '+name,pbrMetallicRoughness:{baseColorFactor:[...color,1],metallicFactor,roughnessFactor},doubleSided:true,extras})
   return {attributes:{POSITION:accessor(s.pos,'position'),NORMAL:accessor(s.norm,'normal')},indices:accessor(s.idx,'index'),material:g.materials.length-1}
  })
 }
 assert.equal(applied,1)
 assert.equal(removed,52)
 const prefix=(bin.length+3)&~3
 for(const v of packer.views){
  v.extensions.EXT_meshopt_compression.byteOffset+=prefix
  g.bufferViews.push(v)
 }
 return Buffer.concat([bin,Buffer.alloc(prefix-bin.length),packer.bin()])
}
