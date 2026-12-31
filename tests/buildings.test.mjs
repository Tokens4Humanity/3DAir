import {test} from 'node:test'
import assert from 'node:assert/strict'
import {Vector3} from 'three'
import {buildingShape,extrude,buildingSource} from '../src/earth/buildings.js'

const layer=features=>({length:features.length,feature:i=>features[i]})
const square=[[0,0],[128,0],[128,128],[0,128],[0,0]]
const hole=[[35,35],[35,93],[93,93],[93,35],[35,35]]
const polygon=(properties,...rings)=>({type:3,extent:4096,properties,
 loadGeometry:()=>rings.map(ring=>ring.map(([x,y])=>({x,y})))})
const tile={x:8192,y:8192,z:14,width:2446}
test('building dimensions distinguish measured heights, levels, basements and estimates',()=>{
 assert.equal(buildingShape({height:22,num_floors:4}).top,22)
 assert.equal(buildingShape({num_floors:10}).top,32)
 assert.ok(buildingShape({}).estimated)
 assert.equal(buildingShape({is_underground:true}),null)
 assert.equal(buildingShape({height:0}),null)
 assert.equal(buildingShape({height:2,min_height:3}),null)
})
test('roof holes stay open and exterior triangles face away from Earth',()=>{
 const grid=extrude(tile,{building:layer([polygon({height:30},square,hole)])},()=>-11)
 assert.equal(grid.count,1)
 const point=i=>new Vector3().fromArray(grid.positions,3*i).add(grid.center)
 let area=0
 for(let i=0;i<grid.indices.length;i+=3){
  const [a,b,c]=grid.indices.slice(i,i+3)
  if(grid.wall[2*a+1]>=0)continue
  const [p,q,r]=[a,b,c].map(point)
  assert.ok(q.sub(p).cross(r.sub(p)).dot(p)>0)
  const [u,v,w]=[a,b,c].map(k=>grid.uv.slice(2*k,2*k+2))
  area+=Math.abs((v[0]-u[0])*(w[1]-u[1])-(w[0]-u[0])*(v[1]-u[1]))/2
 }
 assert.ok(Math.abs(area-(128**2-58**2)/4096**2)<1e-8)
 assert.ok(Math.abs(point(0).x-6378156)<.01)
})
test('mapped parts replace their shell without losing buildings with missing parts',()=>{
 const grid=extrude(tile,{building:layer([polygon({id:'A',has_parts:true},square),
  polygon({id:'B',has_parts:true},square),polygon({is_underground:true},square)]),
  building_part:layer([polygon({building_id:'A',height:78,min_height:10},square)])},()=>11)
 assert.equal(grid.count,2)
 assert.equal(grid.estimated,1)
 assert.ok(grid.positions.every(Number.isFinite))
})
test('the remote reader requires an exact byte range and rejects whole archives',async()=>{
 let requested
 const source=buildingSource('https://example.invalid/city',async (url,{headers})=>{
  requested=headers.range
  return new Response(new Uint8Array(8),{status:200})
 })
 await assert.rejects(source.getBytes(80,8))
 assert.equal(requested,'bytes=80-87')
 await assert.rejects(source.getBytes(0,128*1024**2))
 assert.equal(requested,'bytes=80-87')
})
