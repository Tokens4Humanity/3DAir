import {test} from 'node:test'
import fs from 'node:fs/promises'
import assert from 'node:assert/strict'
import {station} from '../server/observations.mjs'
import {conditions,localReport,closestForecast} from '../src/weather.js'
import {configuration,motionValue} from '../src/rig.js'
import {aircraftAltitude,replayAt,interpolate} from '../src/motion.js'
import {interpolateElevation,sceneHeight,TerrainProbe,groundLevel} from '../src/clearance.js'
import {identity} from '../src/catalog.js'
const read=async n=>JSON.parse(await fs.readFile('public/data/'+n+'.json'))
const archive=await read('conditions')
const library={...await read('catalog'),detail:await read('detail'),tails:await read('tails')}
const list=['DAL988','DAL2702','BAW6RB','DAL1226','DAL1420','UAL1558','RPA5753','UAL441']
test('all recordings use dated positions, matching exteriors and archived weather',async()=>{
 for(const call of list){
  const {points,source,license}=await read(call.toLowerCase()),w=archive[call]
  assert.match(source,/adsb\.lol/)
  assert.match(license,/ODbL/i)
  assert.ok(points.length>=25)
  let prev=0
  for(const p of points){
   assert.equal(call,p.call)
   assert.ok(p.at>prev,call)
   prev=p.at
   assert.ok(Number.isFinite(aircraftAltitude(p)))
   assert.ok(Number.isFinite(p.heading)&&Number.isFinite(p.gs)&&Number.isFinite(p.roll))
   const m=identity(p,library)
   assert.ok(m.key&&m.paint&&!m.approx,call)
   if(call==='RPA5753')assert.ok(m.key==='e170'&&m.verified&&m.paint==='DAL')
   const nearest=closestForecast(w.regional,p)
   assert.ok(Math.abs(nearest.current.time*1000-p.at)<40*60000)
   const local=localReport(w.observations,p,p.at)
   if(local)assert.ok(local.at<=p.at&&local.dist<45)
  }
  assert.ok(w.observations.length)
  assert.equal(replayAt(points,0).id,points[0].id)
  assert.equal(replayAt(points,Infinity).at,prev)
 }
})
test('actual SFO METAR bases are in feet above station elevation, distinct from forecast cloud coverage',async()=>{
 const p=(await read('ual1558')).points[0],w=archive[p.call]
 const m=localReport(w.observations,p,p.at)
 assert.equal(m.code,'KSFO')
 assert.deepEqual(m.layers.map(v=>v.ft),[2100,2700,4500])
 const c=conditions(closestForecast(w.regional,p),m)
 assert.equal(c.density[0],.19);assert.equal(c.density[4],1)
 assert.equal(c.visibility,14.484)
 for(const [i,t] of [0,3,4].entries())assert.ok(Math.abs((c.centers[t]-c.depths[t])*1000-m.elevation-m.layers[i].ft*.3048)<.001)
})
test('never use future, stale, unlocated or distant reports',()=>{
 const p={lat:1,lon:1,at:40000000}
 assert.equal(localReport([{...p,at:p.at+1},{...p,at:0},{...p,lon:31}],p,p.at),undefined)
 assert.equal(station({obsTime:1}),null)
 const clear=station({icaoId:'KSFO',obsTime:175487,lat:37,lon:-122,visib:'10+',cover:'CLR'})
 const c=conditions({current:{visibility:45000,cloud_cover_low:97,cloud_cover_high:61}},clear)
 assert.equal(c.visibility,45)
 assert.equal(c.density[0],0);assert.equal(c.density[2],.61)
})
test('clearance sampling follows the current strip, protects the camera and leaves the observation untouched',()=>{
 const p={lat:0,lon:179.999,geo:400,baro:452,track:90,gs:150}
 const s={origin:p,dx:1,dy:0,length:1000,points:[12,20,60]}
 const location={...p,lon:-180.001+250/111195}
 assert.ok(Math.abs(interpolateElevation(s,location)-16)<.001)
 assert.equal(interpolateElevation(s,{...p,lat:.1}),undefined)
 const h=sceneHeight(p,130,6)
 assert.equal(h.limited,true);assert.equal(h.alt,136)
 assert.equal(p.geo,400)
 assert.equal(h.reported,121.92)
 assert.equal(sceneHeight(p,undefined).agl,undefined)
 const f=interpolate({...p,geo:null},p,.9)
 assert.equal(f.geo,400)
})
test('discard asynchronous terrain strips from a previous flight',async()=>{
 let resume
 const provider=new Promise(r=>resume=r)
 let signal
 const probe=new TerrainProbe({sample:(_,s)=>{signal=s;return provider}})
 const work=probe.fetchStrip({lat:2,lon:2,track:0,gs:200})
 probe.clear();resume([40,40,40])
 assert.ok(signal.aborted)
 await work
 assert.equal(probe.surface,null);assert.equal(probe.busy,false)
})
test('gear, slats, flap detents and doors use estimated stage of flight',()=>{
 assert.deepEqual(configuration({gs:130,rate:-800},275),{gear:1,flaps:1})
 assert.deepEqual(configuration({gs:175,rate:4800},400),{gear:0,flaps:.3})
 assert.equal(configuration({gs:175,rate:0},undefined).gear,0)
 assert.equal(configuration({gs:300,rate:0},100).gear,0)
 assert.equal(motionValue({t:'r',door:true,f:90},{gear:.5},0),Math.PI/2)
 assert.equal(motionValue({c:'slats',t:'t'},{flaps:.5},0),1)
})
test('tail-specific corrections require matching operator and transponder',()=>{
 const m=library.tails.N782YX
 const f={id:m.id,reg:'N782YX',call:'RPA3620',type:'E170'}
 const id=identity(f,library)
 assert.ok(id.corrected&&id.verified)
 assert.equal(id.type,'E75L');assert.equal(id.paint,'UAL')
 for(const v of [{...f,id:'ABCDEF'},{...f,call:'EDV77'}])assert.equal(identity(v,library).type,'E170')
 for(const [reg,t] of Object.entries(library.tails)){
  assert.match(t.url,/^https:/,reg)
  if(t.asset)assert.ok(library.detail.aircraft[t.asset],reg)
 }
})

test('a matched runway uses the local geoid, while a reported point off the strip keeps terrain',()=>{
 const flight={undulation:-32,runway:{along:11,remaining:370,elevation:100}}
 assert.ok(Math.abs(groundLevel(flight,21)+1.52)<.001)
 assert.equal(groundLevel({...flight,undulation:undefined},21),21)
 assert.equal(groundLevel({...flight,runway:{...flight.runway,remaining:-5}},20),20)
 assert.equal(groundLevel({...flight,runway:null},undefined),undefined)
})
test('a strip samples nine independent ellipsoid heights and keeps valid segments across a gap',async()=>{
 const f={lat:20,lon:179.999,track:90,gs:200}
 const probe=new TerrainProbe({sample:async points=>{
  assert.equal(points.length,9)
  assert.ok(points.at(-1).lon<0)
  assert.ok(Math.abs(points.at(-1).lat-20)<1e-6)
  return [11,15,undefined,24,25,35,38,44,45]
 }})
 await probe.fetchStrip(f)
 assert.equal(interpolateElevation(probe.surface,f),11)
 assert.equal(interpolateElevation(probe.surface,{...f,lon:f.lon+300/(111195*Math.cos(f.lat*Math.PI/180))}),undefined)
})
