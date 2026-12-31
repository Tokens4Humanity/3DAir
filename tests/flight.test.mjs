import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import {normalize,normalizedFeed,normalizeDetails,tracePoints,trafficPlugin} from '../server/traffic.mjs'
import {greatCircle,plausibleRoute,interpolate,project,replayAt,Track,diff,aircraftAltitude} from '../src/motion.js'
import {solarVector,sunlight} from '../src/light.js'
import {typeInfo,identity,flightTerm,displayedFlight,matchesMetadata} from '../src/catalog.js'
const read=f=>JSON.parse(fs.readFileSync('public/data/'+f+'.json'))
const sample=read('dal988'),lib=read('catalog'),codes=read('airlines')
const now=sample.points[0].at
const f={...sample.points[0],lat:0,lon:179.999,track:90,heading:91,gs:360,rate:600}
const near=(x,target,tol=.001)=>assert.ok(Number.isFinite(x)&&Math.abs(x-target)<=tol,x+' != '+target+' ± '+tol)
const raw={hex:'a4000f',flight:'  dal988 ',lat:40,lon:-75,alt_geom:32500,alt_baro:32000,t:'A320',r:'N357NW',gs:380,track:27,seen_pos:1.75,baro_rate:-122}
test('discard stale, ground, invalid and unpositioned messages',()=>{
 for(const patch of [{seen_pos:61},{seen_pos:undefined,seen:75},{alt_baro:'ground'},{lat:NaN},{lon:180.1},{hex:''},{hex:'TRUCK'},{t:'GND'},{alt_geom:null,alt_baro:null}])assert.equal(normalize({...raw,...patch},now),undefined)
 assert.throws(()=>normalizedFeed({aircraft:[]}))
})
test('ADS-B age and units, time in seconds and milliseconds',()=>{
 const a=normalizedFeed({now:now/1000,ac:[raw]})
 assert.deepEqual(normalizedFeed({now,aircraft:[raw]}),a)
 const p=a.flights[0]
 assert.equal(p.at,now-1750);assert.equal(p.call,'DAL988');assert.equal(p.id,'A4000F')
 assert.equal(p.rate,-122);assert.equal(p.heading,p.track)
 near(aircraftAltitude(p),9906)
 const pressure=normalize({...raw,alt_geom:null},now)
 near(pressure.undulation,-34.04,.02);near(aircraftAltitude(pressure),32000*.3048-34.04,.02)
})
test('one projection only, with a stale cutoff and antimeridian wrap',()=>{
 const t=new Track(f)
 const pos=t.sample(now+20000)
 near(greatCircle(f,pos).km,3.704)
 assert.ok(pos.lon<-179.9);near(pos.geo,32700)
 assert.deepEqual(t.sample(now+35000),t.sample(now+45000))
 assert.equal(t.sample(now-1000).geo,f.geo)
 const selected=t
 assert.equal(selected.current,f)
 assert.deepEqual(selected.sample(now+20000),project(f,now+20000))
})
test('track updates are ordered, smooth on receipt and independent of identifier collisions',()=>{
 const t=new Track(f)
 const t1=now+18000,p=t.sample(t1)
 const next={...p,lon:p.lon+.05,at:t1}
 t.update(next,t1);near(t.sample(t1).lon,p.lon)
 t.update({...f,at:now+5},t1)
 t.update({...next,id:'222222',at:t1+22},t1)
 assert.equal(t.current,next);assert.equal(t.history.length,2)
 near(t.sample(t1+2500).lon,project(next,t1+2500).lon)
})
test('wrapped track and circular turn extrapolation',()=>{
 assert.equal(diff(359,1),2);assert.equal(diff(-179,179),-2)
 const mid=interpolate({...f,lon:179,track:359},{...f,lon:-179,track:1},.5)
 assert.equal(mid.lon,-180);near(mid.track,0)
 const q=project({...f,track:0,turn:5},now+12000)
 near(q.track,18);near(greatCircle(f,q).bearing,13.51,.1)
})
test('recorded track is continuous and timestamps survive scrubbing',()=>{
 assert.ok(sample.points.length>=30)
 const pts=sample.points
 for(let i=1;i<pts.length;i++){
  const d=pts[i].at-pts[i-1].at
  assert.ok(d>0&&d<=45000)
  const p=replayAt(pts,pts[i-1].at-now+d/2)
  near(p.lat,(pts[i-1].lat+pts[i].lat)*.5)
  assert.equal(p.id,'A4000F')
 }
 assert.equal(replayAt(pts,1e9),pts.at(-1))
 const trace=tracePoints({timestamp:now/1000,trace:[[.5,35,-76,20060,300,32,0,-500,null,'adsb_icao',20200],[1,21,30,'ground']]})
 assert.equal(trace.length,1);assert.equal(trace[0].geo,20200);assert.equal(trace[0].at,now+500)
})
test('callsigns, registrations and engineering variants have different roles',()=>{
 assert.equal(flightTerm('DL 0988',codes),'DAL988')
 assert.equal(flightTerm('B6 150',codes),'JBU150')
 assert.equal(flightTerm('DLH112',codes),'DLH112')
 assert.equal(flightTerm('A4000F',codes),'A4000F')
 assert.equal(flightTerm('AA 477B',codes),'AAL477B')
 assert.equal(flightTerm('aa477b',codes,{link:true}),'AA477B')
 assert.equal(flightTerm('AC159A',codes,{link:true}),'AC159A')
 assert.equal(flightTerm('DL0988',codes,{link:true}),'DAL988')
 assert.equal(flightTerm('N357NW',codes),'N357NW')
 assert.equal(displayedFlight('DAL988',codes),'DL988')
 const m=identity(f,lib)
 assert.equal(m.key,'a320');assert.equal(m.paint,'DAL');assert.equal(m.verified,false)
 const specific=identity(f,{...lib,tails:{N357NW:{operator:'UAL',paint:'UAL'}}})
 assert.equal(specific.paint,'UAL');assert.equal(specific.verified,true)
 assert.equal(identity({...f,call:'XYZ123'},lib).paint,null)
 assert.equal(identity({...f,type:'B38M',call:'UAL123'},lib).key,'b38m')
 assert.ok(identity({...f,type:'B38M',call:'UAL123'},lib).adapted)
 assert.equal(typeInfo('E75L').approx,true);assert.equal(typeInfo('UNKNOWN').key,null)
})
test('a flight number previously used on another route cannot override a current track',()=>{
 const p=sample.points[0]
 const historical={call:p.call,from:{lat:37.619,lon:-122.375},to:{lat:40.64,lon:-73.78}}
 assert.equal(plausibleRoute(p,historical),false)
 const plausible={call:p.call,from:{lat:37.8,lon:-79.5},to:{lat:34.1,lon:-84.3}}
 assert.ok(plausibleRoute(p,plausible));assert.equal(plausibleRoute({...p,track:35},plausible),false)
 const d=normalizeDetails({response:{aircraft:{mode_s:p.id,registration:p.reg,icao_type:p.type,type:'A320 212'}}},p.id)
 assert.ok(matchesMetadata(p,d.plane));assert.ok(!matchesMetadata({...p,reg:'N999'},d.plane))
})
test('solar azimuth and altitude use UTC, hemisphere, date and longitude',()=>{
 const time=Date.UTC(2026,2,20,12)
 const equator=solarVector(0,0,time)
 near(Math.hypot(equator.x,equator.y,equator.z),1,.000001)
 assert.ok(equator.z>.995);assert.ok(solarVector(0,180,time).z<-.99)
 assert.ok(solarVector(0,0,time-21600000).x>.99)
 assert.ok(solarVector(75,0,Date.UTC(2026,11,21,12)).z<0)
 assert.equal(sunlight(f,9000,time).day,0)
 assert.equal(sunlight(f,9000,time,'day').day,1)
})
test('server filters arguments and never forwards keys in a config response',async()=>{
 let middleware
 const plugin=trafficPlugin({ADSB_LOL_KEY:'private',GOOGLE_MAPS_API_KEY:'browser'})
 plugin.configureServer({middlewares:{use:(prefix,h)=>middleware=h}})
 async function call(url,method='GET',origin='same-origin'){
  const r={setHeader(){},end(s){this.body=JSON.parse(s)}}
  await middleware({method,url,headers:{'sec-fetch-site':origin}},r)
  return r
 }
 assert.equal((await call('/config','GET','cross-site')).statusCode,403)
 assert.equal((await call('/config','POST')).statusCode,403)
 assert.deepEqual((await call('/config')).body,{googleKey:'browser',refresh:8000})
 for(const url of ['/traffic?r=100','/traffic?lat=30&lon=72&r=251','/find?by=__proto__&q=DAL988','/find?by=hex&q=BAD','/trace?q=x'])assert.equal((await call(url)).statusCode,400)
})
