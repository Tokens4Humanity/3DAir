import {gunzipSync} from 'node:zlib'
import {localHeights} from './runways.mjs'
const num=n=>typeof n==='number' && Number.isFinite(n)
const clean=s=>String(s??'').trim().toUpperCase().replace(/[^A-Z0-9~-]/g,'').slice(0,14)
const n=(x,alt=0)=>num(x)?x:alt
const validPosition=(lat,lon)=>num(lat)&&num(lon)&&Math.abs(lat)<=90&&Math.abs(lon)<=180
const ident=s=>/^[~]?[A-F0-9]{6}$/.test(s)
export function normalize(a,now,allowSurface=false){
 const age=n(a?.seen_pos,n(a?.seen))
 const id=clean(a?.hex)
 if(!a||!validPosition(a.lat,a.lon)||a.t==='GND'||age>60||!ident(id))return
 const surface=a.alt_baro==='ground'
 if(surface?!allowSurface||/^C/.test(a.category):!num(a.alt_geom)&&!num(a.alt_baro))return
 const geo=surface?null:n(a.alt_geom,null),baro=n(a.alt_baro,null)
 const gs=Math.max(0,n(a.gs)),turn=surface?0:n(a.track_rate)
 const roll=surface?0:n(a.roll,Math.atan(turn*Math.PI/180*gs*.514444/9.80665)*180/Math.PI)
 const noTrack=!num(a.track)&&!num(a.true_heading),noSpeed=!num(a.gs)
 const noRate=!surface&&!num(a.geom_rate)&&!num(a.baro_rate)
 return {id,call:clean(a.flight),reg:clean(a.r),type:clean(a.t),category:clean(a.category),
 lat:a.lat,lon:a.lon,track:n(a.track,n(a.true_heading)),heading:n(a.true_heading,n(a.track)),gs,roll,turn,rate:surface?0:n(a.geom_rate,n(a.baro_rate)),
 ...(surface?{onGround:true}:{}),
 ...(noTrack||noSpeed?{noTrack,noSpeed,motionUnknown:true}:{}),
 ...(!num(a.track)?{noCourse:true}:{}),...(!num(a.true_heading)?{noHeading:true}:{}),
 ...(!num(a.track_rate)?{noTurn:true}:{}),...(!num(a.roll)?{noRoll:true}:{}),
 ...(noRate?{noRate:true}:{}),
 geo,baro,...localHeights({lat:a.lat,lon:a.lon,track:a.track,gs,geo,baro}),at:Math.round(now-Math.max(0,age)*1000)}
}
export function normalizedFeed(raw){
 const now=raw.now<1e11?raw.now*1000:raw.now
 if(!num(now)||now<=0||!Array.isArray(raw.ac||raw.aircraft))throw Error('Invalid traffic data')
 return {now,flights:(raw.ac||raw.aircraft).map(a=>normalize(a,now)).filter(Boolean)}
}
function port(a){
 if(!a||!validPosition(a.latitude,a.longitude))return
 const code=clean(a.iata_code||a.icao_code)
 if(!code)return
 return {code,city:String(a.municipality??'').slice(0,60),lat:a.latitude,lon:a.longitude}
}
export function normalizeDetails(raw,id){
 const a=raw.response?.aircraft,r=raw.response?.flightroute
 const plane=clean(a?.mode_s)===id?{type:clean(a.icao_type),model:String(a.type||'').slice(0,50),reg:clean(a.registration),operator:clean(a.registered_owner_operator_flag_code),manufacturer:String(a.manufacturer||'').slice(0,40)}:undefined
 const route=r?{call:clean(r.callsign_icao||r.callsign),iata:clean(r.callsign_iata),from:port(r.origin),to:port(r.destination)}:undefined
 return {plane,route}
}
export function tracePoints(raw){
 if(!num(raw.timestamp)||!Array.isArray(raw.trace))return []
 return raw.trace.filter(t=>num(t[0])&&validPosition(t[1],t[2])&&t[3]!=='ground').map(t=>({at:Math.round((raw.timestamp+t[0])*1000),lat:t[1],lon:t[2],baro:n(t[3],null),geo:n(t[10],null),gs:n(t[4]),track:n(t[5]),rate:n(t[7])})).slice(-240)
}
// Keys are chosen by a trusted server binding, never by request headers or URLs.
// Local Vite and the production traffic Worker share parsing and quota rules.
export function createFeed(env,{reconcile=flights=>flights,coalesce=true,redirect='error'}={}){
 const cache=new Map(),pending=new Map()
 let waitUntil=0,remaining
 const apiKey=env.ADSB_LOL_KEY?.trim()||''
 const googleKey=env.GOOGLE_MAPS_API_KEY?.trim()||''
 // Some authenticated responses omit quota headers. A declared plan is
 // a polling budget, never an estimate of requests left in the account.
 let dailyLimit=apiKey?(env.ADSB_LOL_PLAN==='clearance'?6000:undefined):500
 async function get(url,ttl,source='traffic',id){
  const key=source+'/'+url
  const hit=cache.get(key)
  if(hit&&Date.now()-hit.time<ttl)return hit.value
  if(coalesce&&pending.has(key))return pending.get(key)
  const remote=source==='details'
  if(!remote&&Date.now()<waitUntil)throw Error('Quota')
  const task=(async()=>{
   const base=remote?'https://api.adsbdb.com/v0/':'https://api.adsb.lol/'
   const r=await fetch(base+url,{headers:{'user-agent':'3DAir/0.1 (noncommercial flight viewer)',...(!remote&&apiKey?{'x-api-key':apiKey}:{})},redirect,signal:AbortSignal.timeout(remote?4500:10500)})
   if(!remote){
    // A published limit takes precedence over the configured budget.
    // The presence of a key alone does not establish a paid tier.
    const allowance=r.headers.get('x-ratelimit-limit')?.match(/(?:^|,)\s*(\d+)\s*;\s*w=86400\b/i)
    if(allowance)dailyLimit=Number(allowance[1])
    const count=r.headers.get('x-ratelimit-remaining')
    if(count!=null&&/^\d+$/.test(count))remaining=Number(count)
    if(r.status===429){
     const retry=r.headers.get('retry-after')
     const seconds=Number(retry)||(Date.parse(retry)-Date.now())/1000
     waitUntil=Date.now()+Math.max(seconds||60,5)*1000
    }
   }
   if(!r.ok)throw Error('Source '+r.status)
   const buf=Buffer.from(await r.arrayBuffer())
   const raw=JSON.parse((buf[0]===31&&buf[1]===139?gunzipSync(buf):buf).toString())
   const value=remote?normalizeDetails(raw,id):url.startsWith('1/trace/')?{points:tracePoints(raw)}:normalizedFeed(raw)
   if(cache.size>=100)cache.delete(cache.keys().next().value)
   if(value.flights){
    value.flights=await reconcile(value.flights)
    // Keep only the surface reports from the same response. Never put
    // ground vehicles or parked aircraft on the airborne map. Resolve an
    // individual landing only for the target of an active follow request.
    value.surface=new Map((raw.ac||raw.aircraft).filter(a=>a?.alt_baro==='ground').map(a=>[clean(a.hex),a]))
   }
   cache.set(key,{time:Date.now(),value});return value
  })()
  if(!coalesce)return task
  pending.set(key,task)
  try{return await task}finally{pending.delete(key)}
 }
 return async function handle(pathname,q,send){
  const feed=async(url,ttl,follow)=>{
   const value=await get(url,follow?(dailyLimit>=6000?1350:2000):ttl)
   const {now,flights,surface}=value
   const ground=follow&&surface.has(follow)?normalize(surface.get(follow),now,true):undefined
   return send({now,flights,ground,remaining,dailyLimit})
  }
  try{
   if(pathname==='/config')return send({googleKey:q.get('map')==='1'||googleKey===apiKey?'':googleKey,refresh:apiKey?8000:20000})
   const follow=q.get('follow')
   if(follow!=null&&!ident(follow))return send({error:'Invalid tracked aircraft'},400)
   if(pathname==='/traffic'){
    const lat=+q.get('lat'),lon=+q.get('lon'),r=+q.get('r')
    if(!['lat','lon','r'].every(k=>q.get(k)?.trim())||!validPosition(lat,lon)||!num(r)||r<1||r>250||follow&&r!==24)return send({error:'Invalid region'},400)
    return await feed('v2/lat/'+lat.toFixed(2)+'/lon/'+lon.toFixed(2)+'/dist/'+Math.ceil(r),apiKey?5000:15000,follow)
   }
   const term=clean(q.get('q'))
   if(!term||term.length>10||term!==q.get('q').toUpperCase())return send({error:'Invalid search'},400)
   if(pathname==='/find'){
    const modes={call:'callsign',reg:'reg',hex:'hex'},by=q.get('by')
    if(follow&&(by!=='hex'||follow!==term))return send({error:'Invalid tracked aircraft'},400)
    if(Object.hasOwn(modes,by)&&(by!=='hex'||ident(term)))return await feed('v2/'+modes[by]+'/'+term,apiKey?4000:10000,follow)
   }
   if(pathname==='/trace'&&/^[0-9A-F]{6}$/.test(term))return send(await get('1/trace/recent/'+term.toLowerCase(),90000))
   if(pathname==='/details'&&/^[0-9A-F]{6}$/.test(term)){
    const call=clean(q.get('call'))
    const suffix=/^[A-Z]{3}[A-Z0-9]{1,5}$/.test(call)?'?callsign='+call:''
    return send(await get('aircraft/'+term+suffix,21600000,'details',term).catch(()=>({})))
   }
   return send({error:'Unknown request'},400)
  }catch{
   let retry=Math.max(0,Math.ceil((waitUntil-Date.now())/1000))
   return send({error:retry?'Feed rate limit reached':'Traffic source unavailable',retry},retry?429:503)
  }
 }
}
