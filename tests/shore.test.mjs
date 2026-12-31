import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {makeWaterMask,cellSize,shoreGrid} from '../src/shore-grid.js'

const dir='public/data/shore/'
const index=JSON.parse(readFileSync(dir+'index.json'))
const read=id=>gunzipSync(readFileSync(dir+id+'.bin'))
test('shoreline mask wraps at the date line and stays within the 180 latitude bands',()=>{
 const edge=shoreGrid(179.96,50)
 assert.deepEqual(edge,shoreGrid(-180.04,50))
 assert.deepEqual(edge.cells.map(c=>c.x),[359,0,359,0])
 for(const lat of [90,-90,89.999,-89.999,0]){
  assert.ok(shoreGrid(179,lat).cells.every(c=>c.y>=0&&c.y<180))
 }
})
test('all world cells are classified and every mixed shoreline has a complete independent bit field',()=>{
 assert.equal(index.rows.length,180)
 assert.equal(index.size,cellSize)
 let count=0
 for(const [y,row] of index.rows.entries()){
  assert.match(row,/^[lsc]{360}$/)
  if(!process.env.FULL_TEXTURE_TEST)continue
  for(let x=0;x<360;x++)if(row[x]==='c'){
   const data=read(x+'-'+y)
   assert.equal(data.length,cellSize*cellSize/8)
   count++
  }
 }
 if(process.env.FULL_TEXTURE_TEST)assert.equal(count,6897)
})
test('the Hudson and open sea receive reflections, Central Park and inland ground keep the original image',async()=>{
 const grid=shoreGrid(-74,40.77)
 const {kind,mask}=await makeWaterMask(grid,index,read)
 assert.equal(kind,'coast')
 const sample=(lon,lat)=>{
  const x=Math.floor((lon-grid.lon+1)*cellSize),y=Math.floor((grid.lat-lat+1)*cellSize)
  return mask[y*cellSize*2+x]
 }
 assert.equal(sample(-74,40.77),255)
 assert.equal(sample(-73.9654,40.7829),0)
 assert.equal(sample(-73.553,40.154),255)
 assert.equal(sample(-74.5,40.8),0)
 const unused=()=>assert.fail('uniform regions need no data requests')
 assert.deepEqual(await makeWaterMask(shoreGrid(-140,20),index,unused),{kind:'sea'})
 assert.deepEqual(await makeWaterMask(shoreGrid(-105,39),index,unused),{kind:'land'})
 await assert.rejects(makeWaterMask(grid,index,()=>new Uint8Array(1)))
})
