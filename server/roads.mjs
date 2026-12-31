// Regional extracts of the public, versioned Overture transportation archive.
// © OpenStreetMap contributors, Overture Maps Foundation, ODbL 1.0.
// The source archive is >100 GB. Read just its index and the z11 segments
// surrounding the aircraft. Never send a registration or flight code.
import {PMTiles} from 'pmtiles'
import {VectorTile} from '@mapbox/vector-tile'
import {PbfReader} from 'pbf'
import {gzipSync} from 'node:zlib'
const host='https://overturemaps-extras-us-west-2.s3.us-west-2.amazonaws.com'
const fallback='2026-12-16.0'
const ttl=86400000
let current,refresh=0
const waiting=new Map(),ready=new Map()
async function selectRelease(){
 const r=await fetch(host+'/?list-type=2&delimiter=%2F&prefix=tiles%2F&max-keys=40',{signal:AbortSignal.timeout(4500)})
 if(!r.ok)throw Error('Release catalog unavailable')
 const all=[...(await r.text()).matchAll(/<Prefix>tiles\/(\d{4}-\d\d-\d\d\.\d+)\/<\/Prefix>/g)].map(v=>v[1])
 return all.sort().at(-1)||fallback
}
function remote(release){
 const url=host+'/tiles/'+release+'/transportation.pmtiles'
 const pm=new PMTiles({
  getKey(){return url},
  async getBytes(offset,length){
   if(length>12*1024*1024)throw Error('Excessive road tile')
   const r=await fetch(url,{headers:{range:'bytes='+offset+'-'+(offset+length-1)},signal:AbortSignal.timeout(8000)})
   if(r.status!==206){await r.body?.cancel();throw Error('Road archive unavailable')}
   return {data:await r.arrayBuffer(),etag:r.headers.get('etag')||undefined}
  }
 })
 return {pm,release}
}
function select(){
 if(!current||Date.now()>refresh){
  refresh=Date.now()+ttl
  current=selectRelease().catch(()=>{refresh=Date.now()+3600000;return fallback}).then(remote)
 }
 return current
}
// Preserve the positions supplied by Overture. At this zoom many paths
// have no road class. Give them a soft background intensity only.
export function encodeRoads(tile){
 const out=[]
 if(tile){
  const l=new VectorTile(new PbfReader(new Uint8Array(tile))).layers.segment
  for(let i=0;l&&i<l.length;i++){
   const f=l.feature(i)
   const {class:kind,subtype,road_flags:flags}=f.properties
   if(f.type!==2||subtype&&subtype!=='road'||flags?.includes('is_tunnel'))continue
   const power=!kind?1:/^(?:motorway|trunk|primary)$/.test(kind)?4:/^(?:secondary|tertiary)$/.test(kind)?3:/^(?:living_street|residential|unclassified|service)$/.test(kind)?2:0
   if(!power)continue
   const scale=4096/f.extent
   for(const line of f.loadGeometry()){
    if(line.length<2||line.length>32767)continue
    out.push(line.length,power)
    for(const p of line)out.push(Math.round(p.x*scale),Math.round(p.y*scale))
   }
  }
 }
 const bytes=Buffer.alloc(out.length*2)
 for(let i=0;i<out.length;i++)bytes.writeInt16LE(out[i],i*2)
 return bytes
}
// Only resolved bytes can be shared across Worker request contexts. A PMTiles
// reader caches live requests internally, so the Worker owns one per lookup.
let edgeRelease,edgeUntil=0
async function selectEdge(){
 if(!edgeRelease||Date.now()>edgeUntil){
  try{edgeRelease=await selectRelease();edgeUntil=Date.now()+ttl}
  catch{edgeRelease=edgeRelease||fallback;edgeUntil=Date.now()+3600000}
 }
 return remote(edgeRelease)
}
export async function roadCell(x,y,{isolated=false}={}){
 if(![x,y].every(v=>Number.isSafeInteger(v)&&v>=0&&v<2048))throw Error('Invalid road cell')
 const {pm,release}=await (isolated?selectEdge():select())
 const k=release+'/'+x+'/'+y
 if(ready.has(k))return ready.get(k)
 if(!isolated&&waiting.has(k))return waiting.get(k)
 if(waiting.size>=24)throw Error('Too many tiles')
 const work=(async()=>{
  const tile=await pm.getZxy(11,x,y)
  const data=gzipSync(encodeRoads(tile?.data),{level:3})
  if(ready.size>=192)ready.delete(ready.keys().next().value)
  const result={data,release}
  ready.set(k,result)
  return result
 })()
 if(isolated)return work
 waiting.set(k,work)
 try{return await work}finally{waiting.delete(k)}
}
