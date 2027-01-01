import {lookupRegistration,reconcileFlight} from './registry.mjs'
import {canopyCacheControl,canopyCell,canopyQuery} from './canopy.mjs'
import {roadCell} from './roads.mjs'
import {localStations} from './observations.mjs'
import {modelRequests} from './model-requests.mjs'
import {createFeed} from './feed.mjs'
import {localScenery} from './preview.mjs'
export {normalize,normalizedFeed,normalizeDetails,tracePoints} from './feed.mjs'

export function trafficPlugin(env){
 const handle=createFeed(env,{reconcile:flights=>flights.map(reconcileFlight)})
 const browserToken=localScenery(env)
 function install(server){
  const requests=modelRequests(env.MODEL_REQUESTS_DB||undefined)
  server.httpServer?.once('close',requests.close)
  server.middlewares.use('/api',async(req,res)=>{
   res.setHeader('content-type','application/json')
   res.setHeader('cache-control','no-store')
   const send=(obj,code=200)=>{res.statusCode=code;res.end(JSON.stringify(obj))}
   if(req.headers['sec-fetch-site']==='cross-site')return send({error:'Local browser only'},403)
   let {pathname,searchParams:q}=new URL(req.url,'http://localhost')
   if(pathname==='/model-requests')return requests.handle(req,send)
   if(req.method!=='GET')return send({error:'Local browser only'},403)
   try{
    if(pathname==='/canopy'){
     const xy=canopyQuery(q)
     if(!xy)return send({error:'Invalid cell'},400)
     const controller=new AbortController()
     res.once('close',()=>controller.abort())
     const bytes=await canopyCell(...xy,{signal:controller.signal})
     res.setHeader('content-type','application/octet-stream')
     res.setHeader('cache-control',canopyCacheControl(bytes))
     res.statusCode=bytes?200:204
     return res.end(bytes)
    }
    if(pathname==='/config'){
     const ion=q.get('map')==='1'?'':await browserToken(req.headers.host)
     return handle(pathname,q,data=>send({...data,ion}))
    }
    if(pathname==='/roads'){
     const x=q.get('x'),y=q.get('y')
     if(![x,y].every(v=>/^\d{1,4}$/.test(v)&&+v<2048))return send({error:'Invalid cell'},400)
     const {release,data}=await roadCell(+x,+y)
     res.setHeader('content-type','application/octet-stream')
     res.setHeader('content-encoding','gzip')
     res.setHeader('cache-control','private, max-age=86400')
     res.setHeader('x-overture-release',release)
     return res.end(data)
    }
    if(pathname==='/stations'){
     const lat=+q.get('lat'),lon=+q.get('lon')
     if(!q.get('lat')?.trim()||!q.get('lon')?.trim()||!(Math.abs(lat)<=90&&Math.abs(lon)<=180))return send({error:'Invalid location'},400)
     return send(await localStations(lat,lon))
    }
    if(pathname==='/airframe'){
     const term=q.get('q')?.toUpperCase()||''
     const reg=q.get('reg')||'',call=q.get('call')||''
     if(!/^A[A-F0-9]{5}$/.test(term)||!/^N[1-9][0-9]{0,4}[A-Z]{0,2}$/.test(reg)||!/^[A-Z0-9-]{0,14}$/.test(call))return send({error:'Invalid aircraft'},400)
     return send({plane:lookupRegistration(term,reg,call)})
    }
    return await handle(pathname,q,send)
   }catch{
    return send({error:'Local data unavailable'},503)
   }
  })
 }
 return {name:'3dair-live',configureServer:install,configurePreviewServer:install}
}
