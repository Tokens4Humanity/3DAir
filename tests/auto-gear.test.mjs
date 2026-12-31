import test from 'node:test'
import assert from 'node:assert/strict'
import {Group} from 'three'
import {sceneHeight,TerrainProbe} from '../src/clearance.js'
import {configuration,gearHeight,SurfaceRig} from '../src/rig.js'

const approach={gs:148,rate:-650}
const rig=()=>{
 const body=new Group(),leg=new Group()
 leg.userData={internal:true,m:[0]}
 body.add(leg)
 return new SurfaceRig(body,{motions:[{t:'r',c:'gear',f:-90,o:90,a:[0,0,1]}]})
}
test('height is local to the approach, including a runway fix while terrain is missing',()=>{
 const rollout={gs:35,rate:0,baro:31,runway:{airport:'KLGA',end:'04',elevation:10}}
 assert.equal(gearHeight(rollout),21*.3048)
 assert.equal(configuration(rollout).gear,1)
 const high={...approach,geo:6030,undulation:30*.3048,runway:{elevation:5400}}
 assert.ok(Math.abs(gearHeight(high)-600*.3048)<1e-8)
 assert.equal(configuration(high).gear,1)
 assert.equal(configuration({...approach,baro:450},undefined).gear,0)
 assert.equal(configuration({onGround:true},undefined).gear,1)
 assert.equal(configuration({...approach,gs:305},50).gear,0)
})
test('gear follows AGL through approach, level flight, a terrain gap and a higher departure',()=>{
 const r=rig(),f={...approach,rate:0}
 const step=(ms,feet)=>{r.animate(f,feet==null?undefined:feet*.3048,ms,1);return r.state.gear}
 assert.equal(step(0,2500),0)
 assert.equal(step(3500,2000),.5)
 assert.equal(step(5250,2020),.75)
 assert.equal(step(7000,undefined),1)
 assert.equal(step(8300,2299),1)
 assert.equal(step(11800,2300),.5)
 assert.equal(step(15300,2200),0)
 assert.equal(step(17050,1960),.25)
 assert.equal(step(18800,2600),0)
})
test('hold on rollout, ignore a vertical rate spike, and retract after positive climb',()=>{
 const r=rig(),leg=r.surfaces[0].node
 r.animate(approach,undefined,0,1)
 assert.equal(leg.visible,false)
 r.animate(approach,300,100,1)
 assert.equal(r.state.gear,1)
 assert.equal(leg.visible,true)
 const go={gs:146,rate:1050}
 r.animate(go,280,1200,1)
 r.animate(approach,230,2600,1)
 assert.equal(r.state.gear,1)
 r.animate({gs:35,rate:0,onGround:true},undefined,3700,1)
 r.animate(go,25,4000,1)
 r.animate(go,77,6900,1)
 assert.equal(r.state.gear,1)
 for(let i=1;i<=70;i++)r.animate(go,95+i,6900+100*i,1)
 assert.ok(r.state.gear<1e-8)
 r.animate({...go,rate:0},175,15000,1)
 assert.equal(r.state.gear,0)
 assert.equal(leg.visible,false)
 r.animate(approach,98,16200,1)
 assert.ok(r.state.gear>0&&r.state.gear<1)
 r.animate({onGround:true,gs:45},0,16300,1)
 assert.equal(r.state.gear,1)
})
test('replay seek restores the first pose and manual control still owns its full travel',()=>{
 const r=rig()
 r.animate(approach,900,40900,1)
 r.animate(approach,50,1000,1)
 assert.equal(r.state.gear,1)
 r.animate(approach,915,1100,1,{gear:.376,flaps:.3,phase:0})
 assert.equal(r.state.gear,.376)
 r.animate(approach,3,1110,1,{gear:0,flaps:.3,phase:0})
 assert.equal(r.state.gear,0)
})

