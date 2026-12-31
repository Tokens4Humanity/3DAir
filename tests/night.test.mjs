import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {createHash} from 'node:crypto'
import {makeNightAtlas,nightWindow,atlasWidth} from '../src/night-grid.js'
import {drawStreets,streetWidth,cellSize,inGrid,streetGrid} from '../src/streets.js'
import {sunlight} from '../src/light.js'
import {encodeView,readView} from '../src/view.js'
import {roadCell} from '../server/roads.mjs'
const maps=Object.fromEntries(['night','coasts'].map(id=>[id,JSON.parse(fs.readFileSync('public/data/'+id+'/index.json'))]))
function source(id,key){
 const bytes=gunzipSync(fs.readFileSync('public/data/'+id+'/'+key+'.bin'))
 assert.equal(bytes.length,1200**2)
 assert.equal(createHash('sha256').update(bytes).digest('hex').slice(0,20),maps[id].cells[key])
 return bytes
}
test('regional WGS84 light atlases wrap in longitude, stop at the poles and keep north at the top',async()=>{
 assert.equal(nightWindow(-180,2).id,nightWindow(180,2).id)
 assert.deepEqual(nightWindow(-180,90).tiles.map(t=>t.key),['71-0','0-0','1-0','71-1','0-1','1-1'])
 assert.equal(nightWindow(179.99,-90).tiles.length,6)
 const grid=nightWindow(-74,40.71)
 const pixels=await makeNightAtlas(grid,maps,source)
 const sample=(lon,lat)=>{
  const x=Math.floor(240*(lon-grid.lon+7.5)),y=Math.floor(240*(grid.lat+7.5-lat))
  const k=2*(x+y*atlasWidth)
  return [pixels[k],pixels[k+1]]
 }
 assert.deepEqual(sample(-73.966,40.779),[255,255])
 assert.deepEqual(sample(-73.77,40.64),[202,255])
 assert.deepEqual(sample(-71.3,40.2),[0,0])
 assert.deepEqual(sample(-78.7,38.3),[1,255])
})
test('observed lighting and the independent land mask are traceable on both hemispheres',()=>{
 assert.equal(maps.night.origins.length,8)
 assert.equal(Object.keys(maps.coasts.cells).length,2592)
 assert.equal(Object.keys(maps.night.cells).length,1620)
 for(const [lon,lat,glow,land]of [[-87,43,0,0],[-122.4,37.78,255,255],[151.205,-33.886,255,255],[139.76,35.676,255,255]]){
  const grid=nightWindow(lon,lat)
  for(const [id,value] of [['night',glow],['coasts',land]]){
   const cell=maps[id].cells[grid.id]??0
   const x=Math.floor((lon-grid.lon+2.5)*240),y=Math.floor((grid.lat+2.5-lat)*240)
   assert.equal(typeof cell==='number'?cell:source(id,grid.id)[y*1200+x],value)
  }
 }
 if(process.env.FULL_TEXTURE_TEST==='1'){
  for(const [id,map] of Object.entries(maps))for(const [key,data] of Object.entries(map.cells)){
   if(typeof data==='string')source(id,key)
   else assert.ok(data===0||data===255)
  }
 }
})
test('road segment masks are geographically stable, including across a window shift',async()=>{
 const grid=streetGrid(-73.793,40.639)
 assert.equal(grid.id,'604-770')
 assert.equal(streetGrid(0,89),null)
 assert.ok(inGrid(streetGrid(179.99,0),streetGrid(-179.99,0)))
 assert.ok(!inGrid(grid,streetGrid(151.209,-33.8)))
 for(const [x,y] of [[-1,4],[12,2048],[7.8,53],[1,NaN]])await assert.rejects(roadCell(x,y))
 const bytes=new Uint8Array(2*streetWidth**2)
 const lines=Int16Array.from([2,4,0,2048,4096,2048])
 drawStreets(bytes,lines,0,0,grid)
 drawStreets(bytes,lines,-1,0,{...grid,col:grid.col+1})
 const p=2*(cellSize*1.5*streetWidth)
 const a=bytes.subarray(p,p+2*cellSize),b=bytes.subarray(p+2*cellSize,p+4*cellSize)
 assert.ok(a.some((v,i)=>i%2===1&&v>30))
 assert.deepEqual(a,b)
 assert.ok(!bytes.slice(p-streetWidth*11,p-streetWidth*8).some(Boolean))
})
test('night override remains dark at altitude and survives a copied link',()=>{
 const f={lat:40,lon:-74,heading:49,id:'A4000F'}
 const sun=sunlight(f,12500,Date.UTC(2026,6,1,16),'night')
 assert.equal(sun.strength,0)
 assert.equal(sun.day,0)
 const q=encodeView({track:{current:f}},{atmo:{lighting:'night',enabled:true},aircraft:{},target:{a:-52,e:8,z:1}})
 assert.equal(readView(q).lighting,'night')
 assert.equal(readView(new URLSearchParams('sun=unsupported')).lighting,'local')
})
