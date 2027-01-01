import {test} from 'node:test'
import assert from 'node:assert/strict'
import {project,ancestor} from '../src/earth/geodesy.js'
import {imagerySources,imageryZoom,HeightPool,readImage,removeByteNoise,mapImagery} from '../src/earth/raster.js'

const tile=(lat,lon,z)=>({...ancestor(project(lat,lon,z),z),lat,lon})
test('open imagery uses XYZ for the global layer and row then column for regional orthos',()=>{
 const brazil=tile(-8.05,-34.9,13),ny=tile(40.73,-73.99,16),nj=tile(40.714,-74.15,18)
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
  return {image}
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

test('map zoom requests each native level once and can draw an international parent',()=>{
 const address=(lat,lon,z)=>ancestor(project(lat,lon,z),z)
 assert.deepEqual(mapImagery(address(40.67,-73.82,9)).map(t=>t.source),['mapterhorn'])
 assert.deepEqual(mapImagery(address(40.76,-73.99,15)).map(t=>t.source),['usgs'])
 assert.deepEqual(mapImagery(address(40.705,-74.15,17)).map(t=>t.source),['nj'])
 assert.deepEqual(mapImagery(address(-23.5,-46.63,17)),[])
 assert.equal(mapImagery(address(-23.5,-46.63,13))[0].source,'mapterhorn')
 const high=tile(47.37,8.54,17)
 assert.equal(imageryZoom(high),18)
 assert.equal(mapImagery(high)[0].z,17)
 assert.deepEqual(imagerySources(high).map(t=>t.z),[17,13])
})

test('a partially transparent regional tile gets a real underlay with the right parent crop',async()=>{
 const t=tile(40.75,-73.98,16),closed=[]
 const fake=name=>({name,close(){closed.push(name)}})
 const read=async url=>url.includes('nationalmap.gov')?{image:fake('front'),alpha:true}:{image:fake('back')}
 const result=await readImage(t,new AbortController().signal,read,(front,back)=>{
  assert.equal(front.name,'front')
  assert.equal(back.image.name,'back')
  assert.deepEqual(back.crop,[t.x%8/8,t.y%8/8,.125])
  return fake('composite')
 })
 assert.equal(result.image.name,'composite')
 assert.deepEqual(result.crop,[0,0,1])
 assert.deepEqual(closed.sort(),['back','front'])
})

test('an unavailable global underlay leaves the cropped regional image usable',async()=>{
 const t=tile(40.723,-74.14,18),sources=[]
 let closed=0
 const image={close(){closed++}}
 const result=await readImage(t,new AbortController().signal,async(_url,_signal,source)=>{
  sources.push(source)
  if(source==='usgs')return {image,alpha:true}
  throw Error('Service unavailable')
 })
 assert.deepEqual(sources,['nj','usgs','mapterhorn'])
 assert.equal(result.source,'usgs')
 assert.equal(result.image,image)
 assert.deepEqual(result.crop,[t.x%4/4,t.y%4/4,.25])
 assert.equal(result.underlay,true)
 assert.equal(closed,0)
 result.image.close()
 assert.equal(closed,1)
})
test('a tile with no usable image reports failure for terrain fallback',async()=>{
 await assert.rejects(readImage(tile(40.75,-73.98,16),new AbortController().signal,
  async()=>{throw Error('Offline')}),/Imagery unavailable/)
})
test('canceling an underlay closes all decoded inputs and cannot publish a partial result',async()=>{
 const signal=new AbortController(),closed=[]
 const read=async url=>{
  const alpha=url.includes('nationalmap.gov')
  if(!alpha)signal.abort()
  return {alpha,image:{close(){closed.push(alpha)}}}
 }
 await assert.rejects(readImage(tile(40.75,-73.98,16),signal.signal,read))
 assert.deepEqual(closed.sort(),[false,true])
})

test('a missing New Jersey image composites the full national parent at its own scale',async()=>{
 const t=tile(40.723,-74.14,18)
 const read=async url=>{
  if(url.includes('maps.nj.gov'))throw Error('No image')
  return {image:{close(){}},alpha:url.includes('nationalmap.gov')}
 }
 const parent=ancestor(t,16)
 const result=await readImage(t,new AbortController().signal,read,(_,back)=>{
  assert.deepEqual(back.crop,[parent.x%8/8,parent.y%8/8,1/8])
  return {}
 })
 assert.deepEqual(result.crop,[t.x%4/4,t.y%4/4,1/4])
})
test('a transparent native map image asks Geowatch for a shared global backing',async()=>{
 const t=tile(40.1,-73.3,15)
 const result=await readImage(t,new AbortController().signal,async()=>({image:{},alpha:true}),null,mapImagery(t))
 assert.equal(result.underlay,true)
})

test('the city orthophoto uses bounded metric WMS windows inside central São Paulo',()=>{
 const cg=tile(-23.6273,-46.6564,16)
 const [city,world]=imagerySources(cg)
 assert.equal(city.source,'geosampa')
 assert.equal(world.z,13)
 assert.equal(imageryZoom(cg),16)
 assert.deepEqual(mapImagery(cg).map(s=>s.source),['geosampa'])
 const u=new URL(city.url),p=u.searchParams
 assert.equal(u.hostname,'raster.geosampa.prefeitura.sp.gov.br')
 assert.equal(p.get('layers'),'geoportal:ORTO_RGB_2020')
 assert.equal(p.get('srs'),'EPSG:3857')
 assert.equal(p.get('width'),'512')
 const [west,south,east,north]=p.get('bbox').split(',').map(Number)
 // Independent spherical Mercator point for the test airport.
 const a=6378137,rad=Math.PI/180
 const x=a*cg.lon*rad,y=a*Math.log(Math.tan(Math.PI/4+cg.lat*rad/2))
 assert.ok(west<x&&x<east&&south<y&&y<north)
 assert.ok(Math.abs(east-west-611.496)<.001)
 const next=imagerySources({...cg,x:cg.x+1})[0]
 assert.equal(+new URL(next.url).searchParams.get('bbox').split(',')[0],east)
 assert.equal(imagerySources(tile(-23.56,-46.63,13))[0].source,'mapterhorn')
 for(const [lat,lon] of [[-23.434,-46.478],[-23.46,-46.68],[-23.7,-46.62],[-22.9,-43.09]]){
  const outside=tile(lat,lon,16)
  assert.equal(imageryZoom(outside),13)
  assert.deepEqual(mapImagery(outside),[])
 }
})

test('a missing elevation cell shares one coarser read across the terrain, buildings and clearance strip',async()=>{
 const calls=[]
 let now=0
 const pool=new HeightPool(async(url,signal,cell)=>{
  calls.push(cell.z)
  if(cell.z===12&&now<15000)throw Error('Unavailable')
  return {width:1,data:Uint8Array.of(128,21,0,255)}
 },4,()=>now)
 const signal=new AbortController().signal
 const p=project(40.72,-74.14,12)
 const terrain=tile(40.72,-74.14,18)
 const [one,two,three]=await Promise.all([terrain,tile(40.72,-74.14,14),p].map(t=>pool.get(t,signal)))
 assert.equal(one.z,11)
 assert.equal(two,one)
 assert.equal(three,one)
 assert.equal(one.x,Math.floor(p.x/2))
 assert.equal(one.y,Math.floor(p.y/2))
 assert.deepEqual(calls,[12,11])
 now=4000
 assert.equal(await pool.get(p,signal),one)
 assert.deepEqual(calls,[12,11])
 now=16000
 assert.equal((await pool.get(p,signal)).z,12)
 assert.deepEqual(calls,[12,11,12])
})
test('an outage never invents sea level over land or walks to the root',async()=>{
 const calls=[]
 const pool=new HeightPool(async(url,signal,cell)=>{
  calls.push(cell.z)
  throw Error('Unavailable')
 })
 const s=new AbortController().signal,t=tile(40.72,-74.14,16)
 for(let i=0;i<20;i++)await assert.rejects(pool.get(t,s))
 assert.deepEqual(calls,[12,11,10])
 assert.equal(pool.ready.size,0)
})
test('a canceled elevation job neither requests a parent nor penalizes the returning view',async()=>{
 const calls=[]
 const pool=new HeightPool(async(url,signal,cell)=>{
  calls.push(cell.z)
  if(calls.length===1)await new Promise((resolve,reject)=>signal.addEventListener('abort',()=>reject(signal.reason)))
  return {width:1,data:Uint8Array.of(128,21,0,255)}
 })
 const t=tile(39,-105,15),c=new AbortController()
 const job=pool.get(t,c.signal)
 c.abort()
 await assert.rejects(job,{name:'AbortError'})
 assert.equal((await pool.get(t,new AbortController().signal)).z,12)
 assert.deepEqual(calls,[12,12])
})

test('Rio city and airport windows agree with the map and stop before Niterói',()=>{
 for(const [lat,lon] of [[-22.91,-43.163],[-22.81,-43.25],[-22.99,-43.37]]){
  const t=tile(lat,lon,16)
  const [city,world]=imagerySources(t)
  assert.equal(city.source,'rio')
  assert.equal(city.z,16)
  assert.equal(world.z,13)
  assert.equal(mapImagery(t)[0].url,city.url)
  const image=new URL(city.url),q=image.searchParams
  assert.equal(image.hostname,'pgeo3.rio.rj.gov.br')
  assert.match(image.pathname,/Mosaico_2024\/ImageServer\/exportImage$/)
  assert.equal(q.get('imageSR'),'3857')
  assert.equal(q.get('bboxSR'),'3857')
  assert.equal(q.get('size'),'512,512')
  const [west,south,east,north]=q.get('bbox').split(',').map(Number)
  const x=lon*20037508.342789244/180,y=6378137*Math.asinh(Math.tan(lat*Math.PI/180))
  assert.ok(west<x&&x<east&&south<y&&y<north)
 }
 assert.equal(imageryZoom(tile(-22.89,-43.095,16)),13)
 assert.equal(imagerySources(tile(-22.919,-43.17,13))[0].source,'mapterhorn')
})

test('several visible crops share one image transfer and a missing parent cools down',async()=>{
 const {RasterReads}=await import('../src/earth/raster.js')
 const parent=imagerySources(tile(40.715,-74.135,18)).at(-1).url
 let now=0,calls=0
 const loads=new RasterReads(async()=>{
  calls++
  if(!now)throw Error('Unavailable')
  return new Blob(['map'])
 },0,()=>now)
 const c=new AbortController()
 await Promise.all(Array.from({length:10},()=>assert.rejects(loads.cell(parent,c.signal))))
 await assert.rejects(loads.cell(parent,c.signal))
 assert.equal(calls,1)
 now=16000
 const [a,b]=await Promise.all([loads.cell(parent,c.signal),loads.cell(parent,c.signal)])
 assert.equal(await a.text(),'map')
 assert.equal(a,b)
 assert.equal(calls,2)
 assert.equal(loads.ready.size,0,'only concurrent image readers share bytes')
})
test('an aborted image crop releases its share and never closes the parent used by another camera',async()=>{
 const {RasterReads}=await import('../src/earth/raster.js')
 const jobs=[]
 const loads=new RasterReads((id,signal)=>new Promise((done,reject)=>{
  jobs.push({signal,done})
  signal.addEventListener('abort',()=>reject(signal.reason))
 }))
 const a=new AbortController(),b=new AbortController()
 const one=loads.cell('area',a.signal),two=loads.cell('area',b.signal)
 a.abort()
 assert.equal(jobs.length,1)
 assert.ok(!jobs[0].signal.aborted)
 jobs[0].done(1)
 await assert.rejects(one,{name:'AbortError'})
 assert.equal(await two,1)
 const last=loads.cell('area',b.signal)
 b.abort()
 assert.ok(jobs[1].signal.aborted)
 const next=loads.cell('area',new AbortController().signal)
 jobs[2].done(2)
 await assert.rejects(last,{name:'AbortError'})
 assert.equal(await next,2)
})
