import {ancestor,tileId,unproject} from './geodesy.js'
import {cityCoverage,cityImage,rasterBlob,surveyImage} from './municipal.js'
import {terrarium} from './topography.js'

const mapterhorn='https://tiles.mapterhorn.com/'
const national='https://basemap.nationalmap.gov/arcgis/rest/services/USGSImageryOnly/MapServer/tile/'
const jersey='https://maps.nj.gov/arcgis/rest/services/Basemap/Orthos_Natural_2020_NJ_WM/MapServer/tile/'

// The regional services have irregular edges. Use the global layer below
// them and on missing tiles. Never send a callsign or track to a provider.
function region(t){
 const {lat,lon}=t
 if(lat>45.81&&lat<47.82&&lon>5.94&&lon<10.49)return 'swiss'
 if(lat>40.45&&lat<40.96&&lon>-74.64&&lon<-74.105)return 'nj'
 if(lat>24.5&&lat<49&&lon>-125&&lon<-66.9)return 'usgs'
 return cityCoverage(t)??'global'
}
const limits={swiss:18,nj:18,usgs:16,geosampa:16,rio:16,global:13}
export function imageryZoom(t,scale=Infinity){
 const source=region(t)
 // Dynamic city windows carry twice the samples of a 256 px national
 // tile. Keep the same texel footprint before splitting another level.
 if(t.z>=14&&(source==='geosampa'||source==='rio')&&scale<=2)return Math.min(t.z,limits[source])
 return limits[source]
}
export function imagerySources(t){
 const area=region(t),sources=[]
 const add=(source,level,base)=>{
  const {x,y,z}=ancestor(t,Math.min(t.z,level))
  const url=base?base+z+'/'+y+'/'+x+'?blankTile=false':mapterhorn+'imagery/'+z+'/'+x+'/'+y+'.webp'
  sources.push({url,source,z})
 }
 if(area==='swiss'&&t.z>13)add('mapterhorn',18)
 if(area==='nj'&&t.z>15)add('nj',18,jersey)
 // Keep one mosaic across the levels visible from cruise altitude.
 if((area==='usgs'||area==='nj')&&t.z>=9)add('usgs',16,national)
 if((area==='geosampa'||area==='rio')&&t.z>13){
  const tile=ancestor(t,Math.min(t.z,limits[area]))
  sources.push({source:area,z:tile.z,url:cityImage(tile,area)})
 }
 add('mapterhorn',13)
 return sources
}
// A 512 px global tile already provides two pixels per CSS pixel on
// the map. Let Geowatch choose one shared parent beyond native zoom.
export function mapImagery({x,y,z}){
 const center=unproject({x:x+.5,y:y+.5,z})
 return imagerySources({x,y,z,...center}).filter(t=>t.z===z&&(z>=12||t.source==='mapterhorn'))
}
function transferred(bytes){
 if(typeof WorkerGlobalScope!=='undefined'&&self instanceof WorkerGlobalScope)self.postMessage({bytes})
}
async function bitmap(url,signal,source){
 const blob=source?await photos.cell(url,signal):await download(url,signal)
 signal.throwIfAborted()
 const image=await createImageBitmap(blob,{colorSpaceConversion:'none'})
 if(image.width!==image.height||![256,512].includes(image.width)||signal.aborted){
  image.close()
  throw Error('Invalid raster')
 }
 if(source==='rio')return surveyImage(image)
 return {image,alpha:blob.type==='image/png'}
}

function composite(front,{image,crop:[u,v,scale]}){
 const w=front.width,h=front.height
 const canvas=new OffscreenCanvas(w,h),ctx=canvas.getContext('2d')
 ctx.drawImage(image,u*image.width,v*image.height,scale*image.width,scale*image.height,0,0,w,h)
 ctx.drawImage(front,0,0)
 return canvas.transferToImageBitmap()
}

// National imagery sometimes returns HTTP 200 and transparent ocean.
// A fallback is cropped in the coordinate system of its own parent.
export async function readImage(tile,signal,read=bitmap,compose=composite,sources=imagerySources(tile)){
 async function layer(start){
  for(let i=start;i<sources.length;i++){
   const {source,url,z}=sources[i]
   signal.throwIfAborted()
   let decoded
   try{decoded=await read(url,signal,source)}catch{signal.throwIfAborted();continue}
   const {image,alpha}=decoded,n=2**(tile.z-z)
   const crop=[tile.x%n/n,tile.y%n/n,1/n]
   if(signal.aborted){image.close();signal.throwIfAborted()}
   const regional={image,source,crop,underlay:!!alpha}
   if(!alpha||i+1===sources.length)return regional
   // The regional layer can itself be a parent. Composite at its level.
   let back,keep=false
   try{
    back=await layer(i+1)
    signal.throwIfAborted()
    // Keep the valid pixels and let the map paint its shared parent below.
    if(!back){keep=true;return regional}
    const [u,v,s]=back.crop
    back.crop=[u-crop[0]*s*n,v-crop[1]*s*n,s*n]
    return {image:compose(image,back),source,crop,underlay:back.underlay}
   }finally{back?.image.close();if(!keep)image.close()}
  }
 }
 const result=await layer(0)
 if(!result)throw Error('Imagery unavailable')
 return result
}

