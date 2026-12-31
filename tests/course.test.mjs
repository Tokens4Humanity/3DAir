import test from 'node:test'
import assert from 'node:assert/strict'
import {normalize,trafficPlugin} from '../server/traffic.mjs'
import {Track,project,diff,greatCircle} from '../src/motion.js'
import {estimateCourse,turnTime} from '../src/course.js'
import {followInterval,acceptFollow} from '../src/traffic.js'
import {flightStats} from '../src/flight-stats.js'

const now=1780000000000
const raw={hex:'a4000f',flight:'TEST01',lat:0,lon:0,gs:155,alt_geom:4000,track:15,geom_rate:0}
const first=normalize(raw,now)
function fix(prev,seconds,track,fields={}){
 const at=prev.at+seconds*1000
 const course=prev.track+diff(prev.track,track)*.5
 const {lat,lon}=project({...prev,track:course,turn:0},at)
 return normalize({...raw,lat,lon,track,...fields},at)
}
test('missing sensors are distinct from a measured zero heading, bank or rate',()=>{
 assert.ok(first.noHeading&&first.noRoll&&first.noTurn)
 assert.equal(first.noCourse,undefined)
 const f=normalize({...raw,track:null,true_heading:0,roll:0,track_rate:0},now)
 assert.ok(f.noCourse)
 assert.ok(!f.noHeading&&!f.noTrack&&!f.noRoll&&!f.noTurn)
 assert.equal(f.heading,0)
 const wrong=normalize({...raw,true_heading:199},now)
 const t=new Track(wrong)
 assert.equal(t.current.heading,199)
 assert.equal(t.sample(now).heading,15)
})
test('an explicit wings-level reading and zero turn rate supersede a small inferred change',()=>{
 const f=fix(first,2,17,{roll:0,track_rate:0})
 const step=greatCircle(first,f)
 const measured=estimateCourse(f,first,null,step)
 assert.equal(measured.bank,0)
 assert.equal(measured.rate,0)
 const missing=estimateCourse({...f,noTurn:true,noRoll:true},first,null,step)
 assert.ok(missing.rate>.9)
 assert.ok(missing.bank>6)
})
test('restamping one moving fix does not rewind the flight or extend its prediction',()=>{
 const active={track:new Track(first)}
 for(const ms of [2200,4000,8000,16500,32000]){
  const at=now+ms
  assert.equal(acceptFollow(active,{flights:[{...first,at}]},at),false)
  assert.equal(active.track.current.at,now)
  assert.equal(active.track.history.length,1)
  assert.deepEqual(active.track.sample(at),project(first,at))
 }
 assert.ok(active.track.held(now+35100))
 const fresh=fix(first,36,15)
 assert.ok(acceptFollow(active,{flights:[fresh]},fresh.at))
 assert.equal(active.missing,false)
 assert.equal(active.track.held(fresh.at),false)
})
test('a frozen true heading during a turn through north and subsequent dropout cannot snap the nose',()=>{
 // Receiver keeps the same true heading as the ground track changes.
 const t=new Track(normalize({...raw,track:25,true_heading:31},now))
 let p=t.sample(now),minRoll=0,maxJump=0
 for(const [i,track] of [19,12,6,1,357,355,354,353,353,353,352,352,352,352,352].entries()){
  const f=fix(t.current,2,track,i<12?{true_heading:31}:{})
  const at=f.at+500
  const prior=t.sample(at)
  assert.ok(t.update(f,at))
  assert.ok(Math.abs(diff(prior.heading,t.sample(at).heading))<1e-8)
  if(i<12)assert.ok(t.course.held)
  for(let offset=0;offset<2000;offset+=50){
   const q=t.sample(at+offset)
   maxJump=Math.max(maxJump,Math.abs(diff(p.heading,q.heading)))
   minRoll=Math.min(minRoll,q.roll)
   p=q
  }
 }
 assert.ok(maxJump<.31,'less than 6.2 degrees/second at 20 Hz')
 assert.ok(minRoll< -12&&minRoll> -36)
 assert.ok(Math.abs(diff(p.heading,352))<3)
 assert.ok(Math.abs(p.roll)<1)
 assert.equal(t.history.length,16)
})
test('an isolated heading spike, a bad chord, and a noisy point cannot turn a straight leg around',()=>{
 const straight=fix(first,2,15)
 for(const [track,bearing,expected] of [[185,15,15],[185,183,15],[15,130,15],[19,32,19]]){
  const c=estimateCourse({...straight,track},first,null,{km:.18,bearing})
  assert.equal(c.track,expected)
 }
 const t=new Track(first)
 t.update({...straight,track:185,heading:185},straight.at)
 const p=t.sample(now+4000)
 assert.ok(Math.abs(diff(15,p.heading))<.01)
 assert.ok(Math.abs(diff(15,greatCircle(straight,p).bearing))<.01)
 assert.equal(t.current.track,185,'retain raw values for subsequent checks')
})
test('attitude follows wall time, reads are repeatable and stale predictions roll out',()=>{
 const make=()=>{
  const t=new Track(first)
  const f=fix(first,2,21)
  t.update(f,f.at+500)
  return t
 }
 const a=make(),b=make()
 for(let at=now+2500;at<now+13000;at+=1000/60)a.sample(at)
 const final=b.sample(now+13000)
 assert.deepEqual(a.sample(now+13000),final)
 assert.deepEqual(a.sample(now+3450),b.sample(now+3450))
 assert.deepEqual(a.sample(now+13000),final)
 assert.ok(final.roll<.4)
 assert.ok(Math.abs(diff(final.track,36))<.4)
 assert.equal(turnTime(0),0)
 assert.equal(turnTime(3),3)
 assert.equal(turnTime(7),5)
 assert.equal(turnTime(60),5)
 assert.deepEqual(a.sample(now+37000),a.sample(now+90000))
})
test('on a short final or the ground, holding a fix freezes the bank and nose too',()=>{
 for(const ground of [true,false]){
  const t=new Track(first)
  const f=fix(first,2,21)
  Object.assign(f,{gs:110,rate:-350,geo:25,baro:25,undulation:0,runway:{elevation:0,along:10,remaining:2300},onGround:ground})
  t.update(f,f.at)
  const at=f.at+3000
  assert.ok(t.held(at))
  assert.deepEqual(t.sample(at),t.sample(at+30000))
 }
})
test('Clearance spends its fast cadence on motion and backs off for errors, parked aircraft and low quota',()=>{
 const cruise={...first,geo:33000,gs:430}
 const active={track:new Track(cruise)}
 const delay=(f=cruise,options={})=>followInterval({dailyLimit:6000,track:new Track(f),...options},8000,now)
 assert.equal(delay(),4000)
 assert.equal(delay(first),2000)
 assert.equal(delay({...cruise,roll:14}),2000)
 assert.equal(delay({...cruise,onGround:true,gs:4}),2000)
 assert.equal(delay({...cruise,onGround:true,gs:0}),15000)
 assert.equal(delay(first,{dailyLimit:500}),5000)
 assert.equal(delay(first,{failures:2}),8000)
 assert.equal(delay(first,{remaining:8}),45000)
 const next={...fix(cruise,2,18),geo:cruise.geo,gs:cruise.gs}
 assert.ok(acceptFollow(active,{flights:[next],dailyLimit:6000},next.at))
 assert.equal(followInterval(active,8000,next.at),2000,'turn inferred at cruise')
 const stats=Object.fromEntries(flightStats({scene:{}},active,next.at))
 assert.match(stats.Feed,/Clearance/)
 assert.match(stats.Bank,/track changes/)
 assert.equal(stats.Quota,undefined)
})
test('server keeps credentials private, reuses short follow requests, and honors published limits',async t=>{
 let handler,n=0,clock=now
 const secret='for-the-traffic-provider-only'
 const configure=env=>{
  const plugin=trafficPlugin({MODEL_REQUESTS_DB:':memory:',ADSB_LOL_PLAN:'clearance',...env})
  plugin.configureServer({middlewares:{use:(prefix,m)=>{handler=m}},httpServer:{once:(event,fn)=>t.after(fn)}})
 }
 t.mock.method(Date,'now',()=>clock)
 t.mock.method(globalThis,'fetch',async(url,{headers})=>{
  ++n
  assert.equal(new URL(url).hostname,'api.adsb.lol')
  assert.equal(headers['x-api-key'],n===1?undefined:secret)
  const limit=n===4?{'x-ratelimit-limit':'500, 500;w=86400','x-ratelimit-remaining':'120'}:{}
  return Response.json({now:clock,ac:[raw]},{headers:limit})
 })
 async function call(url){
  const res={setHeader(){},end(s){assert.ok(!s.includes(secret));this.data=JSON.parse(s)}}
  await handler({method:'GET',headers:{},url},res)
  return res.data
 }
 const url='/find?by=hex&q=A4000F&follow=A4000F'
 configure({})
 assert.equal((await call(url)).dailyLimit,500,'no activation without a key')
 configure({ADSB_LOL_KEY:secret})
 assert.equal((await call('/config')).refresh,8000)
 assert.equal((await call(url)).dailyLimit,6000)
 clock+=1010
 assert.equal((await call(url)).remaining,undefined)
 assert.equal(n,2)
 clock+=600
 assert.equal((await call(url)).dailyLimit,6000)
 assert.equal(n,3)
 clock+=2000
 const data=await call(url)
 assert.equal(data.dailyLimit,500)
 assert.equal(data.remaining,120)
 assert.equal(n,4)
})
