import {test} from 'node:test'
import assert from 'node:assert/strict'
import {deflateSync} from 'node:zlib'
import {Vector3,Matrix4,FrontSide} from 'three'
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

test('both crown levels keep the tree grounded, and shadows use the same solid outline at either level',()=>{
 const cells=new Uint8Array(size)
 for(let y=201;y<205;y++)for(let x=214;x<218;x++)cells[y*512+x]=18
 const batch=canopies(tile,cells,()=>0)
 const forest=new Forest(),item=forest.make(batch)
 const lower=()=>{
  const position=item.mesh.geometry.getAttribute('position')
  let min=Infinity,max=-Infinity
  for(let i=0;i<position.count;i++){
   min=Math.min(min,position.getY(i))
   max=Math.max(max,position.getY(i))
  }
  assert.ok(min<=0&&max>.91&&max<=1.06)
  return position.count/3
 }
 forest.detail(item,44)
 const close=item.mesh.geometry
 assert.ok(lower()<=80)
 forest.caster(item)
 const shadow=item.mesh.geometry
 assert.ok(shadow!==close&&lower()<=36)
 // Crossing the hysteresis band after a shadow pass preserves the LOD.
 forest.detail(item,12)
 assert.equal(item.mesh.geometry,close)
 forest.detail(item,4)
 assert.ok(lower()<=24)
 assert.notEqual(item.mesh.geometry,shadow)
 forest.caster(item)
 assert.equal(item.mesh.geometry,shadow)
 item.dispose()
 forest.dispose()
})

test('leaf planes face outward from all four sides and above using single-sided rasterization',()=>{
 const forest=new Forest()
 assert.equal(forest.material.side,FrontSide)
 for(const geometry of [forest.high,forest.low]){
  const points=geometry.attributes.position
  for(const [x,y,z] of [[0,1,0],[0,.1,1],[0,.1,-1],[1,.1,0],[-1,.1,0]]){
   const view=new Vector3(x,y,z).normalize()
   let cover=0
   for(let i=0;i<points.count;i+=3){
    if(geometry.attributes.uv.getX(i)<0)continue
    const a=new Vector3().fromBufferAttribute(points,i)
    const b=new Vector3().fromBufferAttribute(points,i+1).sub(a)
    const c=new Vector3().fromBufferAttribute(points,i+2).sub(a)
    cover+=Math.max(0,b.cross(c).dot(view))*.5
   }
   assert.ok(cover>1.6,'Missing branch faces from '+view.toArray())
  }
 }
 forest.dispose()
})

test('a coarse north-up capture cannot change the crown detail retained in the flight lens',()=>{
 const cells=new Uint8Array(size)
 for(let y=201;y<205;y++)for(let x=214;x<218;x++)cells[y*512+x]=12
 const trees=canopies(tile,cells,()=>0)
 const forest=new Forest(),item=forest.make(trees)
 const draw=(px,overhead)=>{
  forest.detail(item,px,overhead)
  return item.mesh.geometry
 }
 const coarse=draw(4,true),fine=draw(22,false)
 assert.notEqual(fine,coarse)
 // Each lens stays on its own side of the transition until it leaves the band.
 assert.equal(draw(12,true),coarse)
 assert.equal(draw(12,false),fine)
 assert.equal(draw(5,true),coarse)
 assert.equal(draw(13,false),fine)
 item.dispose()
 forest.dispose()
})