test('only an automatic, height-referenced gear mechanism reports its inferred position',()=>{
 const r=rig()
 r.animate(approach,undefined,0,1)
 assert.equal(r.gearStatus,undefined)
 r.animate(approach,640,100,1)
 assert.equal(r.gearStatus,'up')
 r.animate(approach,550,1200,1)
 assert.equal(r.gearStatus,'extending')
 r.animate(approach,350,8200,1)
 assert.equal(r.gearStatus,'down')
 r.animate({gs:166,rate:580},320,11600,1)
 r.animate({gs:166,rate:580},450,14200,1)
 assert.equal(r.gearStatus,'retracting')
 r.resetConfiguration()
 assert.equal(r.gearStatus,undefined)
 r.animate(approach,4,16200,1,{gear:1,phase:0,flaps:0})
 assert.equal(r.gearStatus,undefined)
 const fixed=new SurfaceRig(new Group(),{motions:[]})
 fixed.animate(approach,45,0,1)
 assert.equal(fixed.gearStatus,undefined)
})

test('resolve a small terrain discrepancy only on a slow aligned rollout at wheel height',()=>{
 const strip={airport:'KLGA',end:'04',elevation:19,along:769,remaining:1357}
 const f={gs:35,rate:0,runway:strip,baro:31,undulation:-32.42}
 const reference=3.832,ground=-28.218
 const h=sceneHeight(f,ground,reference)
 assert.equal(h.alt,ground+reference)
 assert.equal(h.reported,31*.3048+f.undulation)
 assert.equal(h.agl,h.reported-ground)
 assert.equal(f.baro,31)
 for(const change of [{gs:130},{rate:200},{noSpeed:true},{runway:null},{runway:{...strip,along:-100}},{runway:{...strip,remaining:-1}}]){
  assert.equal(sceneHeight({...f,...change},ground,reference).alt,h.reported)
 }
 assert.equal(sceneHeight(f,ground-6,reference).alt,h.reported)
 assert.equal(sceneHeight(f,undefined,reference).alt,h.reported)
})

test('runway contact samples only loaded tiles, rejects outliers and stops at a steady fix',()=>{
 const f={lat:40.77506,lon:-73.87925,rate:0,gs:35,baro:31,undulation:-32.42,
  runway:{along:769,remaining:1357,elevation:19}}
 const probe=new TerrainProbe()
 const seen=[]
 let height=-15
 const tile={sample:({lon,lat})=>{seen.push([lon,lat]);return height}}
 const render=(at,t=f)=>probe.contactHeight(t,-28.22,tile,at)
 assert.equal(render(0,{...f,gs:140}),-28.22)
 assert.equal(render(20,{...f,baro:290}),-28.22)
 assert.equal(seen.length,0)
 assert.equal(render(100),-28.22)
 height=-28.64
 assert.equal(render(900),-28.22)
 assert.equal(render(2400),height)
 assert.equal(render(10100),height)
 assert.equal(seen.length,2)
 const next={...f,lat:f.lat+.00052}
 assert.equal(render(11100,next),height)
 assert.equal(seen.length,3)
 probe.clear()
 height=undefined
 for(let i=0;i<20;i++)assert.equal(render(12000+3000*i),-28.22)
 assert.equal(seen.length,7)
 assert.deepEqual(seen[0],[f.lon,f.lat])
})

test('an elevated approach still gets a ground strip above 4,200 m without a weather report',async()=>{
 let reads=0
 const probe=new TerrainProbe({sample:async positions=>{
  reads++
  return positions.map(()=>4330)
 }})
 const f={lat:30.6,lon:101.5,geo:4720/.3048,gs:148,track:11}
 probe.request(f)
 await new Promise(resolve=>setImmediate(resolve))
 assert.equal(reads,1)
 assert.ok(Math.abs(sceneHeight(f,probe.surface.points[0]).agl-390)<.01)
 probe.clear()
 probe.request({...f,geo:36000})
 assert.equal(reads,1,'high cruise does not need a full approach strip')
})
