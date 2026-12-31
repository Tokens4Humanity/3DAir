import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {diff,greatCircle,predictionWindow,project,replayAt,Track} from '../src/motion.js'
import {acceptFollow,followInterval,followURL} from '../src/traffic.js'
import {sceneHeight} from '../src/clearance.js'
import {normalize,trafficPlugin} from '../server/traffic.mjs'
import {localHeights} from '../server/runways.mjs'

const now=Date.UTC(2026,11,27,17)
const raw={hex:'a4000f',flight:'DAL988',r:'N357NW',lat:0,lon:179.999,gs:200,track:90,geom_rate:0,alt_geom:30000,t:'A320'}
const f=normalize(raw,now)
const fix=(sec,extra={})=>({...project(f,now+sec*1000),at:now+sec*1000,...extra})
const near=(x,y,tol)=>assert.ok(Math.abs(x-y)<tol,x+' != '+y)
test('a report on the current trajectory preserves velocity through the full correction and the date line',()=>{
 const t=new Track(f)
 for(const s of [10,20,30]){
  const receipt=now+1000*s+600
  t.update(fix(s),receipt)
  for(const ms of [0,20,600,1240,2120,2499,2500,3200]){
   const p=t.sample(receipt+ms),q=t.sample(receipt+ms+100)
   near(greatCircle(p,q).km*10000/.514444,200,.01)
   near(diff(p.track,q.track),0,.001)
   assert.ok(p.lon< -179)
  }
 }
})
test('follow keeps the Mode S target while the region moves, rejects outliers and recovers on a later valid report',()=>{
 const a={track:new Track(f)}
 const receive=(v,time=v?.at)=>acceptFollow(a,{flights:v?[v]:[]},time)
 assert.equal(receive(fix(3,{lon:16})),false)
 assert.equal(a.feedError,'Position outlier')
 assert.equal(a.track.current,f)
 assert.match(followURL(a,true,now+4000),/by=hex/)
 assert.equal(receive(fix(4,{reg:'N90111'})),false)
 assert.equal(receive(fix(5,{id:'000001'})),false)
 assert.equal(receive(fix(6,{call:''})),true)
 assert.equal(a.track.current.call,'DAL988')
 assert.match(followURL(a,true,now+6500),/traffic/)
 assert.equal(receive(fix(6),now+9000),false)
 assert.equal(a.track.history.length,2)
 assert.equal(receive(undefined,now+11000),false)
 assert.equal(receive(fix(14)),true)
 assert.equal(a.track.held(now+51000),true)
 assert.deepEqual(a.track.sample(now+51000),a.track.sample(now+99000))
})
test('a missing velocity is recovered from coherent positions without assuming a stop or a turn to north',()=>{
 const n=fix(5)
 const incomplete=normalize({...raw,lat:n.lat,lon:n.lon,track:null,gs:null},n.at)
 assert.equal(predictionWindow(incomplete),0)
 const t=new Track(f)
 t.update(incomplete,n.at)
 near(t.current.track,90,.01)
 near(t.current.heading,90,.01)
 near(t.current.gs,200,.01)
 assert.equal(t.current.motionUnknown,false)
 assert.ok(greatCircle(t.current,t.sample(n.at+5000)).km>.51)
})
test('a rounded age on a repeated position does not restart prediction or clear a missing signal',()=>{
 const a={track:new Track(f)}
 const receive=(next,receipt)=>acceptFollow(a,{flights:[next]},now+receipt)
 // The server reconstructs "at" by subtracting an age from a later poll.
 // A newer response time does not mean a new position was received.
 const repeat={...f,at:f.at+74}
 assert.equal(receive(repeat,5000),false)
 assert.equal(a.track.history.length,1)
 assert.equal(a.track.update(repeat,now+7000),false)
 assert.equal(receive(repeat,15000),false)
 assert.equal(a.missing,true)
 assert.equal(receive({...repeat,at:f.at+95},20000),false)
 assert.equal(a.feedError,'Awaiting update')
 assert.equal(a.track.held(now+35100),true)
 assert.equal(receive(fix(36),36000),true)
 assert.equal(a.track.history.length,2)
 assert.equal(a.missing,false)
 // Even a small time increment may be real if the location changes.
 const next=project(a.track.current,now+36090)
 assert.equal(receive({...next,at:now+36090},36100),true)
 const stopped={...f,gs:0,onGround:true,surfaceHeight:1}
 const t=new Track(stopped)
 assert.equal(t.update({...stopped,at:now+3000},now+3100),true)
})
test('a late runway packet does not restart interpolation when the track is already held',()=>{
 const last=JSON.parse(readFileSync('public/data/ual441.json')).points.at(-1)
 const original={...last,at:now-59000}
 const active={track:new Track(original)}
 const before=active.track.sample(now)
 const stale={...original,at:original.at+3000,lon:last.lon+.0001}
 assert.equal(acceptFollow(active,{flights:[stale]},now+3000),false)
 assert.equal(active.feedError,'Awaiting update')
 assert.equal(active.track.held(now+3000),true)
 assert.deepEqual(active.track.sample(now+4000),before)
 assert.equal(active.track.history.length,1)
 const fresh={...last,at:now+5900}
 assert.ok(acceptFollow(active,{flights:[fresh]},now+6000))
 assert.equal(active.missing,false)
 assert.equal(active.track.held(now+6000),false)
})
test('follow intervals respond to approach, bank, outages and quota, leaving the map interval separate',()=>{
 const delay=(data={},state={})=>followInterval({track:new Track({...f,...data}),...state},20000,now)
 assert.equal(delay(),12000)
 assert.equal(delay({roll:21}),5000)
 assert.equal(delay({},{agl:220}),3000)
 assert.equal(delay({},{agl:220,remaining:50}),10000)
 assert.equal(delay({},{agl:220,remaining:15}),20000)
 assert.equal(delay({},{remaining:3}),45000)
 assert.equal(delay({},{missing:true,misses:1}),3000)
 assert.equal(delay({},{missing:true,misses:4}),20000)
 assert.equal(delay({},{failures:1}),4000)
 assert.equal(delay({},{failures:5}),30000)
})
test('Newark final keeps moving between received fixes, limits predictions, and never invents a landing',()=>{
 const {points}=JSON.parse(readFileSync('public/data/ual441.json'))
 const a={track:new Track(points[0])},t=a.track,first=points[0].at
 const errors=[]
 let stopped=0,reversed=0,next=followInterval(a,20000,first),prev=points[0]
 for(let ms=100;ms<points.at(-1).at-first;ms+=100){
  const at=first+ms
  if(ms>=next){
   const f={...replayAt(points,ms-600),runway:undefined}
   Object.assign(f,localHeights(f))
   assert.ok(acceptFollow(a,{flights:[f]},at))
   next=ms+followInterval(a,20000,at)
  }
  const pos=t.sample(at),reference=replayAt(points,ms)
  const step=greatCircle(prev,pos)
  if(step.km<.0005)stopped+=.1
  if(step.km>.0001&&Math.abs(diff(step.bearing,reference.track))>90)reversed+=.1
  errors.push(greatCircle(reference,pos).km)
  prev=pos
 }
 assert.ok(stopped<.6)
 assert.equal(reversed,0)
 assert.ok(errors.sort((a,b)=>a-b)[Math.floor(errors.length*.95)]<.05)
 assert.equal(!!t.current.onGround,false)
 assert.equal(t.held(t.current.at+4000),true)
 assert.deepEqual(t.sample(t.current.at+50000),t.current)
})
test('only an actual ground report changes the flight to surface tracking, with no projected rollout',()=>{
 const last=JSON.parse(readFileSync('public/data/ual441.json')).points.at(-1)
 const a={track:new Track(last),agl:5}
 const at=last.at+3000
 const ground=normalize({hex:last.id,lat:last.lat-.0008,lon:last.lon-.0005,gs:76,track:last.track,alt_baro:'ground',alt_geom:1900},at,true)
 assert.equal(ground.geo,null)
 assert.ok(!acceptFollow(a,{flights:[],ground:{...ground,id:'ABCDEF'}},at))
 assert.ok(acceptFollow(a,{flights:[],ground},at))
 const p=a.track.sample(at+3000)
 assert.equal(p.call,last.call)
 assert.equal(p.onGround,true)
 assert.equal(predictionWindow(p),0)
 assert.deepEqual(a.track.sample(at+35000),p)
 assert.ok(a.track.held(at+35000))
 assert.equal(sceneHeight(p,-30,4).alt,-26)
 assert.equal(sceneHeight(p,-30,4).agl,0)
 assert.equal(sceneHeight(p,-30,4).reported,undefined)
 assert.equal(normalize({...raw,category:'C1',alt_baro:'ground'},at,true),undefined)
})
test('server limits fast polling to follow requests, keeps parked traffic private and respects 429 cooldown',async t=>{
 let handler,n=0
 const plugin=trafficPlugin({MODEL_REQUESTS_DB:':memory:'})
 plugin.configureServer({middlewares:{use:(prefix,m)=>{handler=m}},httpServer:{once:(event,fn)=>t.after(fn)}})
 t.mock.method(Date,'now',()=>now)
 t.mock.method(globalThis,'fetch',async()=>{
  ++n
  if(n===3)return new Response('',{status:429,headers:{'retry-after':'74'}})
  return Response.json({now:Date.now(),ac:[raw,{...raw,hex:'a01234',alt_baro:'ground'},{...raw,hex:'a01235',alt_baro:'ground'}]},
   {headers:{'x-ratelimit-remaining':String(400-n)}})
 })
 const call=async url=>{
  const r={setHeader(){},end(s){this.body=JSON.parse(s)}}
  await handler({method:'GET',url,headers:{}},r)
  return r
 }
 const url='/traffic?lat=40&lon=-74&r=24'
 const target=url+'&follow=A01234'
 const map=await call(url)
 assert.equal(map.body.flights.length,1)
 assert.equal(map.body.remaining,399)
 assert.ok(!map.body.ground)
 const {body}=await call(target)
 assert.equal(body.ground.id,'A01234')
 assert.equal(body.ground.onGround,true)
 assert.ok(!JSON.stringify(body).includes('A01235'))
 assert.equal((await call('/find?by=hex&q=A4000F&follow=A01234')).statusCode,400)
 assert.equal((await call(url.replace('24','160')+'&follow=A01234')).statusCode,400)
 assert.equal(n,1)
 Date.now.mock.mockImplementation(()=>now+3000)
 await call(url)
 assert.equal(n,1)
 assert.equal((await call(target)).body.remaining,398)
 assert.equal(n,2)
 Date.now.mock.mockImplementation(()=>now+7000)
 assert.equal((await call(target)).body.retry,74)
 assert.equal((await call('/find?by=hex&q=A01234&follow=A01234')).statusCode,429)
 assert.equal(n,3)
})

