import {radius} from './geodesy.js'

const base='https://raster.geosampa.prefeitura.sp.gov.br/geoserver/geoportal/wms?'

// The service renders a fresh image per WMS window. Use a conservative
// interior of the city mosaic. Its published bounding box contains large
// opaque white areas in adjacent municipalities.
export function centralSaoPaulo({lat,lon}){
 return lat> -23.645&&lat< -23.509&&lon> -46.716&&lon< -46.62
}
export function cityImage({x,y,z}){
 const middle=2**(z-1),meters=Math.PI*radius/middle
 const bbox=[x-middle,middle-y-1,x+1-middle,middle-y].map(n=>n*meters)
 return base+new URLSearchParams({service:'WMS',version:'1.1.1',request:'GetMap',
  layers:'geoportal:ORTO_RGB_2020',srs:'EPSG:3857',bbox:bbox.join(','),
  width:512,height:512,format:'image/jpeg'})
}

// Keep the WMS server's work bounded separately from static XYZ requests.
// A timeout or service cooldown immediately lets the global parent through.
export class CityRequests{
 constructor(limit=3,clock=Date.now){
  this.limit=limit;this.clock=clock
  this.active=0;this.retry=0
  this.waiting=[]
 }
 defer(response){
  const delay=response?.headers.get('retry-after')
  const now=this.clock()
  const until=delay&&/^\d+$/.test(delay)?now+Number(delay)*1000:Date.parse(delay)||0
  this.retry=Math.max(this.retry,now+30000,until)
 }
 async run(signal,read){
  signal.throwIfAborted()
  if(this.retry>this.clock())throw Error('Map service cooldown')
  if(this.active>=this.limit){
   await new Promise((resolve,reject)=>{
    const cancel=()=>{
     this.waiting.splice(this.waiting.indexOf(start),1)
     reject(signal.reason)
    }
    const start=()=>{
     signal.removeEventListener('abort',cancel)
     resolve()
    }
    this.waiting.push(start)
    signal.addEventListener('abort',cancel,{once:true})
   })
  }else this.active++
  try{
   signal.throwIfAborted()
   if(this.retry>this.clock())throw Error('Map service cooldown')
   return await read()
  }finally{
   if(this.waiting.length)this.waiting.shift()()
   else this.active--
  }
 }
}
const city=new CityRequests()
export async function rasterBlob(url,signal){
 const municipal=url.startsWith(base)
 const read=async()=>{
  const timeout=AbortSignal.timeout(municipal?6500:11000)
  let response
  try{
   response=await fetch(url,{credentials:'omit',signal:AbortSignal.any([signal,timeout])})
   if(!response.ok||response.headers.get('blank-tile')==='true'||!response.headers.get('content-type')?.startsWith('image/')){
    await response.body?.cancel()
    throw Error('No raster')
   }
   return await response.blob()
  }catch(error){
   if(municipal&&!signal.aborted)city.defer(response)
   throw error
  }
 }
 return municipal?city.run(signal,read):read()
}
