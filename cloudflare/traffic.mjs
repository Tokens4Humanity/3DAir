// Traffic routes only. Keep the paid secret on this side of the HTTP API.
import {createFeed} from '../server/feed.mjs'
import {registry} from './registry.mjs'

const routes = new Set(['/api/config','/api/traffic','/api/find','/api/details','/api/trace'])
const handlers = new WeakMap()
const send = (body,status=200) => Response.json(body,{status,headers:{
 'cache-control':'private, no-store','x-content-type-options':'nosniff',
 ...(status===429 && body.retry ? {'retry-after':String(body.retry)} : {})
}})

export default {
 async fetch(request,env){
  const url = new URL(request.url)
  if(!routes.has(url.pathname))return send({error:'Unknown route'},404)
  if(request.method!=='GET')return send({error:'GET required'},405)
  const origin=request.headers.get('origin')
  if((origin && origin!==url.origin)||request.headers.get('sec-fetch-site')==='cross-site')return send({error:'Same origin required'},403)
  // Workers can bind multiple environments in one process. Never share results
  // or outstanding I/O between credentials or between active Worker requests.
  let handle=handlers.get(env)
  if(!handle){
   // Workers accepts manual redirects. A 3xx is rejected by the feed before
   // a second request can carry credentials to a different host.
   handle=createFeed(env,{coalesce:false,redirect:'manual',reconcile:registry(env.REQUESTS)})
   handlers.set(env,handle)
  }
  return handle(url.pathname.slice(4),url.searchParams,send)
 }
}