export function readMapImage(tile,signal,candidates){
 return readImage(tile,signal,bitmap,composite,candidates)
}

// Some browsers perturb canvas readback by a byte. A one-byte change
// in red would make a 256 m spike. Repair only isolated discontinuities.
export function removeByteNoise(data,width){
 const row=width*4
 for(let i=row+4;i<data.length-row-4;i+=4){
  if(i%row===0||i%row===row-4)continue
  const red=data[i-4]
  if(data[i]===red||data[i+4]!==red||data[i-row]!==red||data[i+row]!==red)continue
  const h=k=>terrarium(data[k],data[k+1],data[k+2])
  if(Math.abs(h(i)-h(i-4))>200&&Math.abs(h(i)-h(i+4))>200)data[i]=red
 }
}
// The global DEM is sparse offshore. Only an all-sea cell in the
// independent land mask justifies using zero metres above mean sea level.
export function oceanTile(rows,{x,y,z}){
 const nw=unproject({x,y,z}),se=unproject({x:x+1,y:y+1,z})
 for(let j=Math.floor(90-nw.lat);j<90-se.lat;j++){
  for(let i=Math.floor(180+nw.lon);i<180+se.lon;i++)if(rows[j]?.[i]!=='s')return false
 }
 return true
}
let shore
export function shoreline(){
 return shore??=fetch('/data/shore/index.json').then(r=>r.json()).then(d=>d.rows).catch(()=>[])
}
async function readHeights(url,signal,source){
 if(oceanTile(await shoreline(),source))return {width:1,data:new Uint8Array([128,0,0,255])}
 const {image}=await bitmap(url,signal)
 const {width}=image
 try{
  if(typeof VideoFrame!=='undefined'){
   const frame=new VideoFrame(image,{timestamp:0})
   try{
    const data=new Uint8Array(width*width*4)
    await frame.copyTo(data,{format:'RGBA'})
    return {width,data}
   }catch{
    // Older implementations do not support conversion to RGBA.
   }finally{frame.close()}
  }
  const ctx=new OffscreenCanvas(width,width).getContext('2d',{willReadFrequently:true})
  ctx.drawImage(image,0,0)
  const {data}=ctx.getImageData(0,0,width,width)
  removeByteNoise(data,width)
  return {width,data}
 }finally{image.close()}
}

// Share each in-flight read until its last consumer leaves. A visible
// ancestor can serve many different child crops. Share compressed bytes,
// never ImageBitmaps, because each tile owns and closes its own bitmap.
export class RasterReads{
 constructor(read,limit=0,clock=Date.now){
  this.read=read;this.limit=limit;this.clock=clock
  this.retry=new Map()
  this.pending=new Map()
  this.ready=new Map()
 }
 async cell(id,signal,source){
  signal.throwIfAborted()
  const cached=this.ready.get(id)
  if(cached){
   this.ready.delete(id)
   this.ready.set(id,cached)
   return cached
  }
  if(this.retry.get(id)>this.clock())throw Error('Raster cooldown')
  this.retry.delete(id)
  let entry=this.pending.get(id)
  if(!entry){
   const controller=new AbortController()
   entry={users:0,controller}
   this.pending.set(id,entry)
   entry.promise=this.fetch(id,controller.signal,source).finally(()=>{
    if(this.pending.get(id)===entry)this.pending.delete(id)
   })
  }
  entry.users++
  const release=()=>{
   if(!--entry.users&&this.pending.get(id)===entry){
    this.pending.delete(id)
    entry.controller.abort()
   }
  }
  signal.addEventListener('abort',release,{once:true})
  try{
   const value=await entry.promise
   signal.throwIfAborted()
   return value
  }finally{
   signal.removeEventListener('abort',release)
   if(!signal.aborted)release()
  }
 }
 async fetch(id,signal,source){
  try{
   const result=await this.read(id,signal,source)
   signal.throwIfAborted()
   if(this.limit){
    this.ready.set(id,result)
    if(this.ready.size>this.limit)this.ready.delete(this.ready.keys().next().value)
   }
   return result
  }catch(error){
   if(!signal.aborted){
    this.retry.set(id,this.clock()+15000)
    if(this.retry.size>256)this.retry.delete(this.retry.keys().next().value)
   }
   throw error
  }
 }
}

async function download(url,signal){
 const blob=await rasterBlob(url,signal)
 transferred(blob.size)
 return blob
}
const photos=new RasterReads(download)

// One decoded height field can also serve the buildings, canopy and
// clearance strip. Keep a bounded set of those numeric samples in memory.
export class HeightPool extends RasterReads{
 constructor(read=readHeights,limit=64,clock=Date.now){
  super(async(id,signal,source)=>({...source,...await read(mapterhorn+id+'.webp',signal,source)}),limit,clock)
 }
 async get(tile,signal){
  const start=Math.min(tile.z,12)
  for(let z=start;z>=Math.max(0,start-2);z--){
   signal.throwIfAborted()
   const source=ancestor(tile,z)
   try{return await this.cell(tileId(source),signal,source)}
   catch{signal.throwIfAborted()}
  }
  throw Error('Elevation unavailable')
 }
}
