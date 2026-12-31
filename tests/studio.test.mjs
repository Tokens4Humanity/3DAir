import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import {Vector3} from 'three'
import {StudioControls,capabilities,stageGear} from '../src/studio-controls.js'
import {motionValue} from '../src/rig.js'
import {kneePoint} from '../src/gear-panels.js'
import fittings from '../src/archive-fittings.json' with {type:'json'}

const close=(v,target,epsilon=1e-8)=>assert.ok(Math.abs(v-target)<epsilon,v+' vs '+target)
const mockRig=(motions,meta={})=>({motions,meta,surfaces:motions.map(m=>({motions:[m]}))})
test('the three actuators move independently, reverse in place and hold after a scrub',()=>{
 const rig=mockRig([{c:'gear',t:'r'},{c:'slats',t:'t'},{t:'s',c:'fans'}],{detents:{takeoff:.18}})
 const controls=new StudioControls({rig},{},'jet')
 assert.deepEqual(controls.enabled,{spin:true,gear:true,flaps:true})
 assert.equal(controls.detents.takeoff,.18)
 assert.equal(controls.moving,false)
 controls.set('gear',1)
 close(controls.step(2.9).gear,.5)
 controls.set('gear',0)
 close(controls.step(0).gear,.5)
 close(controls.step(1.45).gear,.25)
 controls.set('gear',.376,true)
 controls.set('flaps',1)
 controls.set('spin',1)
 const mid=controls.step(2.15)
 close(mid.gear,.376);close(mid.flaps,.5)
 assert.ok(mid.phase>0&&mid.phase<.08)
 const full=controls.step(4)
 close(full.gear,.376);close(full.flaps,1);close(full.spin,1)
 controls.set('spin',0)
 const prev=controls.phase
 close(controls.step(4).phase,prev)
 assert.ok(!controls.moving)
})
test('a static exterior never advertises a mechanism it cannot move',()=>{
 const off={gear:false,flaps:false,spin:false}
 assert.deepEqual(capabilities({}),off)
 assert.deepEqual(capabilities({fans:[{}]}),{...off,spin:true})
 const controls=new StudioControls({},{spin:1,gear:1,flaps:1},'glider')
 controls.set('spin',1);controls.set('gear',1,true)
 assert.deepEqual(controls.step(1),{spin:0,flaps:0,gear:0,phase:0})
})
test('descending and ascending gear tables both retain the open interval and endpoints',()=>{
 const source=[0,0,.2,88,.78,88,1,0]
 const descending=[1,0,.78,88,.2,88,0,0]
 const angle=(ip,t)=>motionValue({t:'r',c:'gear',ip},{gear:t},0,true)*180/Math.PI
 for(let i=0;i<101;i++)close(angle(source,i/100),angle(descending,i/100))
 close(angle(descending,0),0);close(angle(descending,.53),88);close(angle(descending,1),0)
 const gate={t:'r',c:'gear',ip:source},leg={t:'r',c:'gear',f:90}
 const rig=mockRig([gate,leg]);rig.surfaces[1].internal=true
 stageGear(rig)
 close(motionValue(leg,{gear:.16},0,true),0)
 close(motionValue(leg,{gear:.86},0,true),Math.PI/2)
 close(motionValue(leg,{gear:.16},0,false),.16*Math.PI/2)
})
test('archived actuators are attached to the expected source nodes and mirrored on both wings',()=>{
 let moving=0
 for(const [key,fit] of Object.entries(fittings)){
  const bytes=fs.readFileSync('public/models/'+key+'.glb')
  const json=JSON.parse(bytes.toString('utf8',20,20+bytes.readUInt32LE(12)))
  assert.equal(json.nodes.length,fit.count,key)
  const used=new Set()
  for(const [idx,[m,name]] of Object.entries(fit.parts)){
   assert.equal(json.nodes[idx].name||'',name,key+' '+idx)
   assert.ok(fit.motions[m]);used.add(m)
  }
  assert.equal(used.size,fit.motions.length)
  const panels=fit.motions.filter(m=>m.c==='flaps')
  if(panels.length){
   moving++
   assert.equal(panels.filter(m=>m.p[0]<0).length,panels.length/2,key)
   for(const m of panels)assert.ok(m.a[0]>0&&m.f>0&&m.a.concat(m.p).every(Number.isFinite))
  }
  assert.ok(fit.motions.some(m=>m.t==='s'))
 }
 assert.equal(Object.keys(fittings).length,28)
 assert.equal(moving,20)
})
test('every fitted livery maps to its own geometry and all door cuts have valid barycentric coordinates',()=>{
 const {aircraft}=JSON.parse(fs.readFileSync('public/data/detail.json'))
 const keys=new Set()
 let variants=0
 for(const {af,path} of Object.values(aircraft)){
  if(!['a223','b762f','b763','b763f'].includes(af))continue
  const gltf=JSON.parse(fs.readFileSync('public/fleet/'+path))
  const id=gltf.buffers[0].uri.match(/([a-f0-9]{16})\.bin$/)[1]
  const fit=JSON.parse(fs.readFileSync('public/mechanisms/'+id+'.json'))
  variants++;keys.add(id)
  assert.equal(id,fit.geometry)
  assert.equal(fit.panels.length,af==='a223'?6:8)
  close(fit.track,af==='a223'?6.731:9.30)
  for(const s of fit.stroke.filter(s=>s.stays)){
   const joint=gltf.extras.livesfo.motions[gltf.nodes[s.index].extras.m[0]]
   assert.deepEqual(joint.a,[0,0,-s.side])
  }
  for(const {index,count,edits} of fit.meshes){
   const primitive=gltf.meshes[gltf.nodes[index].mesh].primitives[0]
   assert.equal(gltf.accessors[primitive.indices].count,count*3)
   for(const [face,fragments] of edits){
    assert.ok(face>=0&&face<count)
    for(const [panel,...bary] of fragments){
     assert.ok(panel>=0&&panel<=fit.panels.length)
     assert.ok(bary.length>=6&&bary.length%2===0)
     for(let i=0;i<bary.length;i+=2){
      const u=bary[i],v=bary[i+1]
      assert.ok(u>=-1&&v>=-1&&u+v<=1000001)
     }
    }
   }
  }
 }
 assert.equal(variants,13)
 assert.equal(keys.size,6)
})
test('A220-100 retains the correct wheel footprint and original folding doors after fitting',()=>{
 const {aircraft}=JSON.parse(fs.readFileSync('public/data/detail.json'))
 const data=JSON.parse(fs.readFileSync('public/fleet/'+aircraft['a221-delta'].path))
 const key=data.buffers[0].uri.match(/([a-f0-9]{16})\.bin$/)[1]
 const fit=JSON.parse(fs.readFileSync('public/mechanisms/'+key+'.json'))
 assert.ok(fit.native)
 assert.equal(fit.geometry,key)
 const original=data.extras.livesfo.motions.filter(m=>m.c==='gear')
 assert.equal(original.length,11)
 const mesh=id=>data.meshes[data.nodes[id].mesh].primitives[0]
 for(const {index,count,offsets} of fit.changes){
  assert.equal(data.accessors[mesh(index).attributes.POSITION].count,count)
  assert.ok(offsets.every(([i,dz])=>i>=0&&i<count&&Number.isFinite(dz)))
 }
 for(const {index,count,faces} of fit.lining){
  assert.equal(data.accessors[mesh(index).indices].count,count*3)
  assert.ok(faces.every(i=>i>=0&&i<count))
 }
 const [nose,left,right]=fit.stroke
 const centers=s=>s.wheels.map(w=>w.c[0])
 const midpoint=s=>centers(s).reduce((a,b)=>a+b)/2
 close(midpoint(nose),0)
 close(midpoint(right)-midpoint(left),6.731)
 for(const s of fit.stroke){
  const [a,b]=centers(s)
  close(Math.abs(a-b),s.side?.889:.4717)
  const size=data.accessors[mesh(s.index).attributes.POSITION].count
  for(const w of s.wheels){
   assert.ok(w.start>=0&&w.start+w.count<=size)
   close(w.c[2]-nose.wheels[0].c[2],s.side?13.0988:0)
  }
 }
})
test('both 767 side-stay links preserve their lengths throughout deployment',()=>{
 const z=new Vector3(0,0,1)
 let pairs=0
 for(const file of fs.readdirSync('public/mechanisms').filter(n=>n.endsWith('.json'))){
  const fit=JSON.parse(fs.readFileSync('public/mechanisms/'+file))
  for(const s of fit.stroke)for(const [i,[pin,mount]] of (s.stays||[]).entries()){
   const fixed=new Vector3(...pin),leg=new Vector3(...mount),axis=new Vector3(...s.p)
   const length=fixed.distanceTo(leg)
   for(let j=0;j<=100;j++){
    const foot=leg.clone().sub(axis).applyAxisAngle(z,-s.side*s.up*j*.01*Math.PI/180).add(axis)
    const knee=kneePoint(new Vector3(),fixed,foot,length,i?1:-1)
    close(knee.distanceTo(fixed),length/2,1e-6)
    close(knee.distanceTo(foot),length/2,1e-6)
   }
   pairs++
  }
 }
 assert.equal(pairs,12)
})
