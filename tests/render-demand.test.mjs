import test from 'node:test'
import assert from 'node:assert/strict'
import {ReplayFrames} from '../src/render-demand.js'
import {OpenSurface} from '../src/earth/open.js'
import {localFrame,viewInSpace} from '../src/earth/geodesy.js'
import {PerspectiveCamera} from 'three'
import {TurnWindow,burstCapable,wantsBurst} from '../src/visible-requests.js'

test('the frozen exterior wakes for pose, time, paint, focus, sunlight, rig and size changes',()=>{
 const frames=new ReplayFrames()
 const plane={serial:2,painted:true,canvas:{width:3840,height:2160},rig:{started:true,state:{gear:1,flaps:.5}}}
 const eye={x:22,y:2,z:5},aim={x:0,y:0,z:0},light={x:.2,y:.5,z:.7,day:1,above:.2}
 let clock=1234,fov=35,agl=90
 const draw=()=>frames.drawExterior(plane,clock,agl,eye,aim,fov,light)
 for(const change of [
  ()=>{},()=>eye.z++,()=>aim.x++,()=>clock++,()=>fov--,()=>agl--,()=>plane.painted=false,
  ()=>plane.serial++,()=>light.shade=.5,()=>light.warm=.2,()=>light.strength=.6,()=>light.above=.7,()=>plane.canvas.width--,
  ()=>plane.rig.state.flaps=1,()=>plane.rig.state.gear=0,()=>plane.rig.started=false,()=>frames.reset()
 ]){
  change()
  assert.equal(draw(),true)
  assert.equal(draw(),false)
 }
})

function fixture(){
 return {
  scene:{msaaSamples:4},mode:'photo',surface:{settled:true,pending:0,processing:0,version:1},detail:{error:5.75},
  overview:{active:true,settled:true,detail:665},atmo:{
   enabled:true,lighting:'day',volume:{mode:'3d'},shadow:{info:{x:1}},
   water:{center:{z:0}},night:{lights:{center:{z:0}},roads:{center:{z:0}}}
  }
 }
}
test('terrain work continues until both visible views are ready, including decode and scale changes',()=>{
 const frames=new ReplayFrames(),w=fixture()
 const draw=()=>frames.drawGround(w,1234,false)
 assert.ok(draw())
 assert.ok(!draw())
 for(const [object,key,value] of [
  [w.surface,'settled',false],[w.surface,'pending',1],
  [w.surface,'processing',1],[w.overview,'settled',false]
 ]){
  const before=object[key]
  object[key]=value
  assert.ok(draw()&&draw())
  object[key]=before
  assert.ok(draw()&&!draw())
 }
 w.overview.active=false
 w.overview.settled=false
 assert.ok(draw()&&!draw())
})
test('late weather, lights, shadow maps and panel changes invalidate a paused ground frame',()=>{
 const frames=new ReplayFrames(),w=fixture(),a=w.atmo,o=w.overview
 const draw=()=>frames.drawGround(w,1234,false)
 for(const change of [
  ()=>{},()=>a.water.surface={},()=>a.water.center.z=.7,()=>a.water.enabled=false,()=>a.regional=[],()=>a.water.pending={},
  ()=>a.volume.mode='atlas',()=>a.shadow.info.x=.6,()=>a.shadow.captures=2,
  ()=>a.night.lights.center.z=.5,()=>a.night.roads.texture={},()=>a.enabled=false,()=>a.lighting='night',
  ()=>w.detail.error=7.5,()=>o.viewport={},()=>o.detail++,()=>o.active=false,
  ()=>w.activity={phase:'watch'},()=>w.activity.phase='away',()=>w.scale=1,()=>w.scene.msaaSamples=1
 ]){
  change()
  assert.equal(draw(),true)
  assert.equal(draw(),false)
 }
 assert.ok(frames.drawGround(w,1234,true))
 assert.ok(frames.drawGround(w,1235,false))
})

test('normal orbits stream continuously and a long spin cannot starve scenery',()=>{
 const turn=new TurnWindow()
 assert.equal(turn.crossing(0,15),false)
 assert.equal(turn.crossing(10,45),false)
 assert.equal(turn.crossing(20,150),true)
 assert.equal(turn.crossing(130,26),true)
 assert.equal(turn.crossing(150,12),false)
 assert.equal(turn.crossing(200,88),false)
 assert.equal(turn.crossing(4000,138),false)
 turn.crossing(4010,0)
 assert.equal(turn.crossing(4050,160),true)
 turn.reset()
 assert.equal(turn.crossing(4060,20),false)
})
test('a short return into familiar scenery avoids fleeting edge requests and always ends',()=>{
 const turn=new TurnWindow()
 assert.ok(turn.crossing(0,160))
 assert.ok(turn.crossing(190,20,.8))
 assert.ok(turn.crossing(440,1,1))
 assert.ok(!turn.crossing(490,1,1))
 assert.ok(!turn.crossing(500,.1,1))
 assert.ok(!turn.crossing(510,15,1))
})
test('extra slots require capable devices, a quiet camera and outstanding visible work',()=>{
 assert.ok(burstCapable(8,8,true))
 for(const args of [[undefined,8,true],[8,4,true],[8,8,false],[4,12,true],[16,8,true,{saveData:true}],[16,8,true,{effectiveType:'3g'}]]){
  assert.ok(!burstCapable(...args))
 }
 const {surface:photo,overview}=fixture()
 photo.queued=40
 assert.ok(wantsBurst(photo,overview,true,.032))
 assert.ok(!wantsBurst(photo,overview,false,.032))
 assert.ok(!wantsBurst(null,overview,true,.032))
 assert.ok(!wantsBurst(photo,overview,true,.071))
 photo.processing=99
 assert.ok(!wantsBurst(photo,overview,true,.032))
 photo.processing=0
 photo.queued=0
 assert.ok(!wantsBurst(photo,overview,true,.032))
 overview.needed=true
 photo.pending=22
 assert.ok(wantsBurst(photo,overview,true,.032))
 overview.active=false
 assert.ok(!wantsBurst(photo,overview,true,.032))
})

