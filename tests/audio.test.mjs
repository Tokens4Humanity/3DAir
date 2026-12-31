import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import {createHash} from 'node:crypto'
import {Group,PerspectiveCamera,Vector3} from 'three'
import {ListeningPoint,propulsion,powerplant,mixSnapshot} from '../src/engine-mix.js'

const origin=new Vector3()
const right=new Vector3(1,0,0)
const jet=powerplant({span:37.57,body:new Group(),inlets:[[-5.7,-2,-5],[5.7,-2,-5]]},{type:'A320',key:'a320'})
const layer=(voices,key)=>voices.filter(v=>v.layer===key)
const total=(voices,key)=>layer(voices,key).reduce((a,v)=>a+v.gain,0)

test('engine loops ship as verified mono 48 kHz PCM with continuous boundaries',()=>{
 const meta=JSON.parse(fs.readFileSync('public/sound/sources.json'))
 assert.deepEqual(Object.keys(meta.files).sort(),['air','exhaust','intake','prop','rotor'])
 for(const [name,info] of Object.entries(meta.files)){
  const b=fs.readFileSync('public/sound/'+name+'.wav')
  assert.equal(createHash('sha256').update(b).digest('hex'),info.sha256)
  assert.equal(b.toString('ascii',0,4),'RIFF')
  assert.equal(b.toString('ascii',8,12),'WAVE')
  assert.equal(b.readUInt16LE(20),1)
  assert.equal(b.readUInt16LE(22),1)
  assert.equal(b.readUInt32LE(24),48000)
  assert.equal(b.readUInt16LE(34),16)
  const offset=b.indexOf('data')+8
  assert.equal(b.readUInt32LE(offset-4),info.samples*2)
  assert.ok(info.samples>6*48000)
  const pcm=new Int16Array(b.buffer,b.byteOffset+offset,info.samples)
  let rms=0,delta=0,peak=0
  for(let i=1;i<pcm.length;i++){
   rms+=pcm[i]**2;delta+=(pcm[i]-pcm[i-1])**2
   peak=Math.max(peak,Math.abs(pcm[i]))
  }
  assert.ok(Math.sqrt(rms/pcm.length)>300&&peak<32767,name)
  assert.ok(Math.abs(pcm[0]-pcm.at(-1))<5*Math.sqrt(delta/pcm.length),name+' loop step')
 }
})
test('bearing switches intake and exhaust emphasis, with a stable shaft pitch',()=>{
 const nose=mixSnapshot(jet,new Vector3(0,0,-55),right,origin)
 const tail=mixSnapshot(jet,new Vector3(0,0,55),right,origin)
 assert.ok(total(nose,'intake')>4*total(nose,'exhaust'))
 assert.ok(total(tail,'exhaust')>4*total(tail,'intake'))
 assert.deepEqual(nose.map(v=>v.pitch),tail.map(v=>v.pitch))
 assert.ok(nose[0].cutoff>tail[0].cutoff)
 const [leftEngine,rightEngine]=layer(nose,'intake')
 assert.ok(leftEngine.pan<0&&rightEngine.pan>0)
 assert.ok(Math.abs(leftEngine.pan+rightEngine.pan)<1e-8)
})
test('zoom, point of interest, power and propeller family are independent',()=>{
 const ear=new Vector3(0,0,-54)
 const away=mixSnapshot(jet,ear,right,origin,3)
 const close=mixSnapshot(jet,ear,right,jet.sites[0],.46,8)
 const idle=mixSnapshot(jet,ear,right,origin,1,1,0,true)
 const half=mixSnapshot(jet,ear,right,origin,1,1,.5,true)
 assert.ok(total(close,'intake')>3*total(away,'intake'))
 assert.ok(close[0].gain>1.3*close[2].gain)
 assert.ok(close[0].cutoff>away[0].cutoff)
 assert.equal(close[0].pitch,away[0].pitch)
 assert.equal(total(idle,'intake'),0)
 assert.ok(half[0].pitch<close[0].pitch)
 assert.equal(layer(half,'air').length,0)
 assert.equal(layer(close,'air').length,2)
 for(const [type,kind] of [['C172','prop'],['DH8D','turboprop'],['EC35','rotor'],['B77W','jet'],['ASK2','glider']])assert.equal(propulsion(type),kind)
 const glider=powerplant({span:17,body:new Group()},{type:'ASK2',key:'ask21'})
 assert.deepEqual(mixSnapshot(glider,ear,right,origin).map(v=>v.layer),['air','air'])
})
test('engine sites scale with the mesh, and heading changes alone leave the mix unchanged',()=>{
 const body=new Group(),pivot=new Group(),camera=new PerspectiveCamera()
 body.position.set(1,-2,3);body.scale.set(2,2,2)
 const model=powerplant({body,span:36,inlets:[[1,3,7,1]]},{type:'A320',key:'a320'})
 assert.deepEqual(model.sites[0].toArray(),[3,4,17])
 const aim=new Vector3(-2,3,45)
 pivot.rotation.set(.15,2,-.08,'YXZ')
 camera.position.copy(aim).applyQuaternion(pivot.quaternion)
 camera.quaternion.copy(pivot.quaternion)
 const probe=new ListeningPoint().measure({pivot,camera})
 assert.ok(probe.ear.distanceTo(aim)<1e-9)
 assert.ok(probe.right.distanceTo(right)<1e-9)
})
