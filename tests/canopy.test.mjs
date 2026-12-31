import {test} from 'node:test'
import assert from 'node:assert/strict'
import {deflateSync} from 'node:zlib'
import {Vector3,Matrix4} from 'three'
import {canopies,readCanopy} from '../src/earth/canopy.js'
import {Forest} from '../src/earth/forest.js'
import {unproject,ecef} from '../src/earth/geodesy.js'

const tile={x:4823,y:6175,z:14,width:1850}
const size=512*512
test('a compressed height block decodes once and cannot exceed the cell',async()=>{
 const heights=new Uint8Array(size)
 heights[89]=23
 const payload=deflateSync(heights)
 const controller=new AbortController()
 let bytes=0
 const decoded=await readCanopy(tile,controller.signal,n=>{bytes+=n},async url=>{
  assert.equal(url,'/api/canopy?x=4823&y=6175')
  return new Response(payload)
 })
 assert.equal(decoded.length,size)
 assert.equal(decoded[89],23)
 assert.equal(bytes,payload.byteLength)
 assert.equal(await readCanopy(tile,controller.signal,()=>{},async()=>new Response(null,{status:204})),null)
 for(const n of [size-1,size+1]){
  await assert.rejects(readCanopy(tile,controller.signal,()=>{},async()=>new Response(deflateSync(new Uint8Array(n)))))
 }
})
test('zero cover, low grass, isolated noise and nodata never create a stand',()=>{
 const cells=new Uint8Array(size).fill(2)
 cells[1045]=65;cells[5264]=255
 assert.equal(canopies(tile,cells,()=>0).count,0)
})
test('crown peaks keep their height and footprint, with repeatable subpixel variation',()=>{
 const cells=new Uint8Array(size)
 for(let j=174;j<177;j++)for(let i=130;i<133;i++)cells[j*512+i]=12
 cells[175*512+131]=23
 const sample=()=>canopies(tile,cells,()=>-30)
 const one=sample()
 assert.equal(one.count,1)
 assert.deepEqual(sample(),one)
 const pose=new Matrix4().fromArray(one.matrices)
 const tree=new Vector3().setFromMatrixColumn(pose,1)
 assert.ok(Math.abs(tree.length()-23)<.01)
 const base=new Vector3().setFromMatrixPosition(pose).applyMatrix4(new Matrix4().fromArray(one.transform))
 const {lat,lon}=unproject({x:tile.x+131.5/512,y:tile.y+175.5/512,z:14})
 assert.ok(base.distanceTo(ecef(lat,lon,-30))<2)
})
test('dense cover has a bounded draw count and a cheaper distant shape with the same placements',()=>{
 const trees=canopies(tile,new Uint8Array(size).fill(19),()=>0)
 assert.ok(trees.count>2000&&trees.count<=16384)
 const forest=new Forest()
 const item=forest.make(trees)
 assert.ok(item.mesh.isInstancedMesh)
 assert.equal(item.mesh.count,trees.count)
 const placement=item.mesh.instanceMatrix
 forest.detail(item,40)
 const high=item.mesh.geometry.attributes.position.count
 forest.detail(item,3)
 assert.ok(item.mesh.geometry.attributes.position.count<high)
 assert.equal(item.mesh.instanceMatrix,placement)
 let closed=0
 item.mesh.addEventListener('dispose',()=>closed++)
 item.dispose()
 forest.dispose()
 assert.equal(closed,1)
})

test('a false height on an offshore tower is excluded by the independent shoreline',async()=>{
 const {landTest}=await import('../src/earth/canopy.js')
 const bytes=new Uint8Array(2048**2/8)
 const x=106,y=49
 const near={lat:40.707269,lon:-73.998335}
 const point={lat:40.707269,lon:-73.996}
 const bit=Math.floor((point.lon+180-x)*2048)+2048*Math.floor((90-point.lat-y)*2048)
 bytes[bit>>3]|=128>>(bit%8)
 const land=landTest(new Map([['106-49',bytes]]))
 assert.ok(!land(near.lat,near.lon))
 assert.ok(land(point.lat,point.lon))
 assert.equal(canopies(tile,new Uint8Array(size).fill(11),()=>0,()=>false).count,0)
})
