import test from 'node:test'
import assert from 'node:assert/strict'
import {ReplayFrames} from '../src/render-demand.js'
import {TurnWindow,burstCapable,wantsBurst,drawWithBurst,photoHost,normalSlots} from '../src/visible-requests.js'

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
  scene:{msaaSamples:4},mode:'photo',photo:{tilesLoaded:true,
   statistics:{numberOfPendingRequests:0,numberOfTilesProcessing:0},maximumScreenSpaceError:5.75},
  overview:{active:true,settled:true,detail:665},atmo:{
   enabled:true,lighting:'day',volume:{mode:'3d'},stage:{ready:true},shadow:{info:{x:1}},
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
  [w,'mode','terrain'],[w,'globeOnly',true],[w,'activity',{hold:true}],
  [w.photo,'tilesLoaded',false],[w.photo.statistics,'numberOfPendingRequests',1],
  [w.photo.statistics,'numberOfTilesProcessing',1],[w.overview,'settled',false]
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
  ()=>{},()=>a.water.surface={},()=>a.water.center.z=.7,()=>a.water.enabled=false,()=>a.regional=[],()=>a.stage.enabled=true,
  ()=>a.volume.mode='atlas',()=>a.shadow.info.x=.6,()=>a.shadow.captures=2,
  ()=>a.night.lights.center.z=.5,()=>a.night.roads.texture={},()=>a.enabled=false,()=>a.lighting='night',
  ()=>w.photo.maximumScreenSpaceError=7.5,()=>o.renderState={},()=>o.detail++,()=>o.active=false,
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
 const {photo,overview}=fixture()
 photo._requestedTiles=new Array(40)
 assert.ok(wantsBurst(photo,overview,true,.032))
 assert.ok(!wantsBurst(photo,overview,false,.032))
 assert.ok(!wantsBurst(null,overview,true,.032))
 assert.ok(!wantsBurst(photo,overview,true,.071))
 photo.statistics.numberOfTilesProcessing=99
 assert.ok(!wantsBurst(photo,overview,true,.032))
 photo.statistics.numberOfTilesProcessing=0
 photo._requestedTiles.length=0
 assert.ok(!wantsBurst(photo,overview,true,.032))
 overview.needed=true
 photo.statistics.numberOfPendingRequests=22
 assert.ok(wantsBurst(photo,overview,true,.032))
 overview.active=false
 assert.ok(!wantsBurst(photo,overview,true,.032))
})
test('visible bursts restore Cesium limits even when rendering throws, and respect a preview hold',()=>{
 const servers={[photoHost]:normalSlots,elsewhere:6}
 const scheduler={requestsByServer:servers,maximumRequests:50}
 assert.throws(()=>drawWithBurst(scheduler,{render(){
  assert.equal(servers[photoHost],60)
  assert.equal(scheduler.maximumRequests,66)
  assert.equal(servers.elsewhere,6)
  throw Error('interrupted')
 }}),/interrupted/)
 assert.equal(servers[photoHost],normalSlots)
 assert.equal(scheduler.maximumRequests,50)
 servers[photoHost]=0
 drawWithBurst(scheduler,{render(){
  assert.equal(servers[photoHost],0)
  assert.equal(scheduler.maximumRequests,50)
 }})
})
