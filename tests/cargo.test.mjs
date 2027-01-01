import {test} from 'node:test'
import assert from 'node:assert/strict'
import {Matrix4,Vector3} from 'three'
import {fitCargo,loadCargo} from '../src/earth/cargo.js'
import {ecef,unproject} from '../src/earth/geodesy.js'

const tile={x:77078,y:98556,z:18,width:115.2}
const red=[175,83,73],blue=[58,81,127],white=[210,214,213]
const n=256
function fixture(rows,angle=.42){
 const pixels=new Uint8Array(n*n*4).fill(123)
 const c=Math.cos(angle),s=Math.sin(angle)
 for(let y=0;y<n;y++)for(let x=0;x<n;x++){
  const a=x+.5-128,b=y+.5-128
  const u=a*c+b*s,v=b*c-a*s
  for(const [dx,dy,length,width,tint] of rows){
   if(Math.abs(u-dx)<length/2&&Math.abs(v-dy)<width/2)pixels.set(tint,(y*n+x)*4)
  }
 }
 return pixels
}
test('parallel rectangular roofs give georeferenced fittings with independent colour and inferred height',()=>{
 const pixels=fixture([[0,0,27,5,red],[0,7,27,5,blue],[1,14,27,5,white]])
 const result=fitCargo(tile,pixels,n,()=>-29)
 assert.equal(result.count,3)
 const center=unproject({x:tile.x+.5,y:tile.y+.5,z:18})
 const basis=new Matrix4().fromArray(result.transform)
 const placement=new Matrix4().fromArray(result.matrices)
 const point=new Vector3().setFromMatrixPosition(placement).applyMatrix4(basis)
 assert.ok(point.distanceTo(ecef(center.lat,center.lon,-29+1.3))<.6)
 const dimension=new Vector3().setFromMatrixColumn(placement,0)
 assert.ok(Math.abs(dimension.length()-12.2)<.7)
 assert.ok(Math.abs(Math.atan2(dimension.z,dimension.x)-.42)<.045)
 assert.ok(result.colors[0]>result.colors[2])
 assert.ok(result.colors[5]>result.colors[3])
})
test('one roof, misaligned neighbours, small cars, road stripes and broad roofs stay flat',()=>{
 for(const rows of [
  [[0,0,27,5,red]],
  [[0,0,27,5,red],[18,8,27,5,blue],[-19,16,27,5,white]],
  ...[[10,4],[26,1],[34,13]].map(([length,width])=>[0,17,34,51].map(v=>[0,v,length,width,white]))
 ]){
  assert.equal(fitCargo(tile,fixture(rows),n,()=>0).count,0)
 }
})
test('a readback is never attempted for other imagery, a borrowed parent or a low resolution view',async()=>{
 const image={get width(){assert.fail('Read outside the high-resolution NJ source')}}
 for(const source of ['mapterhorn','usgs','photo'])assert.equal(await loadCargo(tile,{source,image},()=>0),null)
 assert.equal(await loadCargo({...tile,z:16},{source:'nj',image},()=>0),null)
 assert.equal(await loadCargo(tile,{source:'nj',image,crop:[.5,.5,.5]},()=>0),null)
})