test('a settled open frame sleeps and wakes for a new tile, a provider switch or a reveal',()=>{
 const w=fixture(),frames=new ReplayFrames()
 w.mode='terrain'
 for(const change of [()=>{},()=>w.surface.version++,()=>w.mode='photo',()=>w.activity={hold:true},()=>w.activity.hold=false]){
  change()
  assert.equal(frames.drawGround(w,1234,false),true)
  assert.equal(frames.drawGround(w,1234,false),false)
 }
})

test('once open coverage is complete a change in photographic error does not redraw the ground',()=>{
 const frames=new ReplayFrames(),w=fixture()
 w.mode='terrain'
 assert.ok(frames.drawGround(w,1,false))
 w.detail.error=4.8
 w.detail.density=.0006
 w.detail.coverage=.41
 assert.ok(!frames.drawGround(w,1,false))
 w.surface.version++
 assert.ok(frames.drawGround(w,1,false))
})

test('a paused open scene sleeps between network events but still drains GPU work and retries',()=>{
 const frames=new ReplayFrames(),w=fixture()
 w.mode='terrain'
 Object.assign(w.surface,{kind:'terrain',settled:false,pending:15,roofs:{pending:false},failed:0})
 w.overview.settled=false
 const draw=(now,exterior=false)=>frames.drawGround(w,1,exterior,now)
 assert.ok(draw(0))
 assert.equal(draw(16),false)
 assert.equal(draw(33),false)
 w.surface.version++
 assert.ok(draw(50))
 assert.equal(draw(85),false)
 assert.ok(draw(92,true))
 assert.ok(draw(370))
 w.surface.roofs.pending=true
 assert.ok(draw(400)&&draw(416))
 w.surface.roofs.pending=false
 w.surface.pending=0;w.surface.failed=1
 assert.ok(draw(450))
 assert.equal(draw(700),false)
 assert.ok(draw(1900))
 w.surface.settled=true;w.surface.failed=0;w.overview.settled=true
 assert.ok(draw(1950))
 assert.equal(draw(2150),false)
 assert.equal(draw(31000),false)
})

test('a paused memory-only preview waits for release even after a failed tile expires',()=>{
 const frames=new ReplayFrames(),w=fixture()
 w.mode='terrain'
 Object.assign(w.surface,{kind:'terrain',failed:1,retryAt:15000,held:true})
 w.activity={hold:true}
 assert.ok(frames.drawGround(w,1,false,0))
 assert.equal(frames.drawGround(w,1,false,15000),false)
 assert.equal(frames.drawGround(w,1,false,30000),false)
 w.activity.hold=false
 assert.ok(frames.drawGround(w,1,false,30001))
})

test('a paused flight keeps its parent image and wakes once to retry finer tiles',async t=>{
 const frames=new ReplayFrames(),w=fixture()
 const frame=localFrame({lat:39.4,lon:-106.1},9700)
 const camera=new PerspectiveCamera(33,16/9,.5,160000)
 camera.lookAt(0,-1,.01)
 const view=viewInSpace(camera,frame)
 let outage=true,reads=0
 w.mode='terrain'
 w.overview.active=false
 const surface=w.surface=new OpenSurface({request:async(kind,tile)=>{
  reads++
  if(outage&&tile.z>=11)throw Error('Missing image')
  return {image:{width:512,height:512,close(){}},source:'mapterhorn',crop:[0,0,1],
   positions:new Float32Array(9),indices:new Uint16Array(3),uv:new Float32Array(6),center:frame.center}
 }})
 t.after(()=>surface.dispose())
 const draw=async now=>{
  if(!frames.drawGround(w,1,false,now))return false
  surface.update({frame,view,ground:3000,agl:6700,height:720,budget:1e9,progress:1,now})
  await new Promise(resolve=>setImmediate(resolve))
  return true
 }
 for(let i=0;i<6;i++)await draw(0)
 assert.ok(surface.covered&&surface.settled&&surface.failed)
 assert.ok(surface.selection.length&&surface.selection.every(tile=>tile.z===10))
 outage=false
 const count=reads
 for(const now of [100,1000,14999])assert.equal(await draw(now),false)
 assert.equal(reads,count)
 assert.ok(await draw(15000),'the cooldown expired with the camera still paused')
 assert.ok(surface.covered&&reads>count)
 await draw(15016)
 assert.ok(surface.settled&&surface.selection.every(tile=>tile.z>=13))
 assert.equal(surface.failed,0)
 assert.equal(await draw(31000),false)
})
