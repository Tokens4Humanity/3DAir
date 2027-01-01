import {Vector3} from 'three'
import {cellSize} from '../shore-grid.js'
import {shoreline} from './raster.js'
import {ecef,localFrame,unproject} from './geodesy.js'

// Published CHMv2 overview. Each byte estimates canopy height above
// the surface in metres. It is not a terrain or obstacle measurement.
const n=512
export async function readCanopy({x,y},signal,received,read=fetch){
 if(typeof DecompressionStream==='undefined')return null
 const request=await read('/api/canopy?x='+x+'&y='+y,
  {signal:AbortSignal.any([signal,AbortSignal.timeout(11000)])})
 if(request.status===204)return null
 if(!request.ok)throw Error('Canopy unavailable')
 const payload=await request.blob()
 received(payload.size)
 const result=new Uint8Array(n*n)
 const reader=payload.stream().pipeThrough(new DecompressionStream('deflate')).getReader()
 let i=0
 try{
  while(true){
   signal.throwIfAborted()
   const {value,done}=await reader.read()
   if(done)break
   if(i+value.length>result.length)throw Error('Oversized canopy')
   result.set(value,i)
   i+=value.length
  }
 }finally{await reader.cancel()}
 if(i!==result.length)throw Error('Incomplete canopy')
 return result
}

// Reuse the one-bit OSM coast grid. A pylon can look like a tree to a
// height estimator. Keep only inland peaks when the mask is available.
export function landTest(cells){
 return (lat,lon)=>{
  const x=Math.floor(180+lon),y=Math.floor(90-lat)
  const bits=cells.get(x+'-'+y)
  if(!bits)return bits!==false
  const bit=Math.floor((180+lon-x)*cellSize)+cellSize*Math.floor((90-lat-y)*cellSize)
  return !!(bits[bit>>3]&(128>>(bit%8)))
 }
}
const shores=new Map()
async function coast(id){
 const r=await fetch('/data/shore/'+id+'.bin',{signal:AbortSignal.timeout(6000)})
 if(!r.ok)throw Error('Missing coastline')
 const stream=r.body.pipeThrough(new DecompressionStream('gzip'))
 const bytes=new Uint8Array(await new Response(stream).arrayBuffer())
 if(bytes.length!==cellSize*cellSize/8)throw Error('Incomplete shoreline')
 return bytes
}
export async function landForTile({x,y,z}){
 const rows=await shoreline()
 const nw=unproject({x,y,z}),se=unproject({x:x+1,y:y+1,z})
 const cells=new Map()
 for(let j=Math.floor(90-nw.lat);j<90-se.lat;j++){
  for(let i=Math.floor(180+nw.lon);i<180+se.lon;i++){
   const kind=rows[j]?.[i],id=i+'-'+j
   if(kind==='s')cells.set(id,false)
   if(kind!=='c')continue
   if(!shores.has(id)){
    if(shores.size>=12)shores.delete(shores.keys().next().value)
    shores.set(id,coast(id).catch(()=>null))
   }
   cells.set(id,await shores.get(id))
  }
 }
 return cells.size?landTest(cells):null
}

function random(x){
 x=Math.imul(x^x>>>16,0x21f0aaad)
 x=Math.imul(x^x>>>15,0x735a2d97)
 return ((x^x>>>15)>>>0)/4294967296
}

// Place a crown at a supported peak in each patch. Preserve observed
// gaps, reject spikes, clamp crown width and cap dense cover at 16k
// instances per tile. The same data feeds both cameras and detail levels.
export function canopies({x,y,z,width},data,ground,land){
 const step=Math.max(4,Math.round(12*n/width))
 const middle=unproject({x:x+.5,y:y+.5,z})
 const frame=localFrame(middle,0)
 const matrices=[],colors=[]
 const p=new Vector3(),seed=x*16384+y
 for(let j=0;j<n;j+=step)for(let i=0;i<n;i+=step){
  let peak=0,index=0,score=0
  const endY=Math.min(j+step,n-1),endX=Math.min(i+step,n-1)
  for(let b=Math.max(j,1);b<endY;b++)for(let a=Math.max(i,1);a<endX;a++){
   const k=b*n+a,h=data[k]
   if(h<4||h>70||h<peak)continue
   const rank=h+random(seed+k+11)
   if(rank<=score)continue
   let neighbours=0,larger=false
   for(let dy=-1;dy<=1;dy++)for(let dx=-1;dx<=1;dx++){
    const q=data[k+dy*n+dx]
    if(q<=70&&q>h)larger=true
    if(q<=70&&q>=Math.max(3,.33*h))neighbours++
   }
   if(!larger&&neighbours>=3){peak=h;index=k;score=rank}
  }
  if(!peak)continue
  const r=random(seed+index),s=random(seed-index)
  const u=(index%n+.25+r*.5)/n,v=(Math.floor(index/n)+.25+s*.5)/n
  const {lat,lon}=unproject({x:x+u,y:y+v,z})
  if(land&&!land(lat,lon))continue
  ecef(lat,lon,ground(u,v),p).applyMatrix4(frame.toLocal)
  const radius=Math.min(9.5,peak*(.28+.17*r)+.8)
  const sin=Math.sin(6.28*s)*radius,cos=Math.cos(6.28*s)*radius
  const aspect=.78+.38*random(index+77)
  matrices.push(cos,0,sin,0,0,peak,0,0,-sin*aspect,0,cos*aspect,0,p.x,p.y,p.z,1)
  const brightness=.85+.31*random(index+seed+44)
  colors.push((69+27*s)*brightness,(86+23*r+8*s)*brightness,(56+18*s)*brightness)
 }
 return {count:matrices.length/16,transform:frame.toEarth.toArray(),matrices:new Float32Array(matrices),
  colors:new Uint8Array(colors)}
}
