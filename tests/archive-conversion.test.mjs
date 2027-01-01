import {test} from 'node:test'
import assert from 'node:assert/strict'
import {NodeIO,getBounds} from '@gltf-transform/core'
import {convertArchive} from '../tools/archive-gltf.mjs'

// The FlightGear archive has both embedded JSON and version-one binary
// containers. Nodes can name several meshes and texture order drives paint.
function model(binary){
 const points=Buffer.from(new Float32Array([0,0,0, 1,0,0, 0,2,0]).buffer)
 const bytes=Buffer.concat([points,Buffer.from([0,0,1,0,2,0])])
 const data={asset:{version:'1.0'},scene:'root',scenes:{root:{nodes:['wing']}},
  buffers:{raw:{byteLength:bytes.length,uri:'data:application/octet-stream;base64,'+bytes.toString('base64')}},
  bufferViews:{v:{buffer:'raw',byteLength:36},i:{buffer:'raw',byteOffset:36,byteLength:6}},
  accessors:{vertices:{bufferView:'v',type:'VEC3',count:3,componentType:5126,byteStride:12},
   faces:{bufferView:'i',type:'SCALAR',count:3,componentType:5123,byteStride:2}},
  materials:{paint:{values:{diffuse:[.5,0,1,1]},technique:'lit'}},techniques:{lit:{states:{enable:[2929]}}},
  nodes:{wing:{meshes:['flap','slat'],matrix:[1,0,0,0,0,1,0,0,0,0,1,0,4,0,0,1]}},
  meshes:Object.fromEntries(['flap','slat'].map(name=>[name,{primitives:[{attributes:{POSITION:'vertices'},indices:'faces',material:'paint'}]}]))}
 if(!binary)return Buffer.from(JSON.stringify(data))
 data.buffers.raw.uri='data:,'
 const json=Buffer.from(JSON.stringify(data))
 const header=Buffer.alloc(20)
 header.write('glTF')
 header.writeUInt32LE(1,4)
 header.writeUInt32LE(20+json.length+bytes.length,8)
 header.writeUInt32LE(json.length,12)
 return Buffer.concat([header,json,bytes])
}
for(const binary of [false,true])test('convert a static '+(binary?'binary':'JSON')+' archive with child meshes',async()=>{
 const result=await new NodeIO().readBinary(await convertArchive(model(binary)))
 const root=result.getRoot()
 assert.deepEqual(getBounds(root.listScenes()[0]),{min:[4,0,0],max:[5,2,0]})
 assert.equal(root.listMeshes().length,2)
 assert.deepEqual(root.listNodes().map(n=>n.getMesh()?.getName()),['flap','slat'])
 assert.ok(Math.abs(root.listMaterials()[0].getBaseColorFactor()[0]-.214041)<.00001)
 assert.equal(root.listMaterials()[0].getDoubleSided(),true)
})
test('both meshes inherit the translated parent and the scaled, rotated wing',async()=>{
 const src=JSON.parse(model(false))
 src.scenes.root.nodes=['plane']
 src.nodes.plane={translation:[3,-4,2],children:['wing']}
 src.nodes.wing={meshes:['flap','slat'],rotation:[0,0,1,0],scale:[2,3,1]}
 const bytes=await convertArchive(Buffer.from(JSON.stringify(src)))
 const doc=await new NodeIO().readBinary(bytes)
 const meshes=doc.getRoot().listNodes().filter(node=>node.getMesh())
 assert.equal(meshes.length,2)
 // Scale the unit triangle, turn it 180 degrees about Z, then translate.
 for(const node of meshes)assert.deepEqual(getBounds(node),{min:[1,-10,2],max:[3,-4,2]})
})
test('report an unsupported container instead of silently losing a model',async()=>{
 await assert.rejects(convertArchive(model(true).subarray(0,27)))
 await assert.rejects(convertArchive(Buffer.from('{"asset":{"version":"2.0"}}')))
})
