import {ancestor,tileId,unproject} from './geodesy.js'
import {terrarium} from './topography.js'

const mapterhorn='https://tiles.mapterhorn.com/'
const national='https://basemap.nationalmap.gov/arcgis/rest/services/USGSImageryOnly/MapServer/tile/'
const jersey='https://maps.nj.gov/arcgis/rest/services/Basemap/Orthos_Natural_2020_NJ_WM/MapServer/tile/'

// The regional services have irregular edges. Use the global layer below
// them and on missing tiles. Never send a callsign or track to a provider.
export function imageryZoom({lat,lon}){
 if(lat>40.45&&lat<40.96&&lon>-74.64&&lon<-74.105)return 18
 if(lat>24.5&&lat<49&&lon>-125&&lon<-66.9)return 16
 return 13
}
export function imagerySources(t){
 const zoom=imageryZoom(t),sources=[]
 const add=(source,level,base)=>{
  const {x,y,z}=ancestor(t,Math.min(t.z,level))
  const url=base?base+z+'/'+y+'/'+x+'?blankTile=false':mapterhorn+'imagery/'+z+'/'+x+'/'+y+'.webp'
  sources.push({url,source,z})
 }
 if(zoom===18&&t.z>15)add('nj',18,jersey)
 // Keep one mosaic across the levels visible from cruise altitude.
 if(zoom>=16&&t.z>=9)add('usgs',16,national)
 add('mapterhorn',13)
 return sources
}
function transferred(bytes){
 if(typeof WorkerGlobalScope!=='undefined'&&self instanceof WorkerGlobalScope)self.postMessage({bytes})
}
async function bitmap(url,signal){
 const r=await fetch(url,{signal:AbortSignal.any([signal,AbortSignal.timeout(11000)])})
 if(!r.ok||r.headers.get('blank-tile')==='true')throw Error('No raster')
 const blob=await r.blob()
 transferred(blob.size)
 signal.throwIfAborted()
 const image=await createImageBitmap(blob,{colorSpaceConversion:'none'})
 if(image.width!==image.height||![256,512].includes(image.width)||signal.aborted){
  image.close()
  throw Error('Invalid raster')
 }
 return image
}
export async function readImage(tile,signal,read=bitmap){
 for(const {url,source,z} of imagerySources(tile)){
  signal.throwIfAborted()
  try{
   const image=await read(url,signal)
   const n=2**(tile.z-z)
   return {image,source,crop:[tile.x%n/n,tile.y%n/n,1/n]}
  }catch{signal.throwIfAborted()}
 }
 throw Error('Imagery unavailable')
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
 const image=await bitmap(url,signal)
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

// A DEM tile often serves several imagery tiles, a group of buildings
// and the clearance strip. Release the request only with its last reader.
export class HeightPool{
 constructor(read=readHeights,limit=64){
  this.read=read;this.limit=limit
  this.pending=new Map()
  this.ready=new Map()
 }
 async get(tile,signal){
  signal.throwIfAborted()
  const source=ancestor(tile,Math.min(tile.z,12)),id=tileId(source)
  const cached=this.ready.get(id)
  if(cached){
   this.ready.delete(id)
   this.ready.set(id,cached)
   return cached
  }
  let entry=this.pending.get(id)
  if(!entry){
   const controller=new AbortController()
   entry={users:0,controller}
   this.pending.set(id,entry)
   entry.promise=this.read(mapterhorn+id+'.webp',controller.signal,source).then(result=>{
    controller.signal.throwIfAborted()
    const raster={...source,...result}
    this.ready.set(id,raster)
    if(this.ready.size>this.limit)this.ready.delete(this.ready.keys().next().value)
    return raster
   }).finally(()=>{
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
   const raster=await entry.promise
   signal.throwIfAborted()
   return raster
  }finally{
   signal.removeEventListener('abort',release)
   if(!signal.aborted)release()
  }
 }
}
