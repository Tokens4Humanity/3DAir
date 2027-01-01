import {radius} from './map-grid.js'

const rio='https://pgeo3.rio.rj.gov.br/arcgis/rest/services/Imagens/Mosaico_2024/ImageServer/exportImage?'
const base='https://raster.geosampa.prefeitura.sp.gov.br/geoserver/geoportal/wms?'

// The service renders a fresh image per WMS window. Use a conservative
// interior of the city mosaic. Its published bounding box contains large
// opaque white areas in adjacent municipalities.
export function cityCoverage({lat,lon}){
 if(lat> -23.645&&lat< -23.509&&lon> -46.716&&lon< -46.62)return 'geosampa'
 if(lat> -23.03&&lat< -22.775&&lon> -43.47&&lon< -43.148)return 'rio'
}
export function cityImage({x,y,z},area){
 const middle=2**(z-1),meters=Math.PI*radius/middle
 const bbox=[x-middle,middle-y-1,x+1-middle,middle-y].map(n=>n*meters)
 if(area==='rio')return rio+new URLSearchParams({f:'image',bbox:bbox.join(','),bboxSR:3857,
  imageSR:3857,size:'512,512',format:'jpg',compressionQuality:83,interpolation:'RSP_BilinearInterpolation'})
 return base+new URLSearchParams({service:'WMS',version:'1.1.1',request:'GetMap',
  layers:'geoportal:ORTO_RGB_2020',srs:'EPSG:3857',bbox:bbox.join(','),
  width:512,height:512,format:'image/jpeg'})
}

// The Rio survey sets missing areas to pure white. Asking for PNG
// transparency sends ~6 times the data and punches holes in white roofs.
// Only remove bright regions connected to a long run along the margin.
export function clearMargin(data,n){
 let queue,head=0,tail=0,band=0
 const white=i=>data[i*4+3]&&data[i*4]>=250&&data[i*4+1]>=250&&data[i*4+2]>=250
 const visit=i=>{
  if(band?data[i*4+3]!==255:!white(i))return
  queue??=new Uint32Array(n*n)
  data[i*4+3]=Math.max(0,band-7)*30
  queue[tail++]=i
 }
 const scan=(start,stride)=>{
  let run=0
  for(let k=0;k<n;k++){
   const i=start+k*stride
   run=white(i)?run+1:0
   if(run===10)visit(i)
  }
 }
 scan(0,1);scan(n*(n-1),1)
 scan(0,n);scan(n-1,n)
 const spread=()=>{
  const i=queue[head++]
  if(i%n)visit(i-1)
  if(i%n<n-1)visit(i+1)
  if(i>=n)visit(i-n)
  if(i<n*(n-1))visit(i+n)
 }
 while(head<tail)spread()
 const margin=tail
 if(!margin||margin===n*n)return margin
 // Discard JPEG ringing at the clip boundary and feather the transition
 // into the coarser background. Each pixel enters the queue only once.
 head=0
 for(band=1;band<=15;band++){
  const end=tail
  while(head<end)spread()
 }
 return margin
}

export function surveyImage(image){
 const n=image.width
 try{
  const canvas=new OffscreenCanvas(n,n),ctx=canvas.getContext('2d',{willReadFrequently:true})
  ctx.drawImage(image,0,0)
  const pixels=ctx.getImageData(0,0,n,n)
  if(!clearMargin(pixels.data,n))return {image,alpha:false}
  ctx.putImageData(pixels,0,0)
  const result=canvas.transferToImageBitmap()
  image.close()
  return {image:result,alpha:true}
 }catch(error){image.close();throw error}
}

// Keep city servers' work bounded separately from static XYZ requests.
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
const saoPaulo=new CityRequests(),rioCity=new CityRequests()
export async function rasterBlob(url,signal){
 const city=url.startsWith(base)?saoPaulo:url.startsWith(rio)?rioCity:null
 const read=async()=>{
  const timeout=AbortSignal.timeout(city?6500:11000)
  let response
  try{
   response=await fetch(url,{credentials:'omit',signal:AbortSignal.any([signal,timeout])})
   if(!response.ok||response.headers.get('blank-tile')==='true'||!response.headers.get('content-type')?.startsWith('image/')){
    await response.body?.cancel()
    throw Error('No raster')
   }
   return await response.blob()
  }catch(error){
   if(city&&!signal.aborted)city.defer(response)
   throw error
  }
 }
 return city?city.run(signal,read):read()
}
