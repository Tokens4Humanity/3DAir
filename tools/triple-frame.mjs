// Derive the frame from the unmodified high-detail exterior exports. The
// three variants have different ground datums, lengths and cockpit positions.
import fs from 'node:fs'
import path from 'node:path'
import {MeshoptDecoder} from 'meshoptimizer'
import assert from 'node:assert/strict'
await MeshoptDecoder.ready
const root='.local/hd/'
const catalog=JSON.parse(fs.readFileSync(root+'report.json'))
const refs={'b77f':'b77f-china-airlines-cargo',b772:'b772-united',b77w:'b77w-united'}
for(const [af,key] of Object.entries(refs)){
 const entry=catalog.assets[key]
 const src=root+entry.gltf
 const g=JSON.parse(fs.readFileSync(src))
 const bin=fs.readFileSync(path.resolve(path.dirname(src),g.buffers[0].uri))
 const decode=i=>{
  const v=g.bufferViews[g.accessors[i].bufferView].extensions.EXT_meshopt_compression
  const b=new Uint8Array(v.byteStride*v.count)
  MeshoptDecoder.decodeGltfBuffer(b,v.count,v.byteStride,bin.subarray(v.byteOffset,v.byteOffset+v.byteLength),v.mode,v.filter)
  return [b,v.byteStride]
 }
 const faces=[]
 for(const n of g.nodes.filter(n=>n.mesh!=null)){
  for(const p of g.meshes[n.mesh].primitives){
   if(g.materials[p.material].name!=='AFR1blanc_surface')continue
   const [pv,stride]=decode(p.attributes.POSITION)
   const pos=new Int16Array(pv.buffer)
   const [iv]=decode(p.indices)
   const idx=g.accessors[p.indices].componentType===5125?new Uint32Array(iv.buffer):new Uint16Array(iv.buffer)
   for(let i=0;i<idx.length;i+=3){
    const tri=[0,1,2].map(j=>[0,1,2].map(k=>+(n.translation[k]+n.scale[k]*pos[idx[i+j]*stride/2+k]).toFixed(5)))
    if(tri.some(([x,y,z])=>Math.abs(x)<2.1&&y>5.7&&y<7.2&&z<3.7))faces.push(tri)
   }
  }
 }
 assert.ok(faces.length>=2000)
 fs.writeFileSync('.local/inspect/'+af+'-frame.json',JSON.stringify(faces))
 console.log(af,faces.length)
}
