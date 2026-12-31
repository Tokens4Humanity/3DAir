import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs/promises'
import {localCells,nearbyLandmarks,projectLabel} from '../src/landmarks.js'
import {Track,aircraftAltitude} from '../src/motion.js'
import {readView,encodeView} from '../src/view.js'
import {NearbyTracks,followURL} from '../src/traffic.js'
const read=async n=>JSON.parse(await fs.readFile('public/data/'+n+'.json'))
const lib={...await read('catalog'),detail:await read('detail'),tails:await read('tails')}
const f=(await read('dal988')).points[0]

test('location cells wrap at the antimeridian and include all longitudes at a pole',()=>{
 for(const a of [-179.98,179.98]){
  const keys=localCells({lat:0,lon:a})
  assert.deepEqual(new Set(keys),new Set(['17_0','18_0','17_71','18_71']))
 }
 for(const lat of [-90,90]){
  const keys=localCells({lat,lon:-164})
  assert.equal(keys.length,72)
  assert.ok(keys.every(k=>k.startsWith(lat<0?'0_':'35_')))
 }
 const points=nearbyLandmarks([['m',0,-179.98,900,'West',0,891],['t',0,174.8,43,'Far away',42000000,23]],{lat:0,lon:179.98})
 assert.equal(points.length,1);assert.equal(points[0].name,'West')
 assert.ok(points[0].km<4.5)
})
test('Earth-fixed projection excludes behind-camera and off-screen labels',()=>{
 const m=[1,0,0,0,0,1,0,0,0,0,-1,-1,0,0,-2,0]
 assert.deepEqual(projectLabel(m,{x:.5,y:1,z:-2},1600,900),{x:1000,y:225,distance:2})
 assert.equal(projectLabel(m,{x:0,y:0,z:1},1600,900),undefined)
 assert.equal(projectLabel(m,{x:1.2,y:.5,z:-1},1600,900),undefined)
})
test('regional flight following spends one query and reacquires the target by Mode S',()=>{
 const a={track:new Track(f)}
 const query=new URL(followURL(a,true,f.at+11000),'http://localhost')
 assert.equal(query.pathname,'/api/traffic');assert.equal(query.searchParams.get('r'),'24')
 assert.equal(query.searchParams.get('lat'),a.track.sample(f.at+11000).lat.toFixed(2))
 const exact='/api/find?by=hex&q='+f.id
 assert.equal(followURL(a,true,f.at+35001),exact)
 assert.equal(followURL(a,false,f.at),exact)
 assert.equal(followURL({...a,missing:true},true,f.at),exact)
})
test('nearby selection measures slant range, isolates the followed flight, suppresses stale positions and resets changed identities',()=>{
 const feed=new NearbyTracks(lib),now=f.at
 const other={...f,id:'AB1890',call:'DAL1214',reg:'N814DN',type:'B739',geo:aircraftAltitude(f)/.3048+10000}
 const far={...f,id:'ABC123',lon:f.lon+2}
 const stale={...f,id:'A12345',at:now-36000}
 feed.reports([f,other,far,stale],f,now)
 assert.equal(feed.tracks.size,1)
 const p=feed.sample(f,now)[0]
 assert.equal(p.name,other.call);assert.ok(Math.abs(p.range-3.048)<.00001)
 assert.equal(p.id.paint,'DAL')
 const old=p.entry.track
 feed.reports([{...other,at:now+200}],f,now+210)
 assert.equal(feed.sample(f,now+250)[0].entry.track,old)
 feed.reports([{...other,call:'UAL338',at:now+400}],f,now+450)
 assert.notEqual(feed.sample(f,now+450)[0].entry.track,old)
 assert.equal(feed.sample(f,now+35001).length,0)
 assert.equal(feed.sample({...f,at:now+36000},now+36000).length,0)
 feed.reports([],f,now+50000)
 assert.equal(feed.tracks.size,0)
})
test('only an explicit 2× globe link expands the default 1× view',()=>{
 const a={track:{current:f},replay:[f],ms:132000,paused:true}
 const w={atmo:{lighting:'day',enabled:true},aircraft:{},target:{a:-52,e:8,z:1},overview:{radiusScale:1}}
 assert.equal(encodeView(a,w).has('globeRadius'),false)
 assert.equal(readView(new URLSearchParams()).globeScale,1)
 for(const raw of ['','1','25','-1','1.1','unknown'])assert.equal(readView(new URLSearchParams({globeRadius:raw})).globeScale,1)
 w.overview.radiusScale=2
 const q=encodeView(a,w)
 assert.equal(q.get('globeRadius'),'2')
 assert.equal(readView(q).globeScale,2)
 assert.equal(readView(new URLSearchParams('flight=AC159A')).globeScale,1)
})
test('view links preserve a paused close-up, local options and terrain while rejecting invalid camera inputs',()=>{
 const w={atmo:{lighting:'day',enabled:false},aircraft:{painted:false,hasPaint:true},names:{enabled:true},nearby:{enabled:false},mode:'terrain',target:{a:288,e:5,z:1.325},focusPoint:{toArray:()=>[1.234,.29,-12.003]},power:12.345}
 const a={track:{current:f},replay:[f],ms:183212,paused:true}
 const query=encodeView(a,w),v=readView(query)
 assert.equal(query.get('t'),'183.2');assert.equal(query.get('replay'),f.call)
 assert.equal(query.has('traffic'),false);assert.equal(v.paused,true);assert.equal(v.scenery,'terrain')
 assert.deepEqual(v.focus,w.focusPoint.toArray())
 assert.deepEqual(v.cam,{a:-72,e:5,z:1.325})
 assert.equal(v.lighting,'day');assert.ok(v.names&&!v.clouds&&!v.paint)
 assert.equal(v.water,true)
 w.atmo.water={enabled:false}
 assert.equal(readView(encodeView(a,w)).water,false)
 const live=encodeView({...a,replay:null},w)
 assert.equal(live.get('flight'),f.id);assert.equal(live.has('t'),false);assert.equal(live.get('traffic'),'off')
 const bad=readView(new URLSearchParams('focus=0,999,NaN&zoom=-.1&bearing=800&view=toString&power=5000&sun=constructor'))
 assert.equal(bad.focus,null);assert.equal(bad.power,1);assert.equal(bad.lighting,'local')
 assert.equal(bad.cam.a,180);assert.equal(bad.cam.z,1/32)
})

test('open terrain is the default and only an explicit photographic link selects Google',()=>{
 for(const query of ['', 'terrain=terrain','terrain=unknown'])assert.equal(readView(new URLSearchParams(query)).scenery,'terrain')
 const w={atmo:{lighting:'day',enabled:true},aircraft:{},mode:'photo',target:{a:-52,e:8,z:1}}
 const q=encodeView({track:{current:f}},w)
 assert.equal(q.get('terrain'),'photo')
 assert.equal(readView(q).scenery,'photo')
})
