// Decode the same exterior and wheel positions the browser will see.
// Use the quantized buffers, so revised UV seams or local body offsets
// cannot invalidate the door edges computed in the Blender fitting scene.
import fs from 'node:fs/promises'
import path from 'node:path'
import {MeshoptDecoder} from 'meshoptimizer'
import {activeFleet} from './fleet-files.mjs'
await MeshoptDecoder.ready
const folder='.local/mechanics'
await fs.mkdir(folder,{recursive:true})
const seen=new Set()
for(const [id,{record,g,files}] of await activeFleet()){
 const meta=g.extras.livesfo
 if(!['a221','a223','b762f','b763','b763f','b738-current'].includes(meta.airframe)||seen.has(files[1]))continue
 seen.add(files[1])
 const binary=await fs.readFile('public/fleet/'+files[1])
 const geometry=path.parse(files[1]).name
 const decode=index=>{
  const a=g.accessors[index],v=g.bufferViews[a.bufferView],e=v.extensions.EXT_meshopt_compression
  const buf=Buffer.alloc(e.count*e.byteStride)
  const offset=e.byteOffset||0
  MeshoptDecoder.decodeGltfBuffer(buf,e.count,e.byteStride,binary.subarray(offset,offset+e.byteLength),e.mode,e.filter)
  const read={5122:'readInt16LE',5123:'readUInt16LE',5125:'readUInt32LE'}[a.componentType]
  const at=(i,j)=>buf[read]((a.byteOffset||0)+i*e.byteStride+j*(a.componentType===5125?4:2))
  return Array.from({length:a.count},(_,i)=>a.type==='VEC3'?[at(i,0),at(i,1),at(i,2)]:at(i,0))
 }
 const meshes=[]
 for(const [index,n] of g.nodes.entries()){
  if(n.mesh==null)continue
  const joints=(n.extras?.m||[]).map(i=>meta.motions[i])
  if(joints.length&&!joints.some(m=>m.c==='gear'))continue
  for(const p of g.meshes[n.mesh].primitives){
   const positions=decode(p.attributes.POSITION).map(v=>v.map((q,i)=>+(q*n.scale[i]+n.translation[i]).toFixed(6)))
   const indices=decode(p.indices),faces=[]
   for(let i=0;i<indices.length;i+=3)faces.push(indices.slice(i,i+3))
   meshes.push({index,name:g.materials[p.material].name,positions,faces,joints})
  }
 }
 const doc={id,af:meta.airframe,grid:meta.grid,geometry,meshes,dims:meta.dims}
 await fs.writeFile(folder+'/'+geometry+'.json',JSON.stringify(doc))
 console.log(id,geometry,meshes.length)
}
