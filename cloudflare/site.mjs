// Production entry point. Workers Static Assets serves matching files before
// this handler except for /api/*. No wildcard browser fallback for missing data.
import traffic from './traffic.mjs'
import {canopyCacheControl,canopyCell,canopyQuery} from '../server/canopy.mjs'
import {roadCell} from '../server/roads.mjs'
import {localStations} from '../server/observations.mjs'
import {validEntry,updateEntry,listEntries} from '../server/request-entry.mjs'

const json=(value,status=200)=>Response.json(value,{status,headers:{
 'cache-control':'private, no-store','x-content-type-options':'nosniff'
}})
const error=(message,status)=>json({error:message},status)
const missing=()=>new Response('Not found',{status:404,headers:{'cache-control':'no-store'}})
const modelPath=/^\/(?:models|mechanisms\/gear)\/[\w-]+\.glb$/

async function model(request,env,url,ctx){
 if(request.method!=='GET'&&request.method!=='HEAD')return error('GET required',405)
 const key=env.AIRCRAFT_RELEASE+url.pathname
 // The internal cache key carries the release. The public path is stable and
 // must revalidate so a new release cannot reuse outdated browser-side bytes.
 const cache=globalThis.caches?.default
 const cacheKey=new Request(url.origin+'/_3dair/'+key)
 const hit=await cache?.match(cacheKey)
 let saved=hit
 if(!saved){
  const item=await env.AIRCRAFT.get(key)
  if(!item)return missing()
  saved=new Response(item.body,{headers:{
   'Content-Type':'model/gltf-binary','Content-Length':String(item.size),
   'Cache-Control':'public, max-age=2592000, immutable','ETag':item.httpEtag,
   'X-Content-Type-Options':'nosniff'
  }})
  if(cache&&ctx)ctx.waitUntil(cache.put(cacheKey,saved.clone()).catch(()=>{}))
 }
 const headers=new Headers(saved.headers)
 headers.set('Cache-Control','public, max-age=0, must-revalidate')
 const etag=headers.get('ETag')
 if(etag&&request.headers.get('If-None-Match')===etag){
  headers.delete('Content-Length')
  return new Response(null,{status:304,headers})
 }
 return new Response(request.method==='HEAD'?null:saved.body,{headers})
}

async function requests(request,db){
 if(request.method==='GET'){
  const {results}=await db.prepare(listEntries).all()
  return json({entries:results})
 }
 if(request.method!=='POST')return error('GET or POST required',405)
 if(!/^application\/json(?:;|$)/i.test(request.headers.get('content-type')||''))return error('Expected JSON',415)
 if(request.headers.get('origin')!==new URL(request.url).origin)return error('Same origin required',403)
 if(Number(request.headers.get('content-length'))>256)return error('Too large',413)
 // Content-Length is optional. Enforce the limit on the actual bytes as well.
 const bytes=new Uint8Array(256)
 let offset=0
 for await(const chunk of request.body||[]){
  if(offset+chunk.length>bytes.length)return error('Too large',413)
  bytes.set(chunk,offset)
  offset+=chunk.length
 }
 let entry
 try{entry=JSON.parse(new TextDecoder().decode(bytes.subarray(0,offset)))}
 catch{return error('Invalid request',400)}
 if(!validEntry(entry))return error('Invalid model request',400)
 const {kind,type,brand,shown}=entry
 await db.prepare(updateEntry).bind(kind,type,brand,shown).run()
 return json({ok:true})
}

async function api(request,env,url){
 const {pathname,searchParams:q,origin}=url
 const from=request.headers.get('origin')
 if((from&&from!==origin)||request.headers.get('sec-fetch-site')==='cross-site')return error('Same origin required',403)
 if(pathname==='/api/model-requests')return requests(request,env.REQUESTS)
 if(request.method!=='GET')return error('GET required',405)
 if(pathname==='/api/canopy'){
  const xy=canopyQuery(q)
  if(!xy)return error('Invalid cell',400)
  const bytes=await canopyCell(...xy,{isolated:true,signal:request.signal})
  return new Response(bytes,{status:bytes?200:204,headers:{
   'content-type':'application/octet-stream','cache-control':canopyCacheControl(bytes),'x-content-type-options':'nosniff'
  }})
 }
 if(pathname==='/api/cesium-preview'){
  // Public by design. Only the contributor token is authorized on loopback.
  const key=env.CESIUM_PREVIEW_TOKEN?.trim()
  if(!key||key===env.ADSB_LOL_KEY?.trim()||key===env.CESIUM_ION_TOKEN?.trim())return error('Preview unavailable',503)
  return json({ion:key})
 }
 if(pathname==='/api/roads'){
  const x=q.get('x'),y=q.get('y')
  if(![x,y].every(v=>/^\d{1,4}$/.test(v)&&+v<2048))return error('Invalid cell',400)
  const {release,data}=await roadCell(+x,+y,{isolated:true})
  return new Response(data,{encodeBody:'manual',headers:{
   'content-type':'application/octet-stream','content-encoding':'gzip',
   'cache-control':'private, max-age=86400','x-overture-release':release
  }})
 }
 if(pathname==='/api/stations'){
  const lat=q.get('lat'),lon=q.get('lon')
  if(!lat?.trim()||!lon?.trim()||!(Math.abs(+lat)<=90&&Math.abs(+lon)<=180))return error('Invalid location',400)
  return json(await localStations(+lat,+lon))
 }
 if(pathname==='/api/airframe'){
  const id=q.get('q')?.toUpperCase()||'',reg=q.get('reg')||'',call=q.get('call')||''
  if(!/^A[A-F0-9]{5}$/.test(id)||!/^N[1-9][0-9]{0,4}[A-Z]{0,2}$/.test(reg)||!/^[A-Z0-9-]{0,14}$/.test(call))return error('Invalid aircraft',400)
  const row=await env.REQUESTS.prepare('SELECT plane, extra FROM airframes WHERE id=? AND reg=?').bind(id,reg).first()
  if(!row)return json({plane:null})
  const plane=JSON.parse(row.plane)
  if(row.extra&&/^DAL\d/.test(call))Object.assign(plane,JSON.parse(row.extra))
  return json({plane})
 }
 return traffic.fetch(request,env)
}

export default {
 async fetch(request,env,ctx){
  const url=new URL(request.url)
  try{
   if(url.pathname.startsWith('/api/'))return await api(request,env,url)
   if(modelPath.test(url.pathname))return await model(request,env,url,ctx)
   return missing()
  }catch{return error('Service temporarily unavailable',503)}
 }
}
