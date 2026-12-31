import {test} from 'node:test'
import fs from 'node:fs/promises'
import path from 'node:path'
import assert from 'node:assert/strict'
import sharp from 'sharp'
import {MeshoptDecoder} from 'meshoptimizer'
import {activeFleet,hash} from '../tools/fleet-files.mjs'
import {enclosed} from '../tools/exterior-filter.mjs'
import {motionValue} from '../src/rig.js'
import {fanRotor,shell} from '../src/pw1500g.js'
const read=async n=>JSON.parse(await fs.readFile(n))
const detail=await read('public/data/detail.json')
const credit=await read('public/fleet/credits.json')
const assets=await activeFleet()
const engines=await read('src/fan-geometry.json')
test('all detailed aircraft have records, paint slots and consistent airframe geometry',()=>{
 assert.ok(assets.size>=206)
 for(const [type,ops] of Object.entries(detail.types)){
  for(const [op,key] of Object.entries(ops)){
   const {record}=assets.get(key)
   assert.equal(type,record.type,key)
   assert.equal(op,record.op,key)
  }
 }
 for(const [key,{record:d,g}] of assets){
  const info=g.extras.livesfo
  assert.ok(credit.aircraft[key]?.credits,key)
  assert.equal(g.asset.version,'2.0')
  assert.equal(d.af,info.airframe)
  assert.ok(d.tris>3000&&d.span>=13&&d.span<=85&&d.length>15&&d.length<=80,key)
  assert.equal(info.dims.span,d.span)
  assert.equal(info.dims.L,d.length)
  assert.ok(g.materials.some(m=>(m.extras?.coating||m.extras?.paint)&&!/fan|intake|inner|spinner|turbine|alloy|nozzle|gear|window|tire/i.test(m.name)),key)
  const shafts=engines[path.parse(g.buffers[0].uri).name]
  assert.ok(shafts?.length===2||shafts?.length===4,key)
  assert.ok(shafts.every(([x,y,z,r,h,lip])=>r>.4&&r<2&&Math.abs(x)<d.span*.51&&y>0&&z>0&&h>=0&&lip<0),key)
  assert.equal(g.nodes[0].children.length,g.nodes.length-1,key)
  for(const m of g.materials)assert.equal(enclosed(d.af,m.name),false,key+' '+m.name)
  for(const index of g.nodes[0].children){
   const n=g.nodes[index]
   assert.ok(g.meshes[n.mesh]?.primitives?.length,key)
   for(const i of n.extras?.m||[])assert.ok(info.motions[i],key)
  }
  for(const m of info.motions){
   assert.ok(m.a.length===3&&m.a.every(Number.isFinite),key)
   for(const x of [0,.5,1])assert.ok(Number.isFinite(motionValue(m,{gear:x,flaps:x},.52)),key)
  }
 }
})
test('verify every served glTF, image and binary and decode all compressed buffer views',async()=>{
 await MeshoptDecoder.ready
 const checked=new Map()
 for(const [key,{g,files,record}] of assets){
  let bytes=0
  for(const file of files){
   if(!checked.has(file)){
    const blob=await fs.readFile('public/fleet/'+file)
    assert.equal(hash(blob),path.parse(file).name,file)
    if(file.startsWith('t/')){
     const im=sharp(blob),m=await im.metadata()
     assert.ok(m.width>0&&m.height>0,key)
     if(process.env.FULL_TEXTURE_TEST==='1')await im.resize(9,9).raw().toBuffer()
    }
    if(file.startsWith('g/')){
     for(const v of g.bufferViews){
      const ext=v.extensions.EXT_meshopt_compression
      const target=new Uint8Array(ext.count*ext.byteStride)
      const src=blob.subarray(ext.byteOffset||0,(ext.byteOffset||0)+ext.byteLength)
      assert.equal(src.byteLength,ext.byteLength,file)
      MeshoptDecoder.decodeGltfBuffer(target,ext.count,ext.byteStride,src,ext.mode,ext.filter)
      assert.equal(target.byteLength,v.byteLength,file)
     }
    }
    checked.set(file,blob.byteLength)
   }
   bytes+=checked.get(file)
  }
  assert.equal(bytes,record.size,key)
 }
 assert.ok(checked.size>=1000)
})
test('all five A220 fan assemblies fit the source rim and rotate within the lining',async()=>{
 const spec=await read('public/materials/pw1500g.json')
 assert.equal(spec.count,18)
 const g=fanRotor(spec),p=g.attributes.position
 assert.equal(p.count,18*spec.blade.chord.length)
 assert.equal(g.index.count,spec.blade.triangles.length*18)
 let radius=0
 for(let i=0;i<p.count;i++){
  radius=Math.max(radius,Math.hypot(p.getX(i),p.getY(i)))
  assert.ok(p.getZ(i)>.42&&p.getZ(i)<.95)
 }
 assert.ok(Math.abs(radius*2-73*.0254)<.000003)
 const gap=Math.min(...spec.liner.filter(([,z])=>z<.96).map(([r])=>r))*Math.cos(Math.PI/spec.segments)-radius
 assert.ok(gap>.005&&gap<.007)
 assert.ok(g.attributes.normal.array.every(Number.isFinite))
 const {Vector3}=await import('three')
 let total=0
 for(const [key,{record,g}] of assets){
  if(!['a221','a223'].includes(record.af))continue
  const mounts=spec.mounts[path.parse(g.buffers[0].uri).name]
  assert.equal(mounts.length,2,key)
  for(const seam of mounts){
   assert.equal(seam.length,32)
   const rim=seam.map(x=>new Vector3(...x))
   const lip=shell(spec.lip,spec.segments,true,rim)
   for(const [i,v] of rim.entries()){
    const join=new Vector3().fromBufferAttribute(lip.attributes.position,i*spec.segments/rim.length)
    assert.ok(join.distanceTo(v)<.000002,key)
   }
  }
  total++
 }
 assert.equal(total,5)
})
test('all 25 detailed 777 variants use six independent panes with the original frames',()=>{
 let count=0
 for(const [key,{record,g}] of assets){
  if(!['b77f','b772','b77w'].includes(record.af))continue
  const parts=g.meshes.flatMap(m=>m.primitives)
  const pane=parts.filter(p=>g.materials[p.material].name==='3DA.777 Windshield')
  assert.equal(pane.length,1,key)
  assert.equal(g.accessors[pane[0].attributes.POSITION].count,142,key)
  assert.equal(g.accessors[pane[0].indices].count,3*136,key)
  for(const name of ['Graphite seal','Glazing retainer','Fastener'])assert.ok(g.materials.some(m=>m.name==='3DA.777 '+name),key)
  assert.ok(!g.materials.some(m=>m.name==='Fitted windshield_cockpit'),key)
  count++
 }
 assert.equal(count,25)
})
