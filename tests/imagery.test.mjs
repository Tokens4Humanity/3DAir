import {test} from 'node:test'
import assert from 'node:assert/strict'
import {project,ancestor} from '../src/earth/geodesy.js'
import {imagerySources,imageryZoom,HeightPool,readImage,removeByteNoise} from '../src/earth/raster.js'

const tile=(lat,lon,z)=>({...ancestor(project(lat,lon,z),z),lat,lon})
test('open imagery uses XYZ for the global layer and row then column for regional orthos',()=>{
 const brazil=tile(-23.54,-46.63,13),ny=tile(40.73,-73.99,16),nj=tile(40.714,-74.15,18)
 assert.equal(imageryZoom(brazil),13)
 assert.equal(imageryZoom(ny),16)
 assert.equal(imageryZoom(nj),18)
 assert.equal(imageryZoom(tile(65,-150,14)),13)
 assert.equal(imagerySources(brazil)[0].url,'https://tiles.mapterhorn.com/imagery/13/'+brazil.x+'/'+brazil.y+'.webp')
 const [first,second,third]=imagerySources(nj)
 assert.ok(first.url.includes('maps.nj.gov/'))
 assert.ok(first.url.includes('/18/'+nj.y+'/'+nj.x))
 assert.ok(second.url.includes('basemap.nationalmap.gov/'))
 assert.equal(second.z,16)
 assert.equal(third.z,13)
 for(const row of [first,second,third])assert.ok(!row.url.includes('key='))
})
test('a missing high resolution source falls back to the right quadrant of a real parent',async()=>{
 const t=tile(40.721,-74.14,18)
 const record=[]
 const image={width:256,height:256}
 const result=await readImage(t,new AbortController().signal,async url=>{
  record.push(url)
  if(record.length===1)throw Error('Unavailable')
  return image
 })
 assert.equal(result.image,image)
 assert.equal(result.source,'usgs')
 assert.deepEqual(result.crop,[t.x%4/4,t.y%4/4,.25])
 assert.equal(record.length,2)
})
test('a canceled raster request never starts a fallback',async()=>{
 const c=new AbortController()
 let attempts=0
 await assert.rejects(readImage(tile(40.714,-74.15,18),c.signal,async()=>{
  attempts++
  c.abort()
  throw Error('Failed')
 }))
 assert.equal(attempts,1)
})
test('terrain and a clearance query share the same height field and do not cancel one another',async()=>{
 let calls=0,done
 const pool=new HeightPool((url,signal)=>new Promise(resolve=>{
  calls++
  signal.addEventListener('abort',()=>assert.fail('one consumer still needs the data'))
  done=resolve
 }),2)
 const a=new AbortController(),b=new AbortController()
 const t=tile(40.72,-74.14,16)
 const one=pool.get(t,a.signal),two=pool.get(t,b.signal)
 a.abort()
 await Promise.resolve()
 done({data:new Uint8Array(16),width:2})
 await assert.rejects(one)
 const result=await two
 assert.equal(result.z,12)
 assert.equal(await pool.get(t,b.signal),result)
 assert.equal(calls,1)
})
test('canvas fallback repairs isolated byte changes without flattening a ridge',()=>{
 const bytes=new Uint8Array(25*4)
 for(let i=0;i<25;i++){bytes[4*i]=i%5===4?129:128;bytes[4*i+1]=i%5}
 bytes[4*12]=127
 removeByteNoise(bytes,5)
 assert.equal(bytes[4*12],128)
 assert.equal(bytes[4*12+1],2)
 assert.equal(bytes[4*14],129)
})

test('only a tile entirely in the ocean mask can use mean sea level without a DEM',async()=>{
 const {oceanTile}=await import('../src/earth/raster.js')
 const rows=Array.from({length:180},()=>'s'.repeat(360).split(''))
 const nearLand=tile(40.51,-74.4,12)
 assert.ok(oceanTile(rows,nearLand))
 rows[49][105]='c'
 assert.equal(oceanTile(rows,nearLand),false)
 assert.equal(oceanTile(rows,tile(40.51,-74.4,7)),false)
 assert.equal(oceanTile([],nearLand),false)
})

test('an inland cruise does not switch between national and global mosaics at a refinement edge',()=>{
 const sources=new Set([10,11,12,13,14,15,16].map(z=>imagerySources(tile(39.89,-106.4,z))[0].source))
 assert.deepEqual([...sources],['usgs'])
 assert.equal(imagerySources(tile(41,-30,11))[0].source,'mapterhorn')
})
